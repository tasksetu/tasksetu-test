/**
 * Migration & Backfill Script: TaskSetu Storage Management System
 *
 * Actions:
 * 1. Seeds StoragePlanConfig (EXPLORE=20MB, PLAN=100MB, EXECUTE=500MB, OPTIMIZE=1GB, EXPIRED=0) & StorageSettings.
 * 2. Creates / syncs StorageAccount for every existing user based on their active licence.
 * 3. Backfills existing attachments from Task, SupportTicket, FileStore, User.profileImageUrl, Organization.logo.
 * 4. Verifies R2 objects when R2 is enabled and computes accurate StorageAccount totals.
 *
 * Usage:
 *   node server/scripts/migrate-storage-system.js
 */

import dotenv from "dotenv";
dotenv.config();
import path from "path";
import mongoose from "mongoose";
import { User } from "../modals/userModal.js";
import { Organization } from "../modals/organizationModal.js";
import Task from "../modals/taskModal.js";
import SupportTicket from "../modals/supportTicketModal.js";
import { FileStore } from "../modals/fileStoreModal.js";
import { StoredFile, FileSourceType, FileStatus } from "../modals/storedFileModal.js";
import { StorageAccount } from "../modals/storageAccountModal.js";
import {
  ensureStorageDefaults,
  syncUserStorageQuota,
  getStorageSettings,
} from "../services/storageQuotaService.js";
import { classifyFileCategory } from "../services/storageUploadPipeline.js";
import { reconcileUserStorageAccount } from "../services/storageReconciliationService.js";
import * as r2Storage from "../services/r2Storage.js";

const upsertBackfilledFile = async ({
  userId,
  organizationId = null,
  taskId = null,
  supportTicketId = null,
  formSubmissionId = null,
  sourceType,
  originalName,
  storageKey,
  mimeType = "application/octet-stream",
  sizeBytes = 0,
  uploadedAt = new Date(),
  deleted = false,
  deletedAt = null,
  deletedBy = null,
  retentionDays = 30,
  legacySourceRef = null,
}) => {
  if (!userId || !storageKey) return false;
  const cleanKey = String(storageKey).replace(/^\/+/, "");
  const exists = await StoredFile.findOne({ storageKey: cleanKey }).select("_id").lean();
  if (exists) return false;

  const ext = path.extname(originalName || cleanKey).toLowerCase();
  let finalSize = Number(sizeBytes || 0);

  if (finalSize === 0 && r2Storage.isR2Enabled()) {
    try {
      const head = await r2Storage.headObjectInR2(cleanKey);
      if (head.exists && head.sizeBytes > 0) {
        finalSize = head.sizeBytes;
      }
    } catch {}
  }

  const status = deleted ? FileStatus.SOFT_DELETED : FileStatus.ACTIVE;
  const delDate = deleted ? deletedAt || new Date() : null;
  const expiresAt = deleted
    ? new Date(delDate.getTime() + retentionDays * 24 * 60 * 60 * 1000)
    : null;

  await StoredFile.create({
    userId,
    organizationId,
    taskId,
    supportTicketId,
    formSubmissionId,
    sourceType,
    originalName: originalName || path.basename(cleanKey),
    storedFilename: path.basename(cleanKey),
    storageKey: cleanKey,
    mimeType: mimeType || "application/octet-stream",
    extension: ext,
    sizeBytes: finalSize,
    category: classifyFileCategory({ mimeType, extension: ext, sourceType }),
    provider: r2Storage.isR2Enabled() ? "R2" : "LOCAL",
    status,
    originalLocation: sourceType,
    uploadedAt: uploadedAt || new Date(),
    deletedAt: delDate,
    deletedBy,
    expiresAt,
    legacySourceRef,
  });

  return true;
};

