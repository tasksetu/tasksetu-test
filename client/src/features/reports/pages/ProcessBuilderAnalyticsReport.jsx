import React, { useState, useMemo } from "react";
import {
  Workflow,
  Play,
  CheckCircle,
  Clock,
  PauseCircle,
  XCircle,
  AlertTriangle,
  TrendingUp,
  Layers,
  FileText,
  Mail,
  ShieldAlert,
  Users,
  Search,
  Eye,
  X,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  UserCheck,
} from "lucide-react";
import {
  KPICard,
  TaskBarChart,
  TaskLineChart,
} from "../components";
import { useProcessBuilderInstances } from "../hooks/useReports";
import { exportReport } from "../utils/exportUtils";

const formatHours = (h) => {
  if (h === null || h === undefined || Number.isNaN(Number(h))) return "—";
  const val = Number(h);
  if (val === 0) return "0h";
  if (val < 1) return `${Math.round(val * 60)}m`;
  if (val >= 24) return `${(val / 24).toFixed(1)}d`;
  return `${val.toFixed(1)}h`;
};

const formatDateShort = (dt) => {
  if (!dt) return "—";
  const d = new Date(dt);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

const STATUS_BADGE_MAP = {
  "Not Started": "bg-indigo-50 text-indigo-700 border-indigo-200",
  Running: "bg-blue-50 text-blue-700 border-blue-200",
  Completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  "On Hold": "bg-amber-50 text-amber-700 border-amber-200",
  Cancelled: "bg-gray-100 text-gray-600 border-gray-200",
};

const STEP_STATUS_MAP = {
  open: { label: "Not Started", cls: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  in_progress: { label: "Running", cls: "bg-blue-50 text-blue-700 border-blue-200" },
  completed: { label: "Completed", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  on_hold: { label: "On Hold", cls: "bg-amber-50 text-amber-700 border-amber-200" },
  cancelled: { label: "Cancelled", cls: "bg-gray-100 text-gray-600 border-gray-200" },
};

const RISK_BADGE_MAP = {
  high: "bg-red-100 text-red-800 border-red-200",
  medium: "bg-amber-100 text-amber-800 border-amber-200",
  low: "bg-yellow-50 text-yellow-800 border-yellow-200",
};

const StatusBadge = ({ status }) => (
  <span
    className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium border rounded-sm whitespace-nowrap ${
      STATUS_BADGE_MAP[status] || "bg-gray-100 text-gray-700 border-gray-200"
    }`}
  >
    {status || "Unknown"}
  </span>
);

const QuotaBar = ({ label, entry }) => {
  if (!entry) return null;
  const pct = entry.isUnlimited ? 0 : Math.min(100, entry.percentage || 0);
  const barColor = pct >= 90 ? "bg-red-500" : pct >= 75 ? "bg-amber-500" : "bg-blue-600";
  return (
    <div className="flex-1 min-w-[220px] bg-white border border-gray-200 rounded-sm p-3">
      <div className="flex items-center justify-between text-xs mb-1.5">
        <span className="font-medium text-gray-700">{label}</span>
        <span className="font-semibold text-gray-900">
          {entry.used} / {entry.isUnlimited ? "Unlimited" : entry.limit}
          {!entry.isUnlimited && (
            <span className="ml-1 text-gray-500 font-normal">({pct}%)</span>
          )}
        </span>
      </div>
      <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
        <div
          className={`h-full transition-all ${entry.isUnlimited ? "bg-emerald-500 w-1/4" : barColor}`}
          style={!entry.isUnlimited ? { width: `${pct}%` } : undefined}
        />
      </div>
    </div>
  );
};

const ProcessBuilderAnalyticsReport = ({
  data,
  loading = false,
  filters = {},
  licenseInfo = null,
  error = null,
}) => {
  const [templateFilter, setTemplateFilter] = useState("");
  const [instanceStatusFilter, setInstanceStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [selectedInstance, setSelectedInstance] = useState(null);

  const instanceFilters = useMemo(
    () => ({
      ...filters,
      templateId: templateFilter || undefined,
      instanceStatus: instanceStatusFilter !== "all" ? instanceStatusFilter : undefined,
      search: searchQuery.trim() || undefined,
      page,
      limit: 10,
    }),
    [filters, templateFilter, instanceStatusFilter, searchQuery, page]
  );

  const { data: instancesPayload, loading: instancesLoading } = useProcessBuilderInstances(
    instanceFilters,
    { enabled: Boolean(data), useExternalFilters: true }
  );

  const kpis = data?.kpis || {};
  const quota = data?.quota || null;
  const templatesFilterList = data?.templatesFilterList || [];
  const instances = instancesPayload?.instances || data?.recentInstances || [];
  const pagination = instancesPayload?.pagination || {
    page: 1,
    limit: 10,
    total: instances.length,
    totalPages: 1,
  };

  const handleExport = (format) => {
    if (!data) return;

    const licenseExpired =
      licenseInfo?.isExpired ||
      licenseInfo?.status === "expired" ||
      error?.toString().includes("EXPIRED");

    if (licenseExpired) {
      alert("Reporting exports are disabled for expired licenses. Please renew your subscription.");
      return;
    }

    const filename = `process-builder-report-${new Date().toISOString().slice(0, 10)}`;
    const summary = {
      "Total Templates Created": kpis.totalTemplates || 0,
      "Active / Draft / Archived": `${kpis.activeTemplates || 0} / ${kpis.draftTemplates || 0} / ${kpis.archivedTemplates || 0}`,
      "Unused Active Templates": kpis.unusedTemplates || 0,
      "Total Instances Launched": kpis.totalLaunched || 0,
      "Not Started": kpis.notStarted || 0,
      Running: kpis.running || 0,
      Completed: kpis.completed || 0,
      "On Hold": kpis.onHold || 0,
      Cancelled: kpis.cancelled || 0,
      "Overdue Running": kpis.overdueRunning || 0,
      "Completion Rate": `${kpis.completionRate || 0}%`,
      "On-Time SLA Rate": `${kpis.onTimeRate || 0}%`,
      "Avg Duration": formatHours(kpis.avgCycleTimeHours),
      "Risk-Flagged Runs": kpis.riskRuns || 0,
    };

    if (String(format).toLowerCase() === "pdf") {
      const sections = [
        {
          title: "Process Builder Executive Summary",
          summary,
          tables: [
            {
              title: "Template Adoption & Performance",
              columns: [
                { header: "Template", key: "name" },
                { header: "Status", key: "status" },
                { header: "Steps", key: "stepsCount" },
                { header: "Launched", key: "launched" },
                { header: "Running", key: "running" },
                { header: "Completed", key: "completed" },
                { header: "Overdue", key: "overdue" },
                { header: "Completion %", key: "completionRate" },
              ],
              data: (data.templateStatsList || []).map((t) => ({
                ...t,
                completionRate: `${t.completionRate || 0}%`,
              })),
            },
          ],
        },
        {
          title: "Step Bottlenecks & Gates Health",
          summary: {
            "Approval Pending / Approved / Rejected": `${data.approvals?.pending || 0} / ${data.approvals?.approved || 0} / ${data.approvals?.rejected || 0}`,
            "Avg Approval Turnaround": formatHours(data.approvals?.avgDecisionHours),
            "Email Steps Sent / Total": `${data.emails?.sent || 0} / ${data.emails?.total || 0}`,
            "Form Compliance Rate": `${data.forms?.complianceRate || 0}%`,
          },
          tables: [
            {
              title: "Top Slowest Steps (Bottlenecks)",
              columns: [
                { header: "Step", key: "stepName" },
                { header: "Template", key: "templateName" },
                { header: "Type", key: "taskType" },
                { header: "Count", key: "count" },
                { header: "Avg Wait", key: "avgWait" },
                { header: "Avg Exec", key: "avgExec" },
                { header: "Avg Total", key: "avgTotal" },
                { header: "Overdue", key: "overdueCount" },
              ],
              data: (data.stepBottlenecks || []).map((b) => ({
                ...b,
                avgWait: formatHours(b.avgWaitHours),
                avgExec: formatHours(b.avgExecHours),
                avgTotal: formatHours(b.avgTotalHours),
              })),
            },
          ],
        },
        {
          title: "Process Instances Detail",
          tables: [
            {
              title: "Filtered Process Instances",
              columns: [
                { header: "Instance", key: "processName" },
                { header: "Template", key: "templateName" },
                { header: "Launched By", key: "launchedByName" },
                { header: "Status", key: "status" },
                { header: "Progress", key: "progress" },
                { header: "Overdue Days", key: "overdueDays" },
                { header: "Duration", key: "cycleTime" },
              ],
              data: (data.recentInstances || []).map((i) => ({
                ...i,
                progress: `${i.completedSteps}/${i.totalSteps} (${i.progressPct}%)`,
                cycleTime: formatHours(i.cycleTimeHours),
              })),
            },
          ],
        },
      ];
      exportReport("pdf", {
        title: "Process Builder Analytics & Monitoring Report",
        sections,
        filename,
      });
      return;
    }

    const columns = [
      { header: "Instance Name", key: "processName" },
      { header: "Template", key: "templateName" },
      { header: "Launched By", key: "launchedByName" },
      { header: "Owner", key: "ownerName" },
      { header: "Status", key: "status" },
      { header: "Progress", key: "progress" },
      { header: "Started At", key: "startedAt" },
      { header: "Due Date", key: "dueDate" },
      { header: "Overdue Days", key: "overdueDays" },
      { header: "Risk", key: "risk" },
      { header: "Bottleneck Step", key: "bottleneckStep" },
      { header: "Duration", key: "cycleTime" },
      { header: "Rework Count", key: "reworkCount" },
    ];

    const exportData = (data.recentInstances || []).map((i) => ({
      processName: i.processName,
      templateName: i.templateName,
      launchedByName: i.launchedByName,
      ownerName: i.ownerName,
      status: i.status,
      progress: `${i.completedSteps}/${i.totalSteps} (${i.progressPct}%)`,
      startedAt: formatDateShort(i.startedAt),
      dueDate: formatDateShort(i.dueDate),
      overdueDays: i.overdueDays || 0,
      risk: i.isRisk ? (i.riskLevel || "yes").toUpperCase() : "No",
      bottleneckStep: i.bottleneckStep || "—",
      cycleTime: formatHours(i.cycleTimeHours),
      reworkCount: i.reworkCount || 0,
    }));

    exportReport(format, {
      title: "Process Builder Analytics & Monitoring Report",
      data: exportData,
      columns,
      summary,
      filename,
    });
  };

  return (
    <div className="space-y-4">
      {/* Header + Export */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-gray-900">
            Process Builder Analytics &amp; Monitoring Report
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Track templates created, running vs. completed instances, bottlenecks, SLA compliance, approvals, emails, and forms
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => handleExport("pdf")}
            className="flex items-center gap-1.5 px-3 py-2 bg-red-600 text-white rounded-sm hover:bg-red-700 transition-colors text-sm font-medium cursor-pointer"
          >
            PDF
          </button>
          <button
            onClick={() => handleExport("excel")}
            className="flex items-center gap-1.5 px-3 py-2 bg-green-600 text-white rounded-sm hover:bg-green-700 transition-colors text-sm font-medium cursor-pointer"
          >
            Excel
          </button>
          <button
            onClick={() => handleExport("csv")}
            className="flex items-center gap-1.5 px-3 py-2 bg-blue-600 text-white rounded-sm hover:bg-blue-700 transition-colors text-sm font-medium cursor-pointer"
          >
            CSV
          </button>
        </div>
      </div>

      {/* License Quota Snapshot (if available) */}
      {quota && (quota.PROC_CREATE || quota.PROC_LAUNCH) && (
        <div className="flex flex-wrap gap-3">
          <QuotaBar label="Process Builder Creation Quota (PROC_CREATE)" entry={quota.PROC_CREATE} />
          <QuotaBar label="Process Builder Launch Quota (PROC_LAUNCH)" entry={quota.PROC_LAUNCH} />
        </div>
      )}

      {/* Section A: Template Inventory KPIs */}
      <div>
        <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
          Template Inventory &amp; Adoption
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <KPICard
            title="Templates Created"
            value={kpis.totalTemplates || 0}
            icon={Workflow}
            color="blue"
            description="Total process builders"
            loading={loading}
          />
          <KPICard
            title="Active Templates"
            value={kpis.activeTemplates || 0}
            icon={CheckCircle}
            color="green"
            description="Ready to launch"
            loading={loading}
          />
          <KPICard
            title="Avg Steps"
            value={kpis.avgStepsPerTemplate || 0}
            icon={Layers}
            color="teal"
            description="Per template"
            loading={loading}
          />
          <KPICard
            title="With Forms"
            value={kpis.templatesWithForms || 0}
            icon={FileText}
            color="blue"
            description="Form-linked flows"
            loading={loading}
          />
        </div>
      </div>

      {/* Section B: Instance Lifecycle & Health KPIs */}
      <div>
        <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
          Instance Lifecycle &amp; SLA Health
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
          <KPICard
            title="Total Launched"
            value={kpis.totalLaunched || 0}
            icon={Play}
            color="blue"
            description="Runs started in period"
            loading={loading}
          />
          <KPICard
            title="Not Started"
            value={kpis.notStarted || 0}
            icon={Clock}
            color="purple"
            description="All steps open"
            loading={loading}
          />
          <KPICard
            title="Running"
            value={kpis.running || 0}
            icon={TrendingUp}
            color="blue"
            description="Currently executing"
            loading={loading}
          />
          <KPICard
            title="Completed"
            value={kpis.completed || 0}
            icon={CheckCircle}
            color="green"
            description="All steps finished"
            loading={loading}
          />
          <KPICard
            title="On Hold / Blocked"
            value={kpis.onHold || 0}
            icon={PauseCircle}
            color="yellow"
            description="Paused or blocked"
            loading={loading}
          />
          <KPICard
            title="Cancelled"
            value={kpis.cancelled || 0}
            icon={XCircle}
            color="purple"
            description="Stopped early"
            loading={loading}
          />
          <KPICard
            title="Overdue Running"
            value={kpis.overdueRunning || 0}
            icon={AlertTriangle}
            color="red"
            description={`${kpis.overdueSteps || 0} overdue steps`}
            loading={loading}
          />
          <KPICard
            title="Risk Runs"
            value={kpis.riskRuns || 0}
            icon={ShieldAlert}
            color="orange"
            description="Flagged at risk"
            loading={loading}
          />
          <KPICard
            title="Completion Rate"
            value={`${kpis.completionRate || 0}%`}
            icon={CheckCircle}
            color="green"
            description="Excl. cancelled"
            loading={loading}
          />
          <KPICard
            title="Rework Events"
            value={kpis.reworkEvents || 0}
            icon={RotateCcw}
            color="orange"
            description={`${kpis.deadlineExtensions || 0} extensions`}
            loading={loading}
          />
        </div>
      </div>

      {/* Charts Row: Launch vs Completion Trend + Top Templates + Step Type Mix */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-1">
          <TaskLineChart
            title="Launches vs. Completions Trend"
            data={data?.launchCompletionTrend || []}
            xKey="date"
            lines={[
              { key: "launched", color: "#3b82f6", name: "Launched" },
              { key: "completed", color: "#10b981", name: "Completed" },
            ]}
            loading={loading}
            height={260}
            allowDecimals={false}
          />
        </div>
        <div className="lg:col-span-1">
          <TaskBarChart
            title="Most Launched Templates"
            data={(data?.topTemplates || []).slice(0, 6).map((t) => ({
              name: t.name.length > 16 ? `${t.name.slice(0, 16)}…` : t.name,
              running: t.running + t.notStarted + t.onHold,
              completed: t.completed,
            }))}
            xKey="name"
            bars={[
              { key: "running", color: "#3b82f6", name: "Active" },
              { key: "completed", color: "#10b981", name: "Completed" },
            ]}
            loading={loading}
            height={260}
            maxBarSize={36}
            allowDecimals={false}
            stacked
          />
        </div>
        <div className="lg:col-span-1">
          <TaskBarChart
            title="Template Step Type Mix"
            data={data?.stepTypeDistribution || []}
            xKey="name"
            bars={[{ key: "value", color: "#6366f1", name: "Steps" }]}
            loading={loading}
            height={260}
            maxBarSize={36}
            allowDecimals={false}
          />
        </div>
      </div>

      {/* Gates Health: Approvals, Emails, Form Compliance */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Approvals */}
        <div className="bg-white border border-gray-200 rounded-sm p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-gray-800 flex items-center gap-1.5">
              <UserCheck size={15} className="text-indigo-600" />
              Approval Steps Health
            </h3>
            <span className="text-xs text-gray-500">Total: {data?.approvals?.total || 0}</span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs mb-3">
            <div className="bg-amber-50 border border-amber-100 rounded-sm p-2">
              <div className="text-gray-600">Pending</div>
              <div className="text-lg font-bold text-amber-700">{data?.approvals?.pending || 0}</div>
            </div>
            <div className="bg-emerald-50 border border-emerald-100 rounded-sm p-2">
              <div className="text-gray-600">Approved</div>
              <div className="text-lg font-bold text-emerald-700">{data?.approvals?.approved || 0}</div>
            </div>
            <div className="bg-red-50 border border-red-100 rounded-sm p-2">
              <div className="text-gray-600">Rejected</div>
              <div className="text-lg font-bold text-red-700">{data?.approvals?.rejected || 0}</div>
            </div>
            <div className="bg-blue-50 border border-blue-100 rounded-sm p-2">
              <div className="text-gray-600">Avg Turnaround</div>
              <div className="text-lg font-bold text-blue-700">
                {formatHours(data?.approvals?.avgDecisionHours)}
              </div>
            </div>
          </div>
          {(data?.approvals?.topPendingApprovers || []).length > 0 ? (
            <div className="text-xs border-t border-gray-100 pt-2">
              <div className="text-gray-500 font-medium mb-1">Top Pending Approvers</div>
              <div className="space-y-1">
                {data.approvals.topPendingApprovers.map((ap, i) => (
                  <div key={i} className="flex justify-between text-gray-700">
                    <span className="truncate pr-2">{ap.name}</span>
                    <span className="font-semibold text-amber-700">{ap.pendingCount}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs text-gray-400">No pending approvals</p>
          )}
        </div>

        {/* Emails */}
        <div className="bg-white border border-gray-200 rounded-sm p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-gray-800 flex items-center gap-1.5">
              <Mail size={15} className="text-blue-600" />
              Email Steps Health
            </h3>
            <span className="text-xs text-gray-500">Total: {data?.emails?.total || 0}</span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs mb-3">
            <div className="bg-emerald-50 border border-emerald-100 rounded-sm p-2">
              <div className="text-gray-600">Dispatched</div>
              <div className="text-lg font-bold text-emerald-700">{data?.emails?.sent || 0}</div>
            </div>
            <div className="bg-amber-50 border border-amber-100 rounded-sm p-2">
              <div className="text-gray-600">Pending Send</div>
              <div className="text-lg font-bold text-amber-700">{data?.emails?.pending || 0}</div>
            </div>
            <div className="bg-blue-50 border border-blue-100 rounded-sm p-2">
              <div className="text-gray-600">Total Sends</div>
              <div className="text-lg font-bold text-blue-700">{data?.emails?.totalSends || 0}</div>
            </div>
            <div className="bg-purple-50 border border-purple-100 rounded-sm p-2">
              <div className="text-gray-600">Completed</div>
              <div className="text-lg font-bold text-purple-700">{data?.emails?.completed || 0}</div>
            </div>
          </div>
          <div className="text-xs text-gray-600 border-t border-gray-100 pt-2 flex justify-between">
            <span>Auto-complete enabled steps</span>
            <span className="font-semibold text-gray-900">{data?.emails?.autoCompleteEnabled || 0}</span>
          </div>
        </div>

        {/* Form Compliance */}
        <div className="bg-white border border-gray-200 rounded-sm p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-gray-800 flex items-center gap-1.5">
              <FileText size={15} className="text-teal-600" />
              Form Attachment Compliance
            </h3>
            <span className="text-xs text-gray-500">Attached: {data?.forms?.totalAttached || 0}</span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs mb-3">
            <div className="bg-emerald-50 border border-emerald-100 rounded-sm p-2">
              <div className="text-gray-600">Submitted</div>
              <div className="text-lg font-bold text-emerald-700">{data?.forms?.submitted || 0}</div>
            </div>
            <div className="bg-blue-50 border border-blue-100 rounded-sm p-2">
              <div className="text-gray-600">In Progress</div>
              <div className="text-lg font-bold text-blue-700">{data?.forms?.inProgress || 0}</div>
            </div>
            <div className="bg-gray-50 border border-gray-200 rounded-sm p-2">
              <div className="text-gray-600">Not Started</div>
              <div className="text-lg font-bold text-gray-700">{data?.forms?.notStarted || 0}</div>
            </div>
            <div className="bg-teal-50 border border-teal-100 rounded-sm p-2">
              <div className="text-gray-600">Compliance</div>
              <div className="text-lg font-bold text-teal-700">{data?.forms?.complianceRate || 0}%</div>
            </div>
          </div>
          <div className="text-xs text-gray-600 border-t border-gray-100 pt-2 flex justify-between">
            <span>Avg form turnaround</span>
            <span className="font-semibold text-gray-900">{formatHours(data?.forms?.avgTurnaroundHours)}</span>
          </div>
        </div>
      </div>

      {/* Overdue Aging & Step Type Cycle Time */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <TaskBarChart
          title="Overdue Instance Aging Buckets"
          data={data?.overdueAgingBuckets || []}
          xKey="bucket"
          bars={[{ key: "count", color: "#ef4444", name: "Overdue Instances" }]}
          loading={loading}
          height={200}
          maxBarSize={36}
          allowDecimals={false}
        />
        <div className="bg-white border border-gray-200 rounded-sm p-4">
          <h3 className="text-base font-semibold text-gray-800 mb-3">
            Step Duration &amp; Completion by Type
          </h3>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-xs">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-3 py-2 text-left font-medium text-gray-500">Step Type</th>
                  <th className="px-3 py-2 text-right font-medium text-gray-500">Total</th>
                  <th className="px-3 py-2 text-right font-medium text-gray-500">Completed</th>
                  <th className="px-3 py-2 text-right font-medium text-gray-500">Overdue</th>
                  <th className="px-3 py-2 text-right font-medium text-gray-500">Avg Duration</th>
                  <th className="px-3 py-2 text-right font-medium text-gray-500">Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(data?.stepTypeCycleTime || []).map((row) => (
                  <tr key={row.taskType} className="hover:bg-gray-50">
                    <td className="px-3 py-2 font-medium text-gray-800">{row.taskType}</td>
                    <td className="px-3 py-2 text-right text-gray-700">{row.count}</td>
                    <td className="px-3 py-2 text-right text-emerald-700">{row.completed}</td>
                    <td className="px-3 py-2 text-right text-red-600">{row.overdueCount}</td>
                    <td className="px-3 py-2 text-right text-gray-700">{formatHours(row.avgHours)}</td>
                    <td className="px-3 py-2 text-right font-medium text-gray-800">{row.completionRate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 pt-2 border-t border-gray-100 flex flex-wrap gap-4 text-xs text-gray-600">
            <span>Total Blocked Time: <strong className="text-gray-900">{formatHours(kpis.totalBlockedHours)}</strong></span>
            <span>Deadline Extensions: <strong className="text-gray-900">{kpis.deadlineExtensions || 0}</strong></span>
            <span>Risk Breakdown: <strong className="text-red-700">H:{data?.riskBreakdown?.high || 0}</strong> / <strong className="text-amber-700">M:{data?.riskBreakdown?.medium || 0}</strong> / <strong className="text-yellow-700">L:{data?.riskBreakdown?.low || 0}</strong></span>
          </div>
        </div>
      </div>

      {/* People Accountability */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-gray-200 rounded-sm p-4">
          <h3 className="text-base font-semibold text-gray-800 mb-3 flex items-center gap-1.5">
            <Users size={16} className="text-blue-600" />
            Top Process Launchers
          </h3>
          {(data?.people?.topLaunchers || []).length === 0 ? (
            <p className="text-xs text-gray-400 py-4 text-center">No launcher activity recorded.</p>
          ) : (
            <div className="overflow-x-auto max-h-[205px] overflow-y-auto">
              <table className="min-w-full divide-y divide-gray-200 text-xs">
                <thead className="bg-gray-50 sticky top-0 z-10">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium text-gray-500">User</th>
                    <th className="px-3 py-2 text-right font-medium text-gray-500">Launched</th>
                    <th className="px-3 py-2 text-right font-medium text-gray-500">Active</th>
                    <th className="px-3 py-2 text-right font-medium text-gray-500">Completed</th>
                    <th className="px-3 py-2 text-right font-medium text-gray-500">Overdue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {data.people.topLaunchers.map((u, idx) => (
                    <tr key={idx} className="hover:bg-gray-50">
                      <td className="px-3 py-2 font-medium text-gray-800">{u.name}</td>
                      <td className="px-3 py-2 text-right font-semibold">{u.launched}</td>
                      <td className="px-3 py-2 text-right text-blue-600">{u.running}</td>
                      <td className="px-3 py-2 text-right text-emerald-700">{u.completed}</td>
                      <td className="px-3 py-2 text-right text-red-600">{u.overdue}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white border border-gray-200 rounded-sm p-4">
          <h3 className="text-base font-semibold text-gray-800 mb-3 flex items-center gap-1.5">
            <UserCheck size={16} className="text-emerald-600" />
            Step Assignee Workload &amp; On-Time %
          </h3>
          {(data?.people?.assigneeWorkload || []).length === 0 ? (
            <p className="text-xs text-gray-400 py-4 text-center">No step assignee data recorded.</p>
          ) : (
            <div className="overflow-x-auto max-h-[205px] overflow-y-auto">
              <table className="min-w-full divide-y divide-gray-200 text-xs">
                <thead className="bg-gray-50 sticky top-0 z-10">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium text-gray-500">Assignee</th>
                    <th className="px-3 py-2 text-right font-medium text-gray-500">Pending</th>
                    <th className="px-3 py-2 text-right font-medium text-gray-500">Completed</th>
                    <th className="px-3 py-2 text-right font-medium text-gray-500">Overdue</th>
                    <th className="px-3 py-2 text-right font-medium text-gray-500">On-Time %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {data.people.assigneeWorkload.map((u, idx) => (
                    <tr key={idx} className="hover:bg-gray-50">
                      <td className="px-3 py-2 font-medium text-gray-800">{u.name}</td>
                      <td className="px-3 py-2 text-right text-blue-600">{u.active}</td>
                      <td className="px-3 py-2 text-right text-emerald-700">{u.completed}</td>
                      <td className="px-3 py-2 text-right text-red-600">{u.overdue}</td>
                      <td className="px-3 py-2 text-right font-semibold">{u.onTimeRate}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Unused Active Templates Callout */}
      {(data?.unusedTemplatesList || []).length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-sm p-4">
          <h3 className="text-sm font-semibold text-amber-900 mb-2">
            Unused Active Templates ({data.unusedTemplatesList.length} templates with 0 launches in selected period)
          </h3>
          <div className="flex flex-wrap gap-2">
            {data.unusedTemplatesList.slice(0, 12).map((t) => (
              <span
                key={t.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-amber-200 text-amber-800 text-xs rounded-sm"
              >
                <span className="font-medium">{t.name}</span>
                <span className="text-amber-500">({t.stepsCount} steps)</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Searchable, Paginated Instance Drill-Down Table */}
      <div className="bg-white border border-gray-200 rounded-sm p-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="text-base font-semibold text-gray-800">
              Process Instances Drill-Down ({pagination.total})
            </h3>
            <p className="text-xs text-gray-500">Click any instance row to inspect step-level execution &amp; SLA details</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-2 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search instance, template, owner..."
                className="pl-8 pr-3 h-8 text-xs border border-gray-300 rounded-sm focus:outline-none focus:border-blue-500 w-56"
              />
            </div>
            <select
              value={templateFilter}
              onChange={(e) => {
                setTemplateFilter(e.target.value);
                setPage(1);
              }}
              className="h-8 px-2 text-xs border border-gray-300 rounded-sm bg-white"
            >
              <option value="">All Templates</option>
              {templatesFilterList.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <select
              value={instanceStatusFilter}
              onChange={(e) => {
                setInstanceStatusFilter(e.target.value);
                setPage(1);
              }}
              className="h-8 px-2 text-xs border border-gray-300 rounded-sm bg-white"
            >
              <option value="all">All Statuses</option>
              <option value="Not Started">Not Started</option>
              <option value="Running">Running</option>
              <option value="Completed">Completed</option>
              <option value="On Hold">On Hold</option>
              <option value="Cancelled">Cancelled</option>
              <option value="Overdue">Overdue Only</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[295px] overflow-y-auto">
          <table className="min-w-full divide-y divide-gray-200 text-xs">
            <thead className="bg-gray-50 sticky top-0 z-10">
              <tr>
                <th className="px-3 py-2 text-left font-medium text-gray-500">Instance</th>
                <th className="px-3 py-2 text-left font-medium text-gray-500">Template</th>
                <th className="px-3 py-2 text-left font-medium text-gray-500">Launched By</th>
                <th className="px-3 py-2 text-left font-medium text-gray-500">Progress</th>
                <th className="px-3 py-2 text-left font-medium text-gray-500">Status</th>
                <th className="px-3 py-2 text-right font-medium text-gray-500">Overdue</th>
                <th className="px-3 py-2 text-right font-medium text-gray-500">Duration</th>
                <th className="px-3 py-2 text-center font-medium text-gray-500">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {instancesLoading ? (
                <tr>
                  <td colSpan={8} className="px-3 py-6 text-center text-gray-400">
                    Loading instances...
                  </td>
                </tr>
              ) : instances.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-6 text-center text-gray-400">
                    No process instances found for the selected filters.
                  </td>
                </tr>
              ) : (
                instances.map((inst) => (
                  <tr
                    key={inst.id}
                    onClick={() => setSelectedInstance(inst)}
                    className="hover:bg-blue-50/40 cursor-pointer transition-colors"
                  >
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-gray-900">{inst.processName}</div>
                      <div className="text-[10px] text-gray-500">
                        Started {formatDateShort(inst.startedAt)} · Due {formatDateShort(inst.dueDate)}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-gray-700">{inst.templateName}</td>
                    <td className="px-3 py-2.5 text-gray-700">{inst.launchedByName}</td>
                    <td className="px-3 py-2.5 min-w-[110px]">
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span>{inst.completedSteps}/{inst.totalSteps}</span>
                        <span className="font-medium">{inst.progressPct}%</span>
                      </div>
                      <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full ${inst.status === "Completed" ? "bg-emerald-500" : inst.isOverdue ? "bg-red-500" : "bg-blue-600"}`}
                          style={{ width: `${inst.progressPct}%` }}
                        />
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusBadge status={inst.status} />
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {inst.isOverdue ? (
                        <span className="text-red-600 font-semibold">{inst.overdueDays}d</span>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right text-gray-700">{formatHours(inst.cycleTimeHours)}</td>
                    <td className="px-3 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedInstance(inst);
                        }}
                        className="p-1 text-blue-600 hover:bg-blue-50 rounded-sm cursor-pointer"
                        title="View step breakdown"
                      >
                        <Eye size={14} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-100 text-xs text-gray-600">
            <span>
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} instances)
            </span>
            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center px-2 py-1 border border-gray-300 rounded-sm disabled:opacity-40 hover:bg-gray-50 cursor-pointer"
              >
                <ChevronLeft size={14} /> Prev
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                className="inline-flex items-center px-2 py-1 border border-gray-300 rounded-sm disabled:opacity-40 hover:bg-gray-50 cursor-pointer"
              >
                Next <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Step Detail Slide-Over Drawer */}
      {selectedInstance && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40"
          onClick={() => setSelectedInstance(null)}
        >
          <div
            className="w-full max-w-2xl bg-white h-full shadow-xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-gray-200 flex items-start justify-between bg-gray-50">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold text-gray-900">{selectedInstance.processName}</h3>
                  <StatusBadge status={selectedInstance.status} />
                </div>
                <p className="text-xs text-gray-500 mt-1">
                  Template: <strong>{selectedInstance.templateName}</strong> · Launched by{" "}
                  <strong>{selectedInstance.launchedByName}</strong> · {formatDateShort(selectedInstance.startedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInstance(null)}
                className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-200 rounded-sm cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="px-5 py-3 border-b border-gray-200 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <span className="text-gray-500">Progress</span>
                <div className="font-semibold text-gray-900">
                  {selectedInstance.completedSteps}/{selectedInstance.totalSteps} ({selectedInstance.progressPct}%)
                </div>
              </div>
              <div>
                <span className="text-gray-500">Duration</span>
                <div className="font-semibold text-gray-900">{formatHours(selectedInstance.cycleTimeHours)}</div>
              </div>
              <div>
                <span className="text-gray-500">Blocked / Rework</span>
                <div className="font-semibold text-gray-900">
                  {formatHours(selectedInstance.blockedHours)} / {selectedInstance.reworkCount || 0}
                </div>
              </div>
              <div>
                <span className="text-gray-500">Due Date</span>
                <div className={`font-semibold ${selectedInstance.isOverdue ? "text-red-600" : "text-gray-900"}`}>
                  {formatDateShort(selectedInstance.dueDate)}
                  {selectedInstance.isOverdue ? ` (${selectedInstance.overdueDays}d late)` : ""}
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                Step-by-Step Breakdown ({(selectedInstance.steps || []).length})
              </h4>
              {(selectedInstance.steps || []).length === 0 ? (
                <p className="text-sm text-gray-400 py-6 text-center">No step subtasks attached to this instance.</p>
              ) : (
                selectedInstance.steps.map((step, idx) => {
                  const stMeta = STEP_STATUS_MAP[step.normalizedStatus] || {
                    label: step.status || "Open",
                    cls: "bg-gray-100 text-gray-700 border-gray-200",
                  };
                  return (
                    <div
                      key={step.id || idx}
                      className="border border-gray-200 rounded-sm p-3 hover:border-blue-300 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-medium text-sm text-gray-900">
                            {idx + 1}. {step.title}
                          </div>
                          <div className="text-[11px] text-gray-500 mt-0.5">
                            Type: <span className="capitalize font-medium">{step.taskType}</span> · Assignee:{" "}
                            <span className="font-medium text-gray-700">{step.assigneeName}</span> · Due:{" "}
                            {formatDateShort(step.dueDate)}
                          </div>
                        </div>
                        <span className={`px-2 py-0.5 text-[11px] font-medium border rounded-sm whitespace-nowrap ${stMeta.cls}`}>
                          {stMeta.label}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-2 mt-2 text-[11px]">
                        {step.isOverdue && (
                          <span className="px-1.5 py-0.5 bg-red-50 text-red-700 border border-red-200 rounded-sm">
                            Overdue {step.overdueDays}d
                          </span>
                        )}
                        {step.isRisk && (
                          <span className={`px-1.5 py-0.5 border rounded-sm uppercase font-semibold ${RISK_BADGE_MAP[step.riskLevel] || RISK_BADGE_MAP.low}`}>
                            Risk: {step.riskLevel || "flagged"}
                          </span>
                        )}
                        {step.isBlocked && (
                          <span className="px-1.5 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 rounded-sm">
                            Blocked ({formatHours(step.blockedHours)})
                          </span>
                        )}
                        {step.isApprovalTask && step.approvalStatus && (
                          <span className="px-1.5 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-sm capitalize">
                            Approval: {step.approvalStatus.replace("_", " ")}
                          </span>
                        )}
                        {step.hasForm && (
                          <span className="px-1.5 py-0.5 bg-teal-50 text-teal-700 border border-teal-200 rounded-sm">
                            Form: {step.formStatus}
                          </span>
                        )}
                        {step.totalHours !== null && (
                          <span className="px-1.5 py-0.5 bg-gray-50 text-gray-700 border border-gray-200 rounded-sm">
                            Duration: {formatHours(step.totalHours)} (Wait {formatHours(step.waitHours)} / Exec {formatHours(step.execHours)})
                          </span>
                        )}
                        {step.reworkCount > 0 && (
                          <span className="px-1.5 py-0.5 bg-orange-50 text-orange-700 border border-orange-200 rounded-sm">
                            Rework: {step.reworkCount}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProcessBuilderAnalyticsReport;
