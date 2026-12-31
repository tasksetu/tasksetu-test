import mongoose from "mongoose";

export const StorageTransactionType = {
  UPLOAD: "UPLOAD",
  DELETE: "DELETE",
  RESTORE: "RESTORE",
  RESERVATION: "RESERVATION",
  RESERVATION_RELEASE: "RESERVATION_RELEASE",
  QUOTA_CHANGE: "QUOTA_CHANGE",
  RECONCILIATION: "RECONCILIATION",
  PERMANENT_DELETE: "PERMANENT_DELETE",
};

const storageTransactionSchema = new mongoose.Schema(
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
    fileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "StoredFile",
      default: null,
      index: true,
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    transactionType: {
      type: String,
      enum: Object.values(StorageTransactionType),
      required: true,
      index: true,
    },
    sizeBytes: {
      type: Number,
      required: true,
      default: 0,
    },
    previousUsedBytes: {
      type: Number,
      required: true,
      default: 0,
    },
    newUsedBytes: {
      type: Number,
      required: true,
      default: 0,
    },
    previousAllocatedBytes: {
      type: Number,
      default: null,
    },
    newAllocatedBytes: {
      type: Number,
      default: null,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

storageTransactionSchema.index({ userId: 1, createdAt: -1 });
storageTransactionSchema.index({ organizationId: 1, createdAt: -1 });
storageTransactionSchema.index({ transactionType: 1, createdAt: -1 });

export const StorageTransaction =
  mongoose.models.StorageTransaction ||
  mongoose.model("StorageTransaction", storageTransactionSchema);
