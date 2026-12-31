/**
 * Process Builder Analytics & Monitoring Controller
 * Provides comprehensive reporting for Process Templates, Launched Instances,
 * Step Bottlenecks, SLA/Overdue Aging, Risk Tracking, Approvals, Email Steps,
 * Form Compliance, and People Accountability.
 *
 * Respects exact org/team/individual hierarchy via getCallerScope().
 */

import mongoose from "mongoose";
import ProcessTemplate from "../process-builder/processTemplateModal.js";
import Task from "../modals/taskModal.js";
import { User } from "../modals/userModal.js";
import { TimezoneHelper } from "../utils/timezoneHelper.js";
import { getCallerScope } from "./performanceReportController.js";
import * as licenseService from "../services/licenseService.js";

const { ObjectId } = mongoose.Types;

const toObjectId = (id) => {
  if (!id) return null;
  if (id instanceof mongoose.Types.ObjectId) return id;
  if (mongoose.Types.ObjectId.isValid(String(id))) {
    return new mongoose.Types.ObjectId(String(id));
  }
  return null;
};

/**
 * Normalize dynamic task status strings to 5 canonical lifecycle states.
 * Fixes the DONE vs COMPLETED mismatch across reporting and process-builder modules.
 */
const normalizeStatus = (rawStatus) => {
  const s = String(rawStatus || "").trim().toUpperCase().replace(/\s+/g, "_");
  if (s === "DONE" || s === "COMPLETED" || s === "COMPLETE") return "completed";
  if (s === "CANCELLED" || s === "CANCELED") return "cancelled";
  if (s === "ONHOLD" || s === "ON_HOLD" || s === "PAUSED" || s === "BLOCKED") return "on_hold";
  if (s === "OPEN" || s === "TODO" || s === "TO_DO" || s === "NEW" || s === "NOT_STARTED") return "open";
  if (s === "INPROGRESS" || s === "IN_PROGRESS" || s === "RUNNING" || s === "ACTIVE") return "in_progress";
  if (s.includes("COMPLET") || s.includes("DONE")) return "completed";
  if (s.includes("CANCEL")) return "cancelled";
  if (s.includes("HOLD") || s.includes("BLOCK") || s.includes("PAUS")) return "on_hold";
  return "in_progress";
};

const formatDisplayName = (userObj, fallback = "Unassigned") => {
  if (!userObj) return fallback;
  if (typeof userObj === "string") return userObj;
  const full = [userObj.firstName, userObj.lastName].filter(Boolean).join(" ").trim();
  return full || userObj.name || userObj.email || fallback;
};

const round1 = (num) => (Number.isFinite(num) ? Math.round(num * 10) / 10 : 0);

const hoursBetween = (start, end) => {
  if (!start || !end) return null;
  const diff = new Date(end).getTime() - new Date(start).getTime();
  if (!Number.isFinite(diff) || diff < 0) return null;
  return diff / (1000 * 60 * 60);
};

