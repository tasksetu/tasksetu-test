import crypto from "crypto";
import path from "path";
import fs from "fs";
import mongoose from "mongoose";
import * as r2Storage from "./r2Storage.js";
import {
  StoredFile,
  FileCategory,
  FileSourceType,
  FileStatus,
} from "../modals/storedFileModal.js";
import { StorageAccount } from "../modals/storageAccountModal.js";
import Task from "../modals/taskModal.js";
import {
  getStorageSettings,
  getOrCreateStorageAccount,
  reserveStorage,
  commitReservedStorage,
  releaseReservedStorage,
} from "./storageQuotaService.js";
import {
  sanitizeFilename,
  validateFileFormat,
  logSecurityEvent,
  evaluateMisuseThresholds,
  extractClientMeta,
} from "./storageSecurityService.js";
import { SecurityEventType, SecuritySeverity } from "../modals/storageSecurityEventModal.js";

/**
 * Classifies a file into one of the dashboard's 5 storage categories.
 */
export const classifyFileCategory = ({ mimeType = "", extension = "", sourceType = "" }) => {
  const mime = String(mimeType).toLowerCase();
  const ext = String(extension).toLowerCase();

  if (mime === "application/pdf" || ext === ".pdf") {
    return FileCategory.PDFS;
  }
  if (mime.startsWith("image/") || [".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg"].includes(ext)) {
    return FileCategory.IMAGES;
  }
  if (
    [
      ".doc",
      ".docx",
      ".xls",
      ".xlsx",
      ".ppt",
      ".pptx",
      ".txt",
      ".csv",
    ].includes(ext) ||
    mime.includes("word") ||
    mime.includes("excel") ||
    mime.includes("spreadsheet") ||
    mime.includes("powerpoint") ||
    mime.includes("presentation") ||
    mime.startsWith("text/")
  ) {
    return FileCategory.DOCUMENTS;
  }
  if (
    sourceType === FileSourceType.TASK_ATTACHMENT ||
    sourceType === FileSourceType.TASK_COMMENT
  ) {
    return FileCategory.TASK_ATTACHMENTS;
  }
  return FileCategory.OTHER;
};

/**
 * Builds the unique private R2 object key following organization/user isolation rules.
 */
export const buildStorageObjectKey = ({
  organizationId = null,
  userId,
  taskId = null,
  scope = "general",
  originalName = "file",
}) => {
  const uniqueFileId = new mongoose.Types.ObjectId().toString();
  const safeName = sanitizeFilename(originalName);
  const cleanName = safeName.replace(/\s+/g, "_");
  const baseUserPrefix = organizationId
    ? `organizations/${organizationId}/users/${userId}`
    : `users/${userId}`;

  if (taskId) {
    return `${baseUserPrefix}/tasks/${taskId}/${uniqueFileId}-${cleanName}`;
  }
  return `${baseUserPrefix}/${scope}/${uniqueFileId}-${cleanName}`;
};

/**
 * Validates, reserves storage, uploads buffer to R2 (or local fallback when R2 is disabled),
 * creates StoredFile, and commits accounting. Automatically rolls back on failure.
 */
