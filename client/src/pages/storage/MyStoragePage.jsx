import React, { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import {
  HardDrive,
  Database,
  CheckCircle2,
  Files,
  Upload,
  Eye,
  Download,
  Trash2,
  ArrowRight,
  Loader2,
  ShieldAlert,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { useShowToast } from "@/utils/ToastMessage";
import { storageApi, formatStorageSize } from "@/services/storageService";
import {
  StorageSubNav,
  StorageProgressBar,
  StorageWarningBanner,
  FileTypeIcon,
  FilePreviewModal,
  triggerSecureFileDownload,
} from "@/components/storage/StorageSharedComponents";

export default function MyStoragePage() {
  const queryClient = useQueryClient();
  const { showSuccessToast, showErrorToast } = useShowToast();
  const fileInputRef = useRef(null);

  const [previewFile, setPreviewFile] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isUploading, setIsUploading] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["/api/storage/overview"],
    queryFn: () => storageApi.getOverview(),
    staleTime: 15 * 1000,
  });

  const deleteMutation = useMutation({
    mutationFn: (fileId) => storageApi.softDeleteFile(fileId),
    onSuccess: () => {
      showSuccessToast("File moved to Recycle Bin");
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ["/api/storage/overview"] });
      queryClient.invalidateQueries({ queryKey: ["/api/storage/files"] });
      queryClient.invalidateQueries({ queryKey: ["/api/storage/recycle-bin"] });
    },
    onError: (err) => {
      showErrorToast(err.message || "Failed to delete file");
    },
  });

  const handleUploadChange = async (e) => {
    const selected = e.target.files;
    if (!selected || selected.length === 0) return;

    setIsUploading(true);
    try {
      const res = await storageApi.uploadFiles(selected);
      showSuccessToast(res.message || "File(s) uploaded successfully");
      queryClient.invalidateQueries({ queryKey: ["/api/storage/overview"] });
      queryClient.invalidateQueries({ queryKey: ["/api/storage/files"] });
    } catch (err) {
      showErrorToast(err.message || "Upload failed");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  if (isLoading) {
    return (
      <div className="p-6 space-y-6 max-w-7xl mx-auto">
        <Skeleton className="h-10 w-64 rounded-sm" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-sm" />
          ))}
        </div>
        <Skeleton className="h-36 rounded-sm" />
        <Skeleton className="h-64 rounded-sm" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-6 max-w-7xl mx-auto">
        <Card className="border-red-200 bg-red-50/50 rounded-sm">
          <CardContent className="p-6 flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-red-900">Unable to load storage overview</h3>
              <p className="text-sm text-red-700 mt-1">{error?.message}</p>
            </div>
            <Button variant="outline" size="sm" className="h-8 rounded-sm" onClick={() => refetch()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const overview = data?.data || {};
  const account = overview.account || {};
  const categories = overview.categories || [];
  const recentUploads = overview.recentUploads || [];

  const summaryCards = [
    {
      title: "Total Allocated Storage",
      value: formatStorageSize(account.allocatedBytes),
      sub: `${account.licenceName || account.licenceCode || "Explore"} Plan`,
      icon: HardDrive,
      iconBg: "bg-blue-50 text-blue-600",
    },
    {
      title: "Total Used Storage",
      value: formatStorageSize(account.usedBytes),
      sub: `${formatStorageSize(account.recycleBinBytes)} in Recycle Bin`,
      icon: Database,
      iconBg: "bg-slate-100 text-[#253140]",
    },
    {
      title: "Available Storage",
      value: formatStorageSize(account.availableBytes),
      sub: `Max file: ${formatStorageSize(account.maxFileSizeBytes)}`,
      icon: CheckCircle2,
      iconBg: "bg-emerald-50 text-emerald-600",
    },
    {
      title: "Total Uploaded Files",
      value: String(account.totalFileCount || 0),
      sub: `${account.activeFileCount || 0} active • ${account.recycleBinCount || 0} deleted`,
      icon: Files,
      iconBg: "bg-amber-50 text-amber-600",
    },
  ];

  const categoryColors = {
    IMAGES: "bg-blue-600",
    DOCUMENTS: "bg-emerald-600",
    PDFS: "bg-red-600",
    TASK_ATTACHMENTS: "bg-[#253140]",
    OTHER: "bg-slate-500",
  };

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">My Storage</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Monitor your licence storage quota, categories, and uploaded files.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StorageSubNav />
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={handleUploadChange}
          />
          <Button
            size="sm"
            className="h-8 rounded-sm bg-blue-600 hover:bg-blue-700 text-white"
            disabled={isUploading || account.uploadRestricted}
            onClick={() => fileInputRef.current?.click()}
          >
            {isUploading ? (
              <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
            ) : (
              <Upload className="h-4 w-4 mr-1.5" />
            )}
            {isUploading ? "Uploading..." : "Upload Files"}
          </Button>
        </div>
      </div>

      {/* Restriction Notice */}
      {account.uploadRestricted && (
        <div className="flex items-center gap-3 p-4 rounded-sm border border-red-200 bg-red-50 text-red-900">
          <ShieldAlert className="h-5 w-5 text-red-600 flex-shrink-0" />
          <div>
            <p className="text-sm font-semibold">Uploads Temporarily Restricted</p>
            <p className="text-xs opacity-90">{account.uploadRestrictionReason}</p>
          </div>
        </div>
      )}

      {/* Warning Banner (70%, 90%, 100%, Downgrade, Expired) */}
      <StorageWarningBanner
        warning={overview.warning}
        upgradeEligible={overview.upgradeEligible}
      />

      {/* A. Storage Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.title} className="border-gray-200 shadow-xs bg-white rounded-sm">
              <CardContent className="p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-xs font-medium text-gray-500">{card.title}</p>
                    <p className="text-2xl font-bold text-gray-900 mt-1">{card.value}</p>
                    <p className="text-xs text-gray-500 mt-1">{card.sub}</p>
                  </div>
                  <div className={`p-2.5 rounded-sm ${card.iconBg}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* B. Storage Usage Progress */}
      <Card className="border-gray-200 shadow-xs bg-white rounded-sm">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base font-semibold text-gray-900">
                Storage Usage Progress
              </CardTitle>
              <CardDescription className="text-xs">
                Active files and Recycle Bin files count toward your allocated quota.
              </CardDescription>
            </div>
            <Badge variant="outline" className="text-xs font-medium rounded-sm">
              {account.licenceName || account.licenceCode}
              {account.isCustomOverride ? " (Custom Quota)" : ""}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <StorageProgressBar
            usedBytes={account.usedBytes}
            allocatedBytes={account.allocatedBytes}
            visualState={account.visualState}
          />
        </CardContent>
      </Card>

      {/* C. Storage Categories & D. Recent Uploads */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Categories */}
        <Card className="border-gray-200 shadow-xs bg-white rounded-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold text-gray-900">
              Storage Categories
            </CardTitle>
            <CardDescription className="text-xs">
              Breakdown by file format and source
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {categories.map((cat) => (
              <div key={cat.category} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-gray-800">
                    {cat.label}{" "}
                    <span className="text-gray-400 font-normal">({cat.fileCount})</span>
                  </span>
                  <span className="font-semibold text-gray-700">
                    {formatStorageSize(cat.bytes)} ({cat.percentage}%)
                  </span>
                </div>
                <div className="w-full h-2 bg-gray-100 rounded-sm overflow-hidden">
                  <div
                    className={`h-full rounded-sm ${categoryColors[cat.category] || "bg-gray-500"}`}
                    style={{ width: `${Math.min(100, cat.percentage)}%` }}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Recent Uploads */}
        <Card className="border-gray-200 shadow-xs bg-white rounded-sm lg:col-span-2">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-semibold text-gray-900">
                Recent Uploads
              </CardTitle>
              <CardDescription className="text-xs">
                Your most recently uploaded files
              </CardDescription>
            </div>
            <Link href="/storage/files">
              <Button variant="ghost" size="sm" className="h-8 rounded-sm text-xs text-blue-600">
                View All Files
                <ArrowRight className="h-3.5 w-3.5 ml-1" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            {recentUploads.length === 0 ? (
              <div className="text-center py-10 text-gray-500 border border-dashed border-gray-200 rounded-sm">
                <Files className="h-8 w-8 text-gray-300 mx-auto mb-2" />
                <p className="text-sm font-medium text-gray-700">No uploaded files yet</p>
                <p className="text-xs text-gray-400 mt-0.5">
                  Upload files directly or attach them to tasks to see them here.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 text-left text-xs font-medium text-gray-500">
                      <th className="pb-2.5 pr-3">File</th>
                      <th className="pb-2.5 pr-3">Size</th>
                      <th className="pb-2.5 pr-3">Uploaded</th>
                      <th className="pb-2.5 pr-3">Task</th>
                      <th className="pb-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {recentUploads.map((file) => (
                      <tr key={file._id} className="hover:bg-gray-50/70">
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2.5 min-w-[180px]">
                            <FileTypeIcon
                              mimeType={file.mimeType}
                              extension={file.extension}
                              category={file.category}
                            />
                            <div className="min-w-0">
                              <p className="font-medium text-gray-900 truncate max-w-[200px]">
                                {file.originalName}
                              </p>
                              <p className="text-[11px] text-gray-400 uppercase">
                                {file.extension?.replace(".", "") || file.mimeType}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 text-xs text-gray-600 whitespace-nowrap">
                          {formatStorageSize(file.sizeBytes)}
                        </td>
                        <td className="py-2.5 pr-3 text-xs text-gray-500 whitespace-nowrap">
                          {new Date(file.uploadedAt).toLocaleDateString()}
                        </td>
                        <td className="py-2.5 pr-3 text-xs">
                          {file.taskId ? (
                            <Link href={`/tasks/${file.taskId}`}>
                              <span className="text-blue-600 hover:underline cursor-pointer truncate max-w-[130px] inline-block">
                                {file.taskTitle || "View Task"}
                              </span>
                            </Link>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 rounded-sm text-gray-600"
                              title="Preview"
                              onClick={() => setPreviewFile(file)}
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 rounded-sm text-gray-600"
                              title="Download"
                              onClick={() =>
                                triggerSecureFileDownload(file._id, file.originalName).catch((e) =>
                                  showErrorToast(e.message)
                                )
                              }
                            >
                              <Download className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 rounded-sm text-red-600 hover:bg-red-50"
                              title="Move to Recycle Bin"
                              onClick={() => setDeleteTarget(file)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <FilePreviewModal
        file={previewFile}
        open={Boolean(previewFile)}
        onClose={() => setPreviewFile(null)}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget._id)}
        title="Move file to Recycle Bin?"
        description={`"${deleteTarget?.originalName}" will be moved to the Recycle Bin for ${account.recycleBinRetentionDays || 30} days. Storage space is reclaimed only after permanent deletion.`}
        confirmText="Move to Recycle Bin"
        variant="destructive"
      />
    </div>
  );
}
