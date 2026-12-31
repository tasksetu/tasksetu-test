import mongoose from "mongoose";
import { StorageAccount } from "../modals/storageAccountModal.js";
import {
  StoragePlanConfig,
  DEFAULT_STORAGE_PLANS,
} from "../modals/storagePlanConfigModal.js";
import {
  StorageTransaction,
  StorageTransactionType,
} from "../modals/storageTransactionModal.js";
import { StorageSettings } from "../modals/storageSettingsModal.js";
import { SecurityEventType, SecuritySeverity } from "../modals/storageSecurityEventModal.js";
import { User } from "../modals/userModal.js";
import { License } from "../modals/licenseModal.js";
import {
  evaluateAndSendThresholdNotifications,
  notifyLicenceQuotaChange,
  formatBytesForDisplay,
} from "./storageNotificationService.js";
import {
  logSecurityEvent,
  evaluateMisuseThresholds,
} from "./storageSecurityService.js";

let initializedPromise = null;

/**
 * Ensures default StoragePlanConfig rows and GLOBAL_STORAGE_SETTINGS exist.
 */
export const ensureStorageDefaults = async () => {
  if (initializedPromise) return initializedPromise;

  initializedPromise = (async () => {
    try {
      const existingSettings = await StorageSettings.findOne({
        key: "GLOBAL_STORAGE_SETTINGS",
      });
      if (!existingSettings) {
        await StorageSettings.create({ key: "GLOBAL_STORAGE_SETTINGS" });
      }

      const licenses = await License.find({}).lean();
      const licenseByCode = new Map(
        licenses.map((l) => [String(l.license_code || "").toUpperCase(), l._id])
      );

      for (const plan of DEFAULT_STORAGE_PLANS) {
        const existing = await StoragePlanConfig.findOne({
          licenceCode: plan.licenceCode,
        });
        if (!existing) {
          await StoragePlanConfig.create({
            ...plan,
            licenceId: licenseByCode.get(plan.licenceCode) || null,
          });
        } else if (!existing.licenceId && licenseByCode.has(plan.licenceCode)) {
          existing.licenceId = licenseByCode.get(plan.licenceCode);
          await existing.save();
        }
      }
    } catch (err) {
      initializedPromise = null;
      console.error("[StorageQuotaService] ensureStorageDefaults failed:", err.message);
    }
  })();

  return initializedPromise;
};

export const getStorageSettings = async () => {
  await ensureStorageDefaults();
  let settings = await StorageSettings.findOne({ key: "GLOBAL_STORAGE_SETTINGS" });
  if (!settings) {
    settings = await StorageSettings.create({ key: "GLOBAL_STORAGE_SETTINGS" });
  }
  return settings;
};

export const updateStorageSettings = async (updates, adminId = null) => {
  const settings = await getStorageSettings();
  const allowedFields = [
    "defaultMaxFileSizeBytes",
    "recycleBinRetentionDays",
    "recycleBinReminderDays",
    "allowedMimeTypes",
    "allowedExtensions",
    "blockedExtensions",
    "rateLimits",
    "misuseThresholds",
    "r2Pricing",
    "reconciliationEnabled",
  ];

  for (const field of allowedFields) {
    if (updates[field] !== undefined) {
      if (
        typeof updates[field] === "object" &&
        !Array.isArray(updates[field]) &&
        settings[field] &&
        typeof settings[field] === "object"
      ) {
        settings[field] = { ...settings[field].toObject?.() || settings[field], ...updates[field] };
      } else {
        settings[field] = updates[field];
      }
    }
  }

  if (adminId) settings.updatedBy = adminId;
  await settings.save();
  return settings;
};

export const getAllPlanConfigs = async () => {
  await ensureStorageDefaults();
  return StoragePlanConfig.find({}).sort({ quotaBytes: 1 }).lean();
};

export const getPlanConfig = async (licenceCode = "EXPLORE") => {
  await ensureStorageDefaults();
  const code = String(licenceCode || "EXPLORE").toUpperCase();
  let plan = await StoragePlanConfig.findOne({ licenceCode: code, isActive: true }).lean();
  if (!plan) {
    plan = await StoragePlanConfig.findOne({ licenceCode: "EXPLORE" }).lean();
  }
  if (!plan) {
    return DEFAULT_STORAGE_PLANS[0];
  }
  return plan;
};

