import { StorageAccount } from "../modals/storageAccountModal.js";
import { StoredFile, FileStatus } from "../modals/storedFileModal.js";
import { StorageSettings } from "../modals/storageSettingsModal.js";
import { NotificationService } from "./notificationService.js";
import {
  TriggerEvent,
  EntityType,
  NotificationPriority,
  ChannelType,
} from "../modals/notificationModal.js";

export const formatBytesForDisplay = (bytes) => {
  const value = Number(bytes || 0);
  if (value === 0) return "0 MB";
  if (value >= 1024 * 1024 * 1024) {
    return `${(value / (1024 * 1024 * 1024)).toFixed(2).replace(/\.00$/, "")} GB`;
  }
  if (value >= 1024 * 1024) {
    return `${(value / (1024 * 1024)).toFixed(2).replace(/\.00$/, "")} MB`;
  }
  if (value >= 1024) {
    return `${(value / 1024).toFixed(1).replace(/\.0$/, "")} KB`;
  }
  return `${value} Bytes`;
};

const safeNotify = async (payload) => {
  try {
    await NotificationService.createNotification(payload);
  } catch (err) {
    console.warn("[StorageNotificationService] Notification failed:", err.message);
  }
};

/**
 * Evaluates a user's StorageAccount usage percentage and sends idempotent
 * 70%, 90%, and 100% threshold notifications without duplicates.
 */
export const evaluateAndSendThresholdNotifications = async (account) => {
  if (!account || !account.userId || !account.allocatedBytes || account.allocatedBytes <= 0) {
    return;
  }

  const pct = (account.usedBytes / account.allocatedBytes) * 100;

  // Rearm thresholds with hysteresis when user frees space
  const rearmUpdates = {};
  if (pct < 65 && account.notificationState?.threshold70Sent) {
    rearmUpdates["notificationState.threshold70Sent"] = false;
  }
  if (pct < 85 && account.notificationState?.threshold90Sent) {
    rearmUpdates["notificationState.threshold90Sent"] = false;
  }
  if (pct < 97 && account.notificationState?.threshold100Sent) {
    rearmUpdates["notificationState.threshold100Sent"] = false;
  }

  if (Object.keys(rearmUpdates).length > 0) {
    await StorageAccount.updateOne({ _id: account._id }, { $set: rearmUpdates });
  }

  // Trigger highest crossed threshold that has not yet been notified
  if (pct >= 100) {
    const claimed = await StorageAccount.findOneAndUpdate(
      { _id: account._id, "notificationState.threshold100Sent": { $ne: true } },
      {
        $set: {
          "notificationState.threshold100Sent": true,
          "notificationState.threshold90Sent": true,
          "notificationState.threshold70Sent": true,
          "notificationState.lastNotifiedAt": new Date(),
        },
      },
      { new: true }
    );
    if (claimed) {
      await safeNotify({
        user_id: account.userId,
        trigger_event: TriggerEvent.STORAGE_FULL_100,
        related_entity: { entity_type: EntityType.STORAGE, entity_id: account._id },
        title: "Storage Full (100%)",
        message:
          "Your storage is full. You cannot upload additional files until you free up storage space.",
        priority: NotificationPriority.URGENT,
        channels: [ChannelType.IN_APP, ChannelType.EMAIL],
        metadata: {
          usedBytes: account.usedBytes,
          allocatedBytes: account.allocatedBytes,
          percentage: Math.round(pct),
        },
      });
    }
    return;
  }

  if (pct >= 90) {
    const claimed = await StorageAccount.findOneAndUpdate(
      { _id: account._id, "notificationState.threshold90Sent": { $ne: true } },
      {
        $set: {
          "notificationState.threshold90Sent": true,
          "notificationState.threshold70Sent": true,
          "notificationState.lastNotifiedAt": new Date(),
        },
      },
      { new: true }
    );
    if (claimed) {
      await safeNotify({
        user_id: account.userId,
        trigger_event: TriggerEvent.STORAGE_CRITICAL_90,
        related_entity: { entity_type: EntityType.STORAGE, entity_id: account._id },
        title: `Storage Almost Full (${Math.round(pct)}%)`,
        message:
          "Your storage is almost full. Delete unnecessary files or upgrade your licence.",
        priority: NotificationPriority.URGENT,
        channels: [ChannelType.IN_APP, ChannelType.EMAIL],
        metadata: {
          usedBytes: account.usedBytes,
          allocatedBytes: account.allocatedBytes,
          percentage: Math.round(pct),
        },
      });
    }
    return;
  }

  if (pct >= 70) {
    const claimed = await StorageAccount.findOneAndUpdate(
      { _id: account._id, "notificationState.threshold70Sent": { $ne: true } },
      {
        $set: {
          "notificationState.threshold70Sent": true,
          "notificationState.lastNotifiedAt": new Date(),
        },
      },
      { new: true }
    );
    if (claimed) {
      await safeNotify({
        user_id: account.userId,
        trigger_event: TriggerEvent.STORAGE_WARNING_70,
        related_entity: { entity_type: EntityType.STORAGE, entity_id: account._id },
        title: `Storage Usage Warning (${Math.round(pct)}%)`,
        message:
          "Your storage usage is increasing. Consider reviewing your uploaded files.",
        priority: NotificationPriority.NORMAL,
        channels: [ChannelType.IN_APP, ChannelType.EMAIL],
        metadata: {
          usedBytes: account.usedBytes,
          allocatedBytes: account.allocatedBytes,
          percentage: Math.round(pct),
        },
      });
    }
  }
};

