import React, { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import {
  HardDrive,
  FolderOpen,
  Trash2,
  BarChart3,
  Building2,
  AlertTriangle,
  AlertCircle,
  ArrowUpRight,
  Image as ImageIcon,
  FileText,
  FileSpreadsheet,
  Paperclip,
  File as FileIcon,
  Download,
  ExternalLink,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  formatStorageSize,
  getVisualStateColor,
  storageApi,
} from "@/services/storageService";
import { useActiveRole } from "@/components/RoleSwitcher";

export function StorageSubNav() {
  const [location] = useLocation();
  const { activeRole } = useActiveRole();
  const role = String(activeRole || "").toLowerCase();
  const canViewOrgStorage = ["org_admin", "admin", "manager"].includes(role);

  const tabs = [
    { href: "/storage", label: "My Storage", icon: HardDrive },
    { href: "/storage/files", label: "My Files", icon: FolderOpen },
    { href: "/storage/recycle-bin", label: "Recycle Bin", icon: Trash2 },
    { href: "/storage/analytics", label: "Analytics", icon: BarChart3 },
    ...(canViewOrgStorage
      ? [{ href: "/admin/storage", label: "Organization Storage", icon: Building2 }]
      : []),
  ];

  return (
    <div className="flex flex-wrap items-center gap-1 bg-white border border-gray-200 rounded-sm p-1 shadow-xs">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active =
          location === tab.href ||
          (tab.href === "/admin/storage" && location.startsWith("/admin/storage"));
        return (
          <Link key={tab.href} href={tab.href}>
            <div
              className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-sm text-xs font-medium cursor-pointer transition-colors ${
                active
                  ? "bg-[#253140] text-white shadow-xs"
                  : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </div>
          </Link>
        );
      })}
    </div>
  );
}

export function StorageProgressBar({
  usedBytes = 0,
  allocatedBytes = 0,
  visualState = "NORMAL",
  showSummary = true,
}) {
  const pct =
    allocatedBytes > 0
      ? Math.min(100, Math.round((usedBytes / allocatedBytes) * 1000) / 10)
      : usedBytes > 0
        ? 100
        : 0;
  const availableBytes = Math.max(0, allocatedBytes - usedBytes);
  const colors = getVisualStateColor(visualState);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-gray-900">
            {formatStorageSize(usedBytes)} / {formatStorageSize(allocatedBytes)} Used
          </span>
          <Badge variant="outline" className={`text-xs rounded-sm ${colors.badge}`}>
            {colors.label}
          </Badge>
        </div>
        <span className={`font-semibold ${colors.text}`}>
          {pct}% Storage Consumption
        </span>
      </div>

      <div className="w-full h-3 bg-gray-100 rounded-sm overflow-hidden border border-gray-200/70">
        <div
          className={`h-full transition-all duration-500 rounded-sm ${colors.bar}`}
          style={{ width: `${Math.min(100, pct)}%` }}
        />
      </div>

      {showSummary && (
        <div className="flex items-center justify-between text-xs text-gray-500">
          <span>{formatStorageSize(availableBytes)} Available</span>
          <span>{pct < 70 ? "Healthy capacity" : pct < 90 ? "Approaching limit" : pct < 100 ? "Critical usage" : "Quota reached"}</span>
        </div>
      )}
    </div>
  );
}

