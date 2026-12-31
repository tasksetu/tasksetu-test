import mongoose from "mongoose";
import fs from "fs";
import { StorageAccount } from "../modals/storageAccountModal.js";
import { StoredFile, FileCategory, FileStatus, FileSourceType } from "../modals/storedFileModal.js";
import { StorageTransaction } from "../modals/storageTransactionModal.js";
import { SecurityEventType, SecuritySeverity } from "../modals/storageSecurityEventModal.js";
import { User } from "../modals/userModal.js";
import {
  getOrCreateStorageAccount,
  syncUserStorageQuota,
  getStorageSettings,
  getPlanConfig,
} from "../services/storageQuotaService.js";
import {
  persistMulterFilesForUser,
  handleStorageUploadError,
  verifyStoredFileAccess,
  getAuthorizedFileAccessUrl,
} from "../services/storageUploadPipeline.js";
import {
  softDeleteStoredFile,
  restoreStoredFile,
  permanentlyDeleteStoredFile,
  emptyUserRecycleBin,
} from "../services/storageRecycleBinService.js";
import {
  logSecurityEvent,
  extractClientMeta,
} from "../services/storageSecurityService.js";

const getVisualStatus = (usedBytes, allocatedBytes, isExpired = false) => {
  if (isExpired) return "EXPIRED";
  if (!allocatedBytes || allocatedBytes <= 0) return usedBytes > 0 ? "FULL" : "NORMAL";
  const pct = (usedBytes / allocatedBytes) * 100;
  if (pct >= 100) return "FULL";
  if (pct >= 90) return "CRITICAL";
  if (pct >= 70) return "WARNING";
  return "NORMAL";
};

const getWarningBanner = (usedBytes, allocatedBytes, licenceCode) => {
  if (licenceCode === "EXPIRED") {
    return {
      level: "error",
      code: "LICENCE_EXPIRED",
      message: "Your licence has expired. Renew or upgrade your licence to upload additional files.",
    };
  }
  if (usedBytes > allocatedBytes && allocatedBytes > 0) {
    return {
      level: "error",
      code: "DOWNGRADE_OVER_QUOTA",
      message:
        "Your storage usage exceeds your current licence allocation. Existing files remain safe, but new uploads are blocked until you delete files or upgrade your licence.",
    };
  }
  if (!allocatedBytes || allocatedBytes <= 0) return null;
  const pct = (usedBytes / allocatedBytes) * 100;
  if (pct >= 100) {
    return {
      level: "error",
      code: "STORAGE_FULL",
      message:
        "Your storage is full. You cannot upload additional files until you free up storage space.",
    };
  }
  if (pct >= 90) {
    return {
      level: "critical",
      code: "STORAGE_ALMOST_FULL",
      message:
        "Your storage is almost full. Delete unnecessary files or upgrade your licence.",
    };
  }
  if (pct >= 70) {
    return {
      level: "warning",
      code: "STORAGE_INCREASING",
      message:
        "Your storage usage is increasing. Consider reviewing your uploaded files.",
    };
  }
  return null;
};

/**
 * GET /api/storage/overview
 */
