import mongoose from "mongoose";

export const SecurityEventType = {
  QUOTA_EXCEEDED_ATTEMPT: "QUOTA_EXCEEDED_ATTEMPT",
  OVERSIZED_FILE: "OVERSIZED_FILE",
  UNSUPPORTED_FORMAT: "UNSUPPORTED_FORMAT",
  RATE_LIMIT_HIT: "RATE_LIMIT_HIT",
  SUSPICIOUS_FILENAME: "SUSPICIOUS_FILENAME",
  PATH_TRAVERSAL_ATTEMPT: "PATH_TRAVERSAL_ATTEMPT",
  UNAUTHORIZED_ACCESS: "UNAUTHORIZED_ACCESS",
  CHURN_UPLOAD_DELETE: "CHURN_UPLOAD_DELETE",
  HIGH_DOWNLOAD_VOLUME: "HIGH_DOWNLOAD_VOLUME",
  FAILED_UPLOAD_SPIKE: "FAILED_UPLOAD_SPIKE",
  UNUSUAL_STORAGE_CONSUMPTION: "UNUSUAL_STORAGE_CONSUMPTION",
  UPLOAD_RESTRICTION_UPDATED: "UPLOAD_RESTRICTION_UPDATED",
};

export const SecuritySeverity = {
  LOW: "LOW",
  MEDIUM: "MEDIUM",
  HIGH: "HIGH",
  CRITICAL: "CRITICAL",
};

const storageSecurityEventSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      default: null,
      index: true,
    },
    eventType: {
      type: String,
      enum: Object.values(SecurityEventType),
      required: true,
      index: true,
    },
    severity: {
      type: String,
      enum: Object.values(SecuritySeverity),
      default: SecuritySeverity.LOW,
      index: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    ipAddress: {
      type: String,
      default: null,
    },
    userAgent: {
      type: String,
      default: null,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    status: {
      type: String,
      enum: ["OPEN", "REVIEWED", "DISMISSED", "ACTION_TAKEN"],
      default: "OPEN",
      index: true,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    reviewNotes: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: true },
  }
);

storageSecurityEventSchema.index({ createdAt: -1 });
storageSecurityEventSchema.index({ eventType: 1, severity: 1, createdAt: -1 });
storageSecurityEventSchema.index({ userId: 1, eventType: 1, createdAt: -1 });

export const StorageSecurityEvent =
  mongoose.models.StorageSecurityEvent ||
  mongoose.model("StorageSecurityEvent", storageSecurityEventSchema);