export const uploadSingleManagedFile = async ({
  userId,
  organizationId = null,
  buffer,
  originalName,
  mimeType,
  sizeBytes = null,
  sourceType = FileSourceType.OTHER,
  taskId = null,
  commentId = null,
  supportTicketId = null,
  formSubmissionId = null,
  scope = "general",
  originalLocation = "",
  allowedMimes = null,
  categoryOverride = null,
  req = null,
  metadata = {},
}) => {
  const meta = req ? extractClientMeta(req) : {};
  const settings = await getStorageSettings();
  const actualSize = Number(sizeBytes !== null ? sizeBytes : buffer?.length || 0);

  if (!buffer || !Buffer.isBuffer(buffer) || actualSize <= 0) {
    const err = new Error("Uploaded file is empty or unreadable.");
    err.statusCode = 400;
    err.code = "EMPTY_FILE";
    throw err;
  }

  // 1. Validate format (MIME + extension + traversal/suspicious name)
  const formatCheck = validateFileFormat(
    { originalname: originalName, mimetype: mimeType },
    settings,
    allowedMimes
  );

  if (!formatCheck.valid) {
    await logSecurityEvent({
      userId,
      organizationId,
      eventType: formatCheck.eventType || SecurityEventType.UNSUPPORTED_FORMAT,
      severity:
        formatCheck.eventType === SecurityEventType.PATH_TRAVERSAL_ATTEMPT ||
        formatCheck.eventType === SecurityEventType.SUSPICIOUS_FILENAME
          ? SecuritySeverity.HIGH
          : SecuritySeverity.LOW,
      description: `${formatCheck.message} (file: ${originalName})`,
      ...meta,
      metadata: { originalName, mimeType, sizeBytes: actualSize },
    });
    await evaluateMisuseThresholds({
      userId,
      organizationId,
      eventType: formatCheck.eventType || SecurityEventType.UNSUPPORTED_FORMAT,
      ...meta,
      settings,
    });

    const err = new Error(formatCheck.message);
    err.statusCode = 400;
    err.code = formatCheck.code || "UNSUPPORTED_FORMAT";
    throw err;
  }

  const safeOriginalName = sanitizeFilename(originalName);
  const ext = formatCheck.ext || path.extname(safeOriginalName).toLowerCase() || "";

  // 2. Reserve storage atomically (also validates max individual file size & licence status)
  const reservation = await reserveStorage({
    userId,
    requestedBytes: actualSize,
    description: `Reserve ${actualSize} bytes for "${safeOriginalName}"`,
    ...meta,
  });

  if (!reservation.success) {
    const err = new Error(reservation.message);
    err.statusCode = reservation.statusCode || 403;
    err.code = reservation.code || "STORAGE_LIMIT_EXCEEDED";
    err.payload = reservation;
    throw err;
  }

  const storageKey = buildStorageObjectKey({
    organizationId: reservation.account.organizationId || organizationId,
    userId,
    taskId,
    scope,
    originalName: safeOriginalName,
  });
  const storedFilename = path.basename(storageKey);
  const category =
    categoryOverride || classifyFileCategory({ mimeType, extension: ext, sourceType });
  const checksumSha256 = crypto.createHash("sha256").update(buffer).digest("hex");

  let provider = "R2";
  let uploadedToR2 = false;
  let localFallbackPath = null;

  try {
    // 3. Upload binary to private R2 (or local fallback only when R2 is disabled in dev)
    if (r2Storage.isR2Enabled()) {
      await r2Storage.uploadToR2(buffer, storageKey, mimeType);
      uploadedToR2 = true;
      provider = "R2";
    } else {
      provider = "LOCAL";
      localFallbackPath = path.resolve(process.cwd(), "uploads", storageKey);
      fs.mkdirSync(path.dirname(localFallbackPath), { recursive: true });
      fs.writeFileSync(localFallbackPath, buffer);
    }

    // 4. Create StoredFile metadata record
    const storedFile = await StoredFile.create({
      userId,
      organizationId: reservation.account.organizationId || organizationId || null,
      taskId: taskId || null,
      commentId: commentId || null,
      supportTicketId: supportTicketId || null,
      formSubmissionId: formSubmissionId || null,
      sourceType,
      originalName: safeOriginalName,
      storedFilename,
      storageKey,
      mimeType,
      extension: ext,
      sizeBytes: actualSize,
      category,
      provider,
      status: FileStatus.ACTIVE,
      originalLocation: originalLocation || scope,
      checksumSha256,
      uploadedAt: new Date(),
      metadata,
    });

    // 5. Commit reservation -> usedBytes
    const updatedAccount = await commitReservedStorage({
      userId,
      fileId: storedFile._id,
      sizeBytes: actualSize,
      description: `Uploaded "${safeOriginalName}" (${sourceType})`,
      metadata: {
        storageKey,
        category,
        sourceType,
        taskId,
      },
    });

    return { storedFile, account: updatedAccount };
  } catch (err) {
    // Rollback R2 object / local file if DB commit failed after upload
    if (uploadedToR2) {
      await r2Storage.deleteFromR2(storageKey).catch(() => {});
    }
    if (localFallbackPath && fs.existsSync(localFallbackPath)) {
      try {
        fs.unlinkSync(localFallbackPath);
      } catch {}
    }

    await releaseReservedStorage({
      userId,
      sizeBytes: actualSize,
      reason: `Rollback failed upload "${safeOriginalName}": ${err.message}`,
    });

    throw err;
  }
};

/**
 * Batch upload helper for multer req.files arrays: validates total size against
 * remaining storage BEFORE uploading any file so partial batches don't slip past.
 */