export const getStorageOverview = async (req, res) => {
  try {
    const userId = req.user.id || req.user._id;
    const { account, planConfig } = await syncUserStorageQuota(userId);
    const settings = await getStorageSettings();

    const userObjId = new mongoose.Types.ObjectId(userId);

    // Aggregate category breakdown for active + soft-deleted files (total committed)
    const [categoryAgg, activeCount, recycleCount, recentFiles] = await Promise.all([
      StoredFile.aggregate([
        {
          $match: {
            userId: userObjId,
            status: { $in: [FileStatus.ACTIVE, FileStatus.SOFT_DELETED] },
          },
        },
        {
          $group: {
            _id: "$category",
            fileCount: { $sum: 1 },
            totalBytes: { $sum: "$sizeBytes" },
          },
        },
      ]),
      StoredFile.countDocuments({ userId: userObjId, status: FileStatus.ACTIVE }),
      StoredFile.countDocuments({ userId: userObjId, status: FileStatus.SOFT_DELETED }),
      StoredFile.find({ userId: userObjId, status: FileStatus.ACTIVE })
        .sort({ uploadedAt: -1 })
        .limit(8)
        .populate("taskId", "title")
        .lean(),
    ]);

    const categoryMap = new Map(categoryAgg.map((c) => [c._id, c]));
    const allCategories = [
      { key: FileCategory.IMAGES, label: "Images" },
      { key: FileCategory.DOCUMENTS, label: "Documents" },
      { key: FileCategory.PDFS, label: "PDFs" },
      { key: FileCategory.TASK_ATTACHMENTS, label: "Task Attachments" },
      { key: FileCategory.OTHER, label: "Other Files" },
    ];

    const totalForPct = Math.max(1, account.usedBytes || 0);
    const categories = allCategories.map((cat) => {
      const stats = categoryMap.get(cat.key) || { fileCount: 0, totalBytes: 0 };
      return {
        category: cat.key,
        label: cat.label,
        fileCount: stats.fileCount,
        bytes: stats.totalBytes,
        percentage:
          account.usedBytes > 0
            ? Math.round((stats.totalBytes / totalForPct) * 1000) / 10
            : 0,
      };
    });

    const allocatedBytes = account.allocatedBytes || 0;
    const usedBytes = account.usedBytes || 0;
    const reservedBytes = account.reservedBytes || 0;
    const availableBytes = Math.max(0, allocatedBytes - usedBytes - reservedBytes);
    const usagePercentage =
      allocatedBytes > 0
        ? Math.min(100, Math.round((usedBytes / allocatedBytes) * 1000) / 10)
        : usedBytes > 0
          ? 100
          : 0;

    return res.json({
      success: true,
      data: {
        account: {
          allocatedBytes,
          usedBytes,
          reservedBytes,
          availableBytes,
          recycleBinBytes: account.recycleBinBytes || 0,
          activeFileCount: activeCount,
          recycleBinCount: recycleCount,
          totalFileCount: activeCount + recycleCount,
          usagePercentage,
          visualState: getVisualStatus(usedBytes, allocatedBytes, account.licenceCode === "EXPIRED"),
          licenceCode: account.licenceCode,
          licenceName: planConfig?.licenceName || account.licenceCode,
          isOverQuota: usedBytes > allocatedBytes,
          isCustomOverride: Boolean(account.customQuotaOverride?.isOverridden),
          uploadRestricted: Boolean(account.uploadRestriction?.isRestricted),
          uploadRestrictionReason: account.uploadRestriction?.reason || null,
          maxFileSizeBytes: planConfig?.maxFileSizeBytes || settings.defaultMaxFileSizeBytes,
          recycleBinRetentionDays: settings.recycleBinRetentionDays || 30,
          allowedExtensions: settings.allowedExtensions || [],
        },
        warning: getWarningBanner(usedBytes, allocatedBytes, account.licenceCode),
        upgradeEligible: account.licenceCode !== "OPTIMIZE",
        categories,
        recentUploads: recentFiles.map((f) => ({
          _id: f._id,
          originalName: f.originalName,
          mimeType: f.mimeType,
          extension: f.extension,
          sizeBytes: f.sizeBytes,
          category: f.category,
          sourceType: f.sourceType,
          uploadedAt: f.uploadedAt,
          taskId: f.taskId?._id || f.taskId || null,
          taskTitle: f.taskId?.title || null,
        })),
      },
    });
  } catch (error) {
    console.error("[StorageController] getStorageOverview error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load storage overview",
      error: error.message,
    });
  }
};

/**
 * POST /api/storage/upload
 * Direct file upload from My Storage / My Files dashboard
 */
export const uploadFilesDirectly = async (req, res) => {
  try {
    const userId = req.user.id || req.user._id;
    const files = req.files || (req.file ? [req.file] : []);
    if (files.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please select at least one file to upload.",
      });
    }

    const taskId = req.body?.taskId && mongoose.Types.ObjectId.isValid(req.body.taskId)
      ? req.body.taskId
      : null;

    const uploaded = await persistMulterFilesForUser({
      req,
      files,
      userId,
      organizationId: req.user.organizationId || null,
      taskId,
      sourceType: taskId ? FileSourceType.TASK_ATTACHMENT : FileSourceType.OTHER,
      scope: taskId ? "tasks" : "my-files",
      originalLocation: taskId ? `task:${taskId}` : "my-storage",
    });

    return res.status(201).json({
      success: true,
      message: `${uploaded.length} file(s) uploaded successfully.`,
      data: uploaded.map((u) => u.storedFile),
    });
  } catch (error) {
    if (handleStorageUploadError(res, error)) return;
    console.error("[StorageController] uploadFilesDirectly error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to upload file(s)",
    });
  }
};

