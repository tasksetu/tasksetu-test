import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Trash2,
  RotateCcw,
  Search,
  AlertTriangle,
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
} from "@/components/storage/StorageSharedComponents";

export default function RecycleBinPage() {
  const queryClient = useQueryClient();
  const { showSuccessToast, showErrorToast } = useShowToast();

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);

  const [permanentTarget, setPermanentTarget] = useState(null);
  const [emptyConfirm, setEmptyConfirm] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["/api/storage/recycle-bin", { search, category, dateFrom, dateTo, page }],
    queryFn: () =>
      storageApi.getRecycleBin({ search, category, dateFrom, dateTo, page, limit: 15 }),
    keepPreviousData: true,
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/storage/recycle-bin"] });
    queryClient.invalidateQueries({ queryKey: ["/api/storage/overview"] });
    queryClient.invalidateQueries({ queryKey: ["/api/storage/files"] });
  };

  const restoreMutation = useMutation({
    mutationFn: (id) => storageApi.restoreFile(id),
    onSuccess: () => {
      showSuccessToast("File restored successfully");
      invalidateAll();
    },
    onError: (err) => showErrorToast(err.message),
  });

  const permanentMutation = useMutation({
    mutationFn: (id) => storageApi.permanentDeleteFile(id),
    onSuccess: () => {
      showSuccessToast("File permanently deleted and storage reclaimed");
      setPermanentTarget(null);
      invalidateAll();
    },
    onError: (err) => showErrorToast(err.message),
  });

  const emptyMutation = useMutation({
    mutationFn: () => storageApi.emptyRecycleBin(),
    onSuccess: (res) => {
      showSuccessToast(res.message || "Recycle Bin emptied");
      setEmptyConfirm(false);
      invalidateAll();
    },
    onError: (err) => showErrorToast(err.message),
  });

  const files = data?.data?.files || [];
  const recycleBinBytes = data?.data?.recycleBinBytes || 0;
  const totalCount = data?.data?.totalCount || 0;
  const pagination = data?.data?.pagination || { page: 1, totalPages: 1, total: 0 };

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Recycle Bin</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Deleted files consume {formatStorageSize(recycleBinBytes)} across {totalCount} item(s) until permanently deleted.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StorageSubNav />
          <Button
            variant="destructive"
            size="sm"
            className="h-8 rounded-sm"
            disabled={totalCount === 0 || emptyMutation.isPending}
            onClick={() => setEmptyConfirm(true)}
          >
            <Trash2 className="h-4 w-4 mr-1.5" />
            Empty Recycle Bin
          </Button>
        </div>
      </div>

      {/* Info Notice */}
      <div className="flex items-start gap-3 p-3.5 rounded-sm border border-amber-200 bg-amber-50/70 text-amber-900 text-xs">
        <AlertTriangle className="h-4 w-4 text-amber-600 flex-shrink-0 mt-0.5" />
        <span>
          Files in the Recycle Bin continue counting toward your storage quota. Restore them without double-counting, or permanently delete them to free space immediately.
        </span>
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
                placeholder="Search deleted files..."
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
            />
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className="h-8 rounded-sm"
            />
          </div>
        </CardContent>
      </Card>

      {/* Recycle Bin Table */}
      <Card className="border-gray-200 shadow-xs bg-white rounded-sm">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-sm" />
              ))}
            </div>
          ) : files.length === 0 ? (
            <div className="text-center py-14 text-gray-500">
              <Trash2 className="h-10 w-10 text-gray-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-gray-700">Recycle Bin is empty</p>
              <p className="text-xs text-gray-400 mt-1">
                Deleted files will appear here during their retention period.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-200 text-xs font-medium text-gray-500">
                  <tr>
                    <th className="py-3 px-4 text-left">Filename</th>
                    <th className="py-3 px-4 text-left">Size</th>
                    <th className="py-3 px-4 text-left">Original Location</th>
                    <th className="py-3 px-4 text-left">Deleted Date</th>
                    <th className="py-3 px-4 text-left">Days Remaining</th>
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
                            <p className="font-medium text-gray-900 truncate max-w-[240px]">
                              {file.originalName}
                            </p>
                            <p className="text-[11px] text-gray-400">
                              {CATEGORY_LABELS[file.category] || file.category}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-gray-700 whitespace-nowrap">
                        {formatStorageSize(file.sizeBytes)}
                      </td>
                      <td className="py-3 px-4 text-xs text-gray-500">
                        {file.originalLocation || file.sourceType}
                      </td>
                      <td className="py-3 px-4 text-xs text-gray-500 whitespace-nowrap">
                        {file.deletedAt ? new Date(file.deletedAt).toLocaleDateString() : "—"}
                      </td>
                      <td className="py-3 px-4">
                        <Badge
                          variant="outline"
                          className={`text-xs rounded-sm ${
                            file.daysRemaining <= 3
                              ? "bg-red-50 text-red-700 border-red-200"
                              : "bg-gray-50 text-gray-700 border-gray-200"
                          }`}
                        >
                          {file.daysRemaining} day{file.daysRemaining === 1 ? "" : "s"}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 rounded-sm text-xs"
                            disabled={restoreMutation.isPending}
                            onClick={() => restoreMutation.mutate(file._id)}
                          >
                            <RotateCcw className="h-3.5 w-3.5 mr-1" />
                            Restore
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 rounded-sm text-xs text-red-600 hover:bg-red-50"
                            onClick={() => setPermanentTarget(file)}
                          >
                            <Trash2 className="h-3.5 w-3.5 mr-1" />
                            Delete Permanently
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
                Page {pagination.page} of {pagination.totalPages}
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

      <ConfirmDialog
        isOpen={Boolean(permanentTarget)}
        onClose={() => setPermanentTarget(null)}
        onConfirm={() => permanentTarget && permanentMutation.mutate(permanentTarget._id)}
        title="Permanently delete file?"
        description={`"${permanentTarget?.originalName}" (${formatStorageSize(permanentTarget?.sizeBytes)}) will be permanently removed from cloud storage and cannot be recovered.`}
        confirmText="Delete Forever"
        variant="destructive"
      />

      <ConfirmDialog
        isOpen={emptyConfirm}
        onClose={() => setEmptyConfirm(false)}
        onConfirm={() => emptyMutation.mutate()}
        title="Empty Recycle Bin?"
        description={`All ${totalCount} file(s) (${formatStorageSize(recycleBinBytes)}) in your Recycle Bin will be permanently deleted and cannot be recovered.`}
        confirmText="Empty Recycle Bin"
        variant="destructive"
      />
    </div>
  );
}
