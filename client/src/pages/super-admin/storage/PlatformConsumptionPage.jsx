import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Cloud, Database, Trash2, Layers, Users, DollarSign } from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { storageApi, formatStorageSize } from "@/services/storageService";
import { SuperAdminStorageNav } from "./SuperAdminStorageSubNav";

export default function PlatformConsumptionPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["/api/admin/storage/consumption"],
    queryFn: () => storageApi.adminGetConsumption(),
  });

  const payload = data?.data || {};
  const infra = payload.infrastructure || {};
  const byLicence = (payload.byLicence || []).map((l) => ({
    licence: l.licenceCode,
    allocatedMb: Number((l.allocatedBytes / (1024 * 1024)).toFixed(2)),
    usedMb: Number((l.usedBytes / (1024 * 1024)).toFixed(2)),
  }));
  const monthlyGrowth = (payload.monthlyGrowth || []).map((m) => ({
    month: m.month,
    mb: Number((m.bytes / (1024 * 1024)).toFixed(2)),
  }));

  const cards = [
    {
      title: "Actual R2 Infrastructure",
      value: formatStorageSize(infra.actualR2Bytes),
      sub: `${(infra.totalUploadedObjects || 0).toLocaleString()} objects`,
      icon: Cloud,
      color: "text-[#253140] bg-slate-100",
    },
    {
      title: "Active Object Storage",
      value: formatStorageSize(infra.totalActiveStorageBytes),
      sub: "Live non-deleted files",
      icon: Database,
      color: "text-blue-600 bg-blue-50",
    },
    {
      title: "Recycle Bin Storage",
      value: formatStorageSize(infra.totalRecycleBinStorageBytes),
      sub: "Pending retention expiry",
      icon: Trash2,
      color: "text-red-600 bg-red-50",
    },
    {
      title: "Allocated Quota vs Avg/User",
      value: formatStorageSize(infra.totalAllocatedQuotaBytes),
      sub: `Avg/user: ${formatStorageSize(infra.averageConsumptionPerUserBytes)}`,
      icon: Layers,
      color: "text-emerald-600 bg-emerald-50",
    },
  ];

  return (
    <div className="min-h-screen bg-gray-50 p-6 space-y-5">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-[#253140] rounded-sm shadow-xs">
            <Cloud className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              Platform R2 Consumption
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">
              Separate tracking of actual Cloudflare R2 storage consumption vs user quota allocations
            </p>
          </div>
        </div>
        <SuperAdminStorageNav />
      </div>

      {/* Infrastructure KPIs */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-sm bg-white" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {cards.map((c) => {
            const Icon = c.icon;
            return (
              <div
                key={c.title}
                className="bg-white rounded-sm border border-gray-200 p-4 shadow-xs flex items-center justify-between"
              >
                <div>
                  <p className="text-xs font-medium text-gray-500">{c.title}</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">{c.value}</p>
                  <p className="text-xs text-gray-500 mt-0.5">{c.sub}</p>
                </div>
                <div className={`p-2.5 rounded-sm ${c.color}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {infra.estimatedMonthlyCost && (
        <div className="bg-white rounded-sm border border-emerald-200 p-4 shadow-xs flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-sm bg-emerald-50 text-emerald-600">
              <DollarSign className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-gray-900">
                Estimated Monthly R2 Storage Cost: {infra.estimatedMonthlyCost.currency}{" "}
                {infra.estimatedMonthlyCost.amount.toFixed(4)}
              </p>
              <p className="text-xs text-gray-500">
                Calculated using configured verified rate (${infra.estimatedMonthlyCost.ratePerGbMonth}/GB-month •{" "}
                {infra.estimatedMonthlyCost.sourceLabel})
              </p>
            </div>
          </div>
          <Badge variant="outline" className="rounded-sm">Verified Config</Badge>
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-sm border border-gray-200 p-5 shadow-xs">
          <h3 className="text-base font-semibold text-gray-900 mb-3">Quota vs Actual Consumption by Licence (MB)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byLicence}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="licence" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} unit=" MB" />
                <Tooltip />
                <Bar dataKey="allocatedMb" name="Allocated Quota (MB)" fill="#cbd5e1" radius={[2, 2, 0, 0]} />
                <Bar dataKey="usedMb" name="Actual Used (MB)" fill="#2563eb" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-sm border border-gray-200 p-5 shadow-xs">
          <h3 className="text-base font-semibold text-gray-900 mb-3">Monthly Storage Growth (MB)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyGrowth}>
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

      {/* Organization & Top Users Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-sm border border-gray-200 p-5 shadow-xs">
          <h3 className="text-base font-semibold text-gray-900 mb-3">Consumption by Organization</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-gray-50 border-b text-gray-600">
                <tr>
                  <th className="py-2.5 px-3 text-left">Organization</th>
                  <th className="py-2.5 px-3 text-center">Members</th>
                  <th className="py-2.5 px-3 text-right">Used</th>
                  <th className="py-2.5 px-3 text-right">Allocated</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(payload.byOrganization || []).map((o) => (
                  <tr key={o.organizationId}>
                    <td className="py-2 px-3 font-medium text-gray-900">{o.organizationName}</td>
                    <td className="py-2 px-3 text-center">{o.members}</td>
                    <td className="py-2 px-3 text-right font-semibold">{formatStorageSize(o.usedBytes)}</td>
                    <td className="py-2 px-3 text-right text-gray-500">
                      {formatStorageSize(o.allocatedBytes)}
                    </td>
                  </tr>
                ))}
                {(payload.byOrganization || []).length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-gray-400">
                      No organization consumption recorded yet
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-sm border border-gray-200 p-5 shadow-xs">
          <h3 className="text-base font-semibold text-gray-900 mb-3 flex items-center gap-2">
            <Users className="h-4 w-4 text-blue-600" />
            Top Storage Consumers
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-gray-50 border-b text-gray-600">
                <tr>
                  <th className="py-2.5 px-3 text-left">User</th>
                  <th className="py-2.5 px-3 text-left">Licence</th>
                  <th className="py-2.5 px-3 text-right">Used</th>
                  <th className="py-2.5 px-3 text-right">Allocated</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(payload.byUser || []).map((u) => (
                  <tr key={u.userId}>
                    <td className="py-2 px-3">
                      <p className="font-medium text-gray-900">{u.name}</p>
                      <p className="text-gray-400">{u.email}</p>
                    </td>
                    <td className="py-2 px-3">
                      <Badge variant="outline" className="rounded-sm">{u.licenceCode}</Badge>
                    </td>
                    <td className="py-2 px-3 text-right font-semibold">{formatStorageSize(u.usedBytes)}</td>
                    <td className="py-2 px-3 text-right text-gray-500">
                      {formatStorageSize(u.allocatedBytes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