/**
 * GET /api/storage/files
 */
export const listUserFiles = async (req, res) => {
  try {
    const userId = req.user.id || req.user._id;
    const {
      page = 1,
      limit = 20,
      search = "",
      category = "",
      sourceType = "",
      dateFrom = "",
      dateTo = "",
      sortBy = "uploadedAt",
      sortOrder = "desc",
    } = req.query;

    const query = {
      userId,
      status: FileStatus.ACTIVE,
    };

    if (search && String(search).trim()) {
      const escaped = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      query.originalName = { $regex: escaped, $options: "i" };
    }
    if (category && category !== "ALL") {
      query.category = category;
    }
    if (sourceType && sourceType !== "ALL") {
      query.sourceType = sourceType;
    }
    if (dateFrom || dateTo) {
      query.uploadedAt = {};
      if (dateFrom) query.uploadedAt.$gte = new Date(dateFrom);
      if (dateTo) {
        const end = new Date(dateTo);
        end.setHours(23, 59, 59, 999);
        query.uploadedAt.$lte = end;
      }
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const allowedSort = new Set(["uploadedAt", "sizeBytes", "originalName"]);
    const sortField = allowedSort.has(sortBy) ? sortBy : "uploadedAt";
    const sortDir = sortOrder === "asc" ? 1 : -1;

    const [files, total] = await Promise.all([
      StoredFile.find(query)
        .sort({ [sortField]: sortDir })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .populate("taskId", "title")
        .lean(),
      StoredFile.countDocuments(query),
    ]);

    return res.json({
      success: true,
      data: {
        files: files.map((f) => ({
          ...f,
          taskTitle: f.taskId?.title || null,
          taskId: f.taskId?._id || f.taskId || null,
        })),
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          totalPages: Math.ceil(total / limitNum) || 1,
        },
      },
    });
  } catch (error) {
    console.error("[StorageController] listUserFiles error:", error);
    return res.status(500).json({ success: false, message: "Failed to load files" });
  }
};

/**
 * GET /api/storage/files/:id
 */
export const getStoredFileById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID" });
    }

    const file = await StoredFile.findById(id).populate("taskId", "title").lean();
    if (!file || file.status === FileStatus.PERMANENTLY_DELETED) {
      return res.status(404).json({ success: false, message: "File not found" });
    }

    const allowed = await verifyStoredFileAccess(file, req.user, "view");
    if (!allowed) {
      const meta = extractClientMeta(req);
      await logSecurityEvent({
        userId: req.user.id,
        organizationId: req.user.organizationId || null,
        eventType: SecurityEventType.UNAUTHORIZED_ACCESS,
        severity: SecuritySeverity.HIGH,
        description: `Unauthorized file metadata access attempt on file ${id}`,
        ...meta,
        metadata: { targetFileId: id, fileOwnerId: file.userId },
      });
      return res.status(403).json({ success: false, message: "Access denied" });
    }

    let previewUrl = null;
    try {
      const access = await getAuthorizedFileAccessUrl(file, { disposition: "inline", expiresIn: 900 });
      if (access.mode === "SIGNED_URL") previewUrl = access.url;
    } catch {}

    return res.json({
      success: true,
      data: {
        ...file,
        taskTitle: file.taskId?.title || null,
        previewUrl,
      },
    });
  } catch (error) {
    console.error("[StorageController] getStoredFileById error:", error);
    return res.status(500).json({ success: false, message: "Failed to fetch file details" });
  }
};

/**
 * GET /api/storage/files/:id/download
 */