export function StorageWarningBanner({ warning, upgradeEligible = true }) {
  const [, navigate] = useLocation();
  if (!warning) return null;

  const isError = warning.level === "error" || warning.level === "critical";

  return (
    <div
      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-sm border ${
        isError
          ? "bg-red-50 border-red-200 text-red-900"
          : "bg-amber-50 border-amber-200 text-amber-900"
      }`}
    >
      <div className="flex items-start gap-3">
        {isError ? (
          <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
        ) : (
          <AlertTriangle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
        )}
        <div>
          <p className="text-sm font-semibold">
            {warning.code === "STORAGE_FULL"
              ? "Storage Full (100%)"
              : warning.code === "STORAGE_ALMOST_FULL"
                ? "Storage Almost Full (90%+)"
                : warning.code === "DOWNGRADE_OVER_QUOTA"
                  ? "Over Current Licence Storage Quota"
                  : warning.code === "LICENCE_EXPIRED"
                    ? "Licence Expired"
                    : "Storage Usage Warning (70%+)"}
          </p>
          <p className="text-xs mt-0.5 opacity-90">{warning.message}</p>
        </div>
      </div>

      {upgradeEligible && (
        <Button
          size="sm"
          className="h-8 rounded-sm bg-blue-600 hover:bg-blue-700 text-white flex-shrink-0"
          onClick={() => navigate("/admin/subscription")}
        >
          Upgrade Licence
          <ArrowUpRight className="h-3.5 w-3.5 ml-1" />
        </Button>
      )}
    </div>
  );
}

export function FileTypeIcon({ mimeType = "", extension = "", category = "" }) {
  const mime = String(mimeType).toLowerCase();
  const ext = String(extension).toLowerCase();

  if (mime.startsWith("image/") || category === "IMAGES") {
    return (
      <div className="h-8 w-8 rounded-sm bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
        <ImageIcon className="h-4 w-4" />
      </div>
    );
  }
  if (mime === "application/pdf" || ext === ".pdf" || category === "PDFS") {
    return (
      <div className="h-8 w-8 rounded-sm bg-red-50 border border-red-200 flex items-center justify-center text-red-600">
        <FileText className="h-4 w-4" />
      </div>
    );
  }
  if ([".xls", ".xlsx", ".csv"].includes(ext) || mime.includes("spreadsheet") || mime.includes("csv")) {
    return (
      <div className="h-8 w-8 rounded-sm bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
        <FileSpreadsheet className="h-4 w-4" />
      </div>
    );
  }
  if (category === "TASK_ATTACHMENTS") {
    return (
      <div className="h-8 w-8 rounded-sm bg-slate-100 border border-gray-200 flex items-center justify-center text-[#253140]">
        <Paperclip className="h-4 w-4" />
      </div>
    );
  }
  return (
    <div className="h-8 w-8 rounded-sm bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-600">
      <FileIcon className="h-4 w-4" />
    </div>
  );
}

export async function triggerSecureFileDownload(fileId, fallbackName = "download") {
  const res = await storageApi.getFileAccessUrl(fileId, false);
  const url = res?.data?.url;
  if (!url) throw new Error("Unable to generate download URL");

  if (res?.data?.mode === "LOCAL_STREAM") {
    const token = localStorage.getItem("token") || sessionStorage.getItem("token");
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error("Download failed");
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = res?.data?.filename || fallbackName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(blobUrl);
    return;
  }

  const a = document.createElement("a");
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.download = res?.data?.filename || fallbackName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function FilePreviewModal({ file, open, onClose }) {
  const [loading, setLoading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    let objectUrl = null;

    if (!open || !file?._id) {
      setPreviewUrl(null);
      setError(null);
      return;
    }

    const loadPreview = async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await storageApi.getFileAccessUrl(file._id, true);
        if (cancelled) return;
        if (res?.data?.mode === "LOCAL_STREAM") {
          const token = localStorage.getItem("token") || sessionStorage.getItem("token");
          const resp = await fetch(res.data.url, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!resp.ok) throw new Error("Failed to load preview");
          const blob = await resp.blob();
          objectUrl = URL.createObjectURL(blob);
          setPreviewUrl(objectUrl);
        } else {
          setPreviewUrl(res?.data?.url || null);
        }
      } catch (err) {
        if (!cancelled) setError(err.message || "Preview unavailable");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadPreview();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [open, file?._id]);

  const isImage = file?.mimeType?.startsWith("image/");
  const isPdf = file?.mimeType === "application/pdf";

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-3xl rounded-sm">
        <DialogHeader>
          <DialogTitle className="truncate pr-6">{file?.originalName || "File Preview"}</DialogTitle>
          <DialogDescription>
            {formatStorageSize(file?.sizeBytes)} • {file?.mimeType || "Unknown type"}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-[300px] max-h-[65vh] overflow-auto rounded-sm border border-gray-200 bg-gray-50 flex items-center justify-center p-4">
          {loading ? (
            <div className="flex flex-col items-center gap-2 text-gray-500">
              <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
              <span className="text-xs">Loading secure preview...</span>
            </div>
          ) : error ? (
            <div className="text-center space-y-2">
              <p className="text-sm text-red-600">{error}</p>
            </div>
          ) : isImage && previewUrl ? (
            <img
              src={previewUrl}
              alt={file?.originalName}
              className="max-h-[58vh] max-w-full object-contain rounded-sm"
            />
          ) : isPdf && previewUrl ? (
            <iframe
              src={previewUrl}
              title={file?.originalName}
              className="w-full h-[58vh] rounded-sm border-0 bg-white"
            />
          ) : (
            <div className="text-center space-y-3 py-8">
              <FileText className="h-12 w-12 text-gray-400 mx-auto" />
              <p className="text-sm text-gray-600">
                Inline preview is not available for this file format.
              </p>
              {previewUrl && (
                <Button
                  size="sm"
                  className="h-8 rounded-sm bg-blue-600 hover:bg-blue-700 text-white"
                  onClick={() => triggerSecureFileDownload(file._id, file.originalName)}
                >
                  <Download className="h-4 w-4 mr-1.5" />
                  Download File
                </Button>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2">
          {previewUrl && (
            <Button
              variant="outline"
              size="sm"
              className="h-8 rounded-sm"
              onClick={() => window.open(previewUrl, "_blank", "noopener,noreferrer")}
            >
              <ExternalLink className="h-4 w-4 mr-1.5" />
              Open in New Tab
            </Button>
          )}
          <Button
            size="sm"
            className="h-8 rounded-sm bg-blue-600 hover:bg-blue-700 text-white"
            onClick={() => file?._id && triggerSecureFileDownload(file._id, file.originalName)}
          >
            <Download className="h-4 w-4 mr-1.5" />
            Download
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
