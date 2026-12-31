import React, { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Sliders, Save, Plus, HardDrive } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { useShowToast } from "@/utils/ToastMessage";
import { storageApi, formatStorageSize } from "@/services/storageService";
import { SuperAdminStorageNav } from "./SuperAdminStorageSubNav";

export default function StoragePlanConfigPage() {
  const queryClient = useQueryClient();
  const { showSuccessToast, showErrorToast } = useShowToast();

  const { data, isLoading } = useQuery({
    queryKey: ["/api/admin/storage/plans"],
    queryFn: () => storageApi.adminGetPlans(),
  });

  const [planDrafts, setPlanDrafts] = useState({});
  const [settingsDraft, setSettingsDraft] = useState(null);
  const [showNewPlanModal, setShowNewPlanModal] = useState(false);
  const [newPlan, setNewPlan] = useState({
    licenceCode: "",
    licenceName: "",
    quotaMb: 2048,
    maxFileSizeMb: 25,
    description: "",
  });

  useEffect(() => {
    if (data?.data?.plans) {
      const drafts = {};
      for (const p of data.data.plans) {
        drafts[p._id] = {
          quotaMb: Math.round((p.quotaBytes || 0) / (1024 * 1024)),
          maxFileSizeMb: Math.round((p.maxFileSizeBytes || 25 * 1024 * 1024) / (1024 * 1024)),
          isActive: p.isActive,
        };
      }
      setPlanDrafts(drafts);
    }
    if (data?.data?.settings) {
      const s = data.data.settings;
      setSettingsDraft({
        defaultMaxFileSizeMb: Math.round((s.defaultMaxFileSizeBytes || 25 * 1024 * 1024) / (1024 * 1024)),
        recycleBinRetentionDays: s.recycleBinRetentionDays || 30,
        uploadMaxRequestsPerWindow: s.rateLimits?.uploadMaxRequestsPerWindow || 30,
        uploadWindowMinutes: s.rateLimits?.uploadWindowMinutes || 15,
        downloadMaxRequestsPerWindow: s.rateLimits?.downloadMaxRequestsPerWindow || 120,
        downloadWindowMinutes: s.rateLimits?.downloadWindowMinutes || 15,
        reconciliationEnabled: s.reconciliationEnabled !== false,
        r2PricingEnabled: Boolean(s.r2Pricing?.enabled),
        storagePerGbMonthUsd: s.r2Pricing?.storagePerGbMonthUsd || 0,
        sourceLabel: s.r2Pricing?.sourceLabel || "",
      });
    }
  }, [data]);

  const updatePlanMutation = useMutation({
    mutationFn: ({ id, payload }) => storageApi.adminUpdatePlan(id, payload),
    onSuccess: (res) => {
      showSuccessToast(res.message || "Storage plan updated");
      queryClient.invalidateQueries({ queryKey: ["/api/admin/storage/plans"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/storage/overview"] });
    },
    onError: (err) => showErrorToast(err.message),
  });

  const createPlanMutation = useMutation({
    mutationFn: (payload) => storageApi.adminCreatePlan(payload),
    onSuccess: () => {
      showSuccessToast("Custom storage plan created");
      setShowNewPlanModal(false);
      setNewPlan({ licenceCode: "", licenceName: "", quotaMb: 2048, maxFileSizeMb: 25, description: "" });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/storage/plans"] });
    },
    onError: (err) => showErrorToast(err.message),
  });

  const updateSettingsMutation = useMutation({
    mutationFn: (payload) => storageApi.adminUpdateSettings(payload),
    onSuccess: () => {
      showSuccessToast("Global storage settings saved");
      queryClient.invalidateQueries({ queryKey: ["/api/admin/storage/plans"] });
    },
    onError: (err) => showErrorToast(err.message),
  });

  const plans = data?.data?.plans || [];

  return (
    <div className="min-h-screen bg-gray-50 p-6 space-y-5">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-[#253140] rounded-sm shadow-xs">
            <Sliders className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              Storage Plans & Global Settings
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">
              Dynamically configure per-licence quotas, max file upload size, and Recycle Bin retention
            </p>
          </div>
        </div>
        <SuperAdminStorageNav />
      </div>

      {/* Licence Storage Allocation Plans */}
      <div className="bg-white rounded-sm border border-gray-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-gray-900">Licence Storage Allocations</h3>
            <p className="text-xs text-gray-500">
              Changes immediately synchronize all non-overridden users on that licence.
            </p>
          </div>
          <Button
            size="sm"
            onClick={() => setShowNewPlanModal(true)}
            className="h-8 rounded-sm bg-blue-600 hover:bg-blue-700 text-white"
          >
            <Plus className="h-4 w-4 mr-1.5" />
            Add Custom Enterprise Plan
          </Button>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            {[...Array(4)].map((_, i) => (
              <Skeleton key={i} className="h-16 w-full rounded-sm" />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-600">
                <tr>
                  <th className="py-3 px-4 text-left">Licence</th>
                  <th className="py-3 px-4 text-left">Current Allocation</th>
                  <th className="py-3 px-4 text-left">Storage Quota (MB)</th>
                  <th className="py-3 px-4 text-left">Max Individual File (MB)</th>
                  <th className="py-3 px-4 text-center">Active</th>
                  <th className="py-3 px-4 text-right">Save</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {plans.map((p) => {
                  const draft = planDrafts[p._id] || {
                    quotaMb: Math.round(p.quotaBytes / (1024 * 1024)),
                    maxFileSizeMb: Math.round(p.maxFileSizeBytes / (1024 * 1024)),
                    isActive: p.isActive,
                  };
                  return (
                    <tr key={p._id} className="hover:bg-gray-50/70">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <HardDrive className="h-4 w-4 text-blue-600" />
                          <div>
                            <p className="font-bold text-gray-900">{p.licenceName}</p>
                            <p className="text-[11px] text-gray-500">
                              {p.licenceCode} {p.isCustomPlan ? "• Custom" : ""}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant="outline" className="text-xs font-semibold rounded-sm">
                          {formatStorageSize(p.quotaBytes)}
                        </Badge>
                      </td>
                      <td className="py-3 px-4">
                        <Input
                          type="number"
                          min="0"
                          className="h-8 w-36 bg-white rounded-sm"
                          value={draft.quotaMb}
                          onChange={(e) =>
                            setPlanDrafts((prev) => ({
                              ...prev,
                              [p._id]: { ...draft, quotaMb: e.target.value },
                            }))
                          }
                        />
                      </td>
                      <td className="py-3 px-4">
                        <Input
                          type="number"
                          min="1"
                          className="h-8 w-36 bg-white rounded-sm"
                          value={draft.maxFileSizeMb}
                          onChange={(e) =>
                            setPlanDrafts((prev) => ({
                              ...prev,
                              [p._id]: { ...draft, maxFileSizeMb: e.target.value },
                            }))
                          }
                        />
                      </td>
                      <td className="py-3 px-4 text-center">
                        <Switch
                          checked={Boolean(draft.isActive)}
                          onCheckedChange={(val) =>
                            setPlanDrafts((prev) => ({
                              ...prev,
                              [p._id]: { ...draft, isActive: val },
                            }))
                          }
                        />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 rounded-sm"
                          disabled={updatePlanMutation.isPending}
                          onClick={() =>
                            updatePlanMutation.mutate({
                              id: p._id,
                              payload: {
                                quotaBytes: Math.round(Number(draft.quotaMb) * 1024 * 1024),
                                maxFileSizeBytes: Math.round(Number(draft.maxFileSizeMb) * 1024 * 1024),
                                isActive: draft.isActive,
                              },
                            })
                          }
                        >
                          <Save className="h-3.5 w-3.5 mr-1" />
                          Update
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Global Settings */}
      {settingsDraft && (
        <div className="bg-white rounded-sm border border-gray-200 p-5 shadow-xs space-y-5">
          <div>
            <h3 className="text-lg font-bold text-gray-900">Global Storage, Recycle Bin & Security Settings</h3>
            <p className="text-xs text-gray-500">
              Platform-wide upload size limits, Recycle Bin retention, rate limits, and optional R2 provider pricing
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <Label className="text-xs font-semibold">Default Max File Size (MB)</Label>
              <Input
                type="number"
                min="1"
                className="mt-1 h-8 rounded-sm bg-white"
                value={settingsDraft.defaultMaxFileSizeMb}
                onChange={(e) =>
                  setSettingsDraft((s) => ({ ...s, defaultMaxFileSizeMb: e.target.value }))
                }
              />
            </div>

            <div>
              <Label className="text-xs font-semibold">Recycle Bin Retention (Days)</Label>
              <Input
                type="number"
                min="1"
                max="365"
                className="mt-1 h-8 rounded-sm bg-white"
                value={settingsDraft.recycleBinRetentionDays}
                onChange={(e) =>
                  setSettingsDraft((s) => ({ ...s, recycleBinRetentionDays: e.target.value }))
                }
              />
            </div>

            <div>
              <Label className="text-xs font-semibold">Upload Rate Limit (req / window)</Label>
              <Input
                type="number"
                min="1"
                className="mt-1 h-8 rounded-sm bg-white"
                value={settingsDraft.uploadMaxRequestsPerWindow}
                onChange={(e) =>
                  setSettingsDraft((s) => ({ ...s, uploadMaxRequestsPerWindow: e.target.value }))
                }
              />
            </div>

            <div>
              <Label className="text-xs font-semibold">Upload Rate Window (Minutes)</Label>
              <Input
                type="number"
                min="1"
                className="mt-1 h-8 rounded-sm bg-white"
                value={settingsDraft.uploadWindowMinutes}
                onChange={(e) =>
                  setSettingsDraft((s) => ({ ...s, uploadWindowMinutes: e.target.value }))
                }
              />
            </div>

            <div>
              <Label className="text-xs font-semibold">Download Rate Limit (req / window)</Label>
              <Input
                type="number"
                min="1"
                className="mt-1 h-8 rounded-sm bg-white"
                value={settingsDraft.downloadMaxRequestsPerWindow}
                onChange={(e) =>
                  setSettingsDraft((s) => ({ ...s, downloadMaxRequestsPerWindow: e.target.value }))
                }
              />
            </div>

            <div>
              <Label className="text-xs font-semibold">Download Rate Window (Minutes)</Label>
              <Input
                type="number"
                min="1"
                className="mt-1 h-8 rounded-sm bg-white"
                value={settingsDraft.downloadWindowMinutes}
                onChange={(e) =>
                  setSettingsDraft((s) => ({ ...s, downloadWindowMinutes: e.target.value }))
                }
              />
            </div>

            <div className="flex items-center justify-between p-3 rounded-sm border bg-white">
              <div>
                <p className="text-xs font-semibold text-gray-800">Daily R2 Reconciliation</p>
                <p className="text-[11px] text-gray-500">Automated daily audit job</p>
              </div>
              <Switch
                checked={settingsDraft.reconciliationEnabled}
                onCheckedChange={(v) =>
                  setSettingsDraft((s) => ({ ...s, reconciliationEnabled: v }))
                }
              />
            </div>

            <div className="flex items-center justify-between p-3 rounded-sm border bg-white">
              <div>
                <p className="text-xs font-semibold text-gray-800">R2 Cost Estimation</p>
                <p className="text-[11px] text-gray-500">Use verified provider rate</p>
              </div>
              <Switch
                checked={settingsDraft.r2PricingEnabled}
                onCheckedChange={(v) => setSettingsDraft((s) => ({ ...s, r2PricingEnabled: v }))}
              />
            </div>
          </div>

          {settingsDraft.r2PricingEnabled && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-sm border bg-gray-50">
              <div>
                <Label className="text-xs font-semibold">Verified R2 Storage Rate (USD / GB-month)</Label>
                <Input
                  type="number"
                  step="0.001"
                  min="0"
                  className="mt-1 h-8 rounded-sm bg-white"
                  value={settingsDraft.storagePerGbMonthUsd}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, storagePerGbMonthUsd: e.target.value }))
                  }
                />
              </div>
              <div>
                <Label className="text-xs font-semibold">Pricing Source Label</Label>
                <Input
                  className="mt-1 h-8 rounded-sm bg-white"
                  value={settingsDraft.sourceLabel}
                  onChange={(e) => setSettingsDraft((s) => ({ ...s, sourceLabel: e.target.value }))}
                  placeholder="e.g. Cloudflare R2 Standard Storage"
                />
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <Button
              size="sm"
              disabled={updateSettingsMutation.isPending}
              className="h-8 rounded-sm bg-blue-600 hover:bg-blue-700 text-white"
              onClick={() =>
                updateSettingsMutation.mutate({
                  defaultMaxFileSizeBytes: Math.round(
                    Number(settingsDraft.defaultMaxFileSizeMb) * 1024 * 1024
                  ),
                  recycleBinRetentionDays: Number(settingsDraft.recycleBinRetentionDays),
                  reconciliationEnabled: settingsDraft.reconciliationEnabled,
                  rateLimits: {
                    uploadMaxRequestsPerWindow: Number(settingsDraft.uploadMaxRequestsPerWindow),
                    uploadWindowMinutes: Number(settingsDraft.uploadWindowMinutes),
                    downloadMaxRequestsPerWindow: Number(settingsDraft.downloadMaxRequestsPerWindow),
                    downloadWindowMinutes: Number(settingsDraft.downloadWindowMinutes),
                  },
                  r2Pricing: {
                    enabled: settingsDraft.r2PricingEnabled,
                    storagePerGbMonthUsd: Number(settingsDraft.storagePerGbMonthUsd || 0),
                    currency: "USD",
                    sourceLabel: settingsDraft.sourceLabel,
                  },
                })
              }
            >
              <Save className="h-4 w-4 mr-1.5" />
              Save Global Settings
            </Button>
          </div>
        </div>
      )}

      {/* Create Custom Enterprise Plan Modal */}
      <Dialog open={showNewPlanModal} onOpenChange={setShowNewPlanModal}>
        <DialogContent className="rounded-sm">
          <DialogHeader>
            <DialogTitle>Create Custom Storage Plan</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label>Licence Code</Label>
              <Input
                value={newPlan.licenceCode}
                onChange={(e) => setNewPlan((p) => ({ ...p, licenceCode: e.target.value.toUpperCase() }))}
                placeholder="e.g. ENTERPRISE_10G"
                className="mt-1 h-8 rounded-sm"
              />
            </div>
            <div>
              <Label>Display Name</Label>
              <Input
                value={newPlan.licenceName}
                onChange={(e) => setNewPlan((p) => ({ ...p, licenceName: e.target.value }))}
                placeholder="e.g. Enterprise 10 GB"
                className="mt-1 h-8 rounded-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Storage Quota (MB)</Label>
                <Input
                  type="number"
                  min="1"
                  value={newPlan.quotaMb}
                  onChange={(e) => setNewPlan((p) => ({ ...p, quotaMb: e.target.value }))}
                  className="mt-1 h-8 rounded-sm"
                />
              </div>
              <div>
                <Label>Max File Size (MB)</Label>
                <Input
                  type="number"
                  min="1"
                  value={newPlan.maxFileSizeMb}
                  onChange={(e) => setNewPlan((p) => ({ ...p, maxFileSizeMb: e.target.value }))}
                  className="mt-1 h-8 rounded-sm"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" className="h-8 rounded-sm" onClick={() => setShowNewPlanModal(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              className="h-8 rounded-sm bg-blue-600 hover:bg-blue-700 text-white"
              disabled={createPlanMutation.isPending || !newPlan.licenceCode || !newPlan.licenceName}
              onClick={() =>
                createPlanMutation.mutate({
                  licenceCode: newPlan.licenceCode,
                  licenceName: newPlan.licenceName,
                  quotaBytes: Math.round(Number(newPlan.quotaMb) * 1024 * 1024),
                  maxFileSizeBytes: Math.round(Number(newPlan.maxFileSizeMb) * 1024 * 1024),
                  description: newPlan.description,
                })
              }
            >
              Create Plan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