const getOverdueDays = (dueDate, now = new Date()) => {
  if (!dueDate) return 0;
  const diffMs = now.getTime() - new Date(dueDate).getTime();
  if (diffMs <= 0) return 0;
  return Math.max(1, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
};

const getAgingBucket = (days) => {
  if (days <= 2) return "1-2 days";
  if (days <= 5) return "3-5 days";
  if (days <= 10) return "6-10 days";
  if (days <= 20) return "11-20 days";
  return "21+ days";
};

const buildDateRange = (startDate, endDate, dateRange, userTimezone) => {
  if (startDate && endDate) {
    const parsedStart = new Date(startDate);
    const parsedEnd = new Date(endDate);
    if (!Number.isNaN(parsedStart.getTime()) && !Number.isNaN(parsedEnd.getTime())) {
      const { startOfDay: start } = TimezoneHelper.getDayBoundaries(userTimezone, parsedStart);
      const { endOfDay: end } = TimezoneHelper.getDayBoundaries(userTimezone, parsedEnd);
      return { start, end };
    }
  }
  const days = Math.max(1, parseInt(dateRange || "30", 10) || 30);
  const now = new Date();
  const past = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  const { startOfDay: start } = TimezoneHelper.getDayBoundaries(userTimezone, past);
  const { endOfDay: end } = TimezoneHelper.getDayBoundaries(userTimezone, now);
  return { start, end };
};

const getCompletionTimestamp = (task) => {
  if (task.completedDate) return new Date(task.completedDate);
  if (task.completedAt) return new Date(task.completedAt);
  if (Array.isArray(task.statusHistory)) {
    for (let i = task.statusHistory.length - 1; i >= 0; i--) {
      if (normalizeStatus(task.statusHistory[i]?.newStatus) === "completed" && task.statusHistory[i]?.changedAt) {
        return new Date(task.statusHistory[i].changedAt);
      }
    }
  }
  return task.updatedAt ? new Date(task.updatedAt) : null;
};

const getStepWaitAndExecHours = (step) => {
  const created = step.createdAt ? new Date(step.createdAt) : null;
  const completed = normalizeStatus(step.status) === "completed" ? getCompletionTimestamp(step) : null;
  let firstInProgress = null;

  if (Array.isArray(step.statusHistory)) {
    for (const h of step.statusHistory) {
      if (normalizeStatus(h?.newStatus) === "in_progress" && h?.changedAt) {
        const dt = new Date(h.changedAt);
        if (!firstInProgress || dt < firstInProgress) firstInProgress = dt;
      }
    }
  }

  let waitHours = null;
  let execHours = null;
  let totalHours = null;

  if (created && completed) {
    totalHours = hoursBetween(created, completed);
    if (firstInProgress && firstInProgress >= created && firstInProgress <= completed) {
      waitHours = hoursBetween(created, firstInProgress);
      execHours = hoursBetween(firstInProgress, completed);
    } else {
      execHours = totalHours;
    }
  } else if (created && firstInProgress) {
    waitHours = hoursBetween(created, firstInProgress);
  }

  return { waitHours, execHours, totalHours };
};

const getBlockedHours = (task, now = new Date()) => {
  if (!Array.isArray(task.blockedPeriods) || task.blockedPeriods.length === 0) return 0;
  let total = 0;
  for (const bp of task.blockedPeriods) {
    if (!bp?.blockedAt) continue;
    const end = bp.unblockedAt ? new Date(bp.unblockedAt) : now;
    const h = hoursBetween(bp.blockedAt, end);
    if (h !== null) total += h;
  }
  return total;
};

const hasOpenBlockedPeriod = (task) =>
  Array.isArray(task.blockedPeriods) && task.blockedPeriods.some((bp) => bp?.blockedAt && !bp?.unblockedAt);

/**
 * Resolve template + instance scope respecting existing RBAC hierarchy.
 */
async function loadScopedProcessData(req) {
  const scope = await getCallerScope(req);
  const {
    dateRange = "30",
    startDate,
    endDate,
    templateId,
    user: filterUserId,
    priority,
    status: filterTaskStatus,
  } = req.query;

  const userTimezone = await TimezoneHelper.getUserTimezone(scope.userId);
  const { start, end } = buildDateRange(startDate, endDate, dateRange, userTimezone);

  // Enforce hierarchy when a user filter is supplied
  let targetUserIds = scope.accessibleUserIds.map(toObjectId).filter(Boolean);
  let filteredToUserId = null;
  if (filterUserId) {
    const requestedObjId = toObjectId(filterUserId);
    if (requestedObjId) {
      const allowedSet = new Set(targetUserIds.map(String));
      if (allowedSet.has(String(requestedObjId))) {
        filteredToUserId = requestedObjId;
        targetUserIds = [requestedObjId];
      } else {
        // Requested user is outside caller's hierarchy -> return empty set safely
        targetUserIds = [];
      }
    }
  }

  // Build workspace-scoped template query
  const templateQuery = { isDeleted: { $ne: true } };
  if (scope.orgId && (scope.isAdmin || scope.isManager)) {
    templateQuery.organizationId = scope.orgId;
  } else if (scope.orgId) {
    // Individual/Employee inside org: templates created by them (plus any they participate in resolved later)
    templateQuery.organizationId = scope.orgId;
  } else {
    templateQuery.$and = [
      { $or: [{ createdBy: scope.userId }, { createdBy: String(scope.userId) }] },
      { $or: [{ organizationId: null }, { organizationId: { $exists: false } }] },
    ];
  }

  // Fetch templates first so we can also match legacy launched instances whose
  // Process Builder fields were previously stripped by server/models.js Task schema.
  const allOrgTemplates = await ProcessTemplate.find(templateQuery)
    .select("_id name description status createdBy steps createdAt updatedAt")
    .sort({ createdAt: -1 })
    .lean();

  const normalizeName = (str) => String(str || "").trim().toLowerCase();
  const templateMap = new Map(allOrgTemplates.map((t) => [String(t._id), t]));
  const templateByNameMap = new Map(
    allOrgTemplates.map((t) => [normalizeName(t.name), t])
  );

  // Safe soft-delete filter covering both server/models.js (isDeleted) and
  // server/modals/taskModal.js (is_deleted).
  const notDeletedFilter = [
    { is_deleted: { $ne: true } },
    { isDeleted: { $ne: true } },
  ];

  // Fetch candidate parent tasks in workspace & date range
  const parentMatch = {
    isSubtask: { $ne: true },
    createdAt: { $gte: start, $lte: end },
    $and: [
      ...notDeletedFilter,
      {
        $or: [
          { parentTaskId: null },
          { parentTaskId: { $exists: false } },
        ],
      },
      {
        $or: [
          { parentTask: null },
          { parentTask: { $exists: false } },
        ],
      },
    ],
  };

  if (scope.orgId) {
    parentMatch.organization = scope.orgId;
  } else {
    parentMatch.$and.push({
      $or: [{ organization: null }, { organization: { $exists: false } }],
    });
  }

  if (priority) {
    parentMatch.priority = String(priority).toLowerCase();
  }

  // Fetch all matching candidate parent tasks first (then filter PB instances & hierarchy)
  let rawCandidateParents = [];
  if (targetUserIds.length > 0 || (scope.isAdmin && !filteredToUserId)) {
    rawCandidateParents = await Task.find(parentMatch)
      .select(
        "title description status priority createdAt updatedAt dueDate originalDueDate completedDate completedBy createdBy assignedTo processTemplateId source isProcessBuilderTask isRisk riskLevel riskReason dueDateHistory statusHistory reworkHistory blockedPeriods"
      )
      .sort({ createdAt: -1 })
      .lean();
  }

  const rawCandidateParentIds = rawCandidateParents.map((p) => p._id);

  // Fetch all child subtasks belonging to candidate parents
  const allSubtasks = rawCandidateParentIds.length > 0
    ? await Task.find({
        $and: [
          ...notDeletedFilter,
          {
            $or: [
              { parentTaskId: { $in: rawCandidateParentIds } },
              { parentTask: { $in: rawCandidateParentIds } },
            ],
          },
        ],
      })
        .select(
          "title status priority taskType subtaskType createdAt updatedAt dueDate originalDueDate completedDate completedBy createdBy assignedTo parentTaskId parentTask processTemplateId processStepId source isProcessBuilderTask isRisk riskLevel riskReason isApprovalTask approvalMode approvalStatus approvers approvalDecisions emailConfig attached_form_version_id form_submission_status form_submitted_at form_submitted_by isMilestone milestoneType dueDateHistory statusHistory reworkHistory blockedPeriods"
        )
        .lean()
    : [];

  // Index subtasks by parentId
  const subtasksByParent = new Map();
  for (const st of allSubtasks) {
    const pId = String(st.parentTaskId || st.parentTask || "");
    if (!pId) continue;
    if (!subtasksByParent.has(pId)) subtasksByParent.set(pId, []);
    subtasksByParent.get(pId).push(st);
  }

  // Resolve template ID for explicit OR legacy Process Builder instances
  const resolveInstanceTemplate = (parent, subtasks) => {
    if (parent.processTemplateId && templateMap.has(String(parent.processTemplateId))) {
      return templateMap.get(String(parent.processTemplateId));
    }
    const subWithTemplate = subtasks.find(
      (st) => st.processTemplateId && templateMap.has(String(st.processTemplateId))
    );
    if (subWithTemplate) {
      return templateMap.get(String(subWithTemplate.processTemplateId));
    }
    const descMatch = String(parent.description || "").match(/process\s*builder\s*:\s*(.+)/i);
    if (descMatch && descMatch[1]) {
      const fromDesc = templateByNameMap.get(normalizeName(descMatch[1].split("\n")[0]));
      if (fromDesc) return fromDesc;
    }
    const fromTitle = templateByNameMap.get(normalizeName(parent.title));
    if (fromTitle) return fromTitle;
    return null;
  };

  // Identify true Process Builder parent instances (explicit markers + legacy stripped PB launches)
  const resolvedTemplateByParentId = new Map();
  const candidateParents = rawCandidateParents.filter((parent) => {
    const subtasks = subtasksByParent.get(String(parent._id)) || [];
    const hasExplicitMarker =
      parent.isProcessBuilderTask === true ||
      parent.source === "process-builder" ||
      Boolean(parent.processTemplateId) ||
      subtasks.some(
        (st) =>
          st.isProcessBuilderTask === true ||
          st.source === "process-builder" ||
          Boolean(st.processTemplateId)
      );

    // Legacy launches saved before server/models.js included PB fields:
    // - description starts with "Process Builder:"
    // - OR every child subtask has BOTH parentTask and parentTaskId populated (unique to startProcessInstance)
    // - OR parent title matches a ProcessTemplate name and has child subtasks
    const descIndicatesPB = /^\s*process\s*builder\s*:/i.test(String(parent.description || ""));
    const allSubtasksDualLinked =
      subtasks.length > 0 && subtasks.every((st) => Boolean(st.parentTask) && Boolean(st.parentTaskId));
    const matchedTemplate = resolveInstanceTemplate(parent, subtasks);
    const titleMatchesTemplateWithSubtasks = Boolean(matchedTemplate) && subtasks.length > 0;

    const isPBInstance =
      hasExplicitMarker || descIndicatesPB || allSubtasksDualLinked || titleMatchesTemplateWithSubtasks;

    if (!isPBInstance) return false;

    const resolvedTmplId = parent.processTemplateId
      ? String(parent.processTemplateId)
      : matchedTemplate
      ? String(matchedTemplate._id)
      : null;

    if (templateId && toObjectId(templateId)) {
      if (resolvedTmplId !== String(toObjectId(templateId))) return false;
    }

    resolvedTemplateByParentId.set(String(parent._id), {
      templateId: resolvedTmplId,
      template: matchedTemplate || (resolvedTmplId ? templateMap.get(resolvedTmplId) : null),
    });
    return true;
  });

  // Apply strict hierarchy filter (Admin sees full org unless user filter applied; Manager/Individual see own/team created OR assigned OR step-assigned)
  const targetUserIdSet = new Set(targetUserIds.map(String));
  const scopedParents = candidateParents.filter((parent) => {
    if (scope.isAdmin && !filteredToUserId) return true;
    if (targetUserIdSet.size === 0) return false;

    const subtasks = subtasksByParent.get(String(parent._id)) || [];
    if (targetUserIdSet.has(String(parent.createdBy))) return true;
    if (targetUserIdSet.has(String(parent.assignedTo))) return true;
    return subtasks.some(
      (st) =>
        targetUserIdSet.has(String(st.assignedTo)) ||
        targetUserIdSet.has(String(st.createdBy)) ||
        (Array.isArray(st.approvers) && st.approvers.some((a) => targetUserIdSet.has(String(a))))
    );
  });

  // Optional raw task status filter (from shared ReportsFilterBar)
  const filteredParents = filterTaskStatus
    ? scopedParents.filter((p) => {
        const want = normalizeStatus(filterTaskStatus);
        const sts = subtasksByParent.get(String(p._id)) || [];
        return normalizeStatus(p.status) === want || sts.some((st) => normalizeStatus(st.status) === want);
      })
    : scopedParents;

  const referencedTemplateIds = new Set(
    filteredParents
      .map((p) => resolvedTemplateByParentId.get(String(p._id))?.templateId || "")
      .filter(Boolean)
  );

  // Scope visible templates for individual users to ones they created or participate in
  const visibleTemplates = scope.isAdmin || scope.isManager
    ? allOrgTemplates
    : allOrgTemplates.filter(
        (t) =>
          targetUserIdSet.has(String(t.createdBy)) ||
          referencedTemplateIds.has(String(t._id))
      );

  // Collect all referenced user IDs for display names in one DB query
  const userIdSet = new Set();
  for (const t of visibleTemplates) {
    if (t.createdBy) userIdSet.add(String(t.createdBy));
  }
  for (const p of filteredParents) {
    if (p.createdBy) userIdSet.add(String(p.createdBy));
    if (p.assignedTo) userIdSet.add(String(p.assignedTo));
    const sts = subtasksByParent.get(String(p._id)) || [];
    for (const st of sts) {
      if (st.assignedTo) userIdSet.add(String(st.assignedTo));
      if (st.createdBy) userIdSet.add(String(st.createdBy));
      if (Array.isArray(st.approvers)) st.approvers.forEach((a) => a && userIdSet.add(String(a)));
      if (Array.isArray(st.approvalDecisions)) {
        st.approvalDecisions.forEach((d) => d?.approverId && userIdSet.add(String(d.approverId)));
      }
    }
  }

  const validUserObjIds = Array.from(userIdSet).map(toObjectId).filter(Boolean);
  const userDocs = validUserObjIds.length > 0
    ? await User.find({ _id: { $in: validUserObjIds } })
        .select("_id firstName lastName name email role department")
        .lean()
    : [];
  const userMap = new Map(userDocs.map((u) => [String(u._id), u]));

  // Enrich each parent into a normalized Process Instance record
  const now = new Date();
  const instances = filteredParents.map((parent) => {
    const pId = String(parent._id);
    const subtasks = subtasksByParent.get(pId) || [];
    const resolved = resolvedTemplateByParentId.get(pId);
    const templateIdStr = resolved?.templateId || (parent.processTemplateId ? String(parent.processTemplateId) : null);
    const template = resolved?.template || (templateIdStr ? templateMap.get(templateIdStr) : null);

    let completedCount = 0;
    let openCount = 0;
    let inProgressCount = 0;
    let onHoldCount = 0;
    let cancelledCount = 0;
    let overdueStepCount = 0;
    let maxStepOverdueDays = 0;
    let riskStepCount = 0;
    let highestRisk = parent.isRisk ? (parent.riskLevel || "low") : null;
    let bottleneckStep = null;
    let maxOpenWaitHours = -1;
    let latestCompletion = null;
    let blockedHoursTotal = getBlockedHours(parent, now);
    let reworkCount = Array.isArray(parent.reworkHistory) ? parent.reworkHistory.length : 0;
    let extensionCount = Array.isArray(parent.dueDateHistory) ? parent.dueDateHistory.length : 0;

    const enrichedSteps = subtasks.map((st) => {
      const nStatus = normalizeStatus(st.status);
      if (nStatus === "completed") {
        completedCount++;
        const ct = getCompletionTimestamp(st);
        if (ct && (!latestCompletion || ct > latestCompletion)) latestCompletion = ct;
      } else if (nStatus === "open") {
        openCount++;
      } else if (nStatus === "on_hold") {
        onHoldCount++;
      } else if (nStatus === "cancelled") {
        cancelledCount++;
      } else {
        inProgressCount++;
      }

      const stepBlocked = hasOpenBlockedPeriod(st);
      const stepOverdueDays =
        nStatus !== "completed" && nStatus !== "cancelled" ? getOverdueDays(st.dueDate, now) : 0;
      const stepIsOverdue = stepOverdueDays > 0;
      if (stepIsOverdue) {
        overdueStepCount++;
        if (stepOverdueDays > maxStepOverdueDays) maxStepOverdueDays = stepOverdueDays;
      }

      if (st.isRisk) {
        riskStepCount++;
        const order = { high: 3, medium: 2, low: 1 };
        const currLvl = st.riskLevel || "low";
        if (!highestRisk || (order[currLvl] || 0) > (order[highestRisk] || 0)) {
          highestRisk = currLvl;
        }
      }

      if (nStatus !== "completed" && nStatus !== "cancelled") {
        const ageHours = hoursBetween(st.createdAt, now) || 0;
        if (ageHours > maxOpenWaitHours) {
          maxOpenWaitHours = ageHours;
          bottleneckStep = st.title || "Untitled Step";
        }
      }

      blockedHoursTotal += getBlockedHours(st, now);
      reworkCount += Array.isArray(st.reworkHistory) ? st.reworkHistory.length : 0;
      extensionCount += Array.isArray(st.dueDateHistory) ? st.dueDateHistory.length : 0;

      const { waitHours, execHours, totalHours } = getStepWaitAndExecHours(st);

      return {
        id: String(st._id),
        title: st.title,
        taskType: (st.taskType || st.subtaskType || "regular").toLowerCase(),
        status: st.status,
        normalizedStatus: nStatus,
        priority: st.priority || "medium",
        assigneeId: st.assignedTo ? String(st.assignedTo) : null,
        assigneeName: formatDisplayName(userMap.get(String(st.assignedTo))),
        dueDate: st.dueDate,
        originalDueDate: st.originalDueDate || st.dueDate,
        createdAt: st.createdAt,
        completedAt: nStatus === "completed" ? getCompletionTimestamp(st) : null,
        isOverdue: stepIsOverdue,
        overdueDays: stepOverdueDays,
        isRisk: Boolean(st.isRisk),
        riskLevel: st.riskLevel || null,
        isBlocked: stepBlocked || nStatus === "on_hold",
        reworkCount: Array.isArray(st.reworkHistory) ? st.reworkHistory.length : 0,
        blockedHours: round1(getBlockedHours(st, now)),
        extensionCount: Array.isArray(st.dueDateHistory) ? st.dueDateHistory.length : 0,
        waitHours: waitHours !== null ? round1(waitHours) : null,
        execHours: execHours !== null ? round1(execHours) : null,
        totalHours: totalHours !== null ? round1(totalHours) : null,
        isApprovalTask: Boolean(st.isApprovalTask || (st.taskType || "").toLowerCase() === "approval"),
        approvalStatus: st.approvalStatus || null,
        approvalDecisions: st.approvalDecisions || [],
        approvers: st.approvers || [],
        emailConfig: st.emailConfig || null,
        hasForm: Boolean(st.attached_form_version_id),
        formStatus: st.attached_form_version_id ? (st.form_submission_status || "NOT_STARTED") : null,
        formSubmittedAt: st.form_submitted_at || null,
        raw: st,
      };
    });

    // Derive canonical instance status (5 states)
    const parentNorm = normalizeStatus(parent.status);
    const totalSteps = enrichedSteps.length;
    const activeNonCancelledSteps = totalSteps - cancelledCount;

    let instanceStatus = "Not Started";
    if (parentNorm === "cancelled" || (totalSteps > 0 && cancelledCount === totalSteps)) {
      instanceStatus = "Cancelled";
    } else if (totalSteps > 0 && completedCount > 0 && completedCount === activeNonCancelledSteps) {
      instanceStatus = "Completed";
    } else if (totalSteps === 0) {
      if (parentNorm === "completed") instanceStatus = "Completed";
      else if (parentNorm === "on_hold" || hasOpenBlockedPeriod(parent)) instanceStatus = "On Hold";
      else if (parentNorm === "in_progress") instanceStatus = "Running";
      else instanceStatus = "Not Started";
    } else if (onHoldCount > 0 || enrichedSteps.some((s) => s.isBlocked && s.normalizedStatus !== "completed" && s.normalizedStatus !== "cancelled") || hasOpenBlockedPeriod(parent)) {
      instanceStatus = "On Hold";
    } else if (openCount === activeNonCancelledSteps) {
      instanceStatus = "Not Started";
    } else {
      instanceStatus = "Running";
    }

    const parentOverdueDays =
      instanceStatus !== "Completed" && instanceStatus !== "Cancelled"
        ? getOverdueDays(parent.dueDate, now)
        : 0;
    const overdueDays = Math.max(parentOverdueDays, maxStepOverdueDays);
    const isOverdue = overdueDays > 0;

    const completedAt =
      instanceStatus === "Completed"
        ? latestCompletion || getCompletionTimestamp(parent)
        : null;
    const cycleTimeHours =
      instanceStatus === "Completed" && completedAt
        ? hoursBetween(parent.createdAt, completedAt)
        : null;

    const baselineDue = parent.originalDueDate || parent.dueDate;
    const isOnTime =
      instanceStatus === "Completed" && completedAt && baselineDue
        ? completedAt.getTime() <= new Date(baselineDue).getTime()
        : instanceStatus === "Completed"
        ? true
        : null;

    const progressPct =
      activeNonCancelledSteps > 0
        ? Math.round((completedCount / activeNonCancelledSteps) * 100)
        : instanceStatus === "Completed"
        ? 100
        : 0;

    return {
      id: pId,
      processName: parent.title,
      templateId: templateIdStr,
      templateName: template?.name || "Deleted / Unlinked Template",
      launchedById: parent.createdBy ? String(parent.createdBy) : null,
      launchedByName: formatDisplayName(userMap.get(String(parent.createdBy))),
      ownerName: formatDisplayName(userMap.get(String(parent.assignedTo))),
      priority: parent.priority || "medium",
      startedAt: parent.createdAt,
      dueDate: parent.dueDate,
      originalDueDate: baselineDue,
      completedAt,
      status: instanceStatus,
      totalSteps,
      completedSteps: completedCount,
      openSteps: openCount,
      inProgressSteps: inProgressCount,
      onHoldSteps: onHoldCount,
      cancelledSteps: cancelledCount,
      progressPct,
      overdueStepCount,
      isOverdue,
      overdueDays,
      isOnTime,
      isRisk: Boolean(parent.isRisk) || riskStepCount > 0,
      riskLevel: highestRisk,
      riskStepCount,
      bottleneckStep: instanceStatus === "Completed" || instanceStatus === "Cancelled" ? null : bottleneckStep,
      cycleTimeHours: cycleTimeHours !== null ? round1(cycleTimeHours) : null,
      blockedHours: round1(blockedHoursTotal),
      reworkCount,
      extensionCount,
      steps: enrichedSteps,
    };
  });

  return {
    scope,
    start,
    end,
    visibleTemplates,
    instances,
    userMap,
    now,
  };
}

/**
 * GET /api/reports/process-builder
 * Returns full Process Builder monitoring dashboard analytics.
 */
export const getProcessBuilderReport = async (req, res) => {
  try {
    const { scope, start, end, visibleTemplates, instances, userMap } = await loadScopedProcessData(req);

    // ─── A. Template Inventory & Adoption ──────────────────────────────────
    const totalTemplates = visibleTemplates.length;
    const activeTemplates = visibleTemplates.filter((t) => (t.status || "Active") === "Active").length;
    const draftTemplates = visibleTemplates.filter((t) => t.status === "Draft").length;
    const archivedTemplates = visibleTemplates.filter((t) => t.status === "Archived").length;
    const totalTemplateSteps = visibleTemplates.reduce((sum, t) => sum + (Array.isArray(t.steps) ? t.steps.length : 0), 0);
    const avgStepsPerTemplate = totalTemplates > 0 ? round1(totalTemplateSteps / totalTemplates) : 0;
    const templatesWithForms = visibleTemplates.filter(
      (t) => Array.isArray(t.steps) && t.steps.some((s) => s?.formId && s.formId !== "none")
    ).length;

    const templateStatsMap = new Map();
    for (const t of visibleTemplates) {
      templateStatsMap.set(String(t._id), {
        id: String(t._id),
        name: t.name,
        status: t.status || "Active",
        stepsCount: Array.isArray(t.steps) ? t.steps.length : 0,
        createdAt: t.createdAt,
        launched: 0,
        running: 0,
        notStarted: 0,
        onHold: 0,
        completed: 0,
        cancelled: 0,
        overdue: 0,
        cycleTimes: [],
      });
    }

    // Step type distribution across templates
    const stepTypeCounts = { Regular: 0, Approval: 0, Milestone: 0, Email: 0 };
    for (const t of visibleTemplates) {
      for (const s of t.steps || []) {
        const type = String(s?.taskType || s?.subtaskType || "Regular").toLowerCase();
        if (type === "approval") stepTypeCounts.Approval++;
        else if (type === "milestone") stepTypeCounts.Milestone++;
        else if (type === "email") stepTypeCounts.Email++;
        else stepTypeCounts.Regular++;
      }
    }

    // ─── B. Instance Lifecycle & Execution Health ──────────────────────────
    let notStarted = 0;
    let running = 0;
    let completed = 0;
    let onHold = 0;
    let cancelled = 0;
    let overdueRunning = 0;
    let riskRuns = 0;
    let onTimeCompleted = 0;
    let totalSteps = 0;
    let completedSteps = 0;
    let overdueSteps = 0;
    let deadlineExtensions = 0;
    let reworkEvents = 0;
    let totalBlockedHours = 0;
    const cycleTimes = [];

    const agingCounts = {
      "1-2 days": 0,
      "3-5 days": 0,
      "6-10 days": 0,
      "11-20 days": 0,
      "21+ days": 0,
    };

    const riskLevels = { low: 0, medium: 0, high: 0 };
    const riskItems = [];

    // Bottleneck aggregation maps
    const stepBottleneckMap = new Map();
    const stepTypeStats = {
      regular: { count: 0, completed: 0, overdue: 0, hours: [] },
      approval: { count: 0, completed: 0, overdue: 0, hours: [] },
      milestone: { count: 0, completed: 0, overdue: 0, hours: [] },
      email: { count: 0, completed: 0, overdue: 0, hours: [] },
    };

    // Approvals, Emails, Forms
    const approvals = { total: 0, pending: 0, approved: 0, rejected: 0, autoApproved: 0, decisionHours: [] };
    const pendingApproversMap = new Map();
    const emails = { total: 0, sent: 0, pending: 0, totalSends: 0, autoCompleteEnabled: 0, completed: 0 };
    const forms = { totalAttached: 0, notStarted: 0, inProgress: 0, submitted: 0, turnaroundHours: [] };

    // People Accountability
    const launcherMap = new Map();
    const assigneeMap = new Map();

    // Trend buckets
    const rangeDays = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
    const bucketMode = rangeDays <= 35 ? "day" : rangeDays <= 120 ? "week" : "month";
    const getBucketKey = (date) => {
      const d = new Date(date);
      if (Number.isNaN(d.getTime())) return null;
      if (bucketMode === "month") {
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
      }
      if (bucketMode === "week") {
        const day = d.getDay();
        const diff = d.getDate() - day + (day === 0 ? -6 : 1);
        const monday = new Date(d.getFullYear(), d.getMonth(), diff);
        return monday.toISOString().slice(0, 10);
      }
      return d.toISOString().slice(0, 10);
    };
    const trendMap = new Map();

    for (const inst of instances) {
      if (inst.status === "Not Started") notStarted++;
      else if (inst.status === "Running") running++;
      else if (inst.status === "Completed") {
        completed++;
        if (inst.isOnTime) onTimeCompleted++;
        if (inst.cycleTimeHours !== null) cycleTimes.push(inst.cycleTimeHours);
      } else if (inst.status === "On Hold") onHold++;
      else if (inst.status === "Cancelled") cancelled++;

      if (inst.isOverdue) {
        overdueRunning++;
        agingCounts[getAgingBucket(inst.overdueDays)]++;
      }

      if (inst.isRisk) {
        riskRuns++;
        const lvl = inst.riskLevel === "high" ? "high" : inst.riskLevel === "medium" ? "medium" : "low";
        riskLevels[lvl]++;
        riskItems.push({
          id: inst.id,
          processName: inst.processName,
          templateName: inst.templateName,
          status: inst.status,
          riskLevel: lvl,
          riskStepCount: inst.riskStepCount,
          ownerName: inst.ownerName,
          overdueDays: inst.overdueDays,
          dueDate: inst.dueDate,
        });
      }

      totalSteps += inst.totalSteps;
      completedSteps += inst.completedSteps;
      overdueSteps += inst.overdueStepCount;
      deadlineExtensions += inst.extensionCount;
      reworkEvents += inst.reworkCount;
      totalBlockedHours += inst.blockedHours;

      // Template stats
      if (inst.templateId && templateStatsMap.has(inst.templateId)) {
        const ts = templateStatsMap.get(inst.templateId);
        ts.launched++;
        if (inst.status === "Running") ts.running++;
        else if (inst.status === "Not Started") ts.notStarted++;
        else if (inst.status === "On Hold") ts.onHold++;
        else if (inst.status === "Completed") ts.completed++;
        else if (inst.status === "Cancelled") ts.cancelled++;
        if (inst.isOverdue) ts.overdue++;
        if (inst.cycleTimeHours !== null) ts.cycleTimes.push(inst.cycleTimeHours);
      }

      // Launcher leaderboard
      const lKey = inst.launchedById || "unknown";
      if (!launcherMap.has(lKey)) {
        launcherMap.set(lKey, { name: inst.launchedByName, launched: 0, completed: 0, running: 0, overdue: 0 });
      }
      const lEntry = launcherMap.get(lKey);
      lEntry.launched++;
      if (inst.status === "Completed") lEntry.completed++;
      if (inst.status === "Running" || inst.status === "On Hold" || inst.status === "Not Started") lEntry.running++;
      if (inst.isOverdue) lEntry.overdue++;

      // Trend buckets
      const launchBucket = getBucketKey(inst.startedAt);
      if (launchBucket) {
        if (!trendMap.has(launchBucket)) trendMap.set(launchBucket, { date: launchBucket, launched: 0, completed: 0 });
        trendMap.get(launchBucket).launched++;
      }
      if (inst.completedAt) {
        const compBucket = getBucketKey(inst.completedAt);
        if (compBucket) {
          if (!trendMap.has(compBucket)) trendMap.set(compBucket, { date: compBucket, launched: 0, completed: 0 });
          trendMap.get(compBucket).completed++;
        }
      }

      // Per-step aggregations
      for (const st of inst.steps) {
        const tType = ["regular", "approval", "milestone", "email"].includes(st.taskType) ? st.taskType : "regular";
        stepTypeStats[tType].count++;
        if (st.normalizedStatus === "completed") stepTypeStats[tType].completed++;
        if (st.isOverdue) stepTypeStats[tType].overdue++;
        if (st.totalHours !== null) stepTypeStats[tType].hours.push(st.totalHours);

        // Bottleneck map keyed by template + step title
        const bKey = `${inst.templateName}::${st.title}`;
        if (!stepBottleneckMap.has(bKey)) {
          stepBottleneckMap.set(bKey, {
            stepName: st.title,
            templateName: inst.templateName,
            taskType: tType,
            count: 0,
            waitHours: [],
            execHours: [],
            totalHours: [],
            overdueCount: 0,
            reworkCount: 0,
          });
        }
        const bEntry = stepBottleneckMap.get(bKey);
        bEntry.count++;
        if (st.waitHours !== null) bEntry.waitHours.push(st.waitHours);
        if (st.execHours !== null) bEntry.execHours.push(st.execHours);
        if (st.totalHours !== null) bEntry.totalHours.push(st.totalHours);
        if (st.isOverdue) bEntry.overdueCount++;
        bEntry.reworkCount += st.reworkCount;

        // Assignee workload
        const aKey = st.assigneeId || "unassigned";
        if (!assigneeMap.has(aKey)) {
          assigneeMap.set(aKey, { name: st.assigneeName, total: 0, active: 0, completed: 0, overdue: 0, onTime: 0 });
        }
        const aEntry = assigneeMap.get(aKey);
        aEntry.total++;
        if (st.normalizedStatus === "completed") {
          aEntry.completed++;
          const base = st.originalDueDate || st.dueDate;
          if (!base || !st.completedAt || new Date(st.completedAt) <= new Date(base)) aEntry.onTime++;
        } else if (st.normalizedStatus !== "cancelled") {
          aEntry.active++;
        }
        if (st.isOverdue) aEntry.overdue++;

        // Approvals
        if (st.isApprovalTask) {
          approvals.total++;
          const aStatus = String(st.approvalStatus || "pending").toLowerCase();
          if (aStatus === "approved") approvals.approved++;
          else if (aStatus === "rejected") approvals.rejected++;
          else if (aStatus === "auto_approved") approvals.autoApproved++;
          else {
            approvals.pending++;
            for (const appId of st.approvers || []) {
              const key = String(appId);
              const name = formatDisplayName(userMap.get(key), "Approver");
              pendingApproversMap.set(key, {
                name,
                pendingCount: (pendingApproversMap.get(key)?.pendingCount || 0) + 1,
              });
            }
          }
          if (Array.isArray(st.approvalDecisions)) {
            for (const d of st.approvalDecisions) {
              const h = hoursBetween(st.createdAt, d?.decidedAt);
              if (h !== null) approvals.decisionHours.push(h);
            }
          }
        }

        // Email steps
        if (tType === "email") {
          emails.total++;
          const sends = Number(st.emailConfig?.sendCount || 0);
          emails.totalSends += sends;
          if (sends > 0 || st.emailConfig?.lastSentAt) emails.sent++;
          else emails.pending++;
          if (st.emailConfig?.autoComplete) emails.autoCompleteEnabled++;
          if (st.normalizedStatus === "completed") emails.completed++;
        }

        // Form attachments
        if (st.hasForm) {
          forms.totalAttached++;
          const fStatus = String(st.formStatus || "NOT_STARTED").toUpperCase();
          if (fStatus === "SUBMITTED") {
            forms.submitted++;
            const th = hoursBetween(st.createdAt, st.formSubmittedAt);
            if (th !== null) forms.turnaroundHours.push(th);
          } else if (fStatus === "IN_PROGRESS") {
            forms.inProgress++;
          } else {
            forms.notStarted++;
          }
        }
      }
    }

    const totalLaunched = instances.length;
    const denominator = Math.max(0, totalLaunched - cancelled);
    const completionRate = denominator > 0 ? round1((completed / denominator) * 100) : 0;
    const onTimeRate = completed > 0 ? round1((onTimeCompleted / completed) * 100) : 0;
    const avgCycleTimeHours =
      cycleTimes.length > 0 ? round1(cycleTimes.reduce((a, b) => a + b, 0) / cycleTimes.length) : 0;

    // Template adoption & unused templates
    const templateStatsList = Array.from(templateStatsMap.values()).map((ts) => {
      const denom = Math.max(0, ts.launched - ts.cancelled);
      return {
        id: ts.id,
        name: ts.name,
        status: ts.status,
        stepsCount: ts.stepsCount,
        createdAt: ts.createdAt,
        launched: ts.launched,
        running: ts.running,
        notStarted: ts.notStarted,
        onHold: ts.onHold,
        completed: ts.completed,
        cancelled: ts.cancelled,
        overdue: ts.overdue,
        completionRate: denom > 0 ? round1((ts.completed / denom) * 100) : 0,
        avgCycleTimeHours:
          ts.cycleTimes.length > 0
            ? round1(ts.cycleTimes.reduce((a, b) => a + b, 0) / ts.cycleTimes.length)
            : 0,
      };
    });

    const topTemplates = [...templateStatsList]
      .filter((t) => t.launched > 0)
      .sort((a, b) => b.launched - a.launched)
      .slice(0, 10);

    const unusedTemplatesList = templateStatsList
      .filter((t) => t.status === "Active" && t.launched === 0)
      .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

    // Step bottlenecks sorted by avgTotalHours desc, then overdueCount desc
    const avgArr = (arr) => (arr.length > 0 ? round1(arr.reduce((a, b) => a + b, 0) / arr.length) : 0);
    const stepBottlenecks = Array.from(stepBottleneckMap.values())
      .map((b) => ({
        stepName: b.stepName,
        templateName: b.templateName,
        taskType: b.taskType,
        count: b.count,
        avgWaitHours: avgArr(b.waitHours),
        avgExecHours: avgArr(b.execHours),
        avgTotalHours: avgArr(b.totalHours),
        overdueCount: b.overdueCount,
        reworkCount: b.reworkCount,
      }))
      .sort((a, b) => b.avgTotalHours - a.avgTotalHours || b.overdueCount - a.overdueCount)
      .slice(0, 10);

    const stepTypeCycleTime = Object.entries(stepTypeStats).map(([taskType, st]) => ({
      taskType: taskType.charAt(0).toUpperCase() + taskType.slice(1),
      count: st.count,
      completed: st.completed,
      overdueCount: st.overdue,
      avgHours: avgArr(st.hours),
      completionRate: st.count > 0 ? round1((st.completed / st.count) * 100) : 0,
    }));

    // Distribution arrays
    const pct = (val, total) => (total > 0 ? round1((val / total) * 100) : 0);
    const instanceStatusDistribution = [
      { name: "Not Started", value: notStarted, percentage: pct(notStarted, totalLaunched), color: "#6366f1" },
      { name: "Running", value: running, percentage: pct(running, totalLaunched), color: "#3b82f6" },
      { name: "Completed", value: completed, percentage: pct(completed, totalLaunched), color: "#10b981" },
      { name: "On Hold", value: onHold, percentage: pct(onHold, totalLaunched), color: "#f59e0b" },
      { name: "Cancelled", value: cancelled, percentage: pct(cancelled, totalLaunched), color: "#6b7280" },
    ].filter((item) => item.value > 0 || totalLaunched === 0);

    const templateStatusDistribution = [
      { name: "Active", value: activeTemplates, color: "#10b981" },
      { name: "Draft", value: draftTemplates, color: "#f59e0b" },
      { name: "Archived", value: archivedTemplates, color: "#6b7280" },
    ].filter((item) => item.value > 0 || totalTemplates === 0);

    const stepTypeDistribution = Object.entries(stepTypeCounts)
      .map(([name, value]) => ({ name, value }))
      .filter((item) => item.value > 0);

    const launchCompletionTrend = Array.from(trendMap.values()).sort((a, b) => a.date.localeCompare(b.date));

    const overdueAgingBuckets = Object.entries(agingCounts).map(([bucket, count]) => ({ bucket, count }));

    // Best-effort quota usage for Admin / current user
    let quota = null;
    try {
      const licenseInfo = await licenseService.getUserLicenseInfo(scope.userId);
      const usage = licenseInfo?.usage || {};
      const pick = (code) => {
        const entry = usage[code];
        if (!entry) return null;
        return {
          used: entry.used ?? 0,
          limit: entry.limit ?? -1,
          remaining: entry.remaining ?? -1,
          percentage: entry.percentage ?? 0,
          isUnlimited: Boolean(entry.isUnlimited || entry.limit === -1),
        };
      };
      const pc = pick("PROC_CREATE");
      const pl = pick("PROC_LAUNCH");
      if (pc || pl) quota = { PROC_CREATE: pc, PROC_LAUNCH: pl };
    } catch {
      // Never fail report if license quota lookup errors
    }

    const accessLevel = scope.isAdmin ? "admin" : scope.isManager ? "manager" : "individual";

    // Sanitize recent instances (strip raw Mongoose docs)
    const sanitizeInstance = (inst) => ({
      id: inst.id,
      processName: inst.processName,
      templateId: inst.templateId,
      templateName: inst.templateName,
      launchedByName: inst.launchedByName,
      ownerName: inst.ownerName,
      priority: inst.priority,
      startedAt: inst.startedAt,
      dueDate: inst.dueDate,
      completedAt: inst.completedAt,
      status: inst.status,
      totalSteps: inst.totalSteps,
      completedSteps: inst.completedSteps,
      progressPct: inst.progressPct,
      overdueStepCount: inst.overdueStepCount,
      isOverdue: inst.isOverdue,
      overdueDays: inst.overdueDays,
      isOnTime: inst.isOnTime,
      isRisk: inst.isRisk,
      riskLevel: inst.riskLevel,
      bottleneckStep: inst.bottleneckStep,
      cycleTimeHours: inst.cycleTimeHours,
      blockedHours: inst.blockedHours,
      reworkCount: inst.reworkCount,
      extensionCount: inst.extensionCount,
      steps: inst.steps.map(({ raw, ...rest }) => rest),
    });

    return res.json({
      success: true,
      data: {
        kpis: {
          totalTemplates,
          activeTemplates,
          draftTemplates,
          archivedTemplates,
          unusedTemplates: unusedTemplatesList.length,
          avgStepsPerTemplate,
          templatesWithForms,
          totalLaunched,
          notStarted,
          running,
          completed,
          onHold,
          cancelled,
          overdueRunning,
          completionRate,
          onTimeRate,
          avgCycleTimeHours,
          riskRuns,
          totalSteps,
          completedSteps,
          overdueSteps,
          deadlineExtensions,
          reworkEvents,
          totalBlockedHours: round1(totalBlockedHours),
          totalTasks: totalLaunched, // compatibility with Real Data badge
        },
        templateStatusDistribution,
        instanceStatusDistribution,
        stepTypeDistribution,
        launchCompletionTrend,
        topTemplates,
        templateStatsList,
        unusedTemplatesList,
        stepBottlenecks,
        stepTypeCycleTime,
        overdueAgingBuckets,
        riskBreakdown: {
          totalRiskInstances: riskRuns,
          ...riskLevels,
          items: riskItems.sort((a, b) => b.overdueDays - a.overdueDays).slice(0, 15),
        },
        approvals: {
          total: approvals.total,
          pending: approvals.pending,
          approved: approvals.approved,
          rejected: approvals.rejected,
          autoApproved: approvals.autoApproved,
          avgDecisionHours: avgArr(approvals.decisionHours),
          topPendingApprovers: Array.from(pendingApproversMap.values())
            .sort((a, b) => b.pendingCount - a.pendingCount)
            .slice(0, 5),
        },
        emails,
        forms: {
          totalAttached: forms.totalAttached,
          notStarted: forms.notStarted,
          inProgress: forms.inProgress,
          submitted: forms.submitted,
          complianceRate: forms.totalAttached > 0 ? round1((forms.submitted / forms.totalAttached) * 100) : 0,
          avgTurnaroundHours: avgArr(forms.turnaroundHours),
        },
        people: {
          topLaunchers: Array.from(launcherMap.values())
            .sort((a, b) => b.launched - a.launched)
            .slice(0, 10),
          assigneeWorkload: Array.from(assigneeMap.values())
            .map((a) => ({
              ...a,
              onTimeRate: a.completed > 0 ? round1((a.onTime / a.completed) * 100) : 0,
            }))
            .sort((a, b) => b.active - a.active || b.overdue - a.overdue)
            .slice(0, 10),
        },
        quota,
        templatesFilterList: visibleTemplates.map((t) => ({
          id: String(t._id),
          name: t.name,
          status: t.status || "Active",
        })),
        recentInstances: instances.slice(0, 50).map(sanitizeInstance),
        scope: {
          accessLevel,
          totalAccessibleUsers: scope.accessibleUserIds.length,
        },
      },
    });
  } catch (error) {
    console.error("Error fetching Process Builder report:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch Process Builder report",
      error: error.message,
    });
  }
};