/**
 * Sends notifications when a user's licence or manual quota changes.
 */
export const notifyLicenceQuotaChange = async ({
  accountId,
  userId,
  previousLicence,
  newLicence,
  previousQuotaBytes,
  newQuotaBytes,
  usedBytes,
  isManualOverride = false,
  reason = null,
}) => {
  if (!userId || !accountId) return;

  if (newQuotaBytes < usedBytes) {
    const claimed = await StorageAccount.findOneAndUpdate(
      {
        _id: accountId,
        $or: [
          { "notificationState.downgradeOverQuotaNotified": { $ne: true } },
          { "notificationState.lastNotifiedLicenceCode": { $ne: newLicence } },
        ],
      },
      {
        $set: {
          "notificationState.downgradeOverQuotaNotified": true,
          "notificationState.lastNotifiedLicenceCode": newLicence,
          "notificationState.lastNotifiedAt": new Date(),
        },
      }
    );
    if (claimed) {
      await safeNotify({
        user_id: userId,
        trigger_event: TriggerEvent.STORAGE_DOWNGRADE_OVER_QUOTA,
        related_entity: { entity_type: EntityType.STORAGE, entity_id: accountId },
        title: "Storage Over New Plan Quota",
        message: `Your plan changed from ${previousLicence} to ${newLicence} (${formatBytesForDisplay(newQuotaBytes)}). Your existing files (${formatBytesForDisplay(usedBytes)}) remain safe, but new uploads are blocked until you free space or upgrade.`,
        priority: NotificationPriority.URGENT,
        channels: [ChannelType.IN_APP, ChannelType.EMAIL],
        metadata: {
          previousLicence,
          newLicence,
          previousQuotaBytes,
          newQuotaBytes,
          usedBytes,
        },
      });
    }
    return;
  }

  // Clear downgrade over-quota flag when back within quota
  await StorageAccount.updateOne(
    { _id: accountId },
    {
      $set: {
        "notificationState.downgradeOverQuotaNotified": false,
        "notificationState.lastNotifiedLicenceCode": newLicence,
      },
    }
  );

  if (isManualOverride && newQuotaBytes > previousQuotaBytes) {
    await safeNotify({
      user_id: userId,
      trigger_event: TriggerEvent.STORAGE_QUOTA_INCREASED,
      related_entity: { entity_type: EntityType.STORAGE, entity_id: accountId },
      title: "Storage Quota Increased",
      message: `An administrator increased your storage quota from ${formatBytesForDisplay(previousQuotaBytes)} to ${formatBytesForDisplay(newQuotaBytes)}.${reason ? ` Reason: ${reason}` : ""}`,
      priority: NotificationPriority.NORMAL,
      channels: [ChannelType.IN_APP, ChannelType.EMAIL],
      metadata: { previousQuotaBytes, newQuotaBytes, reason },
    });
  } else if (!isManualOverride && newQuotaBytes > previousQuotaBytes && previousLicence !== newLicence) {
    await safeNotify({
      user_id: userId,
      trigger_event: TriggerEvent.STORAGE_UPGRADE,
      related_entity: { entity_type: EntityType.STORAGE, entity_id: accountId },
      title: "Storage Quota Upgraded",
      message: `Your licence upgraded to ${newLicence}. Your storage allocation is now ${formatBytesForDisplay(newQuotaBytes)}.`,
      priority: NotificationPriority.NORMAL,
      channels: [ChannelType.IN_APP, ChannelType.EMAIL],
      metadata: { previousLicence, newLicence, previousQuotaBytes, newQuotaBytes },
    });
  }
};

