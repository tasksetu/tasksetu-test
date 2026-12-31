import React from "react";
import { useQuery } from "@tanstack/react-query";
import { useRoute, Link } from "wouter";
import { ArrowLeft, User, Files } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  storageApi,
  formatStorageSize,
  CATEGORY_LABELS,
} from "@/services/storageService";
import {
  StorageSubNav,
  StorageProgressBar,
  FileTypeIcon,
} from "@/components/storage/StorageSharedComponents";

export default function MemberStorageDetailPage() {
  const [, params] = useRoute("/admin/storage/members/:userId");
  const userId = params?.userId;

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["/api/storage/organization/members", userId],
    queryFn: () => storageApi.getOrgMemberDetail(userId),
    enabled: Boolean(userId),
  });

  if (isLoading) {
    return (
      <div className="p-6 space-y-5 max-w-6xl mx-auto">
        <Skeleton className="h-10 w-64 rounded-sm" />
        <Skeleton className="h-40 rounded-sm" />
        <Skeleton className="h-64 rounded-sm" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-6 max-w-6xl mx-auto">
        <Card className="border-red-200 bg-red-50 rounded-sm">
          <CardContent className="p-6 flex items-center justify-between">
            <p className="text-sm text-red-800">{error?.message || "Failed to load member details"}</p>
            <Link href="/admin/storage">
              <Button variant="outline" size="sm" className="h-8 rounded-sm">
                Back to Organization Storage
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const member = data?.data?.member || {};
  const account = data?.data?.account || {};
  const categories = data?.data?.categories || [];
  const recentFiles = data?.data?.recentFiles || [];

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-6xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href="/admin/storage">
            <Button variant="outline" size="icon" className="h-8 w-8 rounded-sm">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{member.name}</h1>
            <p className="text-xs text-gray-500">
              {member.email} {member.department ? `• ${member.department}` : ""}
            </p>
          </div>
        </div>
        <StorageSubNav />
      </div>

      {/* Member Storage Summary */}
      <Card className="border-gray-200 shadow-xs bg-white rounded-sm">
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <User className="h-4 w-4 text-gray-500" />
            <CardTitle className="text-base font-semibold">Quota & Consumption</CardTitle>
          </div>
          <Badge variant="outline" className="text-xs rounded-sm">
            {account.licenceName || account.licenceCode}
          </Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          <StorageProgressBar
            usedBytes={account.usedBytes}
            allocatedBytes={account.allocatedBytes}
            visualState={account.status}
          />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-gray-100 text-xs">
            <div>
              <span className="text-gray-500">Allocated</span>
              <p className="font-semibold text-gray-900 mt-0.5">
                {formatStorageSize(account.allocatedBytes)}
              </p>
            </div>
            <div>
              <span className="text-gray-500">Used</span>
              <p className="font-semibold text-gray-900 mt-0.5">
                {formatStorageSize(account.usedBytes)}
              </p>
            </div>
            <div>
              <span className="text-gray-500">Available</span>
              <p className="font-semibold text-gray-900 mt-0.5">
                {formatStorageSize(account.availableBytes)}
              </p>
            </div>
            <div>
              <span className="text-gray-500">Recycle Bin</span>
              <p className="font-semibold text-gray-900 mt-0.5">
                {formatStorageSize(account.recycleBinBytes)}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Categories & Recent Files */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="border-gray-200 shadow-xs bg-white rounded-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">Categories</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {categories.length === 0 ? (
              <p className="text-xs text-gray-400">No files stored</p>
            ) : (
              categories.map((c) => (
                <div key={c.category} className="flex items-center justify-between text-xs">
                  <span className="text-gray-700 font-medium">
                    {CATEGORY_LABELS[c.category] || c.category} ({c.count})
                  </span>
                  <span className="font-semibold text-gray-900">{formatStorageSize(c.bytes)}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="border-gray-200 shadow-xs bg-white rounded-sm lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">Recent Uploaded Files</CardTitle>
          </CardHeader>
          <CardContent>
            {recentFiles.length === 0 ? (
              <div className="text-center py-8 text-gray-400 text-xs">
                <Files className="h-8 w-8 mx-auto mb-2 text-gray-300" />
                No active files
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {recentFiles.map((f) => (
                  <div key={f._id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileTypeIcon
                        mimeType={f.mimeType}
                        extension={f.extension}
                        category={f.category}
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-gray-900 truncate max-w-[260px]">
                          {f.originalName}
                        </p>
                        <p className="text-[11px] text-gray-400">
                          {CATEGORY_LABELS[f.category] || f.category} •{" "}
                          {new Date(f.uploadedAt).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-gray-700 whitespace-nowrap">
                      {formatStorageSize(f.sizeBytes)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