export const downloadStoredFile = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID" });
    }

    const file = await StoredFile.findById(id);
    if (!file || file.status === FileStatus.PERMANENTLY_DELETED) {
      return res.status(404).json({ success: false, message: "File not found" });
    }

    const allowed = await verifyStoredFileAccess(file, req.user, "download");
    if (!allowed) {
      const meta = extractClientMeta(req);
      await logSecurityEvent({
        userId: req.user.id,
        organizationId: req.user.organizationId || null,
        eventType: SecurityEventType.UNAUTHORIZED_ACCESS,
        severity: SecuritySeverity.HIGH,
        description: `Unauthorized download attempt on file ${id}`,
        ...meta,
        metadata: { targetFileId: id, fileOwnerId: file.userId },
      });
      return res.status(403).json({ success: false, message: "Access denied" });
    }

    const disposition = req.query.inline === "1" || req.query.inline === "true" ? "inline" : "attachment";
    const access = await getAuthorizedFileAccessUrl(file, {
      disposition,
      expiresIn: 900,
    });

    if (req.query.format === "json") {
      if (access.mode === "SIGNED_URL") {
        return res.json({
          success: true,
          data: {
            url: access.url,
            expiresIn: access.expiresIn,
            filename: file.originalName,
            mimeType: file.mimeType,
          },
        });
      }
      return res.json({
        success: true,
        data: {
          url: `/api/storage/files/${file._id}/download?inline=${disposition === "inline" ? "1" : "0"}`,
          mode: "LOCAL_STREAM",
          filename: file.originalName,
          mimeType: file.mimeType,
        },
      });
    }

    if (access.mode === "SIGNED_URL") {
      return res.redirect(access.url);
    }

    if (!fs.existsSync(access.filePath)) {
      return res.status(404).json({ success: false, message: "File not found on storage" });
    }

    res.setHeader(
      "Content-Disposition",
      `${disposition}; filename="${encodeURIComponent(file.originalName)}"`
    );
    res.setHeader("Content-Type", file.mimeType || "application/octet-stream");
    res.setHeader("Content-Length", file.sizeBytes);
    fs.createReadStream(access.filePath).pipe(res);
  } catch (error) {
    console.error("[StorageController] downloadStoredFile error:", error);
    return res.status(500).json({ success: false, message: "Failed to download file" });
  }
};

/**
 * DELETE /api/storage/files/:id (Soft Delete -> Recycle Bin)
 */
export const deleteStoredFile = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id || req.user._id;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID" });
    }

    const file = await StoredFile.findById(id);
    if (!file || file.status === FileStatus.PERMANENTLY_DELETED) {
      return res.status(404).json({ success: false, message: "File not found" });
    }

    const allowed = await verifyStoredFileAccess(file, req.user, "delete");
    if (!allowed) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }

    const deleted = await softDeleteStoredFile({
      storedFile: file,
      actorUserId: userId,
      reason: "Deleted from My Files",
    });

    return res.json({
      success: true,
      message: "File moved to Recycle Bin.",
      data: deleted,
    });
  } catch (error) {
    console.error("[StorageController] deleteStoredFile error:", error);
    return res.status(500).json({ success: false, message: error.message || "Failed to delete file" });
  }
};

/**
 * GET /api/storage/recycle-bin
 */
export const getRecycleBin = async (req, res) => {
  try {
    const userId = req.user.id || req.user._id;
    const { page = 1, limit = 20, search = "", category = "", dateFrom = "", dateTo = "" } = req.query;

    const query = {
      userId,
      status: FileStatus.SOFT_DELETED,
    };

    if (search && String(search).trim()) {
      const escaped = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      query.originalName = { $regex: escaped, $options: "i" };
    }
    if (category && category !== "ALL") query.category = category;
    if (dateFrom || dateTo) {
      query.deletedAt = {};
      if (dateFrom) query.deletedAt.$gte = new Date(dateFrom);
      if (dateTo) {
        const end = new Date(dateTo);
        end.setHours(23, 59, 59, 999);
        query.deletedAt.$lte = end;
      }
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const now = Date.now();

    const [files, total, account] = await Promise.all([
      StoredFile.find(query)
        .sort({ deletedAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      StoredFile.countDocuments(query),
      getOrCreateStorageAccount(userId),
    ]);

    return res.json({
      success: true,
      data: {
        recycleBinBytes: account.recycleBinBytes || 0,
        totalCount: total,
        files: files.map((f) => {
          const msLeft = f.expiresAt ? new Date(f.expiresAt).getTime() - now : 0;
          const daysRemaining = Math.max(0, Math.ceil(msLeft / (24 * 60 * 60 * 1000)));
          return {
            ...f,
            daysRemaining,
          };
        }),
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          totalPages: Math.ceil(total / limitNum) || 1,
        },
      },
    });
  } catch (error) {
    console.error("[StorageController] getRecycleBin error:", error);
    return res.status(500).json({ success: false, message: "Failed to load Recycle Bin" });
  }
};

/**
 * POST /api/storage/recycle-bin/:id/restore
 */
export const restoreFromRecycleBin = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id || req.user._id;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID" });
    }

    const file = await StoredFile.findById(id);
    if (!file || file.status !== FileStatus.SOFT_DELETED) {
      return res.status(404).json({ success: false, message: "File not found in Recycle Bin" });
    }

    if (String(file.userId) !== String(userId)) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }

    const restored = await restoreStoredFile({ storedFile: file, actorUserId: userId });
    return res.json({
      success: true,
      message: "File restored successfully.",
      data: restored,
    });
  } catch (error) {
    console.error("[StorageController] restoreFromRecycleBin error:", error);
    return res.status(500).json({ success: false, message: error.message || "Failed to restore file" });
  }
};

