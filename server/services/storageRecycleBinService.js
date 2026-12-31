import fs from "fs";
import path from "path";
import * as r2Storage from "./r2Storage.js";
import { StoredFile, FileStatus } from "../modals/storedFileModal.js";
import { StorageAccount } from "../modals/storageAccountModal.js";
import {
  StorageTransaction,
  StorageTransactionType,
} from "../modals/storageTransactionModal.js";
import { StorageSecurityEvent, SecurityEventType, SecuritySeverity } from "../modals/storageSecurityEventModal.js";
import Task from "../modals/taskModal.js";
import { User } from "../modals/userModal.js";
import { getStorageSettings, getOrCreateStorageAccount } from "./storageQuotaService.js";
import {
  evaluateAndSendThresholdNotifications,
  formatBytesForDisplay,
} from "./storageNotificationService.js";
import { logSecurityEvent } from "./storageSecurityService.js";

/**
 * Soft-deletes a StoredFile (moves to Recycle Bin).
 * Keeps the object in R2 and continues counting its bytes against usedBytes.
 */
export const softDeleteStoredFile = async ({
  storedFile,
  actorUserId,
  reason = "Moved to Recycle Bin",
}) => {
  if (!storedFile) throw new Error("Stored file not found");
  if (storedFile.status === FileStatus.SOFT_DELETED) {
    return storedFile;
  }
  if (storedFile.status === FileStatus.PERMANENTLY_DELETED) {
    throw new Error("File has already been permanently deleted");
  }

  const settings = await getStorageSettings();
  const retentionDays = settings.recycleBinRetentionDays || 30;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + retentionDays * 24 * 60 * 60 * 1000);

  const updatedFile = await StoredFile.findOneAndUpdate(
    { _id: storedFile._id, status: FileStatus.ACTIVE },
    {
      $set: {
        status: FileStatus.SOFT_DELETED,
        deletedAt: now,
        deletedBy: actorUserId,
        expiresAt,
        reminderSentDays: [],
      },
    },
    { new: true }
  );

  if (!updatedFile) {
    throw new Error("File is no longer active");
  }

  const account = await getOrCreateStorageAccount(updatedFile.userId);
  await StorageAccount.updateOne(
    { _id: account._id },
    {
      $inc: {
        recycleBinBytes: updatedFile.sizeBytes,
        recycleBinCount: 1,
      },
    }
  );

  // Sync Task attachment flag if linked to a task
  if (updatedFile.taskId) {
    await Task.updateOne(
      { _id: updatedFile.taskId, "attachments.path": updatedFile.storageKey },
      {
        $set: {
          "attachments.$.deleted": true,
          "attachments.$.deletedAt": now,
          "attachments.$.deletedBy": actorUserId,
        },
      }
    ).catch(() => {});
  }

  await StorageTransaction.create({
    userId: updatedFile.userId,
    organizationId: updatedFile.organizationId,
    fileId: updatedFile._id,
    performedBy: actorUserId,
    transactionType: StorageTransactionType.DELETE,
    sizeBytes: updatedFile.sizeBytes,
    previousUsedBytes: account.usedBytes,
    newUsedBytes: account.usedBytes, // Quota retained during Recycle Bin retention
    description: `${reason}: "${updatedFile.originalName}" (${formatBytesForDisplay(updatedFile.sizeBytes)}, expires in ${retentionDays}d)`,
    metadata: { expiresAt, retentionDays },
  });

  // Check upload/delete churn misuse threshold
  try {
    const windowMins = settings?.misuseThresholds?.windowMinutes || 60;
    const churnThreshold = settings?.misuseThresholds?.churnCountInWindow || 15;
    const windowStart = new Date(Date.now() - windowMins * 60 * 1000);
    const recentOps = await StorageTransaction.countDocuments({
      userId: updatedFile.userId,
      transactionType: { $in: [StorageTransactionType.UPLOAD, StorageTransactionType.DELETE] },
      createdAt: { $gte: windowStart },
    });
    if (recentOps === churnThreshold) {
      await logSecurityEvent({
        userId: updatedFile.userId,
        organizationId: updatedFile.organizationId,
        eventType: SecurityEventType.CHURN_UPLOAD_DELETE,
        severity: SecuritySeverity.MEDIUM,
        description: `High upload/delete churn detected (${recentOps} operations in ${windowMins}m).`,
        metadata: { recentOps, windowMinutes: windowMins },
      });
    }
  } catch {}

  return updatedFile;
};

