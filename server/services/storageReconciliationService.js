import * as r2Storage from "./r2Storage.js";
import { StoredFile, FileStatus } from "../modals/storedFileModal.js";
import { StorageAccount } from "../modals/storageAccountModal.js";
import {
  StorageTransaction,
  StorageTransactionType,
} from "../modals/storageTransactionModal.js";
import { StorageReconciliationReport } from "../modals/storageReconciliationReportModal.js";
import { User } from "../modals/userModal.js";
import { getOrCreateStorageAccount } from "./storageQuotaService.js";
import { formatBytesForDisplay } from "./storageNotificationService.js";

/**
 * Runs a full platform-wide storage reconciliation between MongoDB (StoredFile / StorageAccount)
 * and Cloudflare R2 objects. Never silently overwrites accounting data or auto-deletes orphans.
 */
export const runStorageReconciliation = async ({
  runType = "SCHEDULED",
  triggeredBy = null,
} = {}) => {
  const report = await StorageReconciliationReport.create({
    runType,
    triggeredBy,
    status: "RUNNING",
    startedAt: new Date(),
  });

  try {
    const missingObjects = [];
    const orphanedObjects = [];
    const sizeMismatches = [];
    const accountingDiscrepancies = [];
    const failedOperations = [];

    // 1. Fetch all active + soft-deleted StoredFile records in chunks / lean projection
    const dbFiles = await StoredFile.find({
      status: { $in: [FileStatus.ACTIVE, FileStatus.SOFT_DELETED] },
    })
      .select("_id userId storageKey originalName sizeBytes provider status")
      .lean();

    const dbByKey = new Map();
    const userCalculated = new Map(); // userId -> { totalBytes, recycleBytes }
    let dbActiveBytes = 0;
    let dbRecycleBinBytes = 0;

    for (const f of dbFiles) {
      dbByKey.set(f.storageKey, f);
      const uid = String(f.userId);
      if (!userCalculated.has(uid)) {
        userCalculated.set(uid, { totalBytes: 0, recycleBytes: 0 });
      }
      const stats = userCalculated.get(uid);
      stats.totalBytes += f.sizeBytes || 0;
      if (f.status === FileStatus.SOFT_DELETED) {
        stats.recycleBytes += f.sizeBytes || 0;
        dbRecycleBinBytes += f.sizeBytes || 0;
      } else {
        dbActiveBytes += f.sizeBytes || 0;
      }
    }

    let matchingObjects = 0;
    let actualR2TotalBytes = 0;
    let totalR2ObjectsChecked = 0;

    // 2. Compare against Cloudflare R2 bucket if enabled
    if (r2Storage.isR2Enabled()) {
      try {
        const { objects: r2Objects } = await r2Storage.listR2Objects({ fetchAll: true });
        totalR2ObjectsChecked = r2Objects.length;

        const r2ByKey = new Map();
        for (const obj of r2Objects) {
          r2ByKey.set(obj.key, obj);
          actualR2TotalBytes += obj.sizeBytes || 0;

          if (!dbByKey.has(obj.key)) {
            orphanedObjects.push({
              storageKey: obj.key,
              sizeBytes: obj.sizeBytes || 0,
              lastModified: obj.lastModified || null,
            });
          }
        }

        for (const f of dbFiles) {
          if (f.provider !== "R2") continue;
          const r2Obj = r2ByKey.get(f.storageKey);
          if (!r2Obj) {
            missingObjects.push({
              fileId: f._id,
              userId: f.userId,
              storageKey: f.storageKey,
              originalName: f.originalName,
              expectedBytes: f.sizeBytes,
            });
          } else if (r2Obj.sizeBytes !== f.sizeBytes) {
            sizeMismatches.push({
              fileId: f._id,
              userId: f.userId,
              storageKey: f.storageKey,
              dbSizeBytes: f.sizeBytes,
              r2SizeBytes: r2Obj.sizeBytes,
            });
          } else {
            matchingObjects++;
          }
        }
      } catch (r2Err) {
        failedOperations.push({
          stage: "R2_LIST_OBJECTS",
          target: "bucket",
          error: r2Err.message,
        });
      }
    } else {
      matchingObjects = dbFiles.length;
    }

    // 3. Compare StorageAccount accounting vs calculated StoredFile totals
    const accounts = await StorageAccount.find({})
      .select("userId usedBytes recycleBinBytes")
      .lean();

    for (const acc of accounts) {
      const uid = String(acc.userId);
      const calc = userCalculated.get(uid) || { totalBytes: 0, recycleBytes: 0 };
      const deltaBytes = calc.totalBytes - (acc.usedBytes || 0);
      if (deltaBytes !== 0 || calc.recycleBytes !== (acc.recycleBinBytes || 0)) {
        accountingDiscrepancies.push({
          userId: acc.userId,
          accountUsedBytes: acc.usedBytes || 0,
          calculatedUsedBytes: calc.totalBytes,
          accountRecycleBinBytes: acc.recycleBinBytes || 0,
          calculatedRecycleBinBytes: calc.recycleBytes,
          deltaBytes,
          corrected: false,
        });
      }
    }

    // Also detect users who have StoredFiles without a StorageAccount
    const accountUserIds = new Set(accounts.map((a) => String(a.userId)));
    for (const [uid, calc] of userCalculated.entries()) {
      if (!accountUserIds.has(uid) && calc.totalBytes > 0) {
        accountingDiscrepancies.push({
          userId: uid,
          accountUsedBytes: 0,
          calculatedUsedBytes: calc.totalBytes,
          accountRecycleBinBytes: 0,
          calculatedRecycleBinBytes: calc.recycleBytes,
          deltaBytes: calc.totalBytes,
          corrected: false,
        });
      }
    }

    report.status = "COMPLETED";
    report.completedAt = new Date();
    report.summary = {
      totalFilesChecked: dbFiles.length,
      totalR2ObjectsChecked,
      matchingObjects,
      missingObjectsCount: missingObjects.length,
      orphanedObjectsCount: orphanedObjects.length,
      sizeMismatchesCount: sizeMismatches.length,
      accountingDiscrepanciesCount: accountingDiscrepancies.length,
      failedOperationsCount: failedOperations.length,
      actualR2TotalBytes,
      dbActiveBytes,
      dbRecycleBinBytes,
    };
    report.missingObjects = missingObjects.slice(0, 500);
    report.orphanedObjects = orphanedObjects.slice(0, 500);
    report.sizeMismatches = sizeMismatches.slice(0, 500);
    report.accountingDiscrepancies = accountingDiscrepancies.slice(0, 500);
    report.failedOperations = failedOperations;

    await report.save();
    return report;
  } catch (err) {
    report.status = "FAILED";
    report.completedAt = new Date();
    report.errorMessage = err.message;
    await report.save();
    throw err;
  }
};

