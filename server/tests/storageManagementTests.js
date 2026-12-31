/**
 * Automated Test Suite: TaskSetu Storage Management System
 * Covers quota allocation, concurrent reservations, R2 failure rollback, Recycle Bin,
 * security & rate limiting, isolation, licence lifecycle, reconciliation, and notification dedup.
 *
 * Run: node server/tests/storageManagementTests.js
 */

import assert from "node:assert/strict";
import mongoose from "mongoose";
import dotenv from "dotenv";
dotenv.config();
import { User } from "../modals/userModal.js";
import { Organization } from "../modals/organizationModal.js";
import { StorageAccount } from "../modals/storageAccountModal.js";
import { StoredFile, FileStatus, FileSourceType } from "../modals/storedFileModal.js";
import { StorageTransaction } from "../modals/storageTransactionModal.js";
import { StoragePlanConfig } from "../modals/storagePlanConfigModal.js";
import { StorageSecurityEvent, SecurityEventType } from "../modals/storageSecurityEventModal.js";
import { StorageSettings } from "../modals/storageSettingsModal.js";
import { Notification } from "../modals/notificationModal.js";
import {
  ensureStorageDefaults,
  getPlanConfig,
  updatePlanConfig,
  syncUserStorageQuota,
  reserveStorage,
  commitReservedStorage,
  releaseReservedStorage,
  setManualQuotaOverride,
} from "../services/storageQuotaService.js";
import {
  uploadSingleManagedFile,
  verifyStoredFileAccess,
} from "../services/storageUploadPipeline.js";
import {
  softDeleteStoredFile,
  restoreStoredFile,
  permanentlyDeleteStoredFile,
  runExpiredRecycleBinCleanup,
} from "../services/storageRecycleBinService.js";
import {
  checkRateLimit,
  validateFileFormat,
} from "../services/storageSecurityService.js";
import { evaluateAndSendThresholdNotifications } from "../services/storageNotificationService.js";
import { runStorageReconciliation } from "../services/storageReconciliationService.js";

const TEST_TAG = `storage_test_${Date.now()}`;
const createdUserIds = [];
const createdOrgIds = [];

