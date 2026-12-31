import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, CheckCircle2, AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { useShowToast } from "@/utils/ToastMessage";
import { storageApi, formatStorageSize } from "@/services/storageService";
import { SuperAdminStorageNav } from "./SuperAdminStorageSubNav";

export default function StorageReconciliationPage() {
  const queryClient = useQueryClient();
  const { showSuccessToast, showErrorToast } = useShowToast();
  const [activeTab, setActiveTab] = useState("discrepancies");

  const { data, isLoading } = useQuery({
    queryKey: ["/api/admin/storage/reconciliation"],
    queryFn: () => storageApi.adminGetReconciliation(),
  });

  const runReconMutation = useMutation({
    mutationFn: () => storageApi.adminRunReconciliation(),
    onSuccess: () => {
      showSuccessToast("Storage reconciliation completed");
      queryClient.invalidateQueries({ queryKey: ["/api/admin/storage/reconciliation"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/storage/overview"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/storage/consumption"] });
    },
    onError: (err) => showErrorToast(err.message),
  });

  const fixUserMutation = useMutation({
    mutationFn: (userId) => storageApi.adminReconcileUser(userId),
    onSuccess: () => {
      showSuccessToast("User accounting reconciled from file metadata");
      queryClient.invalidateQueries({ queryKey: ["/api/admin/storage/reconciliation"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/storage/users"] });
    },
    onError: (err) => showErrorToast(err.message),
  });

  const latest = data?.data?.latestReport;
  const summary = latest?.summary || {};
  const history = data?.data?.history || [];

  const cards = [
    { label: "Total DB Files Checked", value: summary.totalFilesChecked || 0 },
    { label: "Total R2 Objects Checked", value: summary.totalR2ObjectsChecked || 0 },
    { label: "Matching Objects", value: summary.matchingObjects || 0 },
    { label: "Missing Objects", value: summary.missingObjectsCount || 0 },
    { label: "Orphaned R2 Objects", value: summary.orphanedObjectsCount || 0 },
    { label: "Size Mismatches", value: summary.sizeMismatchesCount || 0 },
    { label: "Accounting Discrepancies", value: summary.accountingDiscrepanciesCount || 0 },
    { label: "Failed Operations", value: summary.failedOperationsCount || 0 },
  ];

  return (
    <div className="min-h-screen bg-gray-50 p-6 space-y-5">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-[#253140] rounded-sm shadow-xs">
            <RefreshCw className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              Storage Reconciliation
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">
              {latest?.completedAt
                ? `Last reconciliation: ${new Date(latest.completedAt).toLocaleString()} (${latest.runType})`
                : "No reconciliation run recorded yet"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SuperAdminStorageNav />
          <Button
            size="sm"
            onClick={() => runReconMutation.mutate()}
            disabled={runReconMutation.isPending}
            className="h-8 rounded-sm bg-blue-600 hover:bg-blue-700 text-white"
          >
            {runReconMutation.isPending ? (
              <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4 mr-1.5" />
            )}
            Run Reconciliation
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[...Array(8)].map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-sm bg-white" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {cards.map((c) => (
            <div
              key={c.label}
              className="bg-white rounded-sm border border-gray-200 p-4 shadow-xs"
            >
              <p className="text-xs font-medium text-gray-500">{c.label}</p>
              <p className="text-2xl font-bold text-gray-900 mt-1">{c.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Report Tabs */}
      <div className="bg-white rounded-sm border border-gray-200 p-5 shadow-xs">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="mb-4 rounded-sm">
            <TabsTrigger value="discrepancies" className="rounded-sm">
              Accounting Discrepancies ({latest?.accountingDiscrepancies?.length || 0})
            </TabsTrigger>
            <TabsTrigger value="orphans" className="rounded-sm">
              Orphaned R2 Objects ({latest?.orphanedObjects?.length || 0})
            </TabsTrigger>
            <TabsTrigger value="missing" className="rounded-sm">
              Missing Objects ({latest?.missingObjects?.length || 0})
            </TabsTrigger>
            <TabsTrigger value="mismatches" className="rounded-sm">
              Size Mismatches ({latest?.sizeMismatches?.length || 0})
            </TabsTrigger>
            <TabsTrigger value="history" className="rounded-sm">Run History ({history.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="discrepancies">
            {(latest?.accountingDiscrepancies || []).length === 0 ? (
              <div className="py-10 text-center text-sm text-gray-500">
                <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto mb-2" />
                All user StorageAccounts match StoredFile metadata.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-gray-50 border-b text-gray-600">
                    <tr>
                      <th className="py-2.5 px-3 text-left">User ID</th>
                      <th className="py-2.5 px-3 text-right">Account Used</th>
                      <th className="py-2.5 px-3 text-right">Calculated Used</th>
                      <th className="py-2.5 px-3 text-right">Delta</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {latest.accountingDiscrepancies.map((d, i) => (
                      <tr key={i}>
                        <td className="py-2.5 px-3 font-mono">{d.userId}</td>
                        <td className="py-2.5 px-3 text-right">{formatStorageSize(d.accountUsedBytes)}</td>
                        <td className="py-2.5 px-3 text-right font-semibold">
                          {formatStorageSize(d.calculatedUsedBytes)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-amber-700 font-semibold">
                          {formatStorageSize(Math.abs(d.deltaBytes))}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 rounded-sm text-xs"
                            disabled={fixUserMutation.isPending}
                            onClick={() => fixUserMutation.mutate(d.userId)}
                          >
                            Apply Safe Reconciliation
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </TabsContent>

          <TabsContent value="orphans">
            {(latest?.orphanedObjects || []).length === 0 ? (
              <p className="py-10 text-center text-sm text-gray-500">No orphaned R2 objects detected.</p>
            ) : (
              <div className="overflow-x-auto">
                <p className="text-xs text-amber-700 bg-amber-50 p-2.5 rounded-sm border border-amber-200 mb-3 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4" />
                  Orphaned objects are never auto-deleted without an approved cleanup policy.
                </p>
                <table className="w-full text-xs">
                  <thead className="bg-gray-50 border-b text-gray-600">
                    <tr>
                      <th className="py-2.5 px-3 text-left">R2 Object Key</th>
                      <th className="py-2.5 px-3 text-right">Size</th>
                      <th className="py-2.5 px-3 text-left">Last Modified</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {latest.orphanedObjects.map((o, i) => (
                      <tr key={i}>
                        <td className="py-2 px-3 font-mono">{o.storageKey}</td>
                        <td className="py-2 px-3 text-right">{formatStorageSize(o.sizeBytes)}</td>
                        <td className="py-2 px-3">
                          {o.lastModified ? new Date(o.lastModified).toLocaleString() : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </TabsContent>

          <TabsContent value="missing">
            {(latest?.missingObjects || []).length === 0 ? (
              <p className="py-10 text-center text-sm text-gray-500">No missing R2 objects detected.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-gray-50 border-b text-gray-600">
                    <tr>
                      <th className="py-2.5 px-3 text-left">Filename</th>
                      <th className="py-2.5 px-3 text-left">Storage Key</th>
                      <th className="py-2.5 px-3 text-right">Expected Size</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {latest.missingObjects.map((m, i) => (
                      <tr key={i}>
                        <td className="py-2 px-3 font-medium">{m.originalName}</td>
                        <td className="py-2 px-3 font-mono">{m.storageKey}</td>
                        <td className="py-2 px-3 text-right">{formatStorageSize(m.expectedBytes)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </TabsContent>

          <TabsContent value="mismatches">
            {(latest?.sizeMismatches || []).length === 0 ? (
              <p className="py-10 text-center text-sm text-gray-500">No size mismatches detected.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-gray-50 border-b text-gray-600">
                    <tr>
                      <th className="py-2.5 px-3 text-left">Storage Key</th>
                      <th className="py-2.5 px-3 text-right">DB Size</th>
                      <th className="py-2.5 px-3 text-right">R2 Size</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {latest.sizeMismatches.map((s, i) => (
                      <tr key={i}>
                        <td className="py-2 px-3 font-mono">{s.storageKey}</td>
                        <td className="py-2 px-3 text-right">{formatStorageSize(s.dbSizeBytes)}</td>
                        <td className="py-2 px-3 text-right">{formatStorageSize(s.r2SizeBytes)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </TabsContent>

          <TabsContent value="history">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-gray-50 border-b text-gray-600">
                  <tr>
                    <th className="py-2.5 px-3 text-left">Date</th>
                    <th className="py-2.5 px-3 text-left">Type</th>
                    <th className="py-2.5 px-3 text-left">Status</th>
                    <th className="py-2.5 px-3 text-right">Checked</th>
                    <th className="py-2.5 px-3 text-right">Orphans</th>
                    <th className="py-2.5 px-3 text-right">Missing</th>
                    <th className="py-2.5 px-3 text-right">Discrepancies</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {history.map((h) => (
                    <tr key={h._id}>
                      <td className="py-2 px-3">{new Date(h.startedAt).toLocaleString()}</td>
                      <td className="py-2 px-3">{h.runType}</td>
                      <td className="py-2 px-3">
                        <Badge variant="outline" className="rounded-sm">{h.status}</Badge>
                      </td>
                      <td className="py-2 px-3 text-right">{h.summary?.totalFilesChecked || 0}</td>
                      <td className="py-2 px-3 text-right">{h.summary?.orphanedObjectsCount || 0}</td>
                      <td className="py-2 px-3 text-right">{h.summary?.missingObjectsCount || 0}</td>
                      <td className="py-2 px-3 text-right">{h.summary?.accountingDiscrepanciesCount || 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
