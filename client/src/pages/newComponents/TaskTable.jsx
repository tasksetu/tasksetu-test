import React from "react";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import TaskStatusDropdown from "./TaskStatusDropdown";
import TaskActionsDropdown from "./TaskActionsDropdown";
import SubtaskActionsDropdown from "./SubtaskActionsDropdown";
import {
  getTaskType,
  getTaskColorCode,
  getPriorityBadge,
  canEditTaskStatus,
  canMarkAsCompleted,
  canEditTaskTitle,
} from "../../utils/taskHelpers";
import CreatorRoleIcon from "@/components/common/CreatorRoleIcon";
import {
  ClockAlert,
  ClockAlertIcon,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Check,
  Flag,
  Target,
  ShieldCheck,
  CheckSquare,
  Mail,
} from "lucide-react";

const getApprovalTaskStatusInfo = (item, parentSubtasks = []) => {
  if (!item) return { label: "Pending", color: "#eab308" };

  const lastCycle =
    Array.isArray(item.approvalCycles) && item.approvalCycles.length > 0
      ? item.approvalCycles[item.approvalCycles.length - 1]
      : null;

  const isTerminated =
    item.status === "CANCELLED" ||
    item.approvalStatus === "rejected" ||
    lastCycle?.actionTaken === "terminate_process";

  const isApproved =
    item.approvalStatus === "approved" ||
    item.status === "DONE" ||
    item.status === "completed";

  if (isTerminated) {
    return {
      label: "Terminated",
      color: "#dc2626",
    };
  }

  if (isApproved) {
    return {
      label: "Approved",
      color: "#16a34a",
    };
  }

  // Check if re-initiated and whether context step is still in progress or completed
  if (lastCycle?.actionTaken === "reinitiate_context_step") {
    // 🎯 If DB approval cycle or item is marked contextStepCompleted or isResolved, show Pending!
    if (
      item.contextStepCompleted === true ||
      lastCycle.isResolved === true ||
      lastCycle.contextStepCompleted === true
    ) {
      return {
        label: "Pending",
        color: "#eab308",
      };
    }
    let sublist = parentSubtasks;
    if (
      (!sublist || sublist.length === 0) &&
      Array.isArray(item.parentTask?.subtasks)
    ) {
      sublist = item.parentTask.subtasks;
    }

    let targetSt = null;
    if (
      lastCycle.reinitiatedSubtaskId &&
      Array.isArray(sublist) &&
      sublist.length > 0
    ) {
      targetSt = sublist.find(
        (st) =>
          String(st._id || st.id || "") ===
          String(lastCycle.reinitiatedSubtaskId),
      );
    }

    if (
      !targetSt &&
      typeof item.contextTaskId === "object" &&
      item.contextTaskId !== null
    ) {
      targetSt = item.contextTaskId;
    }
    if (
      !targetSt &&
      typeof item.contextTask === "object" &&
      item.contextTask !== null
    ) {
      targetSt = item.contextTask;
    }

    if (targetSt) {
      const stStatus = String(targetSt.status || "").toUpperCase();
      const isContextStepDone = stStatus === "DONE" || stStatus === "COMPLETED";

      // ✅ If the context step has been re-completed, show Pending for Cycle N+1!
      if (isContextStepDone) {
        return {
          label: "Pending",
          color: "#eab308",
        };
      }
    }

    // 🎯 Fallback for subtask visibility filtering:
    // If targetSt is not directly in this user's list, but sublist has a completed context subtask:
    if (!targetSt && Array.isArray(sublist)) {
      const completedContextSt = sublist.find(
        (st) =>
          !st.isApprovalTask &&
          st.taskType !== "approval" &&
          ["DONE", "COMPLETED"].includes(String(st.status || "").toUpperCase()),
      );
      if (completedContextSt) {
        return {
          label: "Pending",
          color: "#eab308",
        };
      }
    }

    // Whether targetSt is found in this user's visible list or not, as long as it's not resolved/completed, show Re-initiated (Cycle N)!
    return {
      label: lastCycle?.cycleNumber
        ? `Re-initiated (Cycle ${lastCycle.cycleNumber})`
        : "Re-initiated",
      color: "#d97706",
    };
  }

  const rawStatus = String(item.status || "").toUpperCase();
  if (rawStatus === "OPEN") {
    return {
      label: "Open",
      color: "#6c757d",
    };
  }

  return {
    label: "Pending",
    color: "#eab308",
  };
};

