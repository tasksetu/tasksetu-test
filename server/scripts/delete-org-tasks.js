/**
 * Cleanup Script: Permanently delete all tasks, subtasks, quick tasks, and
 * milestone tasks belonging to employees, managers, and org_admins of a
 * particular organization.
 *
 * Usage:
 *   List all organizations (to find _id, slug, or name):
 *     node server/scripts/delete-org-tasks.js --list-orgs
 *
 *   Dry run (preview counts only - NO data deleted):
 *     node server/scripts/delete-org-tasks.js --org=<orgId_or_slug_or_name> --dry-run
 *
 *   Permanent delete:
 *     node server/scripts/delete-org-tasks.js --org=<orgId_or_slug_or_name>
 */

import mongoose from "mongoose";
import dotenv from "dotenv";
import { Organization } from "../modals/organizationModal.js";
import { User } from "../modals/userModal.js";
import { QuickTask } from "../modals/quickTaskModal.js";
import { MilestoneTask } from "../modals/milestoneTaskModal.js";
import { Notification } from "../modals/notificationModal.js";
import {
  Task,
  TaskComment,
  TaskAssignment,
  TaskAuditLog,
  TaskVisibility,
  ApprovalHistory,
  EmailRecipientTracking,
  WorkflowFormToken,
  Activity,
  TaskChangeRequest,
  ApprovalActionToken,
} from "../models.js";

dotenv.config();

const TARGET_ROLES = ["employee", "manager", "org_admin"];

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseArgs(argv) {
  const args = argv.slice(2);
  let orgIdentifier = null;
  let isDryRun = false;
  let listOrgs = false;
  let showHelp = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--dry-run") {
      isDryRun = true;
    } else if (arg === "--list-orgs") {
      listOrgs = true;
    } else if (arg === "--help" || arg === "-h") {
      showHelp = true;
    } else if (arg.startsWith("--org=")) {
      orgIdentifier = arg.slice("--org=".length).trim();
    } else if (arg.startsWith("--orgId=")) {
      orgIdentifier = arg.slice("--orgId=".length).trim();
    } else if (arg === "--org" || arg === "--orgId") {
      orgIdentifier = args[++i]?.trim() || null;
    } else if (!arg.startsWith("-") && !orgIdentifier) {
      orgIdentifier = arg.trim();
    }
  }

  return { orgIdentifier, isDryRun, listOrgs, showHelp };
}

function printUsage() {
  console.log(`
Usage:
  node server/scripts/delete-org-tasks.js --list-orgs
  node server/scripts/delete-org-tasks.js --org=<orgId|slug|name> [--dry-run]

Options:
  --list-orgs      List all organizations (_id, name, slug) without deleting anything
  --org, --orgId   Organization _id, slug, or exact name (required for deletion)
  --dry-run        Preview matched users and record counts without deleting
  --help, -h       Show this help message
`);
}

async function resolveOrganization(identifier) {
  if (mongoose.Types.ObjectId.isValid(identifier)) {
    const byId = await Organization.findById(identifier).lean();
    if (byId) return byId;
  }

  const matches = await Organization.find({
    $or: [
      { slug: identifier.toLowerCase() },
      { name: new RegExp(`^${escapeRegex(identifier)}$`, "i") },
    ],
  }).lean();

  if (matches.length === 0) {
    throw new Error(`No organization found matching "${identifier}".`);
  }

  if (matches.length > 1) {
    console.error(`Multiple organizations matched "${identifier}":`);
    matches.forEach((m) =>
      console.error(`  - [${m._id}] ${m.name} (slug: ${m.slug})`),
    );
    throw new Error("Please re-run with --org=<_id> to target a single organization.");
  }

  return matches[0];
}

async function collectAllSubtaskIds(initialTaskIds) {
  const collected = new Set(initialTaskIds.map((id) => id.toString()));
  let frontier = [...initialTaskIds];

  while (frontier.length > 0) {
    const children = await Task.find({
      $or: [
        { parentTaskId: { $in: frontier } },
        { parentTask: { $in: frontier } },
      ],
    })
      .select("_id")
      .lean();

    const nextFrontier = [];
    for (const child of children) {
      const idStr = child._id.toString();
      if (!collected.has(idStr)) {
        collected.add(idStr);
        nextFrontier.push(child._id);
      }
    }
    frontier = nextFrontier;
  }

  return Array.from(collected).map((id) => new mongoose.Types.ObjectId(id));
}

