import mongoose from "mongoose";
import { StorageAccount } from "../modals/storageAccountModal.js";
import { StoredFile, FileStatus } from "../modals/storedFileModal.js";
import { StorageTransaction } from "../modals/storageTransactionModal.js";
import { StoragePlanConfig } from "../modals/storagePlanConfigModal.js";
import { StorageSecurityEvent, SecurityEventType, SecuritySeverity } from "../modals/storageSecurityEventModal.js";
import { StorageReconciliationReport } from "../modals/storageReconciliationReportModal.js";
import { User } from "../modals/userModal.js";
import { Organization } from "../modals/organizationModal.js";
import { AuditLog } from "../modals/auditLogModal.js";
import {
  getAllPlanConfigs,
  updatePlanConfig,
  getStorageSettings,
  updateStorageSettings,
  setManualQuotaOverride,
  getOrCreateStorageAccount,
  syncUserStorageQuota,
} from "../services/storageQuotaService.js";
import {
  runStorageReconciliation,
  reconcileUserStorageAccount,
} from "../services/storageReconciliationService.js";
import { logSecurityEvent } from "../services/storageSecurityService.js";
import { formatBytesForDisplay } from "../services/storageNotificationService.js";

/**
 * GET /api/admin/storage/overview
 */
export const getPlatformStorageOverview = async (req, res) => {
  try {
    const [
      totalUsers,
      totalOrganizations,
      accountAgg,
      licenceAgg,
      activeFilesCount,
      recycleFilesCount,
      latestRecon,
      monthlyGrowthAgg,
      settings,
    ] = await Promise.all([
      User.countDocuments({}),
      Organization.countDocuments({}),
      StorageAccount.aggregate([
        {
          $group: {
            _id: null,
            totalAllocatedBytes: { $sum: "$allocatedBytes" },
            totalUsedBytes: { $sum: "$usedBytes" },
            totalReservedBytes: { $sum: "$reservedBytes" },
            totalRecycleBinBytes: { $sum: "$recycleBinBytes" },
          },
        },
      ]),
      StorageAccount.aggregate([
        {
          $group: {
            _id: "$licenceCode",
            userCount: { $sum: 1 },
            allocatedBytes: { $sum: "$allocatedBytes" },
            usedBytes: { $sum: "$usedBytes" },
            recycleBinBytes: { $sum: "$recycleBinBytes" },
          },
        },
        { $sort: { allocatedBytes: -1 } },
      ]),
      StoredFile.countDocuments({ status: FileStatus.ACTIVE }),
      StoredFile.countDocuments({ status: FileStatus.SOFT_DELETED }),
      StorageReconciliationReport.findOne({ status: "COMPLETED" })
        .sort({ startedAt: -1 })
        .lean(),
      StoredFile.aggregate([
        { $match: { status: { $ne: FileStatus.FAILED } } },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m", date: "$uploadedAt" } },
            bytes: { $sum: "$sizeBytes" },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
        { $limit: 12 },
      ]),
      getStorageSettings(),
    ]);

    const totals = accountAgg[0] || {
      totalAllocatedBytes: 0,
      totalUsedBytes: 0,
      totalReservedBytes: 0,
      totalRecycleBinBytes: 0,
    };

    const totalRemainingBytes = Math.max(
      0,
      totals.totalAllocatedBytes - totals.totalUsedBytes - totals.totalReservedBytes
    );

    const actualR2Bytes =
      latestRecon?.summary?.actualR2TotalBytes ||
      totals.totalUsedBytes;

    return res.json({
      success: true,
      data: {
        overview: {
          totalRegisteredUsers: totalUsers,
          totalOrganizations,
          totalAllocatedBytes: totals.totalAllocatedBytes,
          totalUsedBytes: totals.totalUsedBytes,
          totalRemainingBytes,
          totalFiles: activeFilesCount + recycleFilesCount,
          activeFilesCount,
          recycleFilesCount,
          recycleBinBytes: totals.totalRecycleBinBytes,
          actualR2ConsumptionBytes: actualR2Bytes,
          actualR2ObjectsCount:
            latestRecon?.summary?.totalR2ObjectsChecked || activeFilesCount + recycleFilesCount,
          lastReconciliationAt: latestRecon?.completedAt || null,
        },
        storageByLicence: licenceAgg.map((l) => ({
          licenceCode: l._id || "EXPLORE",
          userCount: l.userCount,
          allocatedBytes: l.allocatedBytes,
          usedBytes: l.usedBytes,
          recycleBinBytes: l.recycleBinBytes,
        })),
        storageGrowth: monthlyGrowthAgg.map((m) => ({
          month: m._id,
          bytes: m.bytes,
          count: m.count,
        })),
        settings: {
          defaultMaxFileSizeBytes: settings.defaultMaxFileSizeBytes,
          recycleBinRetentionDays: settings.recycleBinRetentionDays,
        },
      },
    });
  } catch (error) {
    console.error("[SuperAdminStorage] getPlatformStorageOverview error:", error);
    return res.status(500).json({ success: false, message: "Failed to load platform storage overview" });
  }
};