const TaskTable = React.memo(function TaskTable({
  paginatedTasks,
  statusSort,
  onStatusSortToggle,
  expandedTasks,
  editingTaskId,
  editingTitle,
  setEditingTitle,
  handleTaskTitleClick,
  handleTitleSave,
  handleTitleCancel,
  handleTitleKeyDown,
  editingSubtaskId,
  editingSubtaskTitle,
  setEditingSubtaskTitle,
  handleSubtaskTitleClick,
  handleSubtaskTitleSave,
  handleSubtaskTitleCancel,
  handleSubtaskTitleKeyDown,
  handleToggleTaskExpansion,
  handleNavigateToTask,
  handleSubtaskStatusChange,
  handleSnoozeTask,
  handleMarkAsRisk,
  handleQuickMarkAsDone,
  handleDeleteTask,
  handleBulkDeleteTasks,
  handleEditSubtask,
  handleDeleteSubtask,
  selectedTasks,
  companyStatuses,
  taskPriorities,
  currentUser,
  snoozedTasks,
  getTaskStatus,
  canEditTaskStatusFn,
  canMarkAsCompletedFn,
  applyTaskStatusUpdateFromDropdown,
}) {
  const truncateTitle = (title) => {
    if (!title) return "";
    return title.length > 30 ? title.substring(0, 30) + "..." : title;
  };

  const MONTH_NAMES = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
  const formatDateTime = (dateStr) => {
    if (!dateStr) return "-";
    const str = String(dateStr).trim();
    const hasTimezone =
      /[Zz]$|(T\d{2}:\d{2}(:\d{2})?(\.[0-9]+)?[+-]\d{2}:?\d{2})$/.test(str);
    const d = new Date(hasTimezone ? str : str + "Z");
    if (isNaN(d.getTime())) return "-";

    const day = d.getUTCDate();
    const month = MONTH_NAMES[d.getUTCMonth()];
    const year = d.getUTCFullYear();
    const utcH = d.getUTCHours();
    const utcM = d.getUTCMinutes();
    const ampm = utcH >= 12 ? "PM" : "AM";
    const hour12 = utcH % 12 || 12;
    const minStr = utcM.toString().padStart(2, "0");

    return `${day} ${month} ${year} at ${hour12}:${minStr} ${ampm}`;
  };

  // For recurring tasks: show date from dueDate (or startDate) + time from recurringConfig.startTime.
  // Pass overrideDateStr to use a different date (e.g. nextDueDate) while still using startTime.
  // For regular tasks: fall back to formatDateTime.
  const getTaskDisplayDueDate = (task, overrideDateStr) => {
    if (task?.isRecurring && task?.recurringConfig?.startTime) {
      const dateStr =
        overrideDateStr || task.dueDate || task.recurringConfig?.startDate;
      if (!dateStr) return "-";
      const str = String(dateStr).trim();
      const hasTimezone =
        /[Zz]$|(T\d{2}:\d{2}(:\d{2})?(\.[0-9]+)?[+-]\d{2}:?\d{2})$/.test(str);
      const d = new Date(hasTimezone ? str : str + "Z");
      if (isNaN(d.getTime())) return "-";

      const day = d.getUTCDate();
      const month = MONTH_NAMES[d.getUTCMonth()];
      const year = d.getUTCFullYear();

      // Parse "HH:mm" startTime
      const [hStr, mStr] = task.recurringConfig.startTime.split(":");
      const h = parseInt(hStr, 10);
      const m = parseInt(mStr, 10) || 0;
      const ampm = h >= 12 ? "PM" : "AM";
      const hour12 = h % 12 || 12;
      const minStr = m.toString().padStart(2, "0");

      return `${day} ${month} ${year} at ${hour12}:${minStr} ${ampm}`;
    }
    return formatDateTime(overrideDateStr || task?.dueDate);
  };

  // Helper function to check if task is overdue
  // The backend stores the user's local time directly as UTC (no timezone conversion).
  // So we compare dueDate against a "displayNow" that also uses local time as UTC,
  // keeping both sides on the same convention.
  const getDisplayNow = () => {
    const now = new Date();
    return new Date(
      Date.UTC(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        now.getHours(),
        now.getMinutes(),
        now.getSeconds(),
      ),
    );
  };

  const isTaskOverdue = (task) => {
    if (!task?.dueDate) return false;
    const status = (task.status || "").toUpperCase();
    // Completed or cancelled tasks are NEVER overdue
    if (status === "DONE" || status === "COMPLETED" || status === "CANCELLED") {
      return false;
    }
    return new Date(task.dueDate) < getDisplayNow();
  };

  return (
    <div className="card p-0 flex-1 flex flex-col min-h-0 border-b-0 rounded-md overflow-hidden">
      <Table
        wrapperClassName="w-full flex-1 overflow-auto scroll-container scrollbar-hide rounded-md"
        className="w-full"
      >
        <TableHeader className="sticky top-0 z-[50] bg-white shadow-sm">
          <TableRow style={{ borderLeft: "4px solid transparent" }}>
            <TableHead className="px-6 py-2 text-left text-xs font-medium text-gray-900 uppercase tracking-wider text-nowrap sticky top-0 bg-white z-[50] w-[320px] min-w-[320px] max-w-[320px]">
              Task
            </TableHead>
            <TableHead className="px-6 py-2 text-left text-xs font-medium text-gray-900 uppercase tracking-wider text-nowrap sticky top-0 bg-white z-[50]">
              Assignee
            </TableHead>
            <TableHead
              className="px-6 py-2 text-left text-xs font-medium text-gray-900 uppercase tracking-wider text-nowrap sticky top-0 bg-white z-[50] cursor-pointer select-none hover:bg-gray-50 transition-colors"
              onClick={onStatusSortToggle}
            >
              <div className="flex items-center gap-1">
                Status
                <ArrowUpDown
                  className={`w-3.5 h-3.5 inline-block ${statusSort !== "none" ? "text-blue-600 font-bold" : "text-gray-400"}`}
                />
              </div>
            </TableHead>
            <TableHead className="px-6 py-2 text-left text-xs font-medium text-gray-900 uppercase tracking-wider text-nowrap sticky top-0 bg-white z-[50]">
              Priority
            </TableHead>
            <TableHead className="px-6 py-2 text-left text-xs font-medium text-gray-900 uppercase tracking-wider text-nowrap sticky top-0 bg-white z-[50]">
              Due Date-Time
            </TableHead>
            <TableHead className="px-6 py-2 text-left text-xs font-medium text-gray-900 uppercase tracking-wider text-nowrap sticky top-0 bg-white z-[50]">
              Progress
            </TableHead>
            <TableHead className="px-6 py-2 text-left text-xs font-medium text-gray-900 uppercase tracking-wider text-nowrap sticky top-0 bg-white z-[50]">
              Tags
            </TableHead>
            <TableHead className="px-6 py-2 text-left text-xs font-medium text-gray-900 uppercase tracking-wider text-nowrap sticky top-0 bg-white z-[50]">
              Task Type
            </TableHead>
            <TableHead className="px-6 py-2 text-left text-xs font-medium text-gray-900 uppercase tracking-wider text-nowrap sticky top-0 right-0 bg-white z-[60] shadow-[-4px_4px_6px_-2px_rgba(0,0,0,0.08)]">
              Actions
            </TableHead>
          </TableRow>
        </TableHeader>

        <TableBody className="isolate">
          {paginatedTasks.map((task) => {
            const isOverdueTask = isTaskOverdue(task);

            return (
              <React.Fragment key={task.id}>
                {/* Main Task Row */}
                <TableRow
                  className={`hover:bg-gray-50 transition-colors cursor-pointer${
                    isOverdueTask ? " bg-red-50" : ""
                  }${selectedTasks.includes(task.id) ? " bg-blue-50" : ""}`}
                  onClick={() => handleNavigateToTask(task.id || task._id)}
                >
                  {/* Task Title Cell */}
                  <TableCell
                    className="px-6 py-1.5 text-nowrap w-[320px] min-w-[320px] max-w-[320px] overflow-hidden"
                    style={{
                      borderLeft: `4px solid ${getTaskColorCode(task, companyStatuses)}`,
                    }}
                  >
                    <div className="font-medium text-gray-900 min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        {/* Expand Button - Shows for Subtasks OR Recurring Instances */}
                        {(task.subtasks?.length > 0 ||
                          (task.hasRecurringInstances &&
                            task.recurringInstances?.length > 0)) && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleTaskExpansion(task.id);
                            }}
                            className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800 cursor-pointer hover:bg-blue-200 gap-1 shrink-0"
                            title={
                              expandedTasks.has(task.id) ? "Collapse" : "Expand"
                            }
                          >
                            <svg
                              width="24"
                              height="24"
                              viewBox="0 0 24 24"
                              fill="none"
                              xmlns="http://www.w3.org/2000/svg"
                            >
                              <circle cx="5" cy="5" r="2" fill="currentColor" />
                              <circle
                                cx="5"
                                cy="12"
                                r="2"
                                fill="currentColor"
                              />
                              <circle
                                cx="5"
                                cy="19"
                                r="2"
                                fill="currentColor"
                              />
                              <path
                                d="M5 7V10"
                                stroke="currentColor"
                                strokeWidth="2"
                              />
                              <path
                                d="M5 14V17"
                                stroke="currentColor"
                                strokeWidth="2"
                              />
                              <path
                                d="M7 12H14"
                                stroke="currentColor"
                                strokeWidth="2"
                              />
                              <path
                                d="M7 19H14"
                                stroke="currentColor"
                                strokeWidth="2"
                              />
                            </svg>
                            {/* Subtasks count */}
                            {task.subtasks?.length > 0 && (
                              <span title="Subtasks" className="text-xs">
                                {task.subtasks.length} sub
                              </span>
                            )}
                            {/* Recurring instances count +1 (include the parent/pattern task itself) */}
                            {task.hasRecurringInstances &&
                              task.recurringInstances?.length > 0 && (
                                <span
                                  title="Recurring instances"
                                  className="text-xs text-green-700"
                                >
                                  🔄 {task.recurringInstances.length + 1}
                                </span>
                              )}
                          </button>
                        )}

                        {editingTaskId === task.id ? (
                          <input
                            type="text"
                            value={editingTitle}
                            onChange={(e) => {
                              e.stopPropagation();
                              setEditingTitle(e.target.value);
                            }}
                            onBlur={() => handleTitleSave(task.id)}
                            onKeyDown={(e) => handleTitleKeyDown(e, task.id)}
                            className="w-full px-2 py-1 border border-blue-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                            autoFocus
                          />
                        ) : (
                          <>
                            <CreatorRoleIcon task={task} />
                            {task.isRecurringPattern && (
                              <span
                                className="text-green-800 cursor-default"
                                title="Recurring Task Pattern"
                              >
                                <span className="text-green-600">🔄</span>
                              </span>
                            )}
                            {task.isApprovalTask && (
                              <span
                                className="text-orange-600 cursor-default"
                                title="Approval Task"
                              >
                                ✅
                              </span>
                            )}
                            {(String(task.taskType || "").toLowerCase() ===
                              "email" ||
                              String(task.subtaskType || "").toLowerCase() ===
                                "email" ||
                              task.classification === "EMAIL") && (
                              <span
                                className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-purple-100 text-purple-700 cursor-default shrink-0"
                                title="Email Task"
                              >
                                <Mail className="w-3.5 h-3.5 text-purple-600" />
                              </span>
                            )}
                            {task.taskType === "milestone" && (
                              <span
                                className="text-purple-600 cursor-default"
                                title="Milestone"
                              >
                                🎯
                              </span>
                            )}
                            <span
                              className="cursor-pointer hover:bg-gray-50 px-2 py-1 rounded transition-all duration-200 block min-w-0 flex-1 truncate editable-task-title"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (canEditTaskTitle(task, currentUser)) {
                                  handleTaskTitleClick(task);
                                } else {
                                  handleNavigateToTask(task.id || task._id);
                                }
                              }}
                              title={
                                !canEditTaskTitle(task, currentUser)
                                  ? `${task.title}`
                                  : task.title
                              }
                            >
                              {task.isRisk && (
                                <span
                                  className="text-yellow-700 cursor-default"
                                  title={`Risk: ${task.riskLevel || "medium"}`}
                                >
                                  ⚠️
                                </span>
                              )}
                              {(snoozedTasks.has(task.id) || task.isSnooze) && (
                                <span
                                  className="text-emerald-700 cursor-default"
                                  title="Snoozed"
                                >
                                  ⏸️
                                </span>
                              )}
                              {/* {isOverdueTask && (
                              <span className="text-red-600 ml-1 text-xs font-bold">
                                [OVERDUE] 
                                <ClockAlertIcon/>
                              </span>
                            )} */}
                              {truncateTitle(task.title)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </TableCell>

                  {/* Assignee Cell */}
                  <TableCell className="px-6 py-1.5 text-nowrap">
                    <div className="flex items-center">
                      <div className="w-8 h-8 bg-gray-300 rounded-full flex items-center justify-center mr-3">
                        <span className="text-xs font-medium text-gray-600">
                          {task.assignee
                            ?.split(" ")
                            .map((n) => n[0])
                            .join("") || "UN"}
                        </span>
                      </div>
                      <span className="text-sm text-gray-900">
                        {task.assignee || "Unassigned"}
                      </span>
                    </div>
                  </TableCell>

                  {/* Status Cell */}
                  <TableCell className="px-6 py-1.5 text-nowrap text-left">
                    {task.isApprovalTask || task.taskType === "approval" ? (
                      (() => {
                        const statusInfo = getApprovalTaskStatusInfo(
                          task,
                          task.subtasks,
                        );
                        return (
                          <span
                            className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium text-white shadow-sm"
                            style={{ backgroundColor: statusInfo.color }}
                          >
                            {statusInfo.label}
                          </span>
                        );
                      })()
                    ) : (
                      <div onClick={(e) => e.stopPropagation()}>
                        <TaskStatusDropdown
                          task={task}
                          currentStatus={task.status}
                          statuses={companyStatuses}
                          onStatusChange={(newStatus, reason) =>
                            applyTaskStatusUpdateFromDropdown(
                              task.id ?? task._id,
                              newStatus,
                              reason,
                            )
                          }
                          canEdit={canEditTaskStatusFn(task, currentUser)}
                          canMarkCompleted={canMarkAsCompletedFn(task)}
                        />
                      </div>
                    )}
                  </TableCell>

                  {/* Priority Cell */}
                  <TableCell className="px-6 py-1.5 text-nowrap">
                    <span className="inline-flex items-center px-2.5 py-0.5 uppercase text-gray-900">
                      {task.priority}
                    </span>
                  </TableCell>

                  {/* Due Date-Time Cell */}
                  <TableCell className="px-6 py-2 text-sm text-gray-900 text-nowrap">
                    <div className="flex flex-col">
                      <span
                        className={
                          isOverdueTask ? "text-red-600 font-semibold" : ""
                        }
                      >
                        {getTaskDisplayDueDate(task)}
                      </span>
                      {task.nextDueDate && (
                        <span className="text-xs text-green-600 font-medium mt-0.5">
                          Next: {getTaskDisplayDueDate(task, task.nextDueDate)}
                        </span>
                      )}
                    </div>
                  </TableCell>

                  {/* Progress Cell */}
                  <TableCell className="px-6 py-1.5 text-nowrap">
                    {(() => {
                      let effectiveProgress = task.progress || 0;
                      if (task.subtasks && task.subtasks.length > 0) {
                        const total = task.subtasks.reduce((sum, st) => {
                          const isApprovedOrDone =
                            st.approvalStatus === "approved" ||
                            st.status === "DONE" ||
                            st.status === "completed";
                          const isRejectedOrCancelled =
                            st.approvalStatus === "rejected" ||
                            st.status === "CANCELLED";

                          if (isApprovedOrDone || isRejectedOrCancelled)
                            return sum + 100;
                          if (
                            typeof st.progress === "number" &&
                            st.progress > 0
                          )
                            return sum + st.progress;
                          if (
                            st.status === "INPROGRESS" ||
                            st.status === "IN_PROGRESS"
                          )
                            return sum + 50;
                          return sum;
                        }, 0);
                        effectiveProgress = Math.round(
                          total / task.subtasks.length,
                        );
                      }
                      return (
                        <div className="flex items-center gap-2">
                          <div className="w-16 bg-gray-100 h-1.5 rounded-full overflow-hidden">
                            <div
                              className={`h-full transition-all duration-300 ${
                                task.approvalStatus === "rejected"
                                  ? "bg-red-600"
                                  : task.approvalStatus === "approved"
                                    ? "bg-green-600"
                                    : "bg-blue-600"
                              }`}
                              style={{ width: `${effectiveProgress}%` }}
                            />
                          </div>
                          <span className="text-[10px] text-gray-500 min-w-[24px]">
                            {effectiveProgress}%
                          </span>
                        </div>
                      );
                    })()}
                  </TableCell>

                  {/* Tags Cell */}
                  <TableCell className="px-6 py-1.5 text-nowrap">
                    <div className="flex flex-wrap gap-1 items-center">
                      {task.tags?.length > 0 ? (
                        <>
                          {task.tags.slice(0, 2).map((tag, index) => (
                            <span
                              key={index}
                              className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-100 text-indigo-800"
                            >
                              {tag}
                            </span>
                          ))}
                          {task.tags.length > 2 && (
                            <span
                              className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700"
                              title={task.tags.join(", ")}
                            >
                              +{task.tags.length - 2} more
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-xs text-gray-400">-</span>
                      )}
                    </div>
                  </TableCell>

                  {/* Task Type Cell */}
                  <TableCell className="px-6 py-1.5 text-nowrap">
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-gray-900">
                        {task.isRecurringPattern
                          ? "Recurring Task"
                          : getTaskType(task)}
                      </span>
                      {task.source === "email" && (
                        <span
                          className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-700"
                          title="Created from email"
                        >
                          📧
                        </span>
                      )}
                    </div>
                  </TableCell>

                  {/* Actions Cell - sticky right */}
                  <TableCell className="px-6 py-1.5 text-nowrap sticky right-0 bg-white z-[60] shadow-[-4px_0_6px_-2px_rgba(0,0,0,0.08)]">
                    <div
                      className="flex items-center justify-center gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <TaskActionsDropdown
                        task={task}
                        currentUser={currentUser}
                        onSnooze={(snoozeData) =>
                          handleSnoozeTask(task.id, snoozeData)
                        }
                        onMarkAsRisk={(riskData) =>
                          handleMarkAsRisk(task.id, riskData)
                        }
                        onMarkAsDone={() => handleQuickMarkAsDone(task.id)}
                        onQuickMarkAsDone={(forceComplete) =>
                          handleQuickMarkAsDone(task.id, forceComplete)
                        }
                        onCancelApproval={(reason) =>
                          applyTaskStatusUpdateFromDropdown(
                            task.id ?? task._id,
                            "CANCELLED",
                            reason,
                          )
                        }
                        onDelete={() => handleDeleteTask(task.id)}
                        onDeleteMultiple={handleBulkDeleteTasks}
                        recurringGroupTasks={
                          task.hasRecurringInstances &&
                          task.recurringInstances?.length > 0
                            ? [...task.recurringInstances, task]
                            : undefined
                        }
                      />
                    </div>
                  </TableCell>
                </TableRow>

                {/* Subtask Rows */}
                {expandedTasks.has(task.id) &&
                  task.subtasks?.map((subtask) => {
                    const isSubtaskOverdue = isTaskOverdue(subtask);
                    return (
                      <TableRow
                        key={`subtask-${subtask.id}`}
                        className={`bg-gray-50 hover:bg-gray-100 transition-colors cursor-pointer ${
                          isSubtaskOverdue ? "bg-red-50" : ""
                        }`}
                        onClick={() =>
                          handleNavigateToTask(subtask.id || subtask._id)
                        }
                      >
                        <TableCell
                          className="px-6 py-1 w-[320px] min-w-[320px] max-w-[320px] overflow-hidden"
                          style={{ borderLeft: "4px solid transparent" }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center gap-2 pl-8 min-w-0">
                            {subtask.taskType === "approval" ||
                            subtask.isApprovalTask ? (
                              <span
                                className="inline-flex items-center justify-center w-4.5 h-4.5 rounded-[4px] bg-gradient-to-b from-emerald-400 to-emerald-600 text-white shadow-sm flex-shrink-0"
                                title="Approval Subtask"
                              >
                                <Check className="w-2.5 h-2.5 stroke-[3]" />
                              </span>
                            ) : String(subtask.taskType || "").toLowerCase() ===
                                "email" ||
                              String(
                                subtask.subtaskType || "",
                              ).toLowerCase() === "email" ||
                              subtask.classification === "EMAIL" ? (
                              <span
                                className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-purple-100 text-purple-700 flex-shrink-0"
                                title="Email Subtask"
                              >
                                <Mail className="w-3.5 h-3.5 text-purple-600" />
                              </span>
                            ) : subtask.taskType === "milestone" ||
                              subtask.isMilestone ? (
                              <span
                                className="inline-flex items-center justify-center text-base flex-shrink-0 leading-none"
                                title="Milestone Subtask"
                              >
                                🎯
                              </span>
                            ) : (
                              <span className="text-blue-500 font-bold">↳</span>
                            )}
                            <CreatorRoleIcon task={subtask} size="sm" />
                            {editingSubtaskId ===
                            (subtask._id || subtask.id) ? (
                              <input
                                type="text"
                                value={editingSubtaskTitle}
                                onChange={(e) =>
                                  setEditingSubtaskTitle(e.target.value)
                                }
                                onBlur={() =>
                                  handleSubtaskTitleSave(
                                    subtask._id || subtask.id,
                                    task._id || task.id,
                                  )
                                }
                                onKeyDown={(e) =>
                                  handleSubtaskTitleKeyDown(
                                    e,
                                    subtask._id || subtask.id,
                                    task._id || task.id,
                                  )
                                }
                                className="font-medium text-gray-800 bg-white border border-blue-300 rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500 flex-1"
                                autoFocus
                              />
                            ) : (
                              <span
                                className="font-medium text-gray-800 cursor-pointer hover:bg-gray-50 px-2 py-1 rounded transition-all duration-200 block min-w-0 flex-1 truncate"
                                onClick={() => {
                                  if (canEditTaskTitle(subtask, currentUser)) {
                                    handleSubtaskTitleClick(
                                      subtask,
                                      task._id || task.id,
                                    );
                                  } else {
                                    handleNavigateToTask(task._id || task.id);
                                  }
                                }}
                                title={
                                  !canEditTaskTitle(subtask, currentUser)
                                    ? `${subtask.title} `
                                    : subtask.title
                                }
                              >
                                {subtask.isRisk && (
                                  <span className="text-yellow-700 cursor-default">
                                    ⚠️
                                  </span>
                                )}
                                {subtask.isSnooze && (
                                  <span className="text-emerald-700 cursor-default">
                                    ⏸️
                                  </span>
                                )}
                                {isSubtaskOverdue && (
                                  <span className="text-red-600 ml-1 text-xs font-bold">
                                    [OVERDUE]
                                  </span>
                                )}
                                {truncateTitle(subtask.title)}
                              </span>
                            )}
                          </div>
                          <div
                            className="text-xs text-gray-500 pl-7 truncate max-w-[190px]"
                            title={`Sub-task of "${task.title}"`}
                          >
                            Sub-task of "{task.title}"
                          </div>
                        </TableCell>

                        <TableCell className="px-6 py-1.5">
                          <div className="flex items-center">
                            <div className="w-6 h-6 bg-gray-300 rounded-full flex items-center justify-center mr-2">
                              <span className="text-xs font-medium text-gray-600">
                                {subtask.assignee
                                  ?.split(" ")
                                  .map((n) => n[0])
                                  .join("") || "UN"}
                              </span>
                            </div>
                            <span
                              className="text-sm text-gray-700 truncate max-w-[120px]"
                              title={subtask.assignee || "Unassigned"}
                            >
                              {subtask.assignee || "Unassigned"}
                            </span>
                          </div>
                        </TableCell>

                        <TableCell className="px-6 py-1.5 text-left">
                          <div onClick={(e) => e.stopPropagation()}>
                            {subtask.isApprovalTask ||
                            subtask.taskType === "approval" ? (
                              (() => {
                                const statusInfo = getApprovalTaskStatusInfo(
                                  subtask,
                                  task.subtasks,
                                );
                                return (
                                  <span
                                    className="inline-flex items-center px-2.5 py-0.5 rounded-sm text-xs font-medium text-white shadow-sm"
                                    style={{
                                      backgroundColor: statusInfo.color,
                                    }}
                                  >
                                    {statusInfo.label}
                                  </span>
                                );
                              })()
                            ) : (
                              <TaskStatusDropdown
                                task={subtask}
                                currentStatus={subtask.status}
                                statuses={companyStatuses}
                                onStatusChange={(newStatus) =>
                                  handleSubtaskStatusChange(
                                    task.id,
                                    subtask.id,
                                    newStatus,
                                  )
                                }
                                canEdit={canEditTaskStatusFn(
                                  subtask,
                                  currentUser,
                                )}
                                canMarkCompleted={true}
                              />
                            )}
                          </div>
                        </TableCell>

                        <TableCell className="px-6 py-1.5">
                          <span className={getPriorityBadge(subtask.priority)}>
                            {subtask.priority}
                          </span>
                        </TableCell>

                        <TableCell className="px-6 py-1.5 text-sm text-gray-700 text-nowrap">
                          <span
                            className={
                              isSubtaskOverdue
                                ? "text-red-600 font-semibold"
                                : ""
                            }
                          >
                            {formatDateTime(subtask.dueDate)}
                          </span>
                        </TableCell>

                        <TableCell className="px-6 py-1.5">
                          {(() => {
                            const isRejected =
                              subtask.approvalStatus === "rejected" ||
                              subtask.status === "CANCELLED";
                            const isApprovedOrDone =
                              subtask.approvalStatus === "approved" ||
                              subtask.status === "DONE" ||
                              subtask.status === "completed";
                            const subtaskProgress =
                              subtask.isApprovalTask ||
                              subtask.taskType === "approval"
                                ? isApprovedOrDone || isRejected
                                  ? 100
                                  : subtask.progress || 0
                                : isApprovedOrDone
                                  ? 100
                                  : subtask.progress || 0;
                            return (
                              <div className="flex items-center gap-2">
                                <div className="w-12 bg-gray-100 h-1 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full transition-all duration-300 ${isRejected ? "bg-red-500" : "bg-emerald-500"}`}
                                    style={{ width: `${subtaskProgress}%` }}
                                  />
                                </div>
                                <span className="text-[10px] text-gray-500 min-w-[24px]">
                                  {subtaskProgress}%
                                </span>
                              </div>
                            );
                          })()}
                        </TableCell>

                        <TableCell className="px-6 py-1.5">
                          <div className="flex flex-wrap gap-1 items-center">
                            {subtask.tags?.length > 0 ? (
                              <>
                                {subtask.tags.slice(0, 2).map((tag, index) => (
                                  <span
                                    key={index}
                                    className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-100 text-indigo-800"
                                  >
                                    {tag}
                                  </span>
                                ))}
                                {subtask.tags.length > 2 && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
                                    +{subtask.tags.length - 2} more
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className="text-xs text-gray-400">-</span>
                            )}
                          </div>
                        </TableCell>

                        <TableCell className="px-6 py-1.5">
                          <div className="flex items-center">
                            <span className="text-sm text-gray-700">
                              {getTaskType(subtask)}
                            </span>
                          </div>
                        </TableCell>

                        {/*Subtask actions - also sticky */}
                        <TableCell className="px-6 py-1.5 sticky right-0 bg-gray-50 z-[60] shadow-[-4px_0_6px_-2px_rgba(0,0,0,0.08)]">
                          <div
                            className="flex items-center justify-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <SubtaskActionsDropdown
                              parentTaskId={task._id || task.id}
                              parentTaskStatus={task?.status}
                              subtask={subtask}
                              onEdit={() => handleEditSubtask(subtask)}
                              onDelete={() =>
                                handleDeleteSubtask(
                                  task._id || task.id,
                                  subtask._id || subtask.id,
                                )
                              }
                              onSnooze={(snoozeData) =>
                                handleSnoozeTask(
                                  subtask._id || subtask.id,
                                  snoozeData,
                                )
                              }
                              onStatusChange={(newStatus) =>
                                handleSubtaskStatusChange(
                                  task._id || task.id,
                                  subtask._id || subtask.id,
                                  newStatus,
                                )
                              }
                            />
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}

                {/* 🔄 Recurring Instance Rows - For grouped recurring tasks */}
                {expandedTasks.has(task.id) &&
                  task.hasRecurringInstances &&
                  task.recurringInstances?.map((instance, idx) => {
                    const displayNow = getDisplayNow();
                    // For recurring instances: build deadline from dueDate's date + startTime
                    // startTime "HH:mm" is local time stored the same way backend stores dueDates
                    let instanceDeadline;
                    if (instance?.recurringConfig?.startTime) {
                      const base = new Date(instance.dueDate);
                      const [hStr, mStr] =
                        instance.recurringConfig.startTime.split(":");
                      const h = parseInt(hStr, 10);
                      const m = parseInt(mStr, 10) || 0;
                      instanceDeadline = new Date(
                        Date.UTC(
                          base.getUTCFullYear(),
                          base.getUTCMonth(),
                          base.getUTCDate(),
                          h,
                          m,
                          0,
                        ),
                      );
                    } else {
                      instanceDeadline = new Date(instance.dueDate);
                    }
                    // Completed instances are NOT overdue
                    const isOverdue =
                      instanceDeadline < displayNow &&
                      instance.status !== "DONE" &&
                      instance.status !== "COMPLETED" &&
                      instance.status !== "CANCELLED";
                    const isDone =
                      instance.status === "DONE" ||
                      instance.status === "COMPLETED" ||
                      instance.status === "CANCELLED";

                    return (
                      <TableRow
                        key={`recurring-${instance.id || instance._id}`}
                        className={`transition-colors cursor-pointer ${
                          isOverdue
                            ? "bg-red-50 hover:bg-red-100"
                            : isDone
                              ? "bg-gray-50 hover:bg-gray-100"
                              : "bg-blue-50/40 hover:bg-blue-50"
                        }`}
                        onClick={() =>
                          handleNavigateToTask(instance.id || instance._id)
                        }
                      >
                        <TableCell
                          className="px-6 py-1 w-[320px] min-w-[320px] max-w-[320px] overflow-hidden"
                          style={{
                            borderLeft: `4px solid ${getTaskColorCode(instance, companyStatuses)}`,
                          }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center gap-2 pl-8 min-w-0">
                            <span
                              className={`text-base shrink-0 ${isOverdue ? "text-red-400" : isDone ? "text-gray-400" : "text-blue-400"}`}
                            >
                              ↻
                            </span>
                            <CreatorRoleIcon task={instance} size="sm" />
                            <span
                              className={`font-medium cursor-pointer hover:underline px-1 py-0.5 rounded block min-w-0 flex-1 truncate
                                ${isOverdue ? "text-red-700" : isDone ? "text-gray-400 line-through" : "text-gray-800"}
                              `}
                              onClick={() =>
                                handleNavigateToTask(
                                  instance.id || instance._id,
                                )
                              }
                              title={instance.title}
                            >
                              {truncateTitle(instance.title)}
                              {instance.instanceNumber && (
                                <span className="ml-1 text-xs text-blue-500 font-semibold">
                                  #{instance.instanceNumber}
                                </span>
                              )}
                            </span>
                            {isOverdue && (
                              <span className="text-xs bg-red-100 text-red-700 px-1.5 py-0.5 rounded-full font-medium whitespace-nowrap">
                                Overdue
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-gray-400 pl-10">
                            Recurring instance · Due{" "}
                            {getTaskDisplayDueDate(instance)}
                          </div>
                        </TableCell>

                        <TableCell className="px-6 py-1.5">
                          <div className="flex items-center">
                            <div className="w-6 h-6 bg-gray-300 rounded-full flex items-center justify-center mr-2">
                              <span className="text-xs font-medium text-gray-600">
                                {instance.assignee
                                  ?.split(" ")
                                  .map((n) => n[0])
                                  .join("") || "UN"}
                              </span>
                            </div>
                            <span
                              className="text-sm text-gray-700 truncate max-w-[120px]"
                              title={instance.assignee || "Unassigned"}
                            >
                              {instance.assignee || "Unassigned"}
                            </span>
                          </div>
                        </TableCell>

                        <TableCell className="px-6 py-1.5 text-left">
                          <div onClick={(e) => e.stopPropagation()}>
                            <TaskStatusDropdown
                              task={instance}
                              currentStatus={instance.status}
                              statuses={companyStatuses}
                              onStatusChange={(newStatus, reason) =>
                                applyTaskStatusUpdateFromDropdown(
                                  instance.id ?? instance._id,
                                  newStatus,
                                  reason,
                                )
                              }
                              canEdit={canEditTaskStatusFn(
                                instance,
                                currentUser,
                              )}
                              canMarkCompleted={true}
                            />
                          </div>
                        </TableCell>

                        <TableCell className="px-6 py-1.5">
                          <span className="inline-flex items-center px-2.5 py-0.5 uppercase text-gray-900 text-xs">
                            {instance.priority}
                          </span>
                        </TableCell>

                        <TableCell className="px-6 py-2 text-sm text-nowrap">
                          <div className="flex flex-col">
                            <span
                              className={
                                isOverdue
                                  ? "text-red-600 font-semibold"
                                  : "text-gray-700"
                              }
                            >
                              {getTaskDisplayDueDate(instance)}
                            </span>
                            {instance.status === "DONE" &&
                              instance.completedDate && (
                                <span className="text-xs text-green-600 font-medium mt-0.5">
                                  Completed:{" "}
                                  {formatDateTime(instance.completedDate)}
                                </span>
                              )}
                          </div>
                        </TableCell>

                        <TableCell className="px-6 py-1.5">
                          <div className="flex items-center gap-2">
                            <div className="w-12 bg-gray-100 h-1 rounded-full overflow-hidden">
                              <div
                                className="bg-blue-400 h-full transition-all duration-300"
                                style={{ width: `${instance.progress || 0}%` }}
                              />
                            </div>
                            <span className="text-[10px] text-gray-500 min-w-[24px]">
                              {instance.progress || 0}%
                            </span>
                          </div>
                        </TableCell>

                        <TableCell className="px-6 py-1.5">
                          <div className="flex flex-wrap gap-1 items-center">
                            {instance.tags?.length > 0 ? (
                              <>
                                {instance.tags.slice(0, 2).map((tag, index) => (
                                  <span
                                    key={index}
                                    className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-100 text-indigo-800"
                                  >
                                    {tag}
                                  </span>
                                ))}
                                {instance.tags.length > 2 && (
                                  <span
                                    className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700"
                                    title={instance.tags.join(", ")}
                                  >
                                    +{instance.tags.length - 2} more
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className="text-xs text-gray-400">-</span>
                            )}
                          </div>
                        </TableCell>

                        <TableCell className="px-6 py-1.5">
                          <span className="text-xs text-blue-600 font-medium">
                            🔄 Recurring
                          </span>
                        </TableCell>

                        {/* Recurring instance actions - sticky & no subtask options */}
                        <TableCell
                          className="px-6 py-1.5 sticky right-0 z-[60] shadow-[-4px_0_6px_-2px_rgba(0,0,0,0.08)]"
                          style={{
                            backgroundColor: isOverdue
                              ? "#fef2f2"
                              : isDone
                                ? "#f9fafb"
                                : "#ffffff",
                          }}
                        >
                          <div
                            className="flex items-center justify-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <TaskActionsDropdown
                              task={instance}
                              hideSubtaskOptions={true}
                              onSnooze={(snoozeData) =>
                                handleSnoozeTask(instance.id, snoozeData)
                              }
                              onMarkAsRisk={(riskData) =>
                                handleMarkAsRisk(instance.id, riskData)
                              }
                              onMarkAsDone={() =>
                                handleQuickMarkAsDone(instance.id)
                              }
                              onCancelApproval={(reason) =>
                                applyTaskStatusUpdateFromDropdown(
                                  instance.id ?? instance._id,
                                  "CANCELLED",
                                  reason,
                                )
                              }
                              onQuickMarkAsDone={(forceComplete) =>
                                handleQuickMarkAsDone(
                                  instance.id,
                                  forceComplete,
                                )
                              }
                              onDelete={() => handleDeleteTask(instance.id)}
                              onDeleteMultiple={handleBulkDeleteTasks}
                              recurringGroupTasks={[
                                ...(task.recurringInstances || []),
                                task,
                              ]}
                            />
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
              </React.Fragment>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
});

export default TaskTable;