/**
 * DELETE /api/storage/recycle-bin/:id/permanent
 */
export const permanentlyDeleteFromRecycleBin = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id || req.user._id;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID" });
    }

    const file = await StoredFile.findById(id);
    if (!file || file.status !== FileStatus.SOFT_DELETED) {
      return res.status(404).json({ success: false, message: "File not found in Recycle Bin" });
    }

    if (String(file.userId) !== String(userId)) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }

    const result = await permanentlyDeleteStoredFile({
      storedFile: file,
      actorUserId: userId,
      reason: "Permanently deleted from Recycle Bin",
    });

    return res.json({
      success: true,
      message: "File permanently deleted and storage reclaimed.",
      data: result.file,
    });
  } catch (error) {
    console.error("[StorageController] permanentlyDeleteFromRecycleBin error:", error);
    return res.status(500).json({ success: false, message: error.message || "Failed to permanently delete file" });
  }
};

/**
 * DELETE /api/storage/recycle-bin/empty
 */
export const emptyRecycleBin = async (req, res) => {
  try {
    const userId = req.user.id || req.user._id;
    const result = await emptyUserRecycleBin({ userId });

    return res.json({
      success: result.failedCount === 0,
      message:
        result.failedCount === 0
          ? `Recycle Bin emptied (${result.deletedCount} file(s) permanently deleted).`
          : `Deleted ${result.deletedCount} file(s), ${result.failedCount} failed and retained.`,
      data: result,
    });
  } catch (error) {
    console.error("[StorageController] emptyRecycleBin error:", error);
    return res.status(500).json({ success: false, message: "Failed to empty Recycle Bin" });
  }
};

/**
 * GET /api/storage/analytics
 */
