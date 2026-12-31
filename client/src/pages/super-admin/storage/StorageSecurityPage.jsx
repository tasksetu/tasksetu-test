import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ShieldAlert,
  AlertTriangle,
  Users,
  XCircle,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { useShowToast } from "@/utils/ToastMessage";
import { storageApi } from "@/services/storageService";
import { SuperAdminStorageNav } from "./SuperAdminStorageSubNav";

const SEVERITY_BADGES = {
  LOW: "bg-slate-100 text-slate-700 border-slate-200",
  MEDIUM: "bg-amber-100 text-amber-800 border-amber-200",
  HIGH: "bg-orange-100 text-orange-800 border-orange-200",
  CRITICAL: "bg-red-100 text-red-700 border-red-200",
};

export default function StorageSecurityPage() {
  const queryClient = useQueryClient();
  const { showSuccessToast, showErrorToast } = useShowToast();

  const [eventType, setEventType] = useState("ALL");
  const [severity, setSeverity] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [page, setPage] = useState(1);

  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewStatus, setReviewStatus] = useState("REVIEWED");
  const [reviewNotes, setReviewNotes] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["/api/admin/storage/security-events", { eventType, severity, status, page }],
    queryFn: () =>
      storageApi.adminGetSecurityEvents({ eventType, severity, status, page, limit: 20 }),
    keepPreviousData: true,
  });

  const reviewMutation = useMutation({
    mutationFn: ({ eventId, payload }) => storageApi.adminReviewSecurityEvent(eventId, payload),
    onSuccess: () => {
      showSuccessToast("Security event decision recorded");
      setReviewTarget(null);
      setReviewNotes("");
      queryClient.invalidateQueries({ queryKey: ["/api/admin/storage/security-events"] });
    },
    onError: (err) => showErrorToast(err.message),
  });

  const restrictMutation = useMutation({
    mutationFn: ({ userId, isRestricted }) =>
      storageApi.adminUpdateUserRestriction(userId, {
        isRestricted,
        reason: "Restricted after security event review",
      }),
    onSuccess: (res) => {
      showSuccessToast(res.message);
      queryClient.invalidateQueries({ queryKey: ["/api/admin/storage/security-events"] });
    },
    onError: (err) => showErrorToast(err.message),
  });

  const summary = data?.data?.summary || {};
  const events = data?.data?.events || [];
  const pagination = data?.data?.pagination || { page: 1, totalPages: 1, total: 0 };

  const cards = [
    {
      title: "Open High/Critical Events",
      value: summary.suspiciousActivityCount || 0,
      icon: ShieldAlert,
      color: "text-red-600 bg-red-50",
    },
    {
      title: "Users Flagged (24h)",
      value: summary.unusualActivityUsersCount || 0,
      icon: Users,
      color: "text-orange-600 bg-orange-50",
    },
    {
      title: "Failed Uploads (24h)",
      value: summary.failedUploadAttempts24h || 0,
      icon: XCircle,
      color: "text-amber-600 bg-amber-50",
    },
    {
      title: "Quota Violations (24h)",
      value: summary.quotaViolations24h || 0,
      icon: AlertTriangle,
      color: "text-[#253140] bg-slate-100",
    },
  ];

  return (
    <div className="min-h-screen bg-gray-50 p-6 space-y-5">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-[#253140] rounded-sm shadow-xs">
            <ShieldAlert className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              Storage Security Monitoring
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">
              Audit anomalous upload/download activity, quota bypass attempts, and administrative reviews
            </p>
          </div>
        </div>
        <SuperAdminStorageNav />
      </div>

      {/* KPIs */}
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
              </div>
              <div className={`p-2.5 rounded-sm ${c.color}`}>
                <Icon className="h-5 w-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Filters & Events */}
      <div className="bg-white rounded-sm border border-gray-200 p-5 shadow-xs space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={eventType}
            onChange={(e) => {
              setEventType(e.target.value);
              setPage(1);
            }}
            className="h-8 rounded-sm border border-gray-300 bg-white px-3 text-sm"
          >
            <option value="ALL">All Event Types</option>
            <option value="QUOTA_EXCEEDED_ATTEMPT">Quota Exceeded Attempt</option>
            <option value="OVERSIZED_FILE">Oversized File</option>
            <option value="UNSUPPORTED_FORMAT">Unsupported Format</option>
            <option value="RATE_LIMIT_HIT">Rate Limit Hit</option>
            <option value="SUSPICIOUS_FILENAME">Suspicious Filename</option>
            <option value="PATH_TRAVERSAL_ATTEMPT">Path Traversal Attempt</option>
            <option value="UNAUTHORIZED_ACCESS">Unauthorized Access</option>
            <option value="CHURN_UPLOAD_DELETE">Upload/Delete Churn</option>
            <option value="HIGH_DOWNLOAD_VOLUME">High Download Volume</option>
            <option value="FAILED_UPLOAD_SPIKE">Failed Upload Spike</option>
            <option value="UNUSUAL_STORAGE_CONSUMPTION">Unusual Storage Consumption</option>
          </select>

          <select
            value={severity}
            onChange={(e) => {
              setSeverity(e.target.value);
              setPage(1);
            }}
            className="h-8 rounded-sm border border-gray-300 bg-white px-3 text-sm"
          >
            <option value="ALL">All Severities</option>
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
            <option value="CRITICAL">Critical</option>
          </select>

          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="h-8 rounded-sm border border-gray-300 bg-white px-3 text-sm"
          >
            <option value="ALL">All Review Statuses</option>
            <option value="OPEN">Open</option>
            <option value="REVIEWED">Reviewed</option>
            <option value="ACTION_TAKEN">Action Taken</option>
            <option value="DISMISSED">Dismissed</option>
          </select>
        </div>

        {isLoading ? (
          <div className="space-y-2">
            {[...Array(6)].map((_, i) => (
              <Skeleton key={i} className="h-12 w-full rounded-sm" />
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="text-center py-12 text-gray-500 text-sm">
            <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto mb-2" />
            No security events match these filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-600">
                <tr>
                  <th className="py-3 px-3 text-left">Event</th>
                  <th className="py-3 px-3 text-left">Severity</th>
                  <th className="py-3 px-3 text-left">User</th>
                  <th className="py-3 px-3 text-left">Description</th>
                  <th className="py-3 px-3 text-left">Status</th>
                  <th className="py-3 px-3 text-left">Time</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {events.map((ev) => (
                  <tr key={ev._id} className="hover:bg-gray-50/70">
                    <td className="py-2.5 px-3 text-xs font-semibold text-gray-800">
                      {ev.eventType}
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge variant="outline" className={`text-[11px] rounded-sm ${SEVERITY_BADGES[ev.severity] || ""}`}>
                        {ev.severity}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3 text-xs">
                      {ev.userId ? (
                        <div>
                          <p className="font-medium text-gray-900">
                            {`${ev.userId.firstName || ""} ${ev.userId.lastName || ""}`.trim() ||
                              ev.userId.email}
                          </p>
                          <p className="text-gray-400">{ev.ipAddress || "—"}</p>
                        </div>
                      ) : (
                        <span className="text-gray-400">System</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-gray-700 max-w-md">{ev.description}</td>
                    <td className="py-2.5 px-3">
                      <Badge variant="outline" className="text-[11px] rounded-sm">
                        {ev.status}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-gray-500 whitespace-nowrap">
                      {new Date(ev.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 rounded-sm text-xs"
                          onClick={() => {
                            setReviewTarget(ev);
                            setReviewStatus(ev.status === "OPEN" ? "REVIEWED" : ev.status);
                            setReviewNotes(ev.reviewNotes || "");
                          }}
                        >
                          Review
                        </Button>
                        {ev.userId?._id && (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 rounded-sm text-red-600 hover:bg-red-50"
                            title="Temporarily Restrict User Uploads"
                            onClick={() =>
                              restrictMutation.mutate({
                                userId: ev.userId._id,
                                isRestricted: true,
                              })
                            }
                          >
                            <Ban className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between pt-2 border-t text-xs text-gray-600">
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
      </div>

      {/* Review Decision Modal */}
      <Dialog open={Boolean(reviewTarget)} onOpenChange={(v) => !v && setReviewTarget(null)}>
        <DialogContent className="rounded-sm">
          <DialogHeader>
            <DialogTitle>Record Administrative Decision</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2 text-sm">
            <p className="text-xs text-gray-600 bg-gray-50 p-3 rounded-sm border">
              {reviewTarget?.description}
            </p>
            <div>
              <Label>Decision Status</Label>
              <select
                value={reviewStatus}
                onChange={(e) => setReviewStatus(e.target.value)}
                className="w-full h-8 mt-1 rounded-sm border border-gray-300 bg-white px-3 text-sm"
              >
                <option value="REVIEWED">Reviewed</option>
                <option value="ACTION_TAKEN">Action Taken</option>
                <option value="DISMISSED">Dismissed (False Positive)</option>
              </select>
            </div>
            <div>
              <Label>Admin Notes</Label>
              <Input
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                placeholder="Document decision rationale..."
                className="mt-1 h-8 rounded-sm"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" className="h-8 rounded-sm" onClick={() => setReviewTarget(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              className="h-8 rounded-sm bg-blue-600 hover:bg-blue-700 text-white"
              disabled={reviewMutation.isPending}
              onClick={() =>
                reviewMutation.mutate({
                  eventId: reviewTarget._id,
                  payload: { status: reviewStatus, reviewNotes },
                })
              }
            >
              Save Decision
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