/**
 * Updates a StoragePlanConfig and synchronizes all non-overridden StorageAccounts on that licence.
 */
export const updatePlanConfig = async (licenceIdOrCode, updates, adminId = null) => {
  await ensureStorageDefaults();

  const query = mongoose.Types.ObjectId.isValid(licenceIdOrCode)
    ? { $or: [{ _id: licenceIdOrCode }, { licenceId: licenceIdOrCode }] }
    : { licenceCode: String(licenceIdOrCode).toUpperCase() };

  const plan = await StoragePlanConfig.findOne(query);
  if (!plan) {
    throw new Error("Storage plan configuration not found");
  }

  const prevQuota = plan.quotaBytes;
  if (updates.quotaBytes !== undefined) {
    const q = Number(updates.quotaBytes);
    if (!Number.isFinite(q) || q < 0) throw new Error("Invalid quotaBytes value");
    plan.quotaBytes = Math.floor(q);
  }
  if (updates.maxFileSizeBytes !== undefined) {
    const m = Number(updates.maxFileSizeBytes);
    if (!Number.isFinite(m) || m < 1024) throw new Error("Invalid maxFileSizeBytes value");
    plan.maxFileSizeBytes = Math.floor(m);
  }
  if (updates.licenceName !== undefined) plan.licenceName = String(updates.licenceName).trim();
  if (updates.description !== undefined) plan.description = String(updates.description);
  if (updates.isActive !== undefined) plan.isActive = Boolean(updates.isActive);
  if (adminId) plan.updatedBy = adminId;

  await plan.save();

  // Propagate new quotaBytes to all non-overridden users on this licence
  if (updates.quotaBytes !== undefined && plan.quotaBytes !== prevQuota) {
    const accounts = await StorageAccount.find({
      licenceCode: plan.licenceCode,
      "customQuotaOverride.isOverridden": { $ne: true },
    });

    for (const acc of accounts) {
      const oldAlloc = acc.allocatedBytes;
      if (oldAlloc !== plan.quotaBytes) {
        acc.allocatedBytes = plan.quotaBytes;
        await acc.save();

        await StorageTransaction.create({
          userId: acc.userId,
          organizationId: acc.organizationId,
          performedBy: adminId,
          transactionType: StorageTransactionType.QUOTA_CHANGE,
          sizeBytes: Math.abs(plan.quotaBytes - oldAlloc),
          previousUsedBytes: acc.usedBytes,
          newUsedBytes: acc.usedBytes,
          previousAllocatedBytes: oldAlloc,
          newAllocatedBytes: plan.quotaBytes,
          description: `Plan ${plan.licenceCode} storage quota updated from ${formatBytesForDisplay(oldAlloc)} to ${formatBytesForDisplay(plan.quotaBytes)}`,
        });

        await User.updateOne(
          { _id: acc.userId },
          { $set: { "license_limits.max_storage_per_user_mb": Math.round(plan.quotaBytes / (1024 * 1024)) } }
        ).catch(() => {});
      }
    }
  }

  return plan;
};

/**
 * Resolves a user's active licence code using the TaskSetu licensing system.
 */