export const getUserStorageAnalytics = async (req, res) => {
  try {
    const userId = new mongoose.Types.ObjectId(req.user.id || req.user._id);
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const twelveMonthsAgo = new Date();
    twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 11);
    twelveMonthsAgo.setDate(1);
    twelveMonthsAgo.setHours(0, 0, 0, 0);

    const [dailyUploads, monthlyUploads, categoryBreakdown, largestFiles, recentActivity, deletedStats] =
      await Promise.all([
        StoredFile.aggregate([
          {
            $match: {
              userId,
              uploadedAt: { $gte: thirtyDaysAgo },
              status: { $ne: FileStatus.FAILED },
            },
          },
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m-%d", date: "$uploadedAt" } },
              bytes: { $sum: "$sizeBytes" },
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ]),
        StoredFile.aggregate([
          {
            $match: {
              userId,
              uploadedAt: { $gte: twelveMonthsAgo },
              status: { $ne: FileStatus.FAILED },
            },
          },
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m", date: "$uploadedAt" } },
              bytes: { $sum: "$sizeBytes" },
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ]),
        StoredFile.aggregate([
          {
            $match: {
              userId,
              status: { $in: [FileStatus.ACTIVE, FileStatus.SOFT_DELETED] },
            },
          },
          {
            $group: {
              _id: "$category",
              count: { $sum: 1 },
              bytes: { $sum: "$sizeBytes" },
            },
          },
        ]),
        StoredFile.find({
          userId,
          status: { $in: [FileStatus.ACTIVE, FileStatus.SOFT_DELETED] },
        })
          .sort({ sizeBytes: -1 })
          .limit(10)
          .select("originalName sizeBytes category mimeType status uploadedAt")
          .lean(),
        StorageTransaction.find({ userId })
          .sort({ createdAt: -1 })
          .limit(20)
          .lean(),
        StoredFile.aggregate([
          {
            $match: {
              userId,
              status: { $in: [FileStatus.SOFT_DELETED, FileStatus.PERMANENTLY_DELETED] },
            },
          },
          {
            $group: {
              _id: "$status",
              count: { $sum: 1 },
              bytes: { $sum: "$sizeBytes" },
            },
          },
        ]),
      ]);

    // Cumulative growth over monthly series
    let cumulative = 0;
    const storageGrowth = monthlyUploads.map((m) => {
      cumulative += m.bytes;
      return {
        month: m._id,
        uploadedBytes: m.bytes,
        cumulativeBytes: cumulative,
        fileCount: m.count,
      };
    });

    return res.json({
      success: true,
      data: {
        dailyVolume: dailyUploads.map((d) => ({ date: d._id, bytes: d.bytes, count: d.count })),
        monthlyVolume: monthlyUploads.map((m) => ({ month: m._id, bytes: m.bytes, count: m.count })),
        storageGrowth,
        categoryBreakdown: categoryBreakdown.map((c) => ({
          category: c._id,
          count: c.count,
          bytes: c.bytes,
        })),
        largestFiles,
        recentActivity,
        deletedSummary: {
          recycleBinBytes:
            deletedStats.find((d) => d._id === FileStatus.SOFT_DELETED)?.bytes || 0,
          recycleBinCount:
            deletedStats.find((d) => d._id === FileStatus.SOFT_DELETED)?.count || 0,
          permanentlyDeletedBytes:
            deletedStats.find((d) => d._id === FileStatus.PERMANENTLY_DELETED)?.bytes || 0,
          permanentlyDeletedCount:
            deletedStats.find((d) => d._id === FileStatus.PERMANENTLY_DELETED)?.count || 0,
        },
      },
    });
  } catch (error) {
    console.error("[StorageController] getUserStorageAnalytics error:", error);
    return res.status(500).json({ success: false, message: "Failed to load storage analytics" });
  }
};

/**
 * Helper to resolve member scope for Org Admin vs Manager (managers only see subordinates + self)
 */
const resolveOrgMemberScope = async (reqUser) => {
  const orgId = reqUser.organizationId;
  if (!orgId) return { error: "User is not part of an organization", status: 400 };

  const roles = (Array.isArray(reqUser.role) ? reqUser.role : [reqUser.role]).map((r) =>
    String(r || "").toLowerCase()
  );
  const isOrgAdmin =
    roles.includes("org_admin") || roles.includes("admin") || roles.includes("super_admin");

  let userFilter = { organization_id: orgId, status: { $ne: "suspended" } };
  if (!isOrgAdmin && roles.includes("manager")) {
    const mgr = await User.findById(reqUser.id).select("subordinates").lean();
    const allowedIds = [reqUser.id, ...(mgr?.subordinates || [])];
    userFilter = {
      organization_id: orgId,
      $or: [{ _id: { $in: allowedIds } }, { managerId: reqUser.id }],
    };
  }

  return { orgId, isOrgAdmin, userFilter };
};

/**
 * GET /api/storage/organization/overview
 */