export const uploadManagedBatch = async ({
  userId,
  organizationId = null,
  files = [],
  sourceType = FileSourceType.TASK_ATTACHMENT,
  taskId = null,
  commentId = null,
  supportTicketId = null,
  scope = "tasks",
  originalLocation = "",
  allowedMimes = null,
  categoryOverride = null,
  req = null,
}) => {
  if (!files || files.length === 0) return [];

  const settings = await getStorageSettings();
  const account = await getOrCreateStorageAccount(userId);
  const totalRequestedBytes = files.reduce((sum, f) => sum + Number(f.size || f.buffer?.length || 0), 0);
  const availableBytes = Math.max(
    0,
    (account.allocatedBytes || 0) - (account.usedBytes || 0) - (account.reservedBytes || 0)
  );

  // Pre-validate every file's format before committing any R2 object
  for (const f of files) {
    const formatCheck = validateFileFormat(f, settings, allowedMimes);
    if (!formatCheck.valid) {
      const meta = req ? extractClientMeta(req) : {};
      await logSecurityEvent({
        userId,
        organizationId,
        eventType: formatCheck.eventType || SecurityEventType.UNSUPPORTED_FORMAT,
        severity: SecuritySeverity.MEDIUM,
        description: `${formatCheck.message} (file: ${f.originalname})`,
        ...meta,
      });
      const err = new Error(formatCheck.message);
      err.statusCode = 400;
      err.code = formatCheck.code;
      throw err;
    }
  }

  if (totalRequestedBytes > availableBytes && account.licenceCode !== "EXPIRED") {
    const err = new Error("You have exceeded your available storage.");
    err.statusCode = 403;
    err.code = "STORAGE_LIMIT_EXCEEDED";
    err.payload = {
      success: false,
      code: "STORAGE_LIMIT_EXCEEDED",
      message: "You have exceeded your available storage.",
      storage: {
        allocated: account.allocatedBytes,
        used: account.usedBytes,
        available: availableBytes,
        requested: totalRequestedBytes,
      },
    };
    throw err;
  }

  const uploaded = [];
  try {
    for (const file of files) {
      const buf =
        file.buffer ||
        (file.path && fs.existsSync(file.path) ? fs.readFileSync(file.path) : null);

      const res = await uploadSingleManagedFile({
        userId,
        organizationId,
        buffer: buf,
        originalName: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: file.size || buf?.length || 0,
        sourceType,
        taskId,
        commentId,
        supportTicketId,
        scope,
        originalLocation,
        allowedMimes,
        categoryOverride,
        req,
      });

      // Clean up any temp multer disk file if present
      if (file.path && fs.existsSync(file.path)) {
        try {
          fs.unlinkSync(file.path);
        } catch {}
      }

      uploaded.push({ multerFile: file, ...res });
    }
    return uploaded;
  } catch (err) {
    // Clean up earlier files in the same batch if a subsequent file failed
    for (const item of uploaded) {
      try {
        if (item.storedFile.provider === "R2") {
          await r2Storage.deleteFromR2(item.storedFile.storageKey);
        }
        await StoredFile.deleteOne({ _id: item.storedFile._id });
        await StorageAccount.updateOne(
          { userId },
          { $inc: { usedBytes: -item.storedFile.sizeBytes, fileCount: -1 } }
        );
      } catch {}
    }
    throw err;
  }
};

/**
 * Verifies whether a user is authorized to access/download/delete a StoredFile.
 * Enforces user isolation, organization isolation, and task-level access where applicable.
 */
export const verifyStoredFileAccess = async (storedFile, user, action = "view") => {
  if (!storedFile || !user) return false;

  const userId = String(user.id || user._id || user.userId);
  const roles = Array.isArray(user.role) ? user.role : [user.role];
  const normalizedRoles = roles.map((r) => String(r || "").toLowerCase());

  if (normalizedRoles.includes("super_admin") || normalizedRoles.includes("super-admin")) {
    return true;
  }

  // Owner always has access
  if (String(storedFile.userId) === userId) {
    return true;
  }

  // Organization isolation: must share same organization if file belongs to an org
  const userOrgId = user.organizationId ? String(user.organizationId) : null;
  const fileOrgId = storedFile.organizationId ? String(storedFile.organizationId) : null;

  if (fileOrgId && userOrgId !== fileOrgId) {
    return false;
  }

  // Deleted files in Recycle Bin can only be accessed by owner (or super_admin above, or org_admin for view within org if allowed)
  if (storedFile.status === FileStatus.SOFT_DELETED) {
    if (action === "restore" || action === "permanent_delete") {
      return String(storedFile.userId) === userId;
    }
    if (
      action === "view" &&
      fileOrgId &&
      userOrgId === fileOrgId &&
      (normalizedRoles.includes("org_admin") || normalizedRoles.includes("admin"))
    ) {
      return true;
    }
    return false;
  }

  // Org admin within the same organization
  if (
    fileOrgId &&
    userOrgId === fileOrgId &&
    (normalizedRoles.includes("org_admin") || normalizedRoles.includes("admin"))
  ) {
    return true;
  }

  // Task-scoped attachments: allow task participants (assignee/creator/collaborators/contributors/approvers) for view/download
  if (storedFile.taskId && (action === "view" || action === "download")) {
    const task = await Task.findById(storedFile.taskId)
      .select("createdBy assignedTo collaborators contributors approvers organization")
      .lean();
    if (!task) return false;
    if (task.organization && userOrgId !== String(task.organization)) return false;

    const matchId = (val) => val && String(val._id || val) === userId;
    if (
      matchId(task.createdBy) ||
      matchId(task.assignedTo) ||
      (task.collaborators || []).some(matchId) ||
      (task.contributors || []).some(matchId) ||
      (task.approvers || []).some(matchId)
    ) {
      return true;
    }
  }

  return false;
};