async function runMigration() {
  const mongoUri = process.env.DATABASE_URL || process.env.MONGODB_URI;
  if (!mongoUri) {
    throw new Error("DATABASE_URL or MONGODB_URI is required");
  }

  await mongoose.connect(mongoUri);
  console.log("✅ Connected to MongoDB");

  await ensureStorageDefaults();
  const settings = await getStorageSettings();
  const retentionDays = settings.recycleBinRetentionDays || 30;
  console.log("✅ Default StoragePlanConfig and StorageSettings seeded");

  // 1. Sync all users' StorageAccounts
  const users = await User.find({}).select("_id organization_id profileImageUrl").lean();
  console.log(`👥 Syncing StorageAccounts for ${users.length} users...`);
  for (const u of users) {
    await syncUserStorageQuota(u._id).catch((err) =>
      console.warn(`⚠️ User ${u._id} sync failed:`, err.message)
    );
  }

  let backfilledCount = 0;

  // 2. Backfill User profile images
  for (const u of users) {
    if (u.profileImageUrl && !u.profileImageUrl.startsWith("http")) {
      const key = r2Storage.getR2KeyFromPathOrUrl(u.profileImageUrl);
      if (key) {
        const created = await upsertBackfilledFile({
          userId: u._id,
          organizationId: u.organization_id || null,
          sourceType: FileSourceType.PROFILE_IMAGE,
          originalName: path.basename(key),
          storageKey: key,
          mimeType: "image/jpeg",
          retentionDays,
          legacySourceRef: `user-profile:${u._id}`,
        });
        if (created) backfilledCount++;
      }
    }
  }

  // 3. Backfill Task attachments & comment attachments
  const tasksCursor = Task.find({
    $or: [
      { "attachments.0": { $exists: true } },
      { "comments.attachments.0": { $exists: true } },
    ],
  })
    .select("_id organization createdBy attachments comments")
    .cursor();

  for await (const task of tasksCursor) {
    for (const att of task.attachments || []) {
      const key = r2Storage.getR2KeyFromPathOrUrl(att.path || att.url || att.filename);
      const ownerId = att.uploadedBy || task.createdBy;
      if (key && ownerId) {
        const created = await upsertBackfilledFile({
          userId: ownerId,
          organizationId: task.organization || null,
          taskId: task._id,
          sourceType: FileSourceType.TASK_ATTACHMENT,
          originalName: att.originalName || att.name || att.filename || "attachment",
          storageKey: key,
          mimeType: att.mimetype || att.type || "application/octet-stream",
          sizeBytes: att.size || 0,
          uploadedAt: att.uploadedAt || new Date(),
          deleted: Boolean(att.deleted),
          deletedAt: att.deletedAt || null,
          deletedBy: att.deletedBy || null,
          retentionDays,
          legacySourceRef: `task-att:${task._id}:${att._id}`,
        });
        if (created) backfilledCount++;
      }
    }

    for (const comment of task.comments || []) {
      for (const att of comment.attachments || []) {
        const key = r2Storage.getR2KeyFromPathOrUrl(att.url || att.filename);
        const ownerId = comment.author || task.createdBy;
        if (key && ownerId) {
          const created = await upsertBackfilledFile({
            userId: ownerId,
            organizationId: task.organization || null,
            taskId: task._id,
            sourceType: FileSourceType.TASK_COMMENT,
            originalName: att.name || att.filename || "comment-attachment",
            storageKey: key,
            mimeType: att.type || att.mimeType || "application/octet-stream",
            sizeBytes: att.size || 0,
            uploadedAt: comment.createdAt || new Date(),
            retentionDays,
            legacySourceRef: `comment-att:${task._id}:${comment._id}:${att.id || att.filename}`,
          });
          if (created) backfilledCount++;
        }
      }
    }
  }

  // 4. Backfill SupportTicket attachments
  const tickets = await SupportTicket.find({ "attachments.0": { $exists: true } })
    .select("_id userId organizationId attachments createdAt")
    .lean();
  for (const ticket of tickets) {
    for (const att of ticket.attachments || []) {
      const key = r2Storage.getR2KeyFromPathOrUrl(att.fileUrl);
      if (key && ticket.userId && mongoose.Types.ObjectId.isValid(ticket.userId)) {
        const created = await upsertBackfilledFile({
          userId: ticket.userId,
          organizationId: mongoose.Types.ObjectId.isValid(ticket.organizationId)
            ? ticket.organizationId
            : null,
          supportTicketId: ticket._id,
          sourceType: FileSourceType.SUPPORT_TICKET,
          originalName: att.fileName || "support-attachment",
          storageKey: key,
          mimeType: att.mimeType || "application/octet-stream",
          sizeBytes: att.fileSize || 0,
          uploadedAt: att.uploadedAt || ticket.createdAt,
          retentionDays,
          legacySourceRef: `support:${ticket._id}:${att.fileName}`,
        });
        if (created) backfilledCount++;
      }
    }
  }

  // 5. Backfill FileStore (authenticated form submissions)
  const formFiles = await FileStore.find({ uploaded_by: { $ne: null } }).lean();
  for (const ff of formFiles) {
    const key = ff.s3_key || r2Storage.getR2KeyFromPathOrUrl(ff.file_path);
    if (key) {
      const created = await upsertBackfilledFile({
        userId: ff.uploaded_by,
        formSubmissionId: ff.submission_id,
        sourceType: FileSourceType.FORM_SUBMISSION,
        originalName: ff.original_filename,
        storageKey: key,
        mimeType: ff.mime_type,
        sizeBytes: ff.file_size,
        uploadedAt: ff.uploaded_at,
        deleted: Boolean(ff.is_deleted),
        deletedAt: ff.deleted_at,
        deletedBy: ff.deleted_by,
        retentionDays,
        legacySourceRef: `filestore:${ff._id}`,
      });
      if (created) backfilledCount++;
    }
  }

  // 6. Reconcile all StorageAccounts from StoredFile totals
  const accounts = await StorageAccount.find({}).select("userId").lean();
  for (const acc of accounts) {
    await reconcileUserStorageAccount(acc.userId, null);
  }

  console.log(`✅ Migration & backfill complete. Backfilled ${backfilledCount} files across ${accounts.length} accounts.`);
  await mongoose.disconnect();
}

runMigration().catch((err) => {
  console.error("❌ Storage migration failed:", err);
  process.exit(1);
});