export const resolveUserLicenceInfo = async (userId) => {
  const user = await User.findById(userId)
    .populate("license_instance_id")
    .select("organization_id license_instance_id license_code license_expiry assigned_license account_type")
    .lean();

  if (!user) {
    throw new Error("User not found");
  }

  let licenceCode = "EXPLORE";
  let isExpired = false;

  try {
    const { getUserLicense } = await import("./licenseService.js");
    const licenseInfo = await getUserLicense(userId);
    licenceCode = String(licenseInfo?.license_code || "EXPLORE").toUpperCase();
    isExpired = Boolean(licenseInfo?.is_expired || licenceInfo?.status === "EXPIRED" || licenceCode === "EXPIRED");
  } catch (err) {
    // Fallback to direct fields
    if (user.license_instance_id?.license_code) {
      licenceCode = String(user.license_instance_id.license_code).toUpperCase();
      isExpired =
        user.license_instance_id.status === "EXPIRED" ||
        (user.license_instance_id.renewal_date && new Date(user.license_instance_id.renewal_date) < new Date());
    } else if (user.license_code) {
      licenceCode = String(user.license_code).toUpperCase();
      isExpired = licenceCode === "EXPIRED" || (user.license_expiry && new Date(user.license_expiry) < new Date());
    } else if (user.assigned_license?.license_code) {
      licenceCode = String(user.assigned_license.license_code).toUpperCase();
    }
  }

  if (isExpired && licenceCode !== "EXPLORE") {
    // Follow existing licence expiration state
    const planCheck = await StoragePlanConfig.findOne({ licenceCode: "EXPIRED" }).lean();
    if (planCheck) {
      licenceCode = "EXPIRED";
    }
  }

  const planConfig = await getPlanConfig(licenceCode);
  return {
    user,
    organizationId: user.organization_id || null,
    licenceCode,
    isExpired: licenceCode === "EXPIRED" || isExpired,
    planConfig,
  };
};

/**
 * Gets or initializes a user's StorageAccount synced with their active licence.
 */
export const getOrCreateStorageAccount = async (userId) => {
  await ensureStorageDefaults();
  let account = await StorageAccount.findOne({ userId });

  if (!account) {
    const { organizationId, licenceCode, planConfig } = await resolveUserLicenceInfo(userId);
    account = await StorageAccount.findOneAndUpdate(
      { userId },
      {
        $setOnInsert: {
          userId,
          organizationId,
          licenceId: planConfig.licenceId || null,
          licenceCode,
          allocatedBytes: planConfig.quotaBytes,
          usedBytes: 0,
          reservedBytes: 0,
          recycleBinBytes: 0,
        },
      },
      { new: true, upsert: true }
    );
  }

  return account;
};

/**
 * Synchronizes a user's StorageAccount quota when their licence upgrades, downgrades,
 * is assigned/unassigned, or expires. Never deletes existing files.
 */
export const syncUserStorageQuota = async (userId, options = {}) => {
  await ensureStorageDefaults();
  const { organizationId, licenceCode, planConfig } = await resolveUserLicenceInfo(userId);

  let account = await getOrCreateStorageAccount(userId);
  const previousLicence = account.licenceCode;
  const previousQuotaBytes = account.allocatedBytes;

  account.organizationId = organizationId;
  account.licenceCode = licenceCode;
  account.licenceId = planConfig.licenceId || account.licenceId;

  const shouldUsePlanQuota = !account.customQuotaOverride?.isOverridden || options.clearOverride;
  if (options.clearOverride) {
    account.customQuotaOverride = {
      isOverridden: false,
      quotaBytes: null,
      previousQuotaBytes: null,
      updatedBy: null,
      reason: null,
      updatedAt: null,
    };
  }

  const targetQuotaBytes = shouldUsePlanQuota ? planConfig.quotaBytes : account.allocatedBytes;
  account.allocatedBytes = targetQuotaBytes;
  await account.save();

  if (previousQuotaBytes !== targetQuotaBytes || previousLicence !== licenceCode) {
    await StorageTransaction.create({
      userId,
      organizationId,
      performedBy: options.performedBy || null,
      transactionType: StorageTransactionType.QUOTA_CHANGE,
      sizeBytes: Math.abs(targetQuotaBytes - previousQuotaBytes),
      previousUsedBytes: account.usedBytes,
      newUsedBytes: account.usedBytes,
      previousAllocatedBytes: previousQuotaBytes,
      newAllocatedBytes: targetQuotaBytes,
      description: `Licence synchronized (${previousLicence} -> ${licenceCode}): quota ${formatBytesForDisplay(previousQuotaBytes)} -> ${formatBytesForDisplay(targetQuotaBytes)}`,
      metadata: {
        previousLicence,
        newLicence: licenceCode,
        isDowngrade: targetQuotaBytes < previousQuotaBytes,
        isUpgrade: targetQuotaBytes > previousQuotaBytes,
      },
    });

    await User.updateOne(
      { _id: userId },
      { $set: { "license_limits.max_storage_per_user_mb": Math.round(targetQuotaBytes / (1024 * 1024)) } }
    ).catch(() => {});

    await notifyLicenceQuotaChange({
      accountId: account._id,
      userId,
      previousLicence,
      newLicence: licenceCode,
      previousQuotaBytes,
      newQuotaBytes: targetQuotaBytes,
      usedBytes: account.usedBytes,
      isManualOverride: false,
    });
  }

  return { account, planConfig };
};