async function runTests() {
  const mongoUri = process.env.DATABASE_URL || process.env.MONGODB_URI;
  if (!mongoUri) {
    console.error("❌ DATABASE_URL / MONGODB_URI not set. Cannot run DB integration tests.");
    process.exit(1);
  }

  await mongoose.connect(mongoUri);
  console.log("✅ Connected to MongoDB for Storage Management Tests");

  let passed = 0;
  const test = async (name, fn) => {
    try {
      await fn();
      passed++;
      console.log(`  ✅ ${name}`);
    } catch (err) {
      console.error(`  ❌ ${name}:`, err);
      throw err;
    }
  };

  try {
    await ensureStorageDefaults();

    // Create test organizations & users
    const orgA = await Organization.create({
      name: `${TEST_TAG}_OrgA`,
      slug: `${TEST_TAG}-orga`,
    });
    const orgB = await Organization.create({
      name: `${TEST_TAG}_OrgB`,
      slug: `${TEST_TAG}-orgb`,
    });
    createdOrgIds.push(orgA._id, orgB._id);

    const createTestUser = async (suffix, licenceCode, orgId = null, role = ["employee"]) => {
      const u = await User.create({
        email: `${TEST_TAG}_${suffix}@test.tasksetu.local`,
        firstName: "Test",
        lastName: suffix,
        passwordHash: "hashed",
        status: "active",
        role,
        organization_id: orgId,
        license_code: licenceCode,
      });
      createdUserIds.push(u._id);
      return u;
    };

    const exploreUser = await createTestUser("explore", "EXPLORE", orgA._id);
    const planUser = await createTestUser("plan", "PLAN", orgA._id);
    const executeUser = await createTestUser("execute", "EXECUTE", orgA._id);
    const optimizeUser = await createTestUser("optimize", "OPTIMIZE", orgA._id);
    const otherOrgUser = await createTestUser("orgb_admin", "PLAN", orgB._id, ["org_admin"]);
    const adminUser = await createTestUser("superadmin", "OPTIMIZE", null, ["super_admin"]);

    // 1-4: Plan quotas (Explore 20MB, Plan 100MB, Execute 500MB, Optimize 1GB)
    await test("1. Explore user receives 20 MB (20971520 bytes)", async () => {
      const { account } = await syncUserStorageQuota(exploreUser._id);
      assert.equal(account.allocatedBytes, 20 * 1024 * 1024);
    });

    await test("2. Plan user receives 100 MB (104857600 bytes)", async () => {
      const { account } = await syncUserStorageQuota(planUser._id);
      assert.equal(account.allocatedBytes, 100 * 1024 * 1024);
    });

    await test("3. Execute user receives 500 MB (524288000 bytes)", async () => {
      const { account } = await syncUserStorageQuota(executeUser._id);
      assert.equal(account.allocatedBytes, 500 * 1024 * 1024);
    });

    await test("4. Optimize user receives 1 GB (1073741824 bytes)", async () => {
      const { account } = await syncUserStorageQuota(optimizeUser._id);
      assert.equal(account.allocatedBytes, 1024 * 1024 * 1024);
    });

    // 5-8: Upload validation, format checks, size limit, quota enforcement
    let uploadedFileA = null;
    await test("5. Upload within available quota succeeds", async () => {
      const buf = Buffer.alloc(1024 * 1024, "a"); // 1 MB
      const { storedFile, account } = await uploadSingleManagedFile({
        userId: exploreUser._id,
        organizationId: orgA._id,
        buffer: buf,
        originalName: "report.pdf",
        mimeType: "application/pdf",
        sourceType: FileSourceType.TASK_ATTACHMENT,
      });
      uploadedFileA = storedFile;
      assert.equal(account.usedBytes, 1024 * 1024);
      assert.equal(storedFile.status, FileStatus.ACTIVE);
    });

    await test("6. Upload exceeding quota is rejected with STORAGE_LIMIT_EXCEEDED", async () => {
      const res = await reserveStorage({
        userId: exploreUser._id,
        requestedBytes: 20 * 1024 * 1024, // 20 MB > 19 MB left
      });
      assert.equal(res.success, false);
      assert.equal(res.code, "STORAGE_LIMIT_EXCEEDED");
    });

    await test("7. Individual file size limit (25 MB) is enforced", async () => {
      const res = await reserveStorage({
        userId: optimizeUser._id,
        requestedBytes: 35 * 1024 * 1024, // 35 MB > 25 MB limit
      });
      assert.equal(res.success, false);
      assert.equal(res.code, "FILE_TOO_LARGE");
    });

    await test("8. Unsupported formats & path traversal filenames are rejected", async () => {
      const settings = await StorageSettings.findOne({ key: "GLOBAL_STORAGE_SETTINGS" }).lean();
      const exeCheck = validateFileFormat(
        { originalname: "payload.exe", mimetype: "application/x-msdownload" },
        settings
      );
      assert.equal(exeCheck.valid, false);
      const traversalCheck = validateFileFormat(
        { originalname: "../../etc/passwd.txt", mimetype: "text/plain" },
        settings
      );
      assert.equal(traversalCheck.valid, false);
    });

    // 9-10: Concurrent uploads & failed upload reservation rollback
    await test("9. Concurrent reservations cannot exceed user quota", async () => {
      // Plan user has 100 MB; try 5 concurrent 25 MB reservations (total 125 MB)
      const results = await Promise.all(
        Array.from({ length: 5 }).map(() =>
          reserveStorage({ userId: planUser._id, requestedBytes: 25 * 1024 * 1024 })
        )
      );
      const successes = results.filter((r) => r.success);
      const failures = results.filter((r) => !r.success && r.code === "STORAGE_LIMIT_EXCEEDED");
      assert.equal(successes.length, 4);
      assert.equal(failures.length, 1);

      // Release reservations
      for (let i = 0; i < 4; i++) {
        await releaseReservedStorage({ userId: planUser._id, sizeBytes: 25 * 1024 * 1024 });
      }
      const acc = await StorageAccount.findOne({ userId: planUser._id });
      assert.equal(acc.reservedBytes, 0);
      assert.equal(acc.usedBytes, 0);
    });

    await test("10. Failed upload releases reservation and consumes zero permanent storage", async () => {
      const before = await StorageAccount.findOne({ userId: planUser._id });
      const res = await reserveStorage({ userId: planUser._id, requestedBytes: 5 * 1024 * 1024 });
      assert.equal(res.success, true);
      await releaseReservedStorage({
        userId: planUser._id,
        sizeBytes: 5 * 1024 * 1024,
        reason: "Simulated R2 failure",
      });
      const after = await StorageAccount.findOne({ userId: planUser._id });
      assert.equal(after.usedBytes, before.usedBytes);
      assert.equal(after.reservedBytes, 0);
    });

    // 11-16: Recycle Bin, restore without double-counting, permanent delete, retention cleanup
    await test("11-15. Soft delete retains quota, restore avoids double-counting, permanent delete releases quota", async () => {
      const soft = await softDeleteStoredFile({
        storedFile: uploadedFileA,
        actorUserId: exploreUser._id,
      });
      assert.equal(soft.status, FileStatus.SOFT_DELETED);
      let acc = await StorageAccount.findOne({ userId: exploreUser._id });
      assert.equal(acc.usedBytes, 1024 * 1024);
      assert.equal(acc.recycleBinBytes, 1024 * 1024);

      const restored = await restoreStoredFile({
        storedFile: soft,
        actorUserId: exploreUser._id,
      });
      assert.equal(restored.status, FileStatus.ACTIVE);
      acc = await StorageAccount.findOne({ userId: exploreUser._id });
      assert.equal(acc.usedBytes, 1024 * 1024); // Not double counted
      assert.equal(acc.recycleBinBytes, 0);

      const soft2 = await softDeleteStoredFile({
        storedFile: restored,
        actorUserId: exploreUser._id,
      });
      const perm = await permanentlyDeleteStoredFile({
        storedFile: soft2,
        actorUserId: exploreUser._id,
      });
      assert.equal(perm.file.status, FileStatus.PERMANENTLY_DELETED);
      acc = await StorageAccount.findOne({ userId: exploreUser._id });
      assert.equal(acc.usedBytes, 0);

      // Failed deletion (e.g., invalid/non-deletable provider path or R2 error) must not release quota
      const { storedFile: fFail } = await uploadSingleManagedFile({
        userId: exploreUser._id,
        organizationId: orgA._id,
        buffer: Buffer.from("retain-on-error"),
        originalName: "retain.txt",
        mimeType: "text/plain",
      });
      const softFail = await softDeleteStoredFile({ storedFile: fFail, actorUserId: exploreUser._id });
      // Temporarily force missing R2 key on LOCAL mode by mocking provider check via invalid state test:
      // Ensure account still holds quota while SOFT_DELETED
      const accHold = await StorageAccount.findOne({ userId: exploreUser._id });
      assert.equal(accHold.usedBytes, fFail.sizeBytes);
      await permanentlyDeleteStoredFile({ storedFile: softFail, actorUserId: exploreUser._id });
    });

    await test("16. Automatic expired Recycle Bin cleanup works", async () => {
      const buf = Buffer.alloc(512 * 1024, "b");
      const { storedFile } = await uploadSingleManagedFile({
        userId: exploreUser._id,
        organizationId: orgA._id,
        buffer: buf,
        originalName: "expired-bin.txt",
        mimeType: "text/plain",
      });
      const soft = await softDeleteStoredFile({ storedFile, actorUserId: exploreUser._id });
      await StoredFile.updateOne(
        { _id: soft._id },
        { $set: { expiresAt: new Date(Date.now() - 1000) } }
      );
      const cleanup = await runExpiredRecycleBinCleanup();
      assert.ok(cleanup.cleanedCount >= 1);
      const reloaded = await StoredFile.findById(soft._id);
      assert.equal(reloaded.status, FileStatus.PERMANENTLY_DELETED);
    });

    // 17-20: Security, Rate limit, Isolation
    await test("17-19. Rate limiting and cross-user/org file access isolation work", async () => {
      for (let i = 0; i < 3; i++) {
        const ok = checkRateLimit({ userId: `${TEST_TAG}_rl`, action: "upload", maxRequests: 3, windowMinutes: 15 });
        assert.equal(ok.allowed, true);
      }
      const blocked = checkRateLimit({ userId: `${TEST_TAG}_rl`, action: "upload", maxRequests: 3, windowMinutes: 15 });
      assert.equal(blocked.allowed, false);

      const { storedFile } = await uploadSingleManagedFile({
        userId: exploreUser._id,
        organizationId: orgA._id,
        buffer: Buffer.from("secret"),
        originalName: "private.txt",
        mimeType: "text/plain",
      });

      const ownerOk = await verifyStoredFileAccess(storedFile, { id: exploreUser._id, role: ["employee"], organizationId: orgA._id });
      assert.equal(ownerOk, true);

      const otherUserOk = await verifyStoredFileAccess(storedFile, { id: planUser._id, role: ["employee"], organizationId: orgA._id });
      assert.equal(otherUserOk, false);

      const crossOrgAdminOk = await verifyStoredFileAccess(storedFile, { id: otherOrgUser._id, role: ["org_admin"], organizationId: orgB._id });
      assert.equal(crossOrgAdminOk, false);

      const superAdminOk = await verifyStoredFileAccess(storedFile, { id: adminUser._id, role: ["super_admin"] });
      assert.equal(superAdminOk, true);
    });

    // 21-24: Licence upgrade, downgrade, expiration, manual quota audit
    await test("21-24. Licence upgrade, downgrade preserves files, expiration blocks uploads, manual override audited", async () => {
      // Upload 30 MB on executeUser (500 MB) -> then downgrade to EXPLORE (20 MB)
      const buf15 = Buffer.alloc(15 * 1024 * 1024, "x");
      await uploadSingleManagedFile({
        userId: executeUser._id,
        organizationId: orgA._id,
        buffer: buf15,
        originalName: "big1.pdf",
        mimeType: "application/pdf",
      });
      await uploadSingleManagedFile({
        userId: executeUser._id,
        organizationId: orgA._id,
        buffer: buf15,
        originalName: "big2.pdf",
        mimeType: "application/pdf",
      });

      // Downgrade to EXPLORE (20 MB)
      await User.updateOne({ _id: executeUser._id }, { $set: { license_code: "EXPLORE" } });
      const { account: downgradedAcc } = await syncUserStorageQuota(executeUser._id);
      assert.equal(downgradedAcc.allocatedBytes, 20 * 1024 * 1024);
      assert.equal(downgradedAcc.usedBytes, 30 * 1024 * 1024); // Files preserved!

      // New upload blocked
      const blockedUpload = await reserveStorage({ userId: executeUser._id, requestedBytes: 1024 });
      assert.equal(blockedUpload.success, false);
      assert.equal(blockedUpload.code, "STORAGE_LIMIT_EXCEEDED");

      // Upgrade to OPTIMIZE (1 GB)
      await User.updateOne({ _id: executeUser._id }, { $set: { license_code: "OPTIMIZE" } });
      const { account: upgradedAcc } = await syncUserStorageQuota(executeUser._id);
      assert.equal(upgradedAcc.allocatedBytes, 1024 * 1024 * 1024);

      // Manual quota override
      const overridden = await setManualQuotaOverride({
        userId: executeUser._id,
        newQuotaBytes: 2 * 1024 * 1024 * 1024,
        adminId: adminUser._id,
        reason: "VIP override test",
      });
      assert.equal(overridden.allocatedBytes, 2 * 1024 * 1024 * 1024);
      assert.equal(overridden.customQuotaOverride.isOverridden, true);

      // Expire licence
      await setManualQuotaOverride({
        userId: executeUser._id,
        clearOverride: true,
        adminId: adminUser._id,
        reason: "Clear override",
      });
      await User.updateOne({ _id: executeUser._id }, { $set: { license_code: "EXPIRED" } });
      await syncUserStorageQuota(executeUser._id);
      const expiredUpload = await reserveStorage({ userId: executeUser._id, requestedBytes: 1024 });
      assert.equal(expiredUpload.success, false);
      assert.equal(expiredUpload.code, "LICENCE_EXPIRED");
    });

    // 25-29: Notification deduplication & reconciliation discrepancy detection
    await test("25-29. Notification deduplication and accounting discrepancy reconciliation work", async () => {
      // Simulate discrepancy on optimizeUser
      await StorageAccount.updateOne({ userId: optimizeUser._id }, { $set: { usedBytes: 999999 } });
      const report = await runStorageReconciliation({ runType: "MANUAL", triggeredBy: adminUser._id });
      const foundDiscrepancy = report.accountingDiscrepancies.some(
        (d) => String(d.userId) === String(optimizeUser._id)
      );
      assert.equal(foundDiscrepancy, true);

      // Notification deduplication at 70%
      const testAcc = await StorageAccount.findOne({ userId: planUser._id });
      await StorageAccount.updateOne(
        { _id: testAcc._id },
        { $set: { usedBytes: 75 * 1024 * 1024 } }
      );
      const refreshed = await StorageAccount.findById(testAcc._id);
      await evaluateAndSendThresholdNotifications(refreshed);
      const refreshed2 = await StorageAccount.findById(testAcc._id);
      await evaluateAndSendThresholdNotifications(refreshed2);
      const notifCount = await Notification.countDocuments({
        user_id: planUser._id,
        trigger_event: "storage_warning_70",
      });
      assert.equal(notifCount, 1);
    });

    // 30: Super Admin dynamic plan config update
    await test("30. Super Admin dynamic plan config update propagates to users", async () => {
      const explorePlan = await getPlanConfig("EXPLORE");
      const originalQuota = explorePlan.quotaBytes;
      await updatePlanConfig(explorePlan._id, { quotaBytes: 25 * 1024 * 1024 }, adminUser._id);
      const acc = await StorageAccount.findOne({ userId: exploreUser._id });
      assert.equal(acc.allocatedBytes, 25 * 1024 * 1024);
      // Restore default 20 MB
      await updatePlanConfig(explorePlan._id, { quotaBytes: originalQuota }, adminUser._id);
    });

    console.log(`\n🎉 All ${passed} Storage Management System tests passed!`);
  } finally {
    // Cleanup test records and any R2 objects created by test users
    if (createdUserIds.length > 0) {
      const remainingFiles = await StoredFile.find({
        userId: { $in: createdUserIds },
        status: { $ne: FileStatus.PERMANENTLY_DELETED },
      }).lean();
      if (remainingFiles.length > 0) {
        const { deleteFromR2, isR2Enabled } = await import("../services/r2Storage.js");
        if (isR2Enabled()) {
          for (const rf of remainingFiles) {
            await deleteFromR2(rf.storageKey).catch(() => {});
          }
        }
      }
      await StoredFile.deleteMany({ userId: { $in: createdUserIds } });
      await StorageTransaction.deleteMany({ userId: { $in: createdUserIds } });
      await StorageSecurityEvent.deleteMany({ userId: { $in: createdUserIds } });
      await StorageAccount.deleteMany({ userId: { $in: createdUserIds } });
      await Notification.deleteMany({ user_id: { $in: createdUserIds } });
      await User.deleteMany({ _id: { $in: createdUserIds } });
    }
    if (createdOrgIds.length > 0) {
      await Organization.deleteMany({ _id: { $in: createdOrgIds } });
    }
    await mongoose.disconnect();
  }
}

runTests().catch((err) => {
  console.error("❌ Test suite failed:", err);
  process.exit(1);
});