/**
 * Restores a soft-deleted file from Recycle Bin back to ACTIVE.
 * Does NOT increase usedBytes again (prevents double-counting).
 */
export const restoreStoredFile = async ({ storedFile, actorUserId }) => {
  if (!storedFile) throw new Error("Stored file not found");
  if (storedFile.status !== FileStatus.SOFT_DELETED) {
    throw new Error("File is not in Recycle Bin");
  }

  const restored = await StoredFile.findOneAndUpdate(
    { _id: storedFile._id, status: FileStatus.SOFT_DELETED },
    {
      $set: {
        status: FileStatus.ACTIVE,
        deletedAt: null,
        deletedBy: null,
        expiresAt: null,
        reminderSentDays: [],
      },
    },
    { new: true }
  );

  if (!restored) {
    throw new Error("File could not be restored");
  }

  const account = await getOrCreateStorageAccount(restored.userId);
  const decRecycleBytes = Math.min(account.recycleBinBytes || 0, restored.sizeBytes);
  const decRecycleCount = Math.min(account.recycleBinCount || 0, 1);

  await StorageAccount.updateOne(
    { _id: account._id },
    {
      $inc: {
        recycleBinBytes: -decRecycleBytes,
        recycleBinCount: -decRecycleCount,
      },
    }
  );

  if (restored.taskId) {
    await Task.updateOne(
      { _id: restored.taskId, "attachments.path": restored.storageKey },
      {
        $set: {
          "attachments.$.deleted": false,
          "attachments.$.deletedAt": null,
          "attachments.$.deletedBy": null,
        },
      }
    ).catch(() => {});
  }

  await StorageTransaction.create({
    userId: restored.userId,
    organizationId: restored.organizationId,
    fileId: restored._id,
    performedBy: actorUserId,
    transactionType: StorageTransactionType.RESTORE,
    sizeBytes: restored.sizeBytes,
    previousUsedBytes: account.usedBytes,
    newUsedBytes: account.usedBytes, // Never double-count on restore
    description: `Restored "${restored.originalName}" from Recycle Bin`,
  });

  return restored;
};

/**
 * Permanently deletes a StoredFile from R2 (or local fallback) and releases quota ONLY
 * after R2 deletion is confirmed.
 */