/**
 * Resolves the effective max individual file size for a user (plan-specific or global).
 */
export const getEffectiveMaxFileSizeBytes = async (licenceCode) => {
  const settings = await getStorageSettings();
  const plan = await getPlanConfig(licenceCode);
  return plan?.maxFileSizeBytes || settings.defaultMaxFileSizeBytes || 25 * 1024 * 1024;
};

/**
 * Atomically reserves storage before uploading to Cloudflare R2.
 * Prevents concurrent uploads from exceeding quota.
 */
export const reserveStorage = async ({
  userId,
  requestedBytes,
  description = "Pending file upload reservation",
  ipAddress = null,
  userAgent = null,
}) => {
  const bytes = Number(requestedBytes || 0);
  if (!Number.isFinite(bytes) || bytes < 0) {
    return {
      success: false,
      statusCode: 400,
      code: "INVALID_FILE_SIZE",
      message: "Invalid file size.",
    };
  }

  // Ensure account is synced with current licence
  const { account, planConfig } = await syncUserStorageQuota(userId);
  const settings = await getStorageSettings();

  // Check administrative upload restriction
  if (account.uploadRestriction?.isRestricted) {
    if (!account.uploadRestriction.expiresAt || account.uploadRestriction.expiresAt > new Date()) {
      return {
        success: false,
        statusCode: 403,
        code: "UPLOAD_RESTRICTED",
        message:
          account.uploadRestriction.reason ||
          "Your upload privileges have been temporarily restricted by an administrator.",
      };
    } else {
      await StorageAccount.updateOne(
        { _id: account._id },
        { $set: { "uploadRestriction.isRestricted": false } }
      );
    }
  }

  // Check expired licence
  if (account.licenceCode === "EXPIRED") {
    await logSecurityEvent({
      userId,
      organizationId: account.organizationId,
      eventType: SecurityEventType.QUOTA_EXCEEDED_ATTEMPT,
      severity: SecuritySeverity.LOW,
      description: "Upload blocked due to expired licence.",
      ipAddress,
      userAgent,
      metadata: { requestedBytes: bytes },
    });
    return {
      success: false,
      statusCode: 403,
      code: "LICENCE_EXPIRED",
      message: "Your licence has expired. Renew or upgrade your licence to upload files.",
      storage: {
        allocated: account.allocatedBytes,
        used: account.usedBytes,
        available: 0,
        requested: bytes,
      },
    };
  }

  // Validate individual max file size
  const maxFileSizeBytes = planConfig?.maxFileSizeBytes || settings.defaultMaxFileSizeBytes;
  if (bytes > maxFileSizeBytes) {
    await logSecurityEvent({
      userId,
      organizationId: account.organizationId,
      eventType: SecurityEventType.OVERSIZED_FILE,
      severity: SecuritySeverity.LOW,
      description: `Blocked oversized upload (${formatBytesForDisplay(bytes)} > max ${formatBytesForDisplay(maxFileSizeBytes)}).`,
      ipAddress,
      userAgent,
      metadata: { requestedBytes: bytes, maxFileSizeBytes },
    });
    await evaluateMisuseThresholds({
      userId,
      organizationId: account.organizationId,
      eventType: SecurityEventType.OVERSIZED_FILE,
      ipAddress,
      userAgent,
      settings,
    });

    return {
      success: false,
      statusCode: 413,
      code: "FILE_TOO_LARGE",
      message: `Maximum file size allowed is ${formatBytesForDisplay(maxFileSizeBytes)}. Your selected file is ${formatBytesForDisplay(bytes)}.`,
      maxFileSizeBytes,
      requestedBytes: bytes,
    };
  }

  // Atomic conditional reservation (prevents concurrent race conditions)
  const reservedAccount = await StorageAccount.findOneAndUpdate(
    {
      _id: account._id,
      $expr: {
        $lte: [
          { $add: ["$usedBytes", "$reservedBytes", bytes] },
          "$allocatedBytes",
        ],
      },
    },
    {
      $inc: { reservedBytes: bytes },
    },
    { new: true }
  );

  if (!reservedAccount) {
    const fresh = await StorageAccount.findById(account._id).lean();
    const available = Math.max(
      0,
      (fresh?.allocatedBytes || 0) - (fresh?.usedBytes || 0) - (fresh?.reservedBytes || 0)
    );

    await logSecurityEvent({
      userId,
      organizationId: account.organizationId,
      eventType: SecurityEventType.QUOTA_EXCEEDED_ATTEMPT,
      severity: SecuritySeverity.LOW,
      description: `Upload rejected: requested ${formatBytesForDisplay(bytes)} exceeds available ${formatBytesForDisplay(available)}.`,
      ipAddress,
      userAgent,
      metadata: {
        allocated: fresh?.allocatedBytes || 0,
        used: fresh?.usedBytes || 0,
        reserved: fresh?.reservedBytes || 0,
        available,
        requested: bytes,
      },
    });
    await evaluateMisuseThresholds({
      userId,
      organizationId: account.organizationId,
      eventType: SecurityEventType.QUOTA_EXCEEDED_ATTEMPT,
      ipAddress,
      userAgent,
      settings,
    });

    return {
      success: false,
      statusCode: 403,
      code: "STORAGE_LIMIT_EXCEEDED",
      message: "You have exceeded your available storage.",
      storage: {
        allocated: fresh?.allocatedBytes || 0,
        used: fresh?.usedBytes || 0,
        available,
        requested: bytes,
      },
    };
  }

  await StorageTransaction.create({
    userId,
    organizationId: reservedAccount.organizationId,
    performedBy: userId,
    transactionType: StorageTransactionType.RESERVATION,
    sizeBytes: bytes,
    previousUsedBytes: reservedAccount.usedBytes,
    newUsedBytes: reservedAccount.usedBytes,
    description,
    metadata: { reservedBytesAfter: reservedAccount.reservedBytes },
  });

  // Check for unusually large single upload relative to quota
  const largePct = settings?.misuseThresholds?.largeUploadPercentageOfQuota || 80;
  if (
    reservedAccount.allocatedBytes > 0 &&
    (bytes / reservedAccount.allocatedBytes) * 100 >= largePct
  ) {
    await logSecurityEvent({
      userId,
      organizationId: reservedAccount.organizationId,
      eventType: SecurityEventType.UNUSUAL_STORAGE_CONSUMPTION,
      severity: SecuritySeverity.MEDIUM,
      description: `Single upload consumed ${Math.round((bytes / reservedAccount.allocatedBytes) * 100)}% of user's total quota.`,
      ipAddress,
      userAgent,
      metadata: { bytes, allocatedBytes: reservedAccount.allocatedBytes },
    });
  }

  return {
    success: true,
    account: reservedAccount,
    reservedBytes: bytes,
  };
};