/**
 * GET /api/admin/storage/users
 */
export const listPlatformUsersStorage = async (req, res) => {
  try {
    const { search = "", organizationId = "", licenceCode = "", status = "", page = 1, limit = 20 } = req.query;

    const userQuery = {};
    if (search && String(search).trim()) {
      const escaped = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      userQuery.$or = [
        { firstName: { $regex: escaped, $options: "i" } },
        { lastName: { $regex: escaped, $options: "i" } },
        { email: { $regex: escaped, $options: "i" } },
      ];
    }
    if (organizationId && organizationId !== "ALL") {
      if (organizationId === "INDIVIDUAL") {
        userQuery.organization_id = null;
      } else if (mongoose.Types.ObjectId.isValid(organizationId)) {
        userQuery.organization_id = new mongoose.Types.ObjectId(organizationId);
      }
    }

    const users = await User.find(userQuery)
      .populate("organization_id", "name")
      .select("firstName lastName email organization_id role license_code createdAt")
      .lean();

    const userIds = users.map((u) => u._id);
    // Ensure accounts exist for queried users (batched)
    const existingAccounts = await StorageAccount.find({ userId: { $in: userIds } }).lean();
    const existingMap = new Map(existingAccounts.map((a) => [String(a.userId), a]));
    const missingIds = userIds.filter((id) => !existingMap.has(String(id)));
    if (missingIds.length > 0 && missingIds.length <= 50) {
      await Promise.all(missingIds.map((id) => getOrCreateStorageAccount(id).catch(() => null)));
    }

    const accounts =
      missingIds.length > 0
        ? await StorageAccount.find({ userId: { $in: userIds } }).lean()
        : existingAccounts;
    const accountMap = new Map(accounts.map((a) => [String(a.userId), a]));

    let rows = users.map((u) => {
      const acc = accountMap.get(String(u._id));
      const allocated = acc?.allocatedBytes ?? 20 * 1024 * 1024;
      const used = acc?.usedBytes || 0;
      const reserved = acc?.reservedBytes || 0;
      const available = Math.max(0, allocated - used - reserved);
      const pct = allocated > 0 ? Math.round((used / allocated) * 1000) / 10 : used > 0 ? 100 : 0;
      const licence = acc?.licenceCode || u.license_code || "EXPLORE";

      let storageStatus = "NORMAL";
      if (licence === "EXPIRED") storageStatus = "EXPIRED";
      else if (used > allocated) storageStatus = "OVER_QUOTA";
      else if (pct >= 100) storageStatus = "FULL";
      else if (pct >= 90) storageStatus = "CRITICAL";
      else if (pct >= 70) storageStatus = "WARNING";

      return {
        userId: u._id,
        name: `${u.firstName || ""} ${u.lastName || ""}`.trim() || u.email,
        email: u.email,
        organizationId: u.organization_id?._id || null,
        organizationName: u.organization_id?.name || "Individual",
        licenceCode: licence,
        allocatedBytes: allocated,
        usedBytes: used,
        availableBytes: available,
        recycleBinBytes: acc?.recycleBinBytes || 0,
        fileCount: acc?.fileCount || 0,
        lastUploadAt: acc?.lastUploadAt || null,
        usagePercentage: pct,
        storageStatus,
        isCustomOverride: Boolean(acc?.customQuotaOverride?.isOverridden),
        uploadRestricted: Boolean(acc?.uploadRestriction?.isRestricted),
      };
    });

    if (licenceCode && licenceCode !== "ALL") {
      rows = rows.filter((r) => r.licenceCode === licenceCode.toUpperCase());
    }
    if (status && status !== "ALL") {
      rows = rows.filter((r) => r.storageStatus === status.toUpperCase());
    }

    rows.sort((a, b) => b.usedBytes - a.usedBytes);

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const paged = rows.slice((pageNum - 1) * limitNum, pageNum * limitNum);

    const organizations = await Organization.find({}).select("_id name").sort({ name: 1 }).lean();

    return res.json({
      success: true,
      data: {
        users: paged,
        organizations,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total: rows.length,
          totalPages: Math.ceil(rows.length / limitNum) || 1,
        },
      },
    });
  } catch (error) {
    console.error("[SuperAdminStorage] listPlatformUsersStorage error:", error);
    return res.status(500).json({ success: false, message: "Failed to load user storage records" });
  }
};

