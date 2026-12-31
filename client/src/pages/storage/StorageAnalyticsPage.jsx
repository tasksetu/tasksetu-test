import React from "react";
import { useQuery } from "@tanstack/react-query";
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
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  storageApi,
  formatStorageSize,
  CATEGORY_LABELS,
} from "@/services/storageService";
import { StorageSubNav, FileTypeIcon } from "@/components/storage/StorageSharedComponents";

const PIE_COLORS = ["#2563eb", "#10b981", "#ef4444", "#253140", "#64748b"];

export default function StorageAnalyticsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["/api/storage/analytics"],
    queryFn: () => storageApi.getAnalytics(),
  });

  if (isLoading) {
    return (
      <div className="p-6 space-y-5 max-w-7xl mx-auto">
        <Skeleton className="h-10 w-64 rounded-sm" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Skeleton className="h-72 rounded-sm" />
          <Skeleton className="h-72 rounded-sm" />
        </div>
      </div>
    );
  }

  const analytics = data?.data || {};
  const dailyData = (analytics.dailyVolume || []).map((d) => ({
    date: d.date,
    mb: Number((d.bytes / (1024 * 1024)).toFixed(2)),
    count: d.count,
  }));
  const growthData = (analytics.storageGrowth || []).map((g) => ({
    month: g.month,
    cumulativeMb: Number((g.cumulativeBytes / (1024 * 1024)).toFixed(2)),
    uploadedMb: Number((g.uploadedBytes / (1024 * 1024)).toFixed(2)),
  }));
  const categoryData = (analytics.categoryBreakdown || []).map((c) => ({
    name: CATEGORY_LABELS[c.category] || c.category,
    value: c.bytes,
    count: c.count,
  }));

  const deletedSummary = analytics.deletedSummary || {};

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Storage Analytics</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Upload trends, storage growth, largest files, and activity audit.
          </p>
        </div>
        <StorageSubNav />
      </div>

      {/* Deleted & Recycle Bin Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Card className="border-gray-200 shadow-xs bg-white rounded-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500">Recycle Bin Storage</p>
              <p className="text-xl font-bold text-gray-900 mt-1">
                {formatStorageSize(deletedSummary.recycleBinBytes)}
              </p>
            </div>
            <Badge variant="outline" className="text-xs rounded-sm">
              {deletedSummary.recycleBinCount || 0} file(s)
            </Badge>
          </CardContent>
        </Card>
        <Card className="border-gray-200 shadow-xs bg-white rounded-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500">Permanently Deleted (Historical)</p>
              <p className="text-xl font-bold text-gray-900 mt-1">
                {formatStorageSize(deletedSummary.permanentlyDeletedBytes)}
              </p>
            </div>
            <Badge variant="outline" className="text-xs rounded-sm">
              {deletedSummary.permanentlyDeletedCount || 0} file(s)
            </Badge>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="border-gray-200 shadow-xs bg-white rounded-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">Daily Upload Volume (Last 30 Days)</CardTitle>
            <CardDescription className="text-xs">Uploaded megabytes per day</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {dailyData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-gray-400">
                No upload activity in the last 30 days
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} unit=" MB" />
                  <Tooltip formatter={(val) => [`${val} MB`, "Uploaded"]} />
                  <Bar dataKey="mb" fill="#2563eb" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="border-gray-200 shadow-xs bg-white rounded-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">Storage Growth Over Time</CardTitle>
            <CardDescription className="text-xs">Monthly & cumulative upload volume (MB)</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {growthData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-gray-400">
                No monthly growth data yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={growthData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} unit=" MB" />
                  <Tooltip formatter={(val) => [`${val} MB`]} />
                  <Area
                    type="monotone"
                    dataKey="cumulativeMb"
                    name="Cumulative"
                    stroke="#253140"
                    fill="#dbeafe"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Category Pie + Largest Files + Recent Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="border-gray-200 shadow-xs bg-white rounded-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">By Category</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            {categoryData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-gray-400">
                No files stored
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={75}
                    paddingAngle={2}
                  >
                    {categoryData.map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val) => formatStorageSize(val)} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="border-gray-200 shadow-xs bg-white rounded-sm lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">Largest Uploaded Files</CardTitle>
          </CardHeader>
          <CardContent>
            {(analytics.largestFiles || []).length === 0 ? (
              <p className="text-xs text-gray-400 py-8 text-center">No files uploaded yet</p>
            ) : (
              <div className="space-y-2">
                {analytics.largestFiles.slice(0, 6).map((f) => (
                  <div
                    key={f._id}
                    className="flex items-center justify-between p-2.5 rounded-sm border border-gray-100 bg-gray-50/50"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileTypeIcon mimeType={f.mimeType} category={f.category} />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-gray-900 truncate max-w-[260px]">
                          {f.originalName}
                        </p>
                        <p className="text-[11px] text-gray-400">
                          {new Date(f.uploadedAt).toLocaleDateString()} • {f.status}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-gray-800 whitespace-nowrap">
                      {formatStorageSize(f.sizeBytes)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Storage Activity */}
      <Card className="border-gray-200 shadow-xs bg-white rounded-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-semibold">Recent Storage Activity</CardTitle>
        </CardHeader>
        <CardContent>
          {(analytics.recentActivity || []).length === 0 ? (
            <p className="text-xs text-gray-400 py-6 text-center">No recent storage transactions</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {analytics.recentActivity.slice(0, 10).map((tx) => (
                <div key={tx._id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Badge variant="outline" className="text-[11px] rounded-sm">
                      {tx.transactionType}
                    </Badge>
                    <span className="text-gray-700 truncate">{tx.description}</span>
                  </div>
                  <div className="text-right whitespace-nowrap text-gray-500">
                    <span className="font-medium text-gray-800 mr-3">
                      {formatStorageSize(tx.sizeBytes)}
                    </span>
                    <span>{new Date(tx.createdAt).toLocaleString()}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
