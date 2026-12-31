import mongoose from "mongoose";

const storageAccountSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      default: null,
      index: true,
    },
    licenceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "License",
      default: null,
    },
    licenceCode: {
      type: String,
      uppercase: true,
      trim: true,
      default: "EXPLORE",
    },
    allocatedBytes: {
      type: Number,
      required: true,
      default: 20 * 1024 * 1024, // 20 MB default Explore
      min: 0,
    },
    usedBytes: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    reservedBytes: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    recycleBinBytes: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    fileCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    recycleBinCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastUploadAt: {
      type: Date,
      default: null,
    },
    customQuotaOverride: {
      isOverridden: { type: Boolean, default: false },
      quotaBytes: { type: Number, default: null },
      previousQuotaBytes: { type: Number, default: null },
      updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
      reason: { type: String, default: null },
      updatedAt: { type: Date, default: null },
    },
    uploadRestriction: {
      isRestricted: { type: Boolean, default: false },
      reason: { type: String, default: null },
      restrictedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
      restrictedAt: { type: Date, default: null },
      expiresAt: { type: Date, default: null },
    },
    notificationState: {
      threshold70Sent: { type: Boolean, default: false },
      threshold90Sent: { type: Boolean, default: false },
      threshold100Sent: { type: Boolean, default: false },
      downgradeOverQuotaNotified: { type: Boolean, default: false },
      lastNotifiedAt: { type: Date, default: null },
      lastNotifiedLicenceCode: { type: String, default: null },
    },
  },
  {
    timestamps: true,
  }
);

storageAccountSchema.index({ organizationId: 1, userId: 1 });
storageAccountSchema.index({ licenceCode: 1 });
storageAccountSchema.index({ usedBytes: -1 });

storageAccountSchema.virtual("availableBytes").get(function () {
  return Math.max(0, (this.allocatedBytes || 0) - (this.usedBytes || 0) - (this.reservedBytes || 0));
});

storageAccountSchema.virtual("usagePercentage").get(function () {
  if (!this.allocatedBytes || this.allocatedBytes <= 0) {
    return this.usedBytes > 0 ? 100 : 0;
  }
  return Math.min(100, Math.round(((this.usedBytes || 0) / this.allocatedBytes) * 1000) / 10);
});

storageAccountSchema.set("toJSON", { virtuals: true });
storageAccountSchema.set("toObject", { virtuals: true });

export const StorageAccount =
  mongoose.models.StorageAccount ||
  mongoose.model("StorageAccount", storageAccountSchema);