/**
 * GET /api/admin/storage/users/:userId
 */
export const getPlatformUserStorageDetail = async (req, res) => {
  try {
    const { userId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ success: false, message: "Invalid user ID" });
    }

    const user = await User.findById(userId)
      .populate("organization_id", "name")
      .select("firstName lastName email role organization_id license_code createdAt")
      .lean();
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const { account, planConfig } = await syncUserStorageQuota(userId);
    const [files, transactions, securityEvents] = await Promise.all([
      StoredFile.find({ userId, status: { $ne: FileStatus.PERMANENTLY_DELETED } })
        .sort({ uploadedAt: -1 })
        .limit(50)
        .lean(),
      StorageTransaction.find({ userId }).sort({ createdAt: -1 }).limit(30).lean(),
      StorageSecurityEvent.find({ userId }).sort({ createdAt: -1 }).limit(20).lean(),
    ]);

    return res.json({
      success: true,
      data: {
        user: {
          ...user,
          name: `${user.firstName || ""} ${user.lastName || ""}`.trim() || user.email,
          organizationName: user.organization_id?.name || "Individual",
        },
        account,
        planConfig,
        files,
        transactions,
        securityEvents,
      },
    });
  } catch (error) {
    console.error("[SuperAdminStorage] getPlatformUserStorageDetail error:", error);
    return res.status(500).json({ success: false, message: "Failed to load user storage details" });
  }
};

/**
 * PUT /api/admin/storage/users/:userId/quota
 */
export const updateUserQuotaOverride = async (req, res) => {
  try {
    const { userId } = req.params;
    const { quotaBytes, reason, clearOverride = false } = req.body;
    const adminId = req.user.id || req.user._id;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ success: false, message: "Invalid user ID" });
    }

    const previousAccount = await getOrCreateStorageAccount(userId);
    const previousQuota = previousAccount.allocatedBytes;

    const updatedAccount = await setManualQuotaOverride({
      userId,
      newQuotaBytes: quotaBytes,
      adminId,
      reason,
      clearOverride,
    });

    await AuditLog.log({
      action: "STORAGE_QUOTA_UPDATED",
      entity_type: "STORAGE_ACCOUNT",
      entity_id: updatedAccount._id,
      actor_type: "USER",
      actor_id: adminId,
      actor_email: req.user.email,
      actor_name: req.user.name,
      organization_id: updatedAccount.organizationId,
      change_summary: clearOverride
        ? `Cleared manual storage quota override for user ${userId}`
        : `Updated user ${userId} storage quota: ${formatBytesForDisplay(previousQuota)} -> ${formatBytesForDisplay(updatedAccount.allocatedBytes)}`,
      metadata: {
        userId,
        previousQuota,
        newQuota: updatedAccount.allocatedBytes,
        reason: reason || "Cleared override",
        clearOverride,
      },
    }).catch(() => {});

    return res.json({
      success: true,
      message: clearOverride
        ? "Manual quota override cleared and synced to active licence."
        : "User storage quota updated successfully.",
      data: updatedAccount,
    });
  } catch (error) {
    console.error("[SuperAdminStorage] updateUserQuotaOverride error:", error);
    return res.status(400).json({ success: false, message: error.message || "Failed to update user quota" });
  }
};