/**
 * Checks Recycle Bin files approaching permanent deletion and sends deduplicated reminders.
 */
export const sendRecycleBinExpiryReminders = async () => {
  const settings = await StorageSettings.findOne({ key: "GLOBAL_STORAGE_SETTINGS" }).lean();
  const reminderDays = (settings?.recycleBinReminderDays || [7, 3, 1]).sort((a, b) => b - a);
  const now = new Date();
  let notificationsSent = 0;

  for (const days of reminderDays) {
    const windowStart = new Date(now.getTime() + (days - 1) * 24 * 60 * 60 * 1000);
    const windowEnd = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

    const expiringFiles = await StoredFile.find({
      status: FileStatus.SOFT_DELETED,
      expiresAt: { $gt: windowStart, $lte: windowEnd },
      reminderSentDays: { $ne: days },
    }).select("_id userId originalName sizeBytes expiresAt");

    if (expiringFiles.length === 0) continue;

    const byUser = new Map();
    for (const file of expiringFiles) {
      const uid = file.userId.toString();
      if (!byUser.has(uid)) byUser.set(uid, []);
      byUser.get(uid).push(file);
    }

    for (const [uid, files] of byUser.entries()) {
      const totalBytes = files.reduce((sum, f) => sum + (f.sizeBytes || 0), 0);
      const fileIds = files.map((f) => f._id);

      // Claim reminder atomically so concurrent runs cannot duplicate
      const updateResult = await StoredFile.updateMany(
        { _id: { $in: fileIds }, reminderSentDays: { $ne: days } },
        { $addToSet: { reminderSentDays: days } }
      );

      if (updateResult.modifiedCount > 0) {
        const account = await StorageAccount.findOne({ userId: uid }).select("_id").lean();
        await safeNotify({
          user_id: uid,
          trigger_event: TriggerEvent.STORAGE_RECYCLE_BIN_EXPIRY,
          related_entity: {
            entity_type: EntityType.STORAGE,
            entity_id: account?._id || files[0]._id,
          },
          title: `Recycle Bin Files Expiring in ${days} Day${days === 1 ? "" : "s"}`,
          message: `${files.length} file(s) (${formatBytesForDisplay(totalBytes)}) in your Recycle Bin will be permanently deleted in ${days} day${days === 1 ? "" : "s"}. Restore them if needed.`,
          priority: days <= 1 ? NotificationPriority.URGENT : NotificationPriority.NORMAL,
          channels: [ChannelType.IN_APP, ChannelType.EMAIL],
          metadata: {
            daysRemaining: days,
            fileCount: files.length,
            totalBytes,
          },
        });
        notificationsSent++;
      }
    }
  }

  return { notificationsSent };
};