export const getOrganizationStorageOverview = async (req, res) => {
  try {
    const scope = await resolveOrgMemberScope(req.user);
    if (scope.error) {
      return res.status(scope.status).json({ success: false, message: scope.error });
    }

    const members = await User.find(scope.userFilter)
      .select("_id firstName lastName email role department license_code")
      .lean();

    const memberIds = members.map((m) => m._id);

    // Ensure every member has an initialized StorageAccount
    await Promise.all(memberIds.map((id) => getOrCreateStorageAccount(id).catch(() => null)));

    const [accounts, categoryAgg] = await Promise.all([
      StorageAccount.find({ userId: { $in: memberIds } }).lean(),
      StoredFile.aggregate([
        {
          $match: {
            userId: { $in: memberIds },
            status: { $in: [FileStatus.ACTIVE, FileStatus.SOFT_DELETED] },
          },
        },
        {
          $group: {
            _id: "$category",
            count: { $sum: 1 },
            bytes: { $sum: "$sizeBytes" },
          },
        },
      ]),
    ]);

    const accountMap = new Map(accounts.map((a) => [String(a.userId), a]));

    let totalAllocatedBytes = 0;
    let totalUsedBytes = 0;
    let totalAvailableBytes = 0;
    let totalRecycleBinBytes = 0;
    let approachingQuotaCount = 0;
    let fullQuotaCount = 0;

    const memberSummaries = members.map((m) => {
      const acc = accountMap.get(String(m._id));
      const allocated = acc?.allocatedBytes || 0;
      const used = acc?.usedBytes || 0;
      const reserved = acc?.reservedBytes || 0;
      const available = Math.max(0, allocated - used - reserved);
      const pct = allocated > 0 ? Math.round((used / allocated) * 1000) / 10 : used > 0 ? 100 : 0;

      totalAllocatedBytes += allocated;
      totalUsedBytes += used;
      totalAvailableBytes += available;
      totalRecycleBinBytes += acc?.recycleBinBytes || 0;

      if (pct >= 100 || used >= allocated) fullQuotaCount++;
      else if (pct >= 70) approachingQuotaCount++;

      return {
        userId: m._id,
        name: `${m.firstName || ""} ${m.lastName || ""}`.trim() || m.email,
        email: m.email,
        department: m.department || "Unassigned",
        licenceCode: acc?.licenceCode || m.license_code || "EXPLORE",
        allocatedBytes: allocated,
        usedBytes: used,
        availableBytes: available,
        recycleBinBytes: acc?.recycleBinBytes || 0,
        usagePercentage: pct,
        status: getVisualStatus(used, allocated, acc?.licenceCode === "EXPIRED"),
      };
    });

    return res.json({
      success: true,
      data: {
        summary: {
          totalMembers: members.length,
          totalAllocatedBytes,
          totalConsumedBytes: totalUsedBytes,
          totalAvailableBytes,
          totalRecycleBinBytes,
          approachingQuotaCount,
          fullQuotaCount,
        },
        categories: categoryAgg.map((c) => ({
          category: c._id,
          count: c.count,
          bytes: c.bytes,
        })),
        topConsumers: [...memberSummaries]
          .sort((a, b) => b.usedBytes - a.usedBytes)
          .slice(0, 10),
      },
    });
  } catch (error) {
    console.error("[StorageController] getOrganizationStorageOverview error:", error);
    return res.status(500).json({ success: false, message: "Failed to load organization storage overview" });
  }
};

/**
 * GET /api/storage/organization/members
 */
export const getOrganizationMembersStorage = async (req, res) => {
  try {
    const scope = await resolveOrgMemberScope(req.user);
    if (scope.error) {
      return res.status(scope.status).json({ success: false, message: scope.error });
    }

    const { search = "", licence = "", status = "", department = "", page = 1, limit = 20 } = req.query;

    const members = await User.find(scope.userFilter)
      .select("_id firstName lastName email role department designation license_code")
      .lean();

    const memberIds = members.map((m) => m._id);
    await Promise.all(memberIds.map((id) => getOrCreateStorageAccount(id).catch(() => null)));

    const accounts = await StorageAccount.find({ userId: { $in: memberIds } }).lean();
    const accountMap = new Map(accounts.map((a) => [String(a.userId), a]));

    let rows = members.map((m) => {
      const acc = accountMap.get(String(m._id));
      const allocated = acc?.allocatedBytes || 0;
      const used = acc?.usedBytes || 0;
      const available = Math.max(0, allocated - used - (acc?.reservedBytes || 0));
      const pct = allocated > 0 ? Math.round((used / allocated) * 1000) / 10 : used > 0 ? 100 : 0;
      const visualStatus = getVisualStatus(used, allocated, acc?.licenceCode === "EXPIRED");

      return {
        userId: m._id,
        name: `${m.firstName || ""} ${m.lastName || ""}`.trim() || m.email,
        email: m.email,
        role: m.role,
        department: m.department || "",
        designation: m.designation || "",
        licenceCode: acc?.licenceCode || "EXPLORE",
        allocatedBytes: allocated,
        usedBytes: used,
        availableBytes: available,
        recycleBinBytes: acc?.recycleBinBytes || 0,
        fileCount: acc?.fileCount || 0,
        lastUploadAt: acc?.lastUploadAt || null,
        usagePercentage: pct,
        status: visualStatus,
      };
    });

    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      rows = rows.filter(
        (r) => r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q)
      );
    }
    if (licence && licence !== "ALL") {
      rows = rows.filter((r) => r.licenceCode === licence.toUpperCase());
    }
    if (status && status !== "ALL") {
      rows = rows.filter((r) => r.status === status.toUpperCase());
    }
    if (department && department !== "ALL") {
      rows = rows.filter((r) => (r.department || "").toLowerCase() === department.toLowerCase());
    }

    rows.sort((a, b) => b.usedBytes - a.usedBytes);

    const departments = Array.from(new Set(members.map((m) => m.department).filter(Boolean)));
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const paged = rows.slice((pageNum - 1) * limitNum, pageNum * limitNum);

    return res.json({
      success: true,
      data: {
        members: paged,
        departments,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total: rows.length,
          totalPages: Math.ceil(rows.length / limitNum) || 1,
        },
      },
    });
  } catch (error) {
    console.error("[StorageController] getOrganizationMembersStorage error:", error);
    return res.status(500).json({ success: false, message: "Failed to load organization member storage" });
  }
};