/**
 * PUT /api/admin/storage/users/:userId/restriction
 */
export const updateUserUploadRestriction = async (req, res) => {
  try {
    const { userId } = req.params;
    const { isRestricted, reason = "", expiresAt = null } = req.body;
    const adminId = req.user.id || req.user._id;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ success: false, message: "Invalid user ID" });
    }

    const account = await getOrCreateStorageAccount(userId);
    account.uploadRestriction = {
      isRestricted: Boolean(isRestricted),
      reason: isRestricted ? String(reason || "Temporarily restricted by Super Admin").trim() : null,
      restrictedBy: isRestricted ? adminId : null,
      restrictedAt: isRestricted ? new Date() : null,
      expiresAt: isRestricted && expiresAt ? new Date(expiresAt) : null,
    };
    await account.save();

    await logSecurityEvent({
      userId,
      organizationId: account.organizationId,
      eventType: SecurityEventType.UPLOAD_RESTRICTION_UPDATED,
      severity: isRestricted ? SecuritySeverity.HIGH : SecuritySeverity.LOW,
      description: isRestricted
        ? `Uploads temporarily restricted by admin (${req.user.email}). Reason: ${account.uploadRestriction.reason}`
        : `Upload restriction lifted by admin (${req.user.email}).`,
      metadata: { adminId, isRestricted: Boolean(isRestricted), reason, expiresAt },
    });

    return res.json({
      success: true,
      message: isRestricted ? "User upload access temporarily restricted." : "Upload restriction removed.",
      data: account,
    });
  } catch (error) {
    console.error("[SuperAdminStorage] updateUserUploadRestriction error:", error);
    return res.status(500).json({ success: false, message: "Failed to update upload restriction" });
  }
};

/**
 * GET /api/admin/storage/transactions
 */
export const listStorageTransactions = async (req, res) => {
  try {
    const { page = 1, limit = 25, userId = "", organizationId = "", transactionType = "", dateFrom = "", dateTo = "" } =
      req.query;

    const query = {};
    if (userId && mongoose.Types.ObjectId.isValid(userId)) query.userId = userId;
    if (organizationId && mongoose.Types.ObjectId.isValid(organizationId)) query.organizationId = organizationId;
    if (transactionType && transactionType !== "ALL") query.transactionType = transactionType;
    if (dateFrom || dateTo) {
      query.createdAt = {};
      if (dateFrom) query.createdAt.$gte = new Date(dateFrom);
      if (dateTo) {
        const end = new Date(dateTo);
        end.setHours(23, 59, 59, 999);
        query.createdAt.$lte = end;
      }
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));

    const [transactions, total] = await Promise.all([
      StorageTransaction.find(query)
        .sort({ createdAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .populate("userId", "firstName lastName email")
        .populate("organizationId", "name")
        .populate("performedBy", "firstName lastName email")
        .lean(),
      StorageTransaction.countDocuments(query),
    ]);

    return res.json({
      success: true,
      data: {
        transactions,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          totalPages: Math.ceil(total / limitNum) || 1,
        },
      },
    });
  } catch (error) {
    console.error("[SuperAdminStorage] listStorageTransactions error:", error);
    return res.status(500).json({ success: false, message: "Failed to load storage transactions" });
  }
};