/**
 * Explicit admin-approved accounting correction for a user based on StoredFile metadata.
 */
export const reconcileUserStorageAccount = async (userId, adminId) => {
  const account = await getOrCreateStorageAccount(userId);
  const files = await StoredFile.find({
    userId,
    status: { $in: [FileStatus.ACTIVE, FileStatus.SOFT_DELETED] },
  })
    .select("sizeBytes status")
    .lean();

  let calculatedUsed = 0;
  let calculatedRecycle = 0;
  let activeCount = 0;
  let recycleCount = 0;

  for (const f of files) {
    calculatedUsed += f.sizeBytes || 0;
    if (f.status === FileStatus.SOFT_DELETED) {
      calculatedRecycle += f.sizeBytes || 0;
      recycleCount++;
    } else {
      activeCount++;
    }
  }

  const previousUsedBytes = account.usedBytes;
  account.usedBytes = calculatedUsed;
  account.recycleBinBytes = calculatedRecycle;
  account.fileCount = activeCount + recycleCount;
  account.recycleBinCount = recycleCount;
  await account.save();

  await StorageTransaction.create({
    userId,
    organizationId: account.organizationId,
    performedBy: adminId,
    transactionType: StorageTransactionType.RECONCILIATION,
    sizeBytes: Math.abs(calculatedUsed - previousUsedBytes),
    previousUsedBytes,
    newUsedBytes: calculatedUsed,
    description: `Admin reconciliation: ${formatBytesForDisplay(previousUsedBytes)} -> ${formatBytesForDisplay(calculatedUsed)}`,
    metadata: { adminId, activeCount, recycleCount },
  });

  await User.updateOne(
    { _id: userId },
    {
      $set: {
        "usage_stats.storage_used_mb":
          Math.round((calculatedUsed / (1024 * 1024)) * 100) / 100,
      },
    }
  ).catch(() => {});

  return account;
};
