/**
 * Cleanup Script: Permanently remove all soft-deleted tasks (isDeleted: true)
 *
 * Usage:
 *   Dry run (preview only):
 *     node server/scripts/purge-soft-deleted-tasks.js --dry-run
 *
 *   Permanent delete:
 *     node server/scripts/purge-soft-deleted-tasks.js
 */

import mongoose from "mongoose";
import dotenv from "dotenv";
import { Task } from "../models.js";

dotenv.config();

const isDryRun = process.argv.includes("--dry-run");

async function purgeSoftDeletedTasks() {
  try {
    const mongoUri =
      process.env.MONGODB_URI ||
      process.env.DATABASE_URL ||
      process.env.MONGO_URI;

    if (!mongoUri) {
      console.error("❌ No MongoDB URI found in environment variables.");
      process.exit(1);
    }

    console.log("🔗 Connecting to MongoDB...");
    await mongoose.connect(mongoUri);
    console.log("✅ Connected to MongoDB");

    const filter = { isDeleted: true };
    const tasksToDelete = await Task.find(filter)
      .select("_id title taskType isSubtask deletedAt deletedBy")
      .lean();

    console.log(
      `📊 Found ${tasksToDelete.length} task(s) with isDeleted: true`,
    );

    if (tasksToDelete.length === 0) {
      console.log("✅ No soft-deleted tasks found. Nothing to remove.");
      return;
    }

    tasksToDelete.slice(0, 25).forEach((t, idx) => {
      console.log(
        `  ${idx + 1}. [${t._id}] ${t.title || "Untitled"} (type: ${t.taskType || "regular"}${t.isSubtask ? ", subtask" : ""})`,
      );
    });
    if (tasksToDelete.length > 25) {
      console.log(`  ... and ${tasksToDelete.length - 25} more.`);
    }

    if (isDryRun) {
      console.log(
        "\n🧪 Dry run complete. No tasks were deleted. Run without --dry-run to permanently remove them.",
      );
      return;
    }

    const result = await Task.deleteMany(filter);
    console.log(
      `\n🗑️ Permanently removed ${result.deletedCount ?? 0} task(s) from database.`,
    );
  } catch (error) {
    console.error("❌ Failed to purge soft-deleted tasks:", error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
    console.log("🔌 Disconnected from MongoDB");
  }
}

purgeSoftDeletedTasks();