/**
 * GET /api/admin/storage/plans
 */
export const getStoragePlansAndSettings = async (req, res) => {
  try {
    const [plans, settings] = await Promise.all([getAllPlanConfigs(), getStorageSettings()]);
    return res.json({
      success: true,
      data: { plans, settings },
    });
  } catch (error) {
    console.error("[SuperAdminStorage] getStoragePlansAndSettings error:", error);
    return res.status(500).json({ success: false, message: "Failed to load storage plans" });
  }
};

/**
 * POST /api/admin/storage/plans (Custom Enterprise Plan creation)
 */
export const createCustomStoragePlan = async (req, res) => {
  try {
    const { licenceCode, licenceName, quotaBytes, maxFileSizeBytes, description = "" } = req.body;
    const code = String(licenceCode || "").trim().toUpperCase();
    if (!code || !licenceName) {
      return res.status(400).json({ success: false, message: "licenceCode and licenceName are required" });
    }
    const exists = await StoragePlanConfig.findOne({ licenceCode: code });
    if (exists) {
      return res.status(409).json({ success: false, message: `Plan ${code} already exists` });
    }

    const plan = await StoragePlanConfig.create({
      licenceCode: code,
      licenceName: String(licenceName).trim(),
      quotaBytes: Math.floor(Number(quotaBytes || 0)),
      maxFileSizeBytes: Math.floor(Number(maxFileSizeBytes || 25 * 1024 * 1024)),
      isActive: true,
      isCustomPlan: true,
      description,
      updatedBy: req.user.id || req.user._id,
    });

    return res.status(201).json({ success: true, data: plan });
  } catch (error) {
    console.error("[SuperAdminStorage] createCustomStoragePlan error:", error);
    return res.status(400).json({ success: false, message: error.message || "Failed to create custom storage plan" });
  }
};

/**
 * PUT /api/admin/storage/plans/:licenceId
 */
export const updateStoragePlan = async (req, res) => {
  try {
    const { licenceId } = req.params;
    const adminId = req.user.id || req.user._id;
    const updated = await updatePlanConfig(licenceId, req.body, adminId);

    await AuditLog.log({
      action: "STORAGE_PLAN_UPDATED",
      entity_type: "STORAGE_PLAN_CONFIG",
      entity_id: updated._id,
      actor_type: "USER",
      actor_id: adminId,
      actor_email: req.user.email,
      actor_name: req.user.name,
      change_summary: `Updated storage plan ${updated.licenceCode}: quota=${formatBytesForDisplay(updated.quotaBytes)}, maxFile=${formatBytesForDisplay(updated.maxFileSizeBytes)}`,
      metadata: req.body,
    }).catch(() => {});

    return res.json({
      success: true,
      message: `Storage plan ${updated.licenceCode} updated and synchronized.`,
      data: updated,
    });
  } catch (error) {
    console.error("[SuperAdminStorage] updateStoragePlan error:", error);
    return res.status(400).json({ success: false, message: error.message || "Failed to update storage plan" });
  }
};

/**
 * PUT /api/admin/storage/settings
 */
export const updateStorageGlobalSettings = async (req, res) => {
  try {
    const adminId = req.user.id || req.user._id;
    const updated = await updateStorageSettings(req.body, adminId);

    await AuditLog.log({
      action: "STORAGE_SETTINGS_UPDATED",
      entity_type: "STORAGE_SETTINGS",
      entity_id: updated._id,
      actor_type: "USER",
      actor_id: adminId,
      actor_email: req.user.email,
      actor_name: req.user.name,
      change_summary: `Updated global storage settings (maxFile=${formatBytesForDisplay(updated.defaultMaxFileSizeBytes)}, retention=${updated.recycleBinRetentionDays}d)`,
      metadata: req.body,
    }).catch(() => {});

    return res.json({
      success: true,
      message: "Storage settings updated successfully.",
      data: updated,
    });
  } catch (error) {
    console.error("[SuperAdminStorage] updateStorageGlobalSettings error:", error);
    return res.status(400).json({ success: false, message: error.message || "Failed to update storage settings" });
  }
};

