import mongoose from "mongoose";

export const DEFAULT_STORAGE_PLANS = [
  {
    licenceCode: "EXPLORE",
    licenceName: "Explore",
    quotaBytes: 20 * 1024 * 1024, // 20 MB = 20971520 bytes
    maxFileSizeBytes: 25 * 1024 * 1024, // 25 MB = 26214400 bytes
    isActive: true,
    isCustomPlan: false,
    description: "Default storage allocation for Explore plan (20 MB)",
  },
  {
    licenceCode: "PLAN",
    licenceName: "Plan",
    quotaBytes: 100 * 1024 * 1024, // 100 MB = 104857600 bytes
    maxFileSizeBytes: 25 * 1024 * 1024, // 25 MB = 26214400 bytes
    isActive: true,
    isCustomPlan: false,
    description: "Default storage allocation for Plan tier (100 MB)",
  },
  {
    licenceCode: "EXECUTE",
    licenceName: "Execute",
    quotaBytes: 500 * 1024 * 1024, // 500 MB = 524288000 bytes
    maxFileSizeBytes: 25 * 1024 * 1024, // 25 MB = 26214400 bytes
    isActive: true,
    isCustomPlan: false,
    description: "Default storage allocation for Execute tier (500 MB)",
  },
  {
    licenceCode: "OPTIMIZE",
    licenceName: "Optimize",
    quotaBytes: 1024 * 1024 * 1024, // 1 GB = 1073741824 bytes
    maxFileSizeBytes: 25 * 1024 * 1024, // 25 MB = 26214400 bytes
    isActive: true,
    isCustomPlan: false,
    description: "Default storage allocation for Optimize tier (1 GB)",
  },
  {
    licenceCode: "EXPIRED",
    licenceName: "Expired",
    quotaBytes: 0,
    maxFileSizeBytes: 25 * 1024 * 1024,
    isActive: true,
    isCustomPlan: false,
    description: "Storage allocation when licence is expired (blocks new uploads, preserves existing files)",
  },
];

const storagePlanConfigSchema = new mongoose.Schema(
  {
    licenceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "License",
      default: null,
      index: true,
    },
    licenceCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    licenceName: {
      type: String,
      required: true,
      trim: true,
    },
    quotaBytes: {
      type: Number,
      required: true,
      min: 0,
    },
    maxFileSizeBytes: {
      type: Number,
      required: true,
      default: 25 * 1024 * 1024, // 25 MB
      min: 1024, // at least 1 KB
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    isCustomPlan: {
      type: Boolean,
      default: false,
    },
    description: {
      type: String,
      default: "",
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

export const StoragePlanConfig =
  mongoose.models.StoragePlanConfig ||
  mongoose.model("StoragePlanConfig", storagePlanConfigSchema);