/**
 * Generates a short-lived signed download/preview URL or local stream descriptor after ownership check.
 */
export const getAuthorizedFileAccessUrl = async (storedFile, { disposition = "inline", expiresIn = 900 } = {}) => {
  if (storedFile.provider === "R2" && r2Storage.isR2Enabled()) {
    const signedUrl = await r2Storage.getSignedUrlForGetObject(storedFile.storageKey, {
      responseContentType: storedFile.mimeType || "application/octet-stream",
      responseContentDisposition: `${disposition}; filename="${encodeURIComponent(storedFile.originalName)}"`,
      expiresIn,
    });
    if (!signedUrl) {
      throw new Error("Failed to generate secure R2 signed URL");
    }
    return { mode: "SIGNED_URL", url: signedUrl, expiresIn };
  }

  const localPath = path.resolve(process.cwd(), "uploads", storedFile.storageKey);
  return { mode: "LOCAL_STREAM", filePath: localPath };
};

/**
 * Persists an array (or single) of multer memory/disk files through the full
 * storage validation, atomic reservation, R2 upload, and accounting pipeline.
 * Mutates each multer file's `filename`, `path`, `url`, and `storedFileId` for seamless
 * compatibility with existing controllers.
 */
export const persistMulterFilesForUser = async ({
  req = null,
  files = [],
  userId,
  organizationId = null,
  taskId = null,
  commentId = null,
  supportTicketId = null,
  sourceType = FileSourceType.TASK_ATTACHMENT,
  scope = "tasks",
  originalLocation = "",
  allowedMimes = null,
  categoryOverride = null,
}) => {
  const list = Array.isArray(files) ? files.filter(Boolean) : files ? [files] : [];
  if (list.length === 0) return [];

  const uploaded = await uploadManagedBatch({
    userId,
    organizationId,
    files: list,
    sourceType,
    taskId,
    commentId,
    supportTicketId,
    scope,
    originalLocation,
    allowedMimes,
    categoryOverride,
    req,
  });

  for (const item of uploaded) {
    const f = item.multerFile;
    const sf = item.storedFile;
    f.filename = sf.storedFilename;
    f.path = sf.storageKey;
    f.url = `/api/storage/files/${sf._id}/download`;
    f.storedFileId = sf._id;
    f.size = sf.sizeBytes;
  }

  return uploaded;
};

/**
 * Formats and sends a structured storage upload error response.
 */
export const handleStorageUploadError = (res, err) => {
  if (!err) return false;
  const knownCodes = new Set([
    "STORAGE_LIMIT_EXCEEDED",
    "FILE_TOO_LARGE",
    "UNSUPPORTED_FORMAT",
    "SUSPICIOUS_FILE",
    "UPLOAD_RESTRICTED",
    "LICENCE_EXPIRED",
    "EMPTY_FILE",
    "INVALID_FILE_SIZE",
  ]);
  if (err.code && knownCodes.has(err.code)) {
    const statusCode = err.statusCode || 400;
    if (err.payload) {
      return res.status(statusCode).json(err.payload);
    }
    return res.status(statusCode).json({
      success: false,
      code: err.code,
      message: err.message,
      maxFileSizeBytes: err.maxFileSizeBytes,
      requestedBytes: err.requestedBytes,
    });
  }
  return false;
};

/**
 * Links an uploaded StoredFile to a newly created Task / SupportTicket / FormSubmission
 * when the entity ID wasn't known at upload time (e.g., task creation).
 */
export const linkStoredFilesToEntity = async (storedFileIds = [], updates = {}) => {
  if (!storedFileIds || storedFileIds.length === 0) return;
  await StoredFile.updateMany(
    { _id: { $in: storedFileIds } },
    { $set: updates }
  ).catch(() => {});
};