/**
 * GET /api/admin/storage/security-events
 */
export const getStorageSecurityEvents = async (req, res) => {
  try {
    const { page = 1, limit = 25, eventType = "", severity = "", status = "", userId = "" } = req.query;

    const query = {};
    if (eventType && eventType !== "ALL") query.eventType = eventType;
    if (severity && severity !== "ALL") query.severity = severity;
    if (status && status !== "ALL") query.status = status;
    if (userId && mongoose.Types.ObjectId.isValid(userId)) query.userId = userId;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));
    const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [events, total, openHighCount, failedUploadsCount, quotaViolationsCount, unusualUsers] =
      await Promise.all([
        StorageSecurityEvent.find(query)
          .sort({ createdAt: -1 })
          .skip((pageNum - 1) * limitNum)
          .limit(limitNum)
          .populate("userId", "firstName lastName email")
          .populate("organizationId", "name")
          .populate("reviewedBy", "firstName lastName email")
          .lean(),
        StorageSecurityEvent.countDocuments(query),
        StorageSecurityEvent.countDocuments({
          severity: { $in: ["HIGH", "CRITICAL"] },
          status: "OPEN",
        }),
        StorageSecurityEvent.countDocuments({
          eventType: { $in: ["OVERSIZED_FILE", "UNSUPPORTED_FORMAT", "FAILED_UPLOAD_SPIKE"] },
          createdAt: { $gte: last24h },
        }),
        StorageSecurityEvent.countDocuments({
          eventType: "QUOTA_EXCEEDED_ATTEMPT",
          createdAt: { $gte: last24h },
        }),
        StorageSecurityEvent.distinct("userId", {
          severity: { $in: ["MEDIUM", "HIGH", "CRITICAL"] },
          createdAt: { $gte: last24h },
          userId: { $ne: null },
        }),
      ]);

    return res.json({
      success: true,
      data: {
        summary: {
          suspiciousActivityCount: openHighCount,
          unusualActivityUsersCount: unusualUsers.length,
          failedUploadAttempts24h: failedUploadsCount,
          quotaViolations24h: quotaViolationsCount,
        },
        events,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          totalPages: Math.ceil(total / limitNum) || 1,
        },
      },
    });
  } catch (error) {
    console.error("[SuperAdminStorage] getStorageSecurityEvents error:", error);
    return res.status(500).json({ success: false, message: "Failed to load security events" });
  }
};

/**
 * PUT /api/admin/storage/security-events/:eventId/review
 */
export const reviewStorageSecurityEvent = async (req, res) => {
  try {
    const { eventId } = req.params;
    const { status = "REVIEWED", reviewNotes = "" } = req.body;
    const adminId = req.user.id || req.user._id;

    const event = await StorageSecurityEvent.findByIdAndUpdate(
      eventId,
      {
        $set: {
          status,
          reviewNotes,
          reviewedBy: adminId,
          reviewedAt: new Date(),
        },
      },
      { new: true }
    );

    if (!event) {
      return res.status(404).json({ success: false, message: "Security event not found" });
    }

    return res.json({
      success: true,
      message: "Security event decision recorded.",
      data: event,
    });
  } catch (error) {
    console.error("[SuperAdminStorage] reviewStorageSecurityEvent error:", error);
    return res.status(500).json({ success: false, message: "Failed to review security event" });
  }
};

/**
 * GET /api/admin/storage/reconciliation
 */