/**
 * GET /api/reports/process-builder/instances
 * Returns paginated, filterable, searchable Process Builder instances for drill-down table.
 */
export const getProcessBuilderInstances = async (req, res) => {
  try {
    const { instanceStatus, search, overdueOnly, riskOnly, page = "1", limit = "15" } = req.query;
    const { instances } = await loadScopedProcessData(req);

    let filtered = instances;

    if (instanceStatus && instanceStatus !== "all") {
      if (instanceStatus === "Overdue") {
        filtered = filtered.filter((i) => i.isOverdue);
      } else {
        filtered = filtered.filter((i) => i.status.toLowerCase() === String(instanceStatus).toLowerCase());
      }
    }

    if (String(overdueOnly) === "true") {
      filtered = filtered.filter((i) => i.isOverdue);
    }

    if (String(riskOnly) === "true") {
      filtered = filtered.filter((i) => i.isRisk);
    }

    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      filtered = filtered.filter(
        (i) =>
          (i.processName || "").toLowerCase().includes(q) ||
          (i.templateName || "").toLowerCase().includes(q) ||
          (i.launchedByName || "").toLowerCase().includes(q) ||
          (i.ownerName || "").toLowerCase().includes(q) ||
          (i.bottleneckStep || "").toLowerCase().includes(q)
      );
    }

    const total = filtered.length;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 15));
    const startIdx = (pageNum - 1) * limitNum;
    const paged = filtered.slice(startIdx, startIdx + limitNum).map((inst) => ({
      id: inst.id,
      processName: inst.processName,
      templateId: inst.templateId,
      templateName: inst.templateName,
      launchedByName: inst.launchedByName,
      ownerName: inst.ownerName,
      priority: inst.priority,
      startedAt: inst.startedAt,
      dueDate: inst.dueDate,
      completedAt: inst.completedAt,
      status: inst.status,
      totalSteps: inst.totalSteps,
      completedSteps: inst.completedSteps,
      progressPct: inst.progressPct,
      overdueStepCount: inst.overdueStepCount,
      isOverdue: inst.isOverdue,
      overdueDays: inst.overdueDays,
      isOnTime: inst.isOnTime,
      isRisk: inst.isRisk,
      riskLevel: inst.riskLevel,
      bottleneckStep: inst.bottleneckStep,
      cycleTimeHours: inst.cycleTimeHours,
      blockedHours: inst.blockedHours,
      reworkCount: inst.reworkCount,
      extensionCount: inst.extensionCount,
      steps: inst.steps.map(({ raw, ...rest }) => rest),
    }));

    return res.json({
      success: true,
      data: {
        instances: paged,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          totalPages: Math.max(1, Math.ceil(total / limitNum)),
        },
      },
    });
  } catch (error) {
    console.error("Error fetching Process Builder instances:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch Process Builder instances",
      error: error.message,
    });
  }
};
