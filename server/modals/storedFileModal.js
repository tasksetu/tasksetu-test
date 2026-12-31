import mongoose from "mongoose";

export const FileCategory = {
  IMAGES: "IMAGES",
  DOCUMENTS: "DOCUMENTS",
  PDFS: "PDFS",
  TASK_ATTACHMENTS: "TASK_ATTACHMENTS",
  OTHER: "OTHER",
};

export const FileSourceType = {
  TASK_ATTACHMENT: "TASK_ATTACHMENT",
  TASK_COMMENT: "TASK_COMMENT",
  PROFILE_IMAGE: "PROFILE_IMAGE",
  ORG_LOGO: "ORG_LOGO",
  FORM_SUBMISSION: "FORM_SUBMISSION",
  SUPPORT_TICKET: "SUPPORT_TICKET",
  EMAIL_ATTACHMENT: "EMAIL_ATTACHMENT",
  OTHER: "OTHER",
};

export const FileStatus = {
  PENDING: "PENDING",
  ACTIVE: "ACTIVE",
  SOFT_DELETED: "SOFT_DELETED",
  PERMANENTLY_DELETED: "PERMANENTLY_DELETED",
  FAILED: "FAILED",
};

const storedFileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      default: null,
      index: true,
    },
    taskId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Task",
      default: null,
      index: true,
    },
    commentId: {
      type: String,
      default: null,
    },
    supportTicketId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SupportTicket",
      default: null,
    },
    formSubmissionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "FormSubmission",
      default: null,
    },
    sourceType: {
      type: String,
      enum: Object.values(FileSourceType),
      default: FileSourceType.OTHER,
      index: true,
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
    },
    storedFilename: {
      type: String,
      required: true,
      trim: true,
    },
    storageKey: {
      type: String,
      required: true,
      unique: true,
    },
    mimeType: {
      type: String,
      required: true,
      default: "application/octet-stream",
    },
    extension: {
      type: String,
      lowercase: true,
      trim: true,
      default: "",
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 0,
    },
    category: {
      type: String,
      enum: Object.values(FileCategory),
      default: FileCategory.OTHER,
      index: true,
    },
    provider: {
      type: String,
      enum: ["R2", "LOCAL"],
      default: "R2",
      index: true,
    },
    status: {
      type: String,
      enum: Object.values(FileStatus),
      default: FileStatus.ACTIVE,
      index: true,
    },
    originalLocation: {
      type: String,
      default: "",
    },
    checksumSha256: {
      type: String,
      default: null,
    },
    uploadedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    deletedAt: {
      type: Date,
      default: null,
      index: true,
    },
    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    expiresAt: {
      type: Date,
      default: null,
      index: true,
    },
    permanentDeletedAt: {
      type: Date,
      default: null,
    },
    permanentDeletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    reminderSentDays: {
      type: [Number],
      default: [],
    },
    cleanupRetryCount: {
      type: Number,
      default: 0,
    },
    lastCleanupError: {
      type: String,
      default: null,
    },
    legacySourceRef: {
      type: String,
      default: null,
      index: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

storedFileSchema.index({ userId: 1, status: 1, uploadedAt: -1 });
storedFileSchema.index({ userId: 1, status: 1, deletedAt: -1 });
storedFileSchema.index({ organizationId: 1, status: 1, uploadedAt: -1 });
storedFileSchema.index({ status: 1, expiresAt: 1 });
storedFileSchema.index({ userId: 1, category: 1, status: 1 });

export const StoredFile =
  mongoose.models.StoredFile || mongoose.model("StoredFile", storedFileSchema);