export const getReconciliationReports = async (req, res) => {
  try {
    const reports = await StorageReconciliationReport.find({})
      .sort({ startedAt: -1 })
      .limit(20)
      .populate("triggeredBy", "firstName lastName email")
      .lean();

    const latest = reports[0] || null;
    return res.json({
      success: true,
      data: {
        latestReport: latest,
        history: reports.map((r) => ({
          _id: r._id,
          runType: r.runType,
          status: r.status,
          startedAt: r.startedAt,
          completedAt: r.completedAt,
          triggeredBy: r.triggeredBy,
          summary: r.summary,
          errorMessage: r.errorMessage,
        })),
      },
    });
  } catch (error) {
    console.error("[SuperAdminStorage] getReconciliationReports error:", error);
    return res.status(500).json({ success: false, message: "Failed to load reconciliation reports" });
  }
};

/**
 * POST /api/admin/storage/reconcile
 */
export const triggerManualReconciliation = async (req, res) => {
  try {
    const adminId = req.user.id || req.user._id;
    const report = await runStorageReconciliation({
      runType: "MANUAL",
      triggeredBy: adminId,
    });

    return res.json({
      success: true,
      message: "Storage reconciliation completed.",
      data: report,
    });
  } catch (error) {
    console.error("[SuperAdminStorage] triggerManualReconciliation error:", error);
    return res.status(500).json({ success: false, message: error.message || "Reconciliation failed" });
  }
};

/**
 * POST /api/admin/storage/reconcile/users/:userId
 */
export const reconcileSpecificUserAccount = async (req, res) => {
  try {
    const { userId } = req.params;
    const adminId = req.user.id || req.user._id;
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ success: false, message: "Invalid user ID" });
    }

    const updatedAccount = await reconcileUserStorageAccount(userId, adminId);
    return res.json({
      success: true,
      message: "User storage accounting reconciled from file metadata.",
      data: updatedAccount,
    });
  } catch (error) {
    console.error("[SuperAdminStorage] reconcileSpecificUserAccount error:", error);
    return res.status(500).json({ success: false, message: error.message || "User reconciliation failed" });
  }
};

/**
 * GET /api/admin/storage/consumption
 * Platform-wide R2 infrastructure vs user quota consumption monitoring
 */
