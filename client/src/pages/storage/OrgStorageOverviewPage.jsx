import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import {
  Users,
  HardDrive,
  Database,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Trash2,
  Search,
  Eye,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  storageApi,
  formatStorageSize,
  getVisualStateColor,
  CATEGORY_LABELS,
} from "@/services/storageService";
import { StorageSubNav } from "@/components/storage/StorageSharedComponents";

export default function OrgStorageOverviewPage() {
  const [search, setSearch] = useState("");
  const [licence, setLicence] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [department, setDepartment] = useState("ALL");
  const [page, setPage] = useState(1);

  const { data: overviewData, isLoading: overviewLoading } = useQuery({
    queryKey: ["/api/storage/organization/overview"],
    queryFn: () => storageApi.getOrgOverview(),
  });

  const { data: membersData, isLoading: membersLoading } = useQuery({
    queryKey: ["/api/storage/organization/members", { search, licence, status, department, page }],
    queryFn: () =>
      storageApi.getOrgMembers({ search, licence, status, department, page, limit: 15 }),
    keepPreviousData: true,
  });

  const summary = overviewData?.data?.summary || {};
  const categories = overviewData?.data?.categories || [];
  const members = membersData?.data?.members || [];
  const departments = membersData?.data?.departments || [];
  const pagination = membersData?.data?.pagination || { page: 1, totalPages: 1, total: 0 };

  const cards = [
    {
      title: "Organization Members",
      value: summary.totalMembers || 0,
      icon: Users,
      color: "bg-blue-50 text-blue-600",
    },
    {
      title: "Total Allocated Storage",
      value: formatStorageSize(summary.totalAllocatedBytes),
      icon: HardDrive,
      color: "bg-slate-100 text-[#253140]",
    },
    {
      title: "Total Consumed Storage",
      value: formatStorageSize(summary.totalConsumedBytes),
      icon: Database,
      color: "bg-blue-50 text-blue-600",
    },
    {
      title: "Total Available Storage",
      value: formatStorageSize(summary.totalAvailableBytes),
      icon: CheckCircle2,
      color: "bg-emerald-50 text-emerald-600",
    },
    {
      title: "Approaching Quota (70%+)",
      value: summary.approachingQuotaCount || 0,
      icon: AlertTriangle,
      color: "bg-amber-50 text-amber-600",
    },
    {
      title: "Full Storage (100%)",
      value: summary.fullQuotaCount || 0,
      icon: AlertCircle,
      color: "bg-red-50 text-red-600",
    },
    {
      title: "Recycle Bin Storage",
      value: formatStorageSize(summary.totalRecycleBinBytes),
      icon: Trash2,
      color: "bg-slate-100 text-slate-600",
    },
  ];

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Organization Storage Overview</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Monitor individual member storage quotas and consumption across your organization.
          </p>
        </div>
        <StorageSubNav />
      </div>

      {/* Overview Stat Cards */}
      {overviewLoading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-sm" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {cards.map((c) => {
            const Icon = c.icon;
            return (
              <Card key={c.title} className="border-gray-200 shadow-xs bg-white rounded-sm">
                <CardContent className="p-4 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-gray-500">{c.title}</p>
                    <p className="text-xl font-bold text-gray-900 mt-1">{c.value}</p>
                  </div>
                  <div className={`p-2.5 rounded-sm ${c.color}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Category Summary */}
      {categories.length > 0 && (
        <Card className="border-gray-200 shadow-xs bg-white rounded-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">Organization Storage by Category</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {categories.map((c) => (
                <div key={c.category} className="p-3 rounded-sm border border-gray-200 bg-gray-50/50">
                  <p className="text-xs text-gray-500">{CATEGORY_LABELS[c.category] || c.category}</p>
                  <p className="text-base font-bold text-gray-900 mt-0.5">
                    {formatStorageSize(c.bytes)}
                  </p>
                  <p className="text-[11px] text-gray-400">{c.count} file(s)</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Filters + Member Table */}
      <Card className="border-gray-200 shadow-xs bg-white rounded-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold">Member Storage Consumption</CardTitle>
          <CardDescription className="text-xs">
            Each member receives an independent licence-based storage quota.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search member..."
                className="pl-9 h-8 rounded-sm"
              />
            </div>

            <select
              value={licence}
              onChange={(e) => {
                setLicence(e.target.value);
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
              <option value="ALL">All Storage Statuses</option>
              <option value="NORMAL">Normal (&lt;70%)</option>
              <option value="WARNING">Warning (70–89%)</option>
              <option value="CRITICAL">Critical (90–99%)</option>
              <option value="FULL">Full (100%)</option>
            </select>

            <select
              value={department}
              onChange={(e) => {
                setDepartment(e.target.value);
                setPage(1);
              }}
              className="h-8 rounded-sm border border-gray-300 bg-white px-3 text-sm"
            >
              <option value="ALL">All Departments</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          {membersLoading ? (
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-sm" />
              ))}
            </div>
          ) : members.length === 0 ? (
            <div className="text-center py-10 text-gray-500 text-sm">
              No organization members match these filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-200 text-xs font-medium text-gray-500">
                  <tr>
                    <th className="py-3 px-4 text-left">Member</th>
                    <th className="py-3 px-4 text-left">Licence</th>
                    <th className="py-3 px-4 text-right">Used</th>
                    <th className="py-3 px-4 text-right">Allocated</th>
                    <th className="py-3 px-4 text-left">Usage</th>
                    <th className="py-3 px-4 text-left">Status</th>
                    <th className="py-3 px-4 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {members.map((m) => {
                    const colors = getVisualStateColor(m.status);
                    return (
                      <tr key={m.userId} className="hover:bg-gray-50/70">
                        <td className="py-3 px-4">
                          <p className="font-medium text-gray-900">{m.name}</p>
                          <p className="text-xs text-gray-400">
                            {m.email}
                            {m.department ? ` • ${m.department}` : ""}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <Badge variant="outline" className="text-xs rounded-sm">
                            {m.licenceCode}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-right text-xs font-medium text-gray-800 whitespace-nowrap">
                          {formatStorageSize(m.usedBytes)}
                        </td>
                        <td className="py-3 px-4 text-right text-xs text-gray-600 whitespace-nowrap">
                          {formatStorageSize(m.allocatedBytes)}
                        </td>
                        <td className="py-3 px-4 min-w-[140px]">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 bg-gray-100 rounded-sm overflow-hidden">
                              <div
                                className={`h-full rounded-sm ${colors.bar}`}
                                style={{ width: `${Math.min(100, m.usagePercentage)}%` }}
                              />
                            </div>
                            <span className="text-xs font-medium text-gray-700 w-10 text-right">
                              {m.usagePercentage}%
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <Badge variant="outline" className={`text-xs rounded-sm ${colors.badge}`}>
                            {colors.label}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <Link href={`/admin/storage/members/${m.userId}`}>
                            <Button variant="ghost" size="sm" className="h-8 rounded-sm text-xs">
                              <Eye className="h-3.5 w-3.5 mr-1" />
                              Inspect
                            </Button>
                          </Link>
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
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} members)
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
        </CardContent>
      </Card>
    </div>
  );
}
