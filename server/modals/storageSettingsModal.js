import mongoose from "mongoose";

export const DEFAULT_ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/svg+xml",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "text/csv",
  "application/zip",
  "application/x-zip-compressed",
];

export const DEFAULT_ALLOWED_EXTENSIONS = [
  ".jpg",
  ".jpeg",
  ".png",
  ".gif",
  ".webp",
  ".svg",
  ".pdf",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".ppt",
  ".pptx",
  ".txt",
  ".csv",
  ".zip",
];

export const DEFAULT_BLOCKED_EXTENSIONS = [
  ".exe",
  ".bat",
  ".cmd",
  ".sh",
  ".ps1",
  ".vbs",
  ".vbe",
  ".js",
  ".jse",
  ".jar",
  ".msi",
  ".dll",
  ".scr",
  ".pif",
  ".com",
  ".hta",
  ".cpl",
];

const storageSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "GLOBAL_STORAGE_SETTINGS",
    },
    defaultMaxFileSizeBytes: {
      type: Number,
      required: true,
      default: 25 * 1024 * 1024, // 25 MB = 26214400 bytes
      min: 1024,
    },
    recycleBinRetentionDays: {
      type: Number,
      required: true,
      default: 30,
      min: 1,
      max: 365,
    },
    recycleBinReminderDays: {
      type: [Number],
      default: [7, 3, 1],
    },
    allowedMimeTypes: {
      type: [String],
      default: DEFAULT_ALLOWED_MIME_TYPES,
    },
    allowedExtensions: {
      type: [String],
      default: DEFAULT_ALLOWED_EXTENSIONS,
    },
    blockedExtensions: {
      type: [String],
      default: DEFAULT_BLOCKED_EXTENSIONS,
    },
    rateLimits: {
      uploadMaxRequestsPerWindow: { type: Number, default: 30, min: 1 },
      uploadWindowMinutes: { type: Number, default: 15, min: 1 },
      downloadMaxRequestsPerWindow: { type: Number, default: 120, min: 1 },
      downloadWindowMinutes: { type: Number, default: 15, min: 1 },
    },
    misuseThresholds: {
      churnCountInWindow: { type: Number, default: 15, min: 2 },
      failedUploadsInWindow: { type: Number, default: 10, min: 2 },
      quotaViolationsInWindow: { type: Number, default: 5, min: 2 },
      largeUploadPercentageOfQuota: { type: Number, default: 80, min: 10, max: 100 },
      downloadSpikeCount: { type: Number, default: 60, min: 5 },
      windowMinutes: { type: Number, default: 60, min: 5 },
    },
    r2Pricing: {
      enabled: { type: Boolean, default: false },
      storagePerGbMonthUsd: { type: Number, default: 0, min: 0 },
      currency: { type: String, default: "USD" },
      sourceLabel: { type: String, default: "" },
    },
    reconciliationEnabled: {
      type: Boolean,
      default: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export const StorageSettings =
  mongoose.models.StorageSettings ||
  mongoose.model("StorageSettings", storageSettingsSchema);