async function deleteOrgTasks() {
  const { orgIdentifier, isDryRun, listOrgs, showHelp } = parseArgs(process.argv);

  if (showHelp) {
    printUsage();
    return;
  }

  if (!listOrgs && !orgIdentifier) {
    console.error("❌ Missing required --org argument.");
    printUsage();
    process.exit(1);
  }

  const mongoUri =
    process.env.DATABASE_URL ||
    process.env.MONGODB_URI ||
    process.env.MONGO_URI;

  if (!mongoUri) {
    console.error("❌ No MongoDB URI found (DATABASE_URL, MONGODB_URI, or MONGO_URI).");
    process.exit(1);
  }

  try {
    console.log("🔗 Connecting to MongoDB...");
    await mongoose.connect(mongoUri);
    console.log("✅ Connected to MongoDB");

    if (listOrgs) {
      const orgs = await Organization.find({})
        .select("_id name slug status")
        .sort({ name: 1 })
        .lean();

      console.log(`\n🏢 Found ${orgs.length} organization(s):`);
      orgs.forEach((o, i) => {
        console.log(
          `  ${i + 1}. _id: ${o._id} | name: "${o.name}" | slug: "${o.slug}" | status: ${o.status || "active"}`,
        );
      });
      return;
    }

    // 1. Resolve target organization
    const org = await resolveOrganization(orgIdentifier);
    console.log(
      `\n🏢 Organization: ${org.name} (_id: ${org._id}, slug: ${org.slug})`,
    );

    // 2. Find all employees, managers, and org_admins in this organization
    const users = await User.find({
      organization_id: org._id,
      $or: [
        { role: { $in: TARGET_ROLES } },
        { roles: { $in: TARGET_ROLES } },
      ],
    })
      .select("_id email firstName lastName role roles")
      .lean();

    const userIds = users.map((u) => u._id);

    const roleCounts = { org_admin: 0, manager: 0, employee: 0 };
    for (const u of users) {
      const userRoles = [
        ...(Array.isArray(u.role) ? u.role : [u.role]),
        ...(Array.isArray(u.roles) ? u.roles : []),
      ];
      for (const r of TARGET_ROLES) {
        if (userRoles.includes(r)) roleCounts[r]++;
      }
    }

    console.log(
      `👥 Matched ${users.length} user(s) -> org_admin: ${roleCounts.org_admin}, manager: ${roleCounts.manager}, employee: ${roleCounts.employee}`,
    );

    // 3. Find Tasks & Subtasks belonging to the org or created/assigned to target users
    const taskQuery =
      userIds.length > 0
        ? {
            $or: [
              {
                organization: org._id,
                $or: [
                  { createdBy: { $in: userIds } },
                  { assignedTo: { $in: userIds } },
                  { createdByRole: { $in: TARGET_ROLES } },
                ],
              },
              {
                $and: [
                  {
                    $or: [
                      { organization: null },
                      { organization: { $exists: false } },
                    ],
                  },
                  {
                    $or: [
                      { createdBy: { $in: userIds } },
                      { assignedTo: { $in: userIds } },
                    ],
                  },
                ],
              },
            ],
          }
        : {
            organization: org._id,
            createdByRole: { $in: TARGET_ROLES },
          };

    const initialTasks = await Task.find(taskQuery).select("_id").lean();
    const allTaskIds = await collectAllSubtaskIds(
      initialTasks.map((t) => t._id),
    );

    const matchedTaskDocs =
      allTaskIds.length > 0
        ? await Task.find({ _id: { $in: allTaskIds } })
            .select("_id title taskType isSubtask parentTaskId parentTask")
            .lean()
        : [];

    const subtasks = matchedTaskDocs.filter(
      (t) =>
        t.isSubtask === true ||
        t.taskType === "subtask" ||
        Boolean(t.parentTaskId || t.parentTask),
    );
    const parentOrStandaloneTasks = matchedTaskDocs.filter(
      (t) =>
        !(
          t.isSubtask === true ||
          t.taskType === "subtask" ||
          Boolean(t.parentTaskId || t.parentTask)
        ),
    );

    // 4. Find Quick Tasks (use raw collection so both `user` and legacy `createdBy` match)
    const quickTaskDocs =
      userIds.length > 0
        ? await QuickTask.collection
            .find(
              {
                $or: [
                  { user: { $in: userIds } },
                  { createdBy: { $in: userIds } },
                ],
              },
              { projection: { _id: 1, title: 1 } },
            )
            .toArray()
        : [];
    const quickTaskIds = quickTaskDocs.map((qt) => qt._id);

    // 5. Find Milestone Tasks (separate MilestoneTask collection)
    const milestoneTaskDocs =
      userIds.length > 0
        ? await MilestoneTask.find({
            $and: [
              {
                $or: [
                  { organization: org._id },
                  { organization: null },
                  { organization: { $exists: false } },
                ],
              },
              {
                $or: [
                  { creator: { $in: userIds } },
                  { assignedTo: { $in: userIds } },
                ],
              },
            ],
          })
            .select("_id title")
            .lean()
        : [];
    const milestoneTaskIds = milestoneTaskDocs.map((m) => m._id);

    console.log("\n📊 Items matched for deletion:");
    console.log(`   - Tasks (excluding subtasks): ${parentOrStandaloneTasks.length}`);
    console.log(`   - Subtasks:                   ${subtasks.length}`);
    console.log(`   - Quick Tasks:                ${quickTaskIds.length}`);
    console.log(`   - Milestone Tasks:            ${milestoneTaskIds.length}`);

    if (
      allTaskIds.length === 0 &&
      quickTaskIds.length === 0 &&
      milestoneTaskIds.length === 0
    ) {
      console.log("\n✅ No tasks, subtasks, or quick tasks found. Nothing to delete.");
      return;
    }

    if (isDryRun) {
      console.log(
        "\n🧪 Dry run complete. No records were deleted. Re-run without --dry-run to permanently delete.",
      );
      return;
    }

    // 6. Delete dependent records linked to matched tasks/quicktasks/milestones
    const allEntityIds = [...allTaskIds, ...quickTaskIds, ...milestoneTaskIds];

    if (allTaskIds.length > 0) {
      const changeRequests = await TaskChangeRequest.find({
        taskId: { $in: allTaskIds },
      })
        .select("_id")
        .lean();
      const changeRequestIds = changeRequests.map((cr) => cr._id);

      if (changeRequestIds.length > 0) {
        await ApprovalActionToken.deleteMany({
          requestId: { $in: changeRequestIds },
        });
        await TaskChangeRequest.deleteMany({
          _id: { $in: changeRequestIds },
        });
      }

      await Promise.all([
        TaskComment.deleteMany({ task: { $in: allTaskIds } }),
        TaskAssignment.deleteMany({ task: { $in: allTaskIds } }),
        TaskAuditLog.deleteMany({ task: { $in: allTaskIds } }),
        TaskVisibility.deleteMany({ task: { $in: allTaskIds } }),
        ApprovalHistory.deleteMany({ task: { $in: allTaskIds } }),
        EmailRecipientTracking.deleteMany({ task: { $in: allTaskIds } }),
        WorkflowFormToken.deleteMany({ task: { $in: allTaskIds } }),
      ]);
    }

    if (allEntityIds.length > 0) {
      await Promise.all([
        Notification.collection.deleteMany({
          "related_entity.entity_id": { $in: allEntityIds },
          "related_entity.entity_type": {
            $in: [
              "task",
              "subtask",
              "quick_task",
              "approval",
              "milestone",
              "task_change_request",
            ],
          },
        }),
        Activity.deleteMany({
          relatedId: { $in: allEntityIds },
          relatedType: { $in: ["task", "subtask", "quick_task", "milestone"] },
        }),
      ]);
    }

    // 7. Permanently delete Tasks, Subtasks, Quick Tasks, and Milestone Tasks
    const [taskRes, quickTaskRes, milestoneRes] = await Promise.all([
      allTaskIds.length > 0
        ? Task.deleteMany({ _id: { $in: allTaskIds } })
        : { deletedCount: 0 },
      quickTaskIds.length > 0
        ? QuickTask.collection.deleteMany({ _id: { $in: quickTaskIds } })
        : { deletedCount: 0 },
      milestoneTaskIds.length > 0
        ? MilestoneTask.deleteMany({ _id: { $in: milestoneTaskIds } })
        : { deletedCount: 0 },
    ]);

    // 8. Recalculate assignedTasks / completedTasks counters for affected users
    for (const uid of userIds) {
      const [assignedCount, completedCount] = await Promise.all([
        Task.countDocuments({
          assignedTo: uid,
          isDeleted: { $ne: true },
          is_deleted: { $ne: true },
        }),
        Task.countDocuments({
          assignedTo: uid,
          status: "DONE",
          isDeleted: { $ne: true },
          is_deleted: { $ne: true },
        }),
      ]);
      await User.findByIdAndUpdate(uid, {
        assignedTasks: assignedCount,
        completedTasks: completedCount,
      });
    }

    console.log("\n🗑️ Deletion complete:");
    console.log(`   - Tasks & Subtasks deleted: ${taskRes.deletedCount ?? 0}`);
    console.log(`   - Quick Tasks deleted:      ${quickTaskRes.deletedCount ?? 0}`);
    console.log(`   - Milestone Tasks deleted:  ${milestoneRes.deletedCount ?? 0}`);
    console.log(`   - User counters updated:    ${userIds.length}`);
  } catch (error) {
    console.error("❌ Failed to delete organization tasks:", error.message || error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
    console.log("🔌 Disconnected from MongoDB");
  }
}

deleteOrgTasks();
