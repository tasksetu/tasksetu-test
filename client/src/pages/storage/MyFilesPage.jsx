import React, { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import {
  Search,
  Upload,
  Eye,
  Download,
  Trash2,
  FolderOpen,
  Loader2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { useShowToast } from "@/utils/ToastMessage";
import {
  storageApi,
  formatStorageSize,
  CATEGORY_LABELS,
} from "@/services/storageService";
import {
  StorageSubNav,
  FileTypeIcon,
  FilePreviewModal,
  triggerSecureFileDownload,
} from "@/components/storage/StorageSharedComponents";

export default function MyFilesPage() {
  const queryClient = useQueryClient();
  const { showSuccessToast, showErrorToast } = useShowToast();
  const fileInputRef = useRef(null);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [previewFile, setPreviewFile] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isUploading, setIsUploading] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["/api/storage/files", { search, category, dateFrom, dateTo, page }],
    queryFn: () =>
      storageApi.listFiles({ search, category, dateFrom, dateTo, page, limit: 15 }),
    keepPreviousData: true,
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => storageApi.softDeleteFile(id),
    onSuccess: () => {
      showSuccessToast("File moved to Recycle Bin");
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ["/api/storage/files"] });
      queryClient.invalidateQueries({ queryKey: ["/api/storage/overview"] });
      queryClient.invalidateQueries({ queryKey: ["/api/storage/recycle-bin"] });
    },
    onError: (err) => showErrorToast(err.message),
  });

  const handleUploadChange = async (e) => {
    const selected = e.target.files;
    if (!selected || selected.length === 0) return;

    setIsUploading(true);
    try {
      const res = await storageApi.uploadFiles(selected);
      showSuccessToast(res.message || "File(s) uploaded successfully");
      queryClient.invalidateQueries({ queryKey: ["/api/storage/files"] });
      queryClient.invalidateQueries({ queryKey: ["/api/storage/overview"] });
    } catch (err) {
      showErrorToast(err.message || "Upload failed");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const files = data?.data?.files || [];
  const pagination = data?.data?.pagination || { page: 1, totalPages: 1, total: 0 };

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">My Files</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Search, preview, download, and manage all your uploaded files.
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
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
          >
            {isUploading ? (
              <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
            ) : (
              <Upload className="h-4 w-4 mr-1.5" />
            )}
            Upload
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card className="border-gray-200 shadow-xs bg-white rounded-sm">
        <CardContent className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="relative lg:col-span-2">
              <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by filename..."
                className="pl-9 h-8 rounded-sm"
              />
            </div>

            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="h-8 rounded-sm border border-gray-300 bg-white px-3 text-sm"
            >
              <option value="ALL">All Categories</option>
              {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>

            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className="h-8 rounded-sm"
              title="From date"
            />
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className="h-8 rounded-sm"
              title="To date"
            />
          </div>
        </CardContent>
      </Card>

      {/* File Table */}
      <Card className="border-gray-200 shadow-xs bg-white rounded-sm">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">
              {[...Array(6)].map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-sm" />
              ))}
            </div>
          ) : files.length === 0 ? (
            <div className="text-center py-14 text-gray-500">
              <FolderOpen className="h-10 w-10 text-gray-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-gray-700">No files match your filters</p>
              <p className="text-xs text-gray-400 mt-1">
                Try clearing search filters or upload new files.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-200 text-xs font-medium text-gray-500">
                  <tr>
                    <th className="py-3 px-4 text-left">Filename</th>
                    <th className="py-3 px-4 text-left">Category</th>
                    <th className="py-3 px-4 text-left">Size</th>
                    <th className="py-3 px-4 text-left">Related Task</th>
                    <th className="py-3 px-4 text-left">Uploaded</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {files.map((file) => (
                    <tr key={file._id} className="hover:bg-gray-50/70">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <FileTypeIcon
                            mimeType={file.mimeType}
                            extension={file.extension}
                            category={file.category}
                          />
                          <div>
                            <p className="font-medium text-gray-900 truncate max-w-[260px]">
                              {file.originalName}
                            </p>
                            <p className="text-[11px] text-gray-400">{file.mimeType}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant="outline" className="text-xs font-normal rounded-sm">
                          {CATEGORY_LABELS[file.category] || file.category}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-xs text-gray-700 whitespace-nowrap">
                        {formatStorageSize(file.sizeBytes)}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {file.taskId ? (
                          <Link href={`/tasks/${file.taskId}`}>
                            <span className="text-blue-600 hover:underline cursor-pointer">
                              {file.taskTitle || "Open Task"}
                            </span>
                          </Link>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-gray-500 whitespace-nowrap">
                        {new Date(file.uploadedAt).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-sm text-gray-600"
                            onClick={() => setPreviewFile(file)}
                            title="Preview"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-sm text-gray-600"
                            onClick={() =>
                              triggerSecureFileDownload(file._id, file.originalName).catch((e) =>
                                showErrorToast(e.message)
                              )
                            }
                            title="Download"
                          >
                            <Download className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-sm text-red-600 hover:bg-red-50"
                            onClick={() => setDeleteTarget(file)}
                            title="Move to Recycle Bin"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-gray-200 text-xs text-gray-600">
              <span>
                Showing page {pagination.page} of {pagination.totalPages} ({pagination.total} files)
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
        description={`"${deleteTarget?.originalName}" will be moved to Recycle Bin and remain recoverable until the retention period expires.`}
        confirmText="Move to Recycle Bin"
        variant="destructive"
      />
    </div>
  );
}
