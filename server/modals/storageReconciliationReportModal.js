import mongoose from "mongoose";

const storageReconciliationReportSchema = new mongoose.Schema(
  {
    runType: {
      type: String,
      enum: ["SCHEDULED", "MANUAL"],
      default: "SCHEDULED",
    },
    triggeredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    status: {
      type: String,
      enum: ["RUNNING", "COMPLETED", "FAILED"],
      default: "RUNNING",
      index: true,
    },
    startedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    summary: {
      totalFilesChecked: { type: Number, default: 0 },
      totalR2ObjectsChecked: { type: Number, default: 0 },
      matchingObjects: { type: Number, default: 0 },
      missingObjectsCount: { type: Number, default: 0 },
      orphanedObjectsCount: { type: Number, default: 0 },
      sizeMismatchesCount: { type: Number, default: 0 },
      accountingDiscrepanciesCount: { type: Number, default: 0 },
      failedOperationsCount: { type: Number, default: 0 },
      actualR2TotalBytes: { type: Number, default: 0 },
      dbActiveBytes: { type: Number, default: 0 },
      dbRecycleBinBytes: { type: Number, default: 0 },
    },
    missingObjects: [
      {
        fileId: mongoose.Schema.Types.ObjectId,
        userId: mongoose.Schema.Types.ObjectId,
        storageKey: String,
        originalName: String,
        expectedBytes: Number,
      },
    ],
    orphanedObjects: [
      {
        storageKey: String,
        sizeBytes: Number,
        lastModified: Date,
      },
    ],
    sizeMismatches: [
      {
        fileId: mongoose.Schema.Types.ObjectId,
        userId: mongoose.Schema.Types.ObjectId,
        storageKey: String,
        dbSizeBytes: Number,
        r2SizeBytes: Number,
      },
    ],
    accountingDiscrepancies: [
      {
        userId: mongoose.Schema.Types.ObjectId,
        accountUsedBytes: Number,
        calculatedUsedBytes: Number,
        accountRecycleBinBytes: Number,
        calculatedRecycleBinBytes: Number,
        deltaBytes: Number,
        corrected: { type: Boolean, default: false },
      },
    ],
    failedOperations: [
      {
        stage: String,
        target: String,
        error: String,
      },
    ],
    errorMessage: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

storageReconciliationReportSchema.index({ startedAt: -1 });

export const StorageReconciliationReport =
  mongoose.models.StorageReconciliationReport ||
  mongoose.model("StorageReconciliationReport", storageReconciliationReportSchema);