/**
 * Confirms an upload after R2 + StoredFile succeed, moving reservedBytes -> usedBytes.
 */
export const commitReservedStorage = async ({
  userId,
  fileId = null,
  sizeBytes,
  description = "File upload committed",
  metadata = {},
}) => {
  const bytes = Number(sizeBytes || 0);
  const current = await getOrCreateStorageAccount(userId);
  const previousUsedBytes = current.usedBytes;

  // Release up to current.reservedBytes safely
  const decReserved = Math.min(current.reservedBytes, bytes);

  const updated = await StorageAccount.findOneAndUpdate(
    { _id: current._id },
    {
      $inc: {
        reservedBytes: -decReserved,
        usedBytes: bytes,
        fileCount: 1,
      },
      $set: {
        lastUploadAt: new Date(),
      },
    },
    { new: true }
  );

  await StorageTransaction.create({
    userId,
    organizationId: updated.organizationId,
    fileId,
    performedBy: userId,
    transactionType: StorageTransactionType.UPLOAD,
    sizeBytes: bytes,
    previousUsedBytes,
    newUsedBytes: updated.usedBytes,
    description,
    metadata,
  });

  await User.updateOne(
    { _id: userId },
    { $set: { "usage_stats.storage_used_mb": Math.round((updated.usedBytes / (1024 * 1024)) * 100) / 100 } }
  ).catch(() => {});

  await evaluateAndSendThresholdNotifications(updated);

  return updated;
};