export const getPlatformConsumptionAnalytics = async (req, res) => {
  try {
    const [
      settings,
      latestRecon,
      fileTotals,
      byLicence,
      byOrganization,
      topUsers,
      monthlyGrowth,
      totalUsersCount,
    ] = await Promise.all([
      getStorageSettings(),
      StorageReconciliationReport.findOne({ status: "COMPLETED" }).sort({ startedAt: -1 }).lean(),
      StoredFile.aggregate([
        { $match: { status: { $in: [FileStatus.ACTIVE, FileStatus.SOFT_DELETED] } } },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
            bytes: { $sum: "$sizeBytes" },
          },
        },
      ]),
      StorageAccount.aggregate([
        {
          $group: {
            _id: "$licenceCode",
            users: { $sum: 1 },
            allocatedBytes: { $sum: "$allocatedBytes" },
            usedBytes: { $sum: "$usedBytes" },
            recycleBinBytes: { $sum: "$recycleBinBytes" },
          },
        },
      ]),
      StorageAccount.aggregate([
        { $match: { organizationId: { $ne: null } } },
        {
          $group: {
            _id: "$organizationId",
            members: { $sum: 1 },
            allocatedBytes: { $sum: "$allocatedBytes" },
            usedBytes: { $sum: "$usedBytes" },
            recycleBinBytes: { $sum: "$recycleBinBytes" },
          },
        },
        { $sort: { usedBytes: -1 } },
        { $limit: 20 },
        {
          $lookup: {
            from: "organizations",
            localField: "_id",
            foreignField: "_id",
            as: "org",
          },
        },
        { $unwind: { path: "$org", preserveNullAndEmptyArrays: true } },
      ]),
      StorageAccount.find({})
        .sort({ usedBytes: -1 })
        .limit(15)
        .populate("userId", "firstName lastName email")
        .lean(),
      StoredFile.aggregate([
        { $match: { status: { $ne: FileStatus.FAILED } } },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m", date: "$uploadedAt" } },
            bytes: { $sum: "$sizeBytes" },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
        { $limit: 12 },
      ]),
      StorageAccount.countDocuments({}),
    ]);

    const activeRow = fileTotals.find((f) => f._id === FileStatus.ACTIVE) || { count: 0, bytes: 0 };
    const recycleRow = fileTotals.find((f) => f._id === FileStatus.SOFT_DELETED) || { count: 0, bytes: 0 };

    const totalDbActiveBytes = activeRow.bytes;
    const totalDbRecycleBytes = recycleRow.bytes;
    const totalAllocatedQuotaBytes = byLicence.reduce((s, l) => s + (l.allocatedBytes || 0), 0);
    const totalUserUsedBytes = byLicence.reduce((s, l) => s + (l.usedBytes || 0), 0);
    const actualR2Bytes = latestRecon?.summary?.actualR2TotalBytes ?? (totalDbActiveBytes + totalDbRecycleBytes);
    const totalObjects = latestRecon?.summary?.totalR2ObjectsChecked ?? (activeRow.count + recycleRow.count);

    const avgBytesPerUser = totalUsersCount > 0 ? Math.round(totalUserUsedBytes / totalUsersCount) : 0;

    let estimatedMonthlyCost = null;
    if (settings.r2Pricing?.enabled && settings.r2Pricing?.storagePerGbMonthUsd > 0) {
      const gb = actualR2Bytes / (1024 * 1024 * 1024);
      estimatedMonthlyCost = {
        amount: Math.round(gb * settings.r2Pricing.storagePerGbMonthUsd * 10000) / 10000,
        currency: settings.r2Pricing.currency || "USD",
        ratePerGbMonth: settings.r2Pricing.storagePerGbMonthUsd,
        sourceLabel: settings.r2Pricing.sourceLabel || "Configured R2 Rate",
      };
    }

    return res.json({
      success: true,
      data: {
        infrastructure: {
          actualR2Bytes,
          totalActiveStorageBytes: totalDbActiveBytes,
          totalRecycleBinStorageBytes: totalDbRecycleBytes,
          totalUploadedObjects: totalObjects,
          totalAllocatedQuotaBytes,
          totalUserCommittedBytes: totalUserUsedBytes,
          averageConsumptionPerUserBytes: avgBytesPerUser,
          lastReconciledAt: latestRecon?.completedAt || null,
          estimatedMonthlyCost,
        },
        byLicence: byLicence.map((l) => ({
          licenceCode: l._id || "EXPLORE",
          users: l.users,
          allocatedBytes: l.allocatedBytes,
          usedBytes: l.usedBytes,
          recycleBinBytes: l.recycleBinBytes,
        })),
        byOrganization: byOrganization.map((o) => ({
          organizationId: o._id,
          organizationName: o.org?.name || "Unknown Organization",
          members: o.members,
          allocatedBytes: o.allocatedBytes,
          usedBytes: o.usedBytes,
          recycleBinBytes: o.recycleBinBytes,
        })),
        byUser: topUsers.map((a) => ({
          userId: a.userId?._id || a.userId,
          name: a.userId
            ? `${a.userId.firstName || ""} ${a.userId.lastName || ""}`.trim() || a.userId.email
            : "Unknown",
          email: a.userId?.email || "",
          licenceCode: a.licenceCode,
          allocatedBytes: a.allocatedBytes,
          usedBytes: a.usedBytes,
          recycleBinBytes: a.recycleBinBytes,
        })),
        monthlyGrowth: monthlyGrowth.map((m) => ({
          month: m._id,
          bytes: m.bytes,
          count: m.count,
        })),
      },
    });
  } catch (error) {
    console.error("[SuperAdminStorage] getPlatformConsumptionAnalytics error:", error);
    return res.status(500).json({ success: false, message: "Failed to load platform consumption analytics" });
  }
};