/**
 * GET /api/storage/organization/members/:userId
 */
export const getOrganizationMemberStorageDetail = async (req, res) => {
  try {
    const { userId: targetUserId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
      return res.status(400).json({ success: false, message: "Invalid user ID" });
    }

    const scope = await resolveOrgMemberScope(req.user);
    if (scope.error) {
      return res.status(scope.status).json({ success: false, message: scope.error });
    }

    const targetUser = await User.findById(targetUserId)
      .select("firstName lastName email role department designation organization_id")
      .lean();

    if (!targetUser || String(targetUser.organization_id || "") !== String(scope.orgId)) {
      const meta = extractClientMeta(req);
      await logSecurityEvent({
        userId: req.user.id,
        organizationId: scope.orgId,
        eventType: SecurityEventType.UNAUTHORIZED_ACCESS,
        severity: SecuritySeverity.HIGH,
        description: `Cross-organization member storage access blocked for target ${targetUserId}`,
        ...meta,
        metadata: { targetUserId },
      });
      return res.status(403).json({ success: false, message: "Access denied to this member" });
    }

    if (!scope.isOrgAdmin) {
      const allowedMatch = await User.exists({ _id: targetUserId, ...scope.userFilter });
      if (!allowedMatch) {
        return res.status(403).json({ success: false, message: "Access denied to this member" });
      }
    }

    const { account, planConfig } = await syncUserStorageQuota(targetUserId);
    const [categoryAgg, recentFiles] = await Promise.all([
      StoredFile.aggregate([
        {
          $match: {
            userId: new mongoose.Types.ObjectId(targetUserId),
            status: { $in: [FileStatus.ACTIVE, FileStatus.SOFT_DELETED] },
          },
        },
        {
          $group: {
            _id: "$category",
            count: { $sum: 1 },
            bytes: { $sum: "$sizeBytes" },
          },
        },
      ]),
      StoredFile.find({
        userId: targetUserId,
        status: FileStatus.ACTIVE,
      })
        .sort({ uploadedAt: -1 })
        .limit(20)
        .select("originalName mimeType extension sizeBytes category sourceType uploadedAt")
        .lean(),
    ]);

    return res.json({
      success: true,
      data: {
        member: {
          userId: targetUser._id,
          name: `${targetUser.firstName || ""} ${targetUser.lastName || ""}`.trim() || targetUser.email,
          email: targetUser.email,
          department: targetUser.department || "",
          designation: targetUser.designation || "",
          role: targetUser.role,
        },
        account: {
          licenceCode: account.licenceCode,
          licenceName: planConfig?.licenceName || account.licenceCode,
          allocatedBytes: account.allocatedBytes,
          usedBytes: account.usedBytes,
          availableBytes: Math.max(0, account.allocatedBytes - account.usedBytes - account.reservedBytes),
          recycleBinBytes: account.recycleBinBytes,
          fileCount: account.fileCount,
          usagePercentage: account.usagePercentage,
          status: getVisualStatus(account.usedBytes, account.allocatedBytes, account.licenceCode === "EXPIRED"),
        },
        categories: categoryAgg.map((c) => ({
          category: c._id,
          count: c.count,
          bytes: c.bytes,
        })),
        recentFiles,
      },
    });
  } catch (error) {
    console.error("[StorageController] getOrganizationMemberStorageDetail error:", error);
    return res.status(500).json({ success: false, message: "Failed to load member storage details" });
  }
};