/**
 * Releases a storage reservation when an upload fails or is cancelled.
 */
export const releaseReservedStorage = async ({
  userId,
  sizeBytes,
  reason = "Upload failed or cancelled",
}) => {
  const bytes = Number(sizeBytes || 0);
  if (bytes <= 0) return null;

  const current = await StorageAccount.findOne({ userId });
  if (!current) return null;

  const decReserved = Math.min(current.reservedBytes, bytes);
  if (decReserved <= 0) return current;

  const updated = await StorageAccount.findOneAndUpdate(
    { _id: current._id, reservedBytes: { $gte: decReserved } },
    { $inc: { reservedBytes: -decReserved } },
    { new: true }
  );

  await StorageTransaction.create({
    userId,
    organizationId: current.organizationId,
    performedBy: userId,
    transactionType: StorageTransactionType.RESERVATION_RELEASE,
    sizeBytes: decReserved,
    previousUsedBytes: current.usedBytes,
    newUsedBytes: current.usedBytes,
    description: reason,
  });

  return updated || current;
};

/**
 * Super Admin manual quota override with mandatory audit reason & transaction.
 */
export const setManualQuotaOverride = async ({
  userId,
  newQuotaBytes,
  adminId,
  reason,
  clearOverride = false,
}) => {
  const account = await getOrCreateStorageAccount(userId);
  const previousQuotaBytes = account.allocatedBytes;
  const previousLicence = account.licenceCode;

  if (clearOverride) {
    const result = await syncUserStorageQuota(userId, {
      clearOverride: true,
      performedBy: adminId,
    });
    return result.account;
  }

  const parsedBytes = Math.floor(Number(newQuotaBytes));
  if (!Number.isFinite(parsedBytes) || parsedBytes < 0) {
    throw new Error("Invalid quota bytes value");
  }
  if (!reason || !String(reason).trim()) {
    throw new Error("A reason is required for manual quota changes");
  }

  account.allocatedBytes = parsedBytes;
  account.customQuotaOverride = {
    isOverridden: true,
    quotaBytes: parsedBytes,
    previousQuotaBytes,
    updatedBy: adminId,
    reason: String(reason).trim(),
    updatedAt: new Date(),
  };
  await account.save();

  await StorageTransaction.create({
    userId,
    organizationId: account.organizationId,
    performedBy: adminId,
    transactionType: StorageTransactionType.QUOTA_CHANGE,
    sizeBytes: Math.abs(parsedBytes - previousQuotaBytes),
    previousUsedBytes: account.usedBytes,
    newUsedBytes: account.usedBytes,
    previousAllocatedBytes: previousQuotaBytes,
    newAllocatedBytes: parsedBytes,
    description: `Admin quota override: ${formatBytesForDisplay(previousQuotaBytes)} -> ${formatBytesForDisplay(parsedBytes)}. Reason: ${String(reason).trim()}`,
    metadata: { adminId, reason: String(reason).trim(), isManualOverride: true },
  });

  await User.updateOne(
    { _id: userId },
    { $set: { "license_limits.max_storage_per_user_mb": Math.round(parsedBytes / (1024 * 1024)) } }
  ).catch(() => {});

  await notifyLicenceQuotaChange({
    accountId: account._id,
    userId,
    previousLicence,
    newLicence: account.licenceCode,
    previousQuotaBytes,
    newQuotaBytes: parsedBytes,
    usedBytes: account.usedBytes,
    isManualOverride: true,
    reason: String(reason).trim(),
  });

  return account;
};