export const permanentlyDeleteStoredFile = async ({
  storedFile,
  actorUserId = null,
  reason = "Permanent deletion",
}) => {
  if (!storedFile) throw new Error("Stored file not found");
  if (storedFile.status === FileStatus.PERMANENTLY_DELETED) {
    return { alreadyDeleted: true, file: storedFile };
  }

  const wasInRecycleBin = storedFile.status === FileStatus.SOFT_DELETED;

  // Step 1: Delete actual object FIRST. If R2 deletion fails, DO NOT release quota!
  try {
    if (storedFile.provider === "R2" && r2Storage.isR2Enabled()) {
      await r2Storage.deleteFromR2Strict(storedFile.storageKey);
    } else {
      const candidatePaths = [
        path.resolve(process.cwd(), "uploads", storedFile.storageKey),
        path.resolve(process.cwd(), storedFile.storageKey),
      ];
      for (const p of candidatePaths) {
        if (fs.existsSync(p)) {
          fs.unlinkSync(p);
        }
      }
    }
  } catch (err) {
    await StoredFile.updateOne(
      { _id: storedFile._id },
      {
        $inc: { cleanupRetryCount: 1 },
        $set: { lastCleanupError: err.message },
      }
    ).catch(() => {});
    throw new Error(`Failed to delete object from storage provider: ${err.message}`);
  }

  // Step 2: Atomically mark file PERMANENTLY_DELETED (idempotent guard against double-release)
  const deletedDoc = await StoredFile.findOneAndUpdate(
    {
      _id: storedFile._id,
      status: { $in: [FileStatus.ACTIVE, FileStatus.SOFT_DELETED] },
    },
    {
      $set: {
        status: FileStatus.PERMANENTLY_DELETED,
        permanentDeletedAt: new Date(),
        permanentDeletedBy: actorUserId,
        lastCleanupError: null,
      },
    },
    { new: true }
  );

  if (!deletedDoc) {
    return { alreadyDeleted: true, file: storedFile };
  }

  // Step 3: Release storage quota safely
  const account = await getOrCreateStorageAccount(deletedDoc.userId);
  const previousUsedBytes = account.usedBytes;
  const decUsed = Math.min(account.usedBytes || 0, deletedDoc.sizeBytes);
  const decFiles = Math.min(account.fileCount || 0, 1);
  const decRecycleBytes = wasInRecycleBin
    ? Math.min(account.recycleBinBytes || 0, deletedDoc.sizeBytes)
    : 0;
  const decRecycleCount = wasInRecycleBin ? Math.min(account.recycleBinCount || 0, 1) : 0;

  const updatedAccount = await StorageAccount.findOneAndUpdate(
    { _id: account._id },
    {
      $inc: {
        usedBytes: -decUsed,
        fileCount: -decFiles,
        recycleBinBytes: -decRecycleBytes,
        recycleBinCount: -decRecycleCount,
      },
    },
    { new: true }
  );

  if (deletedDoc.taskId) {
    await Task.updateOne(
      { _id: deletedDoc.taskId },
      {
        $pull: {
          attachments: { path: deletedDoc.storageKey },
        },
      }
    ).catch(() => {});
  }

  await StorageTransaction.create({
    userId: deletedDoc.userId,
    organizationId: deletedDoc.organizationId,
    fileId: deletedDoc._id,
    performedBy: actorUserId,
    transactionType: StorageTransactionType.PERMANENT_DELETE,
    sizeBytes: deletedDoc.sizeBytes,
    previousUsedBytes,
    newUsedBytes: updatedAccount.usedBytes,
    description: `${reason}: "${deletedDoc.originalName}" (${formatBytesForDisplay(deletedDoc.sizeBytes)})`,
  });

  await User.updateOne(
    { _id: deletedDoc.userId },
    {
      $set: {
        "usage_stats.storage_used_mb":
          Math.round((updatedAccount.usedBytes / (1024 * 1024)) * 100) / 100,
      },
    }
  ).catch(() => {});

  await evaluateAndSendThresholdNotifications(updatedAccount);

  return { alreadyDeleted: false, file: deletedDoc, account: updatedAccount };
};

/**
 * Empties all SOFT_DELETED files in a user's Recycle Bin.
 */
export const emptyUserRecycleBin = async ({ userId }) => {
  const files = await StoredFile.find({
    userId,
    status: FileStatus.SOFT_DELETED,
  });

  let deletedCount = 0;
  let failedCount = 0;
  let freedBytes = 0;

  for (const file of files) {
    try {
      const res = await permanentlyDeleteStoredFile({
        storedFile: file,
        actorUserId: userId,
        reason: "Recycle Bin emptied",
      });
      if (!res.alreadyDeleted) {
        deletedCount++;
        freedBytes += file.sizeBytes || 0;
      }
    } catch (err) {
      failedCount++;
      console.error(`[RecycleBin] Failed to delete ${file._id}:`, err.message);
    }
  }

  return { deletedCount, failedCount, freedBytes };
};

/**
 * Scheduled job: Permanently deletes Recycle Bin files whose retention period has expired.
 * Retries safely on transient R2 errors without releasing quota prematurely.
 */
export const runExpiredRecycleBinCleanup = async () => {
  const now = new Date();
  const expiredFiles = await StoredFile.find({
    status: FileStatus.SOFT_DELETED,
    expiresAt: { $lte: now },
  }).limit(500);

  let cleanedCount = 0;
  let failedCount = 0;
  let freedBytes = 0;

  for (const file of expiredFiles) {
    try {
      const res = await permanentlyDeleteStoredFile({
        storedFile: file,
        actorUserId: null,
        reason: "Automatic Recycle Bin retention cleanup",
      });
      if (!res.alreadyDeleted) {
        cleanedCount++;
        freedBytes += file.sizeBytes || 0;
      }
    } catch (err) {
      failedCount++;
      console.error(`[RecycleBinCleanup] Retry needed for file ${file._id}:`, err.message);
    }
  }

  return {
    scannedCount: expiredFiles.length,
    cleanedCount,
    failedCount,
    freedBytes,
  };
};
