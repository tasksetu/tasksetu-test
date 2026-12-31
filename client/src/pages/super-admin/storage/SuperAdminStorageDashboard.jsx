import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  HardDrive,
  Users,
  Building2,
  Database,
  CheckCircle2,
  Files,
  Trash2,
  Cloud,
  Search,
  Eye,
  SlidersHorizontal,
  ShieldBan,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useShowToast } from "@/utils/ToastMessage";
import {
  storageApi,
  formatStorageSize,
  getVisualStateColor,
} from "@/services/storageService";
import { SuperAdminStorageNav } from "./SuperAdminStorageSubNav";

export default function SuperAdminStorageDashboard() {
  const queryClient = useQueryClient();
  const { showSuccessToast, showErrorToast } = useShowToast();

  const [search, setSearch] = useState("");
  const [organizationId, setOrganizationId] = useState("ALL");
  const [licenceCode, setLicenceCode] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [page, setPage] = useState(1);

  const [selectedUserId, setSelectedUserId] = useState(null);
  const [quotaModalUser, setQuotaModalUser] = useState(null);
  const [quotaMbInput, setQuotaMbInput] = useState("");
  const [quotaReason, setQuotaReason] = useState("");

  const { data: overviewRes, isLoading: overviewLoading } = useQuery({
    queryKey: ["/api/admin/storage/overview"],
    queryFn: () => storageApi.adminGetOverview(),
  });

  const { data: usersRes, isLoading: usersLoading } = useQuery({
    queryKey: ["/api/admin/storage/users", { search, organizationId, licenceCode, status, page }],
    queryFn: () =>
      storageApi.adminGetUsers({ search, organizationId, licenceCode, status, page, limit: 15 }),
    keepPreviousData: true,
  });

  const { data: userDetailRes, isLoading: detailLoading } = useQuery({
    queryKey: ["/api/admin/storage/users", selectedUserId],
    queryFn: () => storageApi.adminGetUserDetail(selectedUserId),
    enabled: Boolean(selectedUserId),
  });

  const quotaMutation = useMutation({
    mutationFn: ({ userId, payload }) => storageApi.adminUpdateUserQuota(userId, payload),
    onSuccess: (res) => {
      showSuccessToast(res.message || "User quota updated");
      setQuotaModalUser(null);
      setQuotaMbInput("");
      setQuotaReason("");
      queryClient.invalidateQueries({ queryKey: ["/api/admin/storage/users"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/storage/overview"] });
    },
    onError: (err) => showErrorToast(err.message),
  });

  const restrictMutation = useMutation({
    mutationFn: ({ userId, payload }) => storageApi.adminUpdateUserRestriction(userId, payload),
    onSuccess: (res) => {
      showSuccessToast(res.message);
      queryClient.invalidateQueries({ queryKey: ["/api/admin/storage/users"] });
      if (selectedUserId) {
        queryClient.invalidateQueries({ queryKey: ["/api/admin/storage/users", selectedUserId] });
      }
    },
    onError: (err) => showErrorToast(err.message),
  });

  const reconcileUserMutation = useMutation({
    mutationFn: (userId) => storageApi.adminReconcileUser(userId),
    onSuccess: () => {
      showSuccessToast("User accounting reconciled");
      queryClient.invalidateQueries({ queryKey: ["/api/admin/storage/users"] });
      if (selectedUserId) {
        queryClient.invalidateQueries({ queryKey: ["/api/admin/storage/users", selectedUserId] });
      }
    },
    onError: (err) => showErrorToast(err.message),
  });

  const overview = overviewRes?.data?.overview || {};
  const storageByLicence = (overviewRes?.data?.storageByLicence || []).map((l) => ({
    licence: l.licenceCode,
    allocatedMb: Number((l.allocatedBytes / (1024 * 1024)).toFixed(1)),
    usedMb: Number((l.usedBytes / (1024 * 1024)).toFixed(1)),
  }));
  const storageGrowth = (overviewRes?.data?.storageGrowth || []).map((g) => ({
    month: g.month,
    mb: Number((g.bytes / (1024 * 1024)).toFixed(2)),
  }));

  const users = usersRes?.data?.users || [];
  const organizations = usersRes?.data?.organizations || [];
  const pagination = usersRes?.data?.pagination || { page: 1, totalPages: 1, total: 0 };

  const statCards = [
    {
      title: "Registered Users",
      value: (overview.totalRegisteredUsers || 0).toLocaleString(),
      icon: Users,
      color: "text-blue-600",
      bg: "bg-blue-50",
    },
    {
      title: "Organizations",
      value: (overview.totalOrganizations || 0).toLocaleString(),
      icon: Building2,
      color: "text-[#253140]",
      bg: "bg-slate-100",
    },
    {
      title: "Total Allocated Quota",
      value: formatStorageSize(overview.totalAllocatedBytes),
      icon: HardDrive,
      color: "text-blue-600",
      bg: "bg-blue-50",
    },
    {
      title: "Total Used Storage",
      value: formatStorageSize(overview.totalUsedBytes),
      icon: Database,
      color: "text-amber-600",
      bg: "bg-amber-50",
    },
    {
      title: "Total Remaining",
      value: formatStorageSize(overview.totalRemainingBytes),
      icon: CheckCircle2,
      color: "text-emerald-600",
      bg: "bg-emerald-50",
    },
    {
      title: "Total Files",
      value: (overview.totalFiles || 0).toLocaleString(),
      icon: Files,
      color: "text-blue-600",
      bg: "bg-blue-50",
    },
    {
      title: "Recycle Bin Storage",
      value: formatStorageSize(overview.recycleBinBytes),
      icon: Trash2,
      color: "text-red-600",
      bg: "bg-red-50",
    },
    {
      title: "Actual R2 Consumption",
      value: formatStorageSize(overview.actualR2ConsumptionBytes),
      icon: Cloud,
      color: "text-[#253140]",
      bg: "bg-slate-100",
    },
  ];

  const openQuotaModal = (u) => {
    setQuotaModalUser(u);
    setQuotaMbInput(String(Math.round((u.allocatedBytes || 0) / (1024 * 1024))));
    setQuotaReason("");
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-[#253140] rounded-sm shadow-xs">
            <HardDrive className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              Platform Storage Management
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">
              Monitor quotas, actual R2 consumption, user overrides, and platform storage health
            </p>
          </div>
        </div>

        <SuperAdminStorageNav />
      </div>

      {/* 8+ Platform KPI Cards */}
      {overviewLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[...Array(8)].map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-sm bg-white" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {statCards.map((s) => {
            const Icon = s.icon;
            return (
              <div
                key={s.title}
                className="bg-white rounded-sm border border-gray-200 p-4 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-gray-500">
                      {s.title}
                    </p>
                    <p className="text-2xl font-bold text-gray-900 mt-1">{s.value}</p>
                  </div>
                  <div className={`p-2.5 rounded-sm ${s.bg}`}>
                    <Icon className={`h-5 w-5 ${s.color}`} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Charts: Storage by Licence & Storage Growth */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-sm border border-gray-200 p-5 shadow-xs">
          <h3 className="text-base font-semibold text-gray-900 mb-1">Storage by Licence (MB)</h3>
          <p className="text-xs text-gray-500 mb-3">Allocated vs Used storage across licence tiers</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={storageByLicence}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="licence" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} unit=" MB" />
                <Tooltip />
                <Bar dataKey="allocatedMb" name="Allocated (MB)" fill="#cbd5e1" radius={[2, 2, 0, 0]} />
                <Bar dataKey="usedMb" name="Used (MB)" fill="#2563eb" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-sm border border-gray-200 p-5 shadow-xs">
          <h3 className="text-base font-semibold text-gray-900 mb-1">Platform Storage Growth</h3>
          <p className="text-xs text-gray-500 mb-3">Monthly uploaded volume (MB)</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={storageGrowth}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} unit=" MB" />
                <Tooltip />
                <Area type="monotone" dataKey="mb" name="Uploaded (MB)" stroke="#253140" fill="#dbeafe" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* User Storage Table */}
      <div className="bg-white rounded-sm border border-gray-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold text-gray-900">User Storage Directory</h3>
            <p className="text-xs text-gray-500">
              Inspect user storage consumption, override quotas, or manage upload restrictions
            </p>
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name or email..."
              className="pl-9 h-8 rounded-sm bg-white"
            />
          </div>

          <select
            value={organizationId}
            onChange={(e) => {
              setOrganizationId(e.target.value);
              setPage(1);
            }}
            className="h-8 rounded-sm border border-gray-300 bg-white px-3 text-sm"
          >
            <option value="ALL">All Organizations</option>
            <option value="INDIVIDUAL">Individual Accounts</option>
            {organizations.map((org) => (
              <option key={org._id} value={org._id}>
                {org.name}
              </option>
            ))}
          </select>

          <select
            value={licenceCode}
            onChange={(e) => {
              setLicenceCode(e.target.value);
              setPage(1);
            }}
            className="h-8 rounded-sm border border-gray-300 bg-white px-3 text-sm"
          >
            <option value="ALL">All Licences</option>
            <option value="EXPLORE">Explore</option>
            <option value="PLAN">Plan</option>
            <option value="EXECUTE">Execute</option>
            <option value="OPTIMIZE">Optimize</option>
            <option value="EXPIRED">Expired</option>
          </select>

          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="h-8 rounded-sm border border-gray-300 bg-white px-3 text-sm"
          >
            <option value="ALL">All Statuses</option>
            <option value="NORMAL">Normal</option>
            <option value="WARNING">Warning (70%+)</option>
            <option value="CRITICAL">Critical (90%+)</option>
            <option value="FULL">Full (100%)</option>
            <option value="OVER_QUOTA">Over Quota</option>
            <option value="EXPIRED">Expired</option>
          </select>
        </div>

        {/* Table */}
        {usersLoading ? (
          <div className="space-y-2">
            {[...Array(6)].map((_, i) => (
              <Skeleton key={i} className="h-12 w-full rounded-sm" />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-600">
                <tr>
                  <th className="py-3 px-3 text-left">User</th>
                  <th className="py-3 px-3 text-left">Organization</th>
                  <th className="py-3 px-3 text-left">Licence</th>
                  <th className="py-3 px-3 text-right">Allocated</th>
                  <th className="py-3 px-3 text-right">Used</th>
                  <th className="py-3 px-3 text-right">Available</th>
                  <th className="py-3 px-3 text-right">Recycle Bin</th>
                  <th className="py-3 px-3 text-center">Files</th>
                  <th className="py-3 px-3 text-left">Status</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {users.map((u) => {
                  const colors = getVisualStateColor(u.storageStatus);
                  return (
                    <tr key={u.userId} className="hover:bg-gray-50/70">
                      <td className="py-2.5 px-3">
                        <p className="font-semibold text-gray-900">{u.name}</p>
                        <p className="text-xs text-gray-500">{u.email}</p>
                      </td>
                      <td className="py-2.5 px-3 text-xs text-gray-700">{u.organizationName}</td>
                      <td className="py-2.5 px-3">
                        <Badge variant="outline" className="text-xs rounded-sm">
                          {u.licenceCode}
                          {u.isCustomOverride ? " *" : ""}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-3 text-right text-xs font-medium whitespace-nowrap">
                        {formatStorageSize(u.allocatedBytes)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-xs font-semibold whitespace-nowrap">
                        {formatStorageSize(u.usedBytes)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-xs text-gray-600 whitespace-nowrap">
                        {formatStorageSize(u.availableBytes)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-xs text-gray-600 whitespace-nowrap">
                        {formatStorageSize(u.recycleBinBytes)}
                      </td>
                      <td className="py-2.5 px-3 text-center text-xs">{u.fileCount}</td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1">
                          <Badge variant="outline" className={`text-[11px] rounded-sm ${colors.badge}`}>
                            {colors.label}
                          </Badge>
                          {u.uploadRestricted && (
                            <Badge variant="destructive" className="text-[10px] rounded-sm">
                              Restricted
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-sm text-blue-600 hover:bg-blue-50"
                            title="Inspect User Storage"
                            onClick={() => setSelectedUserId(u.userId)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-sm text-gray-700"
                            title="Change Quota Override"
                            onClick={() => openQuotaModal(u)}
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-xs text-gray-600">
            <span>
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} users)
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                className="h-8 px-2.5 rounded-sm"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 px-2.5 rounded-sm"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Quota Override Modal */}
      <Dialog open={Boolean(quotaModalUser)} onOpenChange={(v) => !v && setQuotaModalUser(null)}>
        <DialogContent className="rounded-sm">
          <DialogHeader>
            <DialogTitle>Override Storage Quota</DialogTitle>
            <DialogDescription>
              Set a custom storage allocation for {quotaModalUser?.name} ({quotaModalUser?.email}). Every manual change is audited.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label>New Quota (MB)</Label>
              <Input
                type="number"
                min="0"
                value={quotaMbInput}
                onChange={(e) => setQuotaMbInput(e.target.value)}
                placeholder="e.g. 2048"
                className="mt-1 h-8 rounded-sm"
              />
            </div>
            <div>
              <Label>Reason (Required)</Label>
              <Input
                value={quotaReason}
                onChange={(e) => setQuotaReason(e.target.value)}
                placeholder="e.g. Enterprise customer custom storage grant"
                className="mt-1 h-8 rounded-sm"
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            {quotaModalUser?.isCustomOverride && (
              <Button
                variant="outline"
                size="sm"
                className="h-8 rounded-sm"
                disabled={quotaMutation.isPending}
                onClick={() =>
                  quotaMutation.mutate({
                    userId: quotaModalUser.userId,
                    payload: { clearOverride: true, reason: "Reset to licence default" },
                  })
                }
              >
                Reset to Licence Default
              </Button>
            )}
            <Button
              size="sm"
              className="h-8 rounded-sm bg-blue-600 hover:bg-blue-700 text-white"
              disabled={quotaMutation.isPending || !quotaReason.trim() || quotaMbInput === ""}
              onClick={() =>
                quotaMutation.mutate({
                  userId: quotaModalUser.userId,
                  payload: {
                    quotaBytes: Math.round(Number(quotaMbInput) * 1024 * 1024),
                    reason: quotaReason,
                  },
                })
              }
            >
              Save Quota Override
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* User Storage Detail Modal */}
      <Dialog open={Boolean(selectedUserId)} onOpenChange={(v) => !v && setSelectedUserId(null)}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto rounded-sm">
          <DialogHeader>
            <DialogTitle>User Storage Inspector</DialogTitle>
            <DialogDescription>
              {userDetailRes?.data?.user?.name} ({userDetailRes?.data?.user?.email})
            </DialogDescription>
          </DialogHeader>

          {detailLoading ? (
            <div className="space-y-3 py-4">
              <Skeleton className="h-20 w-full rounded-sm" />
              <Skeleton className="h-40 w-full rounded-sm" />
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-gray-50 p-3 rounded-sm border text-xs">
                <div>
                  <span className="text-gray-500">Licence</span>
                  <p className="font-bold text-gray-900 mt-0.5">
                    {userDetailRes?.data?.account?.licenceCode}
                  </p>
                </div>
                <div>
                  <span className="text-gray-500">Allocated</span>
                  <p className="font-bold text-gray-900 mt-0.5">
                    {formatStorageSize(userDetailRes?.data?.account?.allocatedBytes)}
                  </p>
                </div>
                <div>
                  <span className="text-gray-500">Used</span>
                  <p className="font-bold text-gray-900 mt-0.5">
                    {formatStorageSize(userDetailRes?.data?.account?.usedBytes)}
                  </p>
                </div>
                <div>
                  <span className="text-gray-500">Recycle Bin</span>
                  <p className="font-bold text-gray-900 mt-0.5">
                    {formatStorageSize(userDetailRes?.data?.account?.recycleBinBytes)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 rounded-sm"
                  onClick={() => reconcileUserMutation.mutate(selectedUserId)}
                  disabled={reconcileUserMutation.isPending}
                >
                  <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                  Reconcile Accounting
                </Button>
                {userDetailRes?.data?.account?.uploadRestriction?.isRestricted ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 rounded-sm"
                    onClick={() =>
                      restrictMutation.mutate({
                        userId: selectedUserId,
                        payload: { isRestricted: false },
                      })
                    }
                  >
                    <ShieldCheck className="h-3.5 w-3.5 mr-1.5 text-emerald-600" />
                    Lift Upload Restriction
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="destructive"
                    className="h-8 rounded-sm"
                    onClick={() =>
                      restrictMutation.mutate({
                        userId: selectedUserId,
                        payload: {
                          isRestricted: true,
                          reason: "Temporary upload restriction placed by Super Admin review",
                        },
                      })
                    }
                  >
                    <ShieldBan className="h-3.5 w-3.5 mr-1.5" />
                    Temporarily Restrict Uploads
                  </Button>
                )}
              </div>

              <div>
                <h4 className="text-sm font-semibold mb-2">
                  Files Metadata ({userDetailRes?.data?.files?.length || 0})
                </h4>
                <div className="max-h-48 overflow-y-auto border rounded-sm divide-y text-xs">
                  {(userDetailRes?.data?.files || []).map((f) => (
                    <div key={f._id} className="p-2.5 flex items-center justify-between">
                      <div className="min-w-0 pr-3">
                        <p className="font-medium text-gray-900 truncate">{f.originalName}</p>
                        <p className="text-gray-400">
                          {f.status} • {f.storageKey}
                        </p>
                      </div>
                      <span className="font-semibold whitespace-nowrap">
                        {formatStorageSize(f.sizeBytes)}
                      </span>
                    </div>
                  ))}
                  {(userDetailRes?.data?.files || []).length === 0 && (
                    <p className="p-4 text-center text-gray-400">No files recorded</p>
                  )}
                </div>
              </div>

              <div>
                <h4 className="text-sm font-semibold mb-2">Recent Transactions</h4>
                <div className="max-h-40 overflow-y-auto border rounded-sm divide-y text-xs">
                  {(userDetailRes?.data?.transactions || []).map((t) => (
                    <div key={t._id} className="p-2 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <Badge variant="outline" className="text-[10px] mr-1.5 rounded-sm">
                          {t.transactionType}
                        </Badge>
                        <span className="text-gray-700">{t.description}</span>
                      </div>
                      <span className="text-gray-500 whitespace-nowrap">
                        {new Date(t.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
