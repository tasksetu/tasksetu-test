import React, { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { couponAPI } from "@/api/couponAPI";
import { useToast } from "@/hooks/use-toast";
import ConfirmDialog from "../common/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Ticket,
  Plus,
  Search,
  RefreshCw,
  Edit2,
  Trash2,
  Copy,
  Check,
  Percent,
  Calendar,
  Users,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  Tag,
} from "lucide-react";

const PLAN_OPTIONS = [
  { code: "PLAN", label: "PLAN" },
  { code: "EXECUTE", label: "EXECUTE" },
  { code: "OPTIMIZE", label: "OPTIMIZE" },
];

const INITIAL_FORM_STATE = {
  code: "",
  discount: "",
  expires_at: "",
  description: "",
  usage_limit: "",
  applicable_plans: ["PLAN", "EXECUTE", "OPTIMIZE"],
  valid: true,
};

const getCouponStatus = (coupon) => {
  if (!coupon) return "inactive";
  const now = new Date();
  const expiryDate = coupon.expires_at ? new Date(coupon.expires_at) : null;
  const isExpired = expiryDate && expiryDate < now;
  const isLimitReached =
    coupon.usage_limit !== null &&
    coupon.usage_limit !== undefined &&
    coupon.usage_count >= coupon.usage_limit;

  if (!coupon.valid) return "inactive";
  if (isExpired) return "expired";
  if (isLimitReached) return "limit_reached";
  return "active";
};

const STATUS_BADGE_MAP = {
  active: {
    label: "Active",
    className: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  inactive: {
    label: "Inactive",
    className: "bg-gray-100 text-gray-700 border-gray-200",
  },
  expired: {
    label: "Expired",
    className: "bg-red-100 text-red-800 border-red-200",
  },
  limit_reached: {
    label: "Limit Reached",
    className: "bg-amber-100 text-amber-800 border-amber-200",
  },
};

const formatDate = (isoDate) => {
  if (!isoDate) return "—";
  try {
    return new Date(isoDate).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return isoDate;
  }
};

const toDateInputValue = (isoDate) => {
  if (!isoDate) return "";
  try {
    return new Date(isoDate).toISOString().split("T")[0];
  } catch {
    return "";
  }
};

const getApiErrorMessage = (error, fallback) => {
  return (
    error?.response?.data?.message ||
    error?.response?.data?.error ||
    error?.message ||
    fallback
  );
};

export default function CouponManagement() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [copiedId, setCopiedId] = useState(null);
  const [togglingIds, setTogglingIds] = useState(() => new Set());

  // Modal & Dialog state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState(null);
  const [formData, setFormData] = useState(INITIAL_FORM_STATE);
  const [formError, setFormError] = useState("");

  const [deleteConfirm, setDeleteConfirm] = useState({
    isOpen: false,
    coupon: null,
  });

  // Fetch coupons via TanStack Query
  const {
    data: couponsResponse,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["super-admin-coupons"],
    queryFn: couponAPI.getCoupons,
  });

  const coupons = couponsResponse?.coupons || [];

  // Create Coupon Mutation
  const createCouponMutation = useMutation({
    mutationFn: (payload) => couponAPI.createCoupon(payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["super-admin-coupons"] });
      setIsFormOpen(false);
      setEditingCoupon(null);
      setFormData(INITIAL_FORM_STATE);
      setFormError("");
      toast({
        title: "Coupon created",
        description: res?.message || "Discount coupon created successfully.",
      });
    },
    onError: (err) => {
      const msg = getApiErrorMessage(err, "Failed to create coupon");
      setFormError(msg);
      toast({
        title: "Create failed",
        description: msg,
        variant: "destructive",
      });
    },
  });

  // Update Coupon Mutation
  const updateCouponMutation = useMutation({
    mutationFn: ({ id, payload }) => couponAPI.updateCoupon(id, payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["super-admin-coupons"] });
      setIsFormOpen(false);
      setEditingCoupon(null);
      setFormData(INITIAL_FORM_STATE);
      setFormError("");
      toast({
        title: "Coupon updated",
        description: res?.message || "Discount coupon updated successfully.",
      });
    },
    onError: (err) => {
      const msg = getApiErrorMessage(err, "Failed to update coupon");
      setFormError(msg);
      toast({
        title: "Update failed",
        description: msg,
        variant: "destructive",
      });
    },
  });

  // Quick Toggle Status Mutation (optimistic update, per-row lock to avoid flickering other rows)
  const toggleValidMutation = useMutation({
    mutationFn: ({ id, valid }) => couponAPI.updateCoupon(id, { valid }),
    onMutate: async ({ id, valid }) => {
      setTogglingIds((prev) => new Set(prev).add(id));
      await queryClient.cancelQueries({ queryKey: ["super-admin-coupons"] });
      const previousData = queryClient.getQueryData(["super-admin-coupons"]);

      queryClient.setQueryData(["super-admin-coupons"], (old) => {
        if (!old?.coupons) return old;
        return {
          ...old,
          coupons: old.coupons.map((c) =>
            c._id === id ? { ...c, valid } : c,
          ),
        };
      });

      return { previousData };
    },
    onSuccess: (res, variables) => {
      if (res?.coupon) {
        queryClient.setQueryData(["super-admin-coupons"], (old) => {
          if (!old?.coupons) return old;
          return {
            ...old,
            coupons: old.coupons.map((c) =>
              c._id === res.coupon._id ? res.coupon : c,
            ),
          };
        });
      }
      toast({
        title: variables.valid ? "Coupon activated" : "Coupon deactivated",
        description: `Coupon status updated to ${variables.valid ? "Active" : "Inactive"}.`,
      });
    },
    onError: (err, variables, context) => {
      if (context?.previousData) {
        queryClient.setQueryData(["super-admin-coupons"], (old) => {
          if (!old?.coupons) return context.previousData;
          const prevCoupon = context.previousData?.coupons?.find(
            (c) => c._id === variables.id,
          );
          if (!prevCoupon) return old;
          return {
            ...old,
            coupons: old.coupons.map((c) =>
              c._id === variables.id ? prevCoupon : c,
            ),
          };
        });
      }
      toast({
        title: "Status update failed",
        description: getApiErrorMessage(err, "Could not update coupon status"),
        variant: "destructive",
      });
    },
    onSettled: (_data, _err, variables) => {
      setTogglingIds((prev) => {
        const next = new Set(prev);
        next.delete(variables.id);
        return next;
      });
    },
  });

  // Delete Coupon Mutation
  const deleteCouponMutation = useMutation({
    mutationFn: (id) => couponAPI.deleteCoupon(id),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["super-admin-coupons"] });
      setDeleteConfirm({ isOpen: false, coupon: null });
      toast({
        title: "Coupon deleted",
        description: res?.message || "Discount coupon deleted successfully.",
      });
    },
    onError: (err) => {
      toast({
        title: "Delete failed",
        description: getApiErrorMessage(err, "Failed to delete coupon"),
        variant: "destructive",
      });
    },
  });

  // Compute summary stats
  const stats = useMemo(() => {
    let active = 0;
    let inactive = 0;
    let expiredOrExhausted = 0;
    let totalRedemptions = 0;

    for (const c of coupons) {
      const st = getCouponStatus(c);
      if (st === "active") active += 1;
      else if (st === "inactive") inactive += 1;
      else expiredOrExhausted += 1;

      totalRedemptions += Number(c.usage_count || 0);
    }

    return {
      total: coupons.length,
      active,
      inactive,
      expiredOrExhausted,
      totalRedemptions,
    };
  }, [coupons]);

  // Filtered coupons
  const filteredCoupons = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return coupons.filter((coupon) => {
      const st = getCouponStatus(coupon);
      if (statusFilter !== "all") {
        if (statusFilter === "expired_or_limit") {
          if (st !== "expired" && st !== "limit_reached") return false;
        } else if (st !== statusFilter) {
          return false;
        }
      }

      if (!q) return true;
      const codeMatch = (coupon.code || "").toLowerCase().includes(q);
      const descMatch = (coupon.description || "").toLowerCase().includes(q);
      const planMatch = (coupon.applicable_plans || []).some((p) =>
        p.toLowerCase().includes(q),
      );
      return codeMatch || descMatch || planMatch;
    });
  }, [coupons, searchTerm, statusFilter]);

  const openCreateModal = () => {
    setEditingCoupon(null);
    setFormData(INITIAL_FORM_STATE);
    setFormError("");
    setIsFormOpen(true);
  };

  const openEditModal = (coupon) => {
    setEditingCoupon(coupon);
    setFormData({
      code: coupon.code || "",
      discount: coupon.discount !== undefined ? String(coupon.discount) : "",
      expires_at: toDateInputValue(coupon.expires_at),
      description: coupon.description || "",
      usage_limit:
        coupon.usage_limit !== null && coupon.usage_limit !== undefined
          ? String(coupon.usage_limit)
          : "",
      applicable_plans: Array.isArray(coupon.applicable_plans)
        ? coupon.applicable_plans
        : [],
      valid: typeof coupon.valid === "boolean" ? coupon.valid : true,
    });
    setFormError("");
    setIsFormOpen(true);
  };

  const handlePlanToggle = (planCode) => {
    setFormData((prev) => {
      const exists = prev.applicable_plans.includes(planCode);
      const nextPlans = exists
        ? prev.applicable_plans.filter((p) => p !== planCode)
        : [...prev.applicable_plans, planCode];
      return { ...prev, applicable_plans: nextPlans };
    });
  };

  const handleCopyCode = async (coupon) => {
    try {
      await navigator.clipboard.writeText(coupon.code);
      setCopiedId(coupon._id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      toast({
        title: "Copy failed",
        description: "Unable to copy coupon code to clipboard.",
        variant: "destructive",
      });
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setFormError("");

    const trimmedCode = formData.code.trim().toUpperCase();
    if (!trimmedCode) {
      setFormError("Coupon code is required.");
      return;
    }

    const discountNum = Number(formData.discount);
    if (
      formData.discount === "" ||
      Number.isNaN(discountNum) ||
      discountNum < 1 ||
      discountNum > 100
    ) {
      setFormError("Discount must be a number between 1 and 100.");
      return;
    }

    if (!formData.expires_at) {
      setFormError("Expiry date is required.");
      return;
    }

    let usageLimitVal = null;
    if (formData.usage_limit !== "") {
      const parsedLimit = Number(formData.usage_limit);
      if (Number.isNaN(parsedLimit) || parsedLimit < 1 || !Number.isInteger(parsedLimit)) {
        setFormError("Usage limit must be a whole number of at least 1, or left blank for unlimited.");
        return;
      }
      usageLimitVal = parsedLimit;
    }

    const payload = {
      code: trimmedCode,
      discount: discountNum,
      expires_at: `${formData.expires_at}T23:59:59.999Z`,
      description: formData.description.trim(),
      usage_limit: usageLimitVal,
      applicable_plans: formData.applicable_plans,
      valid: formData.valid,
    };

    if (editingCoupon) {
      updateCouponMutation.mutate({ id: editingCoupon._id, payload });
    } else {
      createCouponMutation.mutate(payload);
    }
  };

  const isMutating =
    createCouponMutation.isPending || updateCouponMutation.isPending;

  return (
    <div className="space-y-4 p-4 min-h-screen bg-gray-50/50">
      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={deleteConfirm.isOpen}
        title="Delete Coupon?"
        description={
          deleteConfirm.coupon
            ? `Are you sure you want to permanently delete coupon <strong>${deleteConfirm.coupon.code}</strong>? This action cannot be undone.`
            : ""
        }
        confirmLabel="Delete"
        cancelLabel="Cancel"
        confirmVariant="destructive"
        isConfirming={deleteCouponMutation.isPending}
        onCancel={() => setDeleteConfirm({ isOpen: false, coupon: null })}
        onConfirm={() => {
          if (deleteConfirm.coupon?._id) {
            deleteCouponMutation.mutate(deleteConfirm.coupon._id);
          }
        }}
      />

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-blue-100 rounded-sm flex items-center justify-center border border-blue-200">
            <Ticket className="w-5 h-5 text-blue-600" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-gray-900">
              Coupon Management
            </h2>
            <p className="text-gray-600 text-sm">
              Create, update, activate, and delete discount coupons for license plans
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => refetch()}
            disabled={isFetching}
            className="rounded-sm"
            data-testid="button-refresh-coupons"
          >
            <RefreshCw
              className={`w-4 h-4 mr-2 ${isFetching ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
          <Button
            onClick={openCreateModal}
            className="bg-blue-600 hover:bg-blue-700 text-white rounded-sm"
            data-testid="button-create-coupon"
          >
            <Plus className="w-4 h-4 mr-2" />
            Create Coupon
          </Button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => setStatusFilter("all")}
          className={`text-left bg-white rounded-sm border p-3.5 shadow-xs transition-all cursor-pointer ${
            statusFilter === "all"
              ? "border-blue-400 ring-1 ring-blue-300"
              : "border-gray-200 hover:border-gray-300"
          }`}
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-gray-500">Total Coupons</p>
            <Tag className="w-4 h-4 text-blue-600" />
          </div>
          <p className="text-2xl font-bold text-gray-900 mt-1">{stats.total}</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter("active")}
          className={`text-left bg-white rounded-sm border p-3.5 shadow-xs transition-all cursor-pointer ${
            statusFilter === "active"
              ? "border-emerald-400 ring-1 ring-emerald-300"
              : "border-gray-200 hover:border-emerald-200"
          }`}
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-gray-500">Active</p>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-emerald-600 mt-1">
            {stats.active}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter("inactive")}
          className={`text-left bg-white rounded-sm border p-3.5 shadow-xs transition-all cursor-pointer ${
            statusFilter === "inactive"
              ? "border-gray-400 ring-1 ring-gray-300"
              : "border-gray-200 hover:border-gray-300"
          }`}
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-gray-500">Inactive</p>
            <XCircle className="w-4 h-4 text-gray-500" />
          </div>
          <p className="text-2xl font-bold text-gray-700 mt-1">
            {stats.inactive}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter("expired_or_limit")}
          className={`text-left bg-white rounded-sm border p-3.5 shadow-xs transition-all cursor-pointer ${
            statusFilter === "expired_or_limit"
              ? "border-red-400 ring-1 ring-red-300"
              : "border-gray-200 hover:border-red-200"
          }`}
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-gray-500">
              Expired / Exhausted
            </p>
            <Clock className="w-4 h-4 text-red-500" />
          </div>
          <p className="text-2xl font-bold text-red-600 mt-1">
            {stats.expiredOrExhausted}
          </p>
        </button>

        <div className="bg-white rounded-sm border border-gray-200 p-3.5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-gray-500">
              Total Redemptions
            </p>
            <Users className="w-4 h-4 text-purple-600" />
          </div>
          <p className="text-2xl font-bold text-purple-600 mt-1">
            {stats.totalRedemptions}
          </p>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white rounded-sm border border-gray-200 p-4 shadow-xs">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="flex-1 relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 h-4 w-4 text-gray-500" />
            <Input
              type="text"
              placeholder="Search by coupon code, description, or plan..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 h-9 text-sm rounded-sm"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 px-3 border border-gray-300 rounded-sm text-sm bg-white"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="expired">Expired</option>
              <option value="limit_reached">Limit Reached</option>
              <option value="expired_or_limit">Expired / Exhausted</option>
            </select>
          </div>
        </div>
      </div>

      {/* Coupons Table */}
      <div className="bg-white rounded-sm border border-gray-200 shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-base font-semibold text-gray-900">
            Discount Coupons ({filteredCoupons.length})
          </h3>
        </div>

        {isLoading ? (
          <div className="p-12 text-center">
            <RefreshCw className="animate-spin mx-auto mb-2 text-gray-400 w-7 h-7" />
            <p className="text-sm text-gray-600">Loading coupons...</p>
          </div>
        ) : isError ? (
          <div className="p-12 text-center">
            <AlertCircle className="mx-auto mb-2 text-red-500 w-8 h-8" />
            <p className="text-sm font-medium text-gray-900">
              Failed to load coupons
            </p>
            <p className="text-xs text-gray-500 mt-1">
              {getApiErrorMessage(error, "Please try refreshing the page.")}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              className="mt-3 rounded-sm"
            >
              Retry
            </Button>
          </div>
        ) : filteredCoupons.length === 0 ? (
          <div className="p-12 text-center">
            <Ticket className="mx-auto mb-2 text-gray-400 w-10 h-10" />
            <p className="text-sm font-medium text-gray-700">
              {coupons.length === 0
                ? "No discount coupons created yet"
                : "No coupons match your search or filter"}
            </p>
            {coupons.length === 0 && (
              <Button
                onClick={openCreateModal}
                size="sm"
                className="mt-3 bg-blue-600 hover:bg-blue-700 text-white rounded-sm"
              >
                <Plus className="w-4 h-4 mr-1.5" />
                Create First Coupon
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="text-left py-3 px-4 text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Code
                  </th>
                  <th className="text-left py-3 px-4 text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Discount
                  </th>
                  <th className="text-left py-3 px-4 text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Description
                  </th>
                  <th className="text-left py-3 px-4 text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Applicable Plans
                  </th>
                  <th className="text-left py-3 px-4 text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Usage
                  </th>
                  <th className="text-left py-3 px-4 text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Expires At
                  </th>
                  <th className="text-left py-3 px-4 text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="text-left py-3 px-4 text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Active
                  </th>
                  <th className="text-right py-3 px-4 text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 bg-white">
                {filteredCoupons.map((coupon) => {
                  const status = getCouponStatus(coupon);
                  const badgeInfo = STATUS_BADGE_MAP[status];
                  const usageCount = Number(coupon.usage_count || 0);
                  const usageLimit = coupon.usage_limit;
                  const usagePct =
                    usageLimit && usageLimit > 0
                      ? Math.min(100, Math.round((usageCount / usageLimit) * 100))
                      : 0;

                  return (
                    <tr key={coupon._id} className="hover:bg-gray-50/80">
                      {/* Code */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-gray-900 bg-gray-100 px-2.5 py-1 rounded-sm border border-gray-200">
                            {coupon.code}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyCode(coupon)}
                            title="Copy code"
                            className="p-1 text-gray-400 hover:text-gray-700 rounded-sm transition-colors"
                          >
                            {copiedId === coupon._id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>

                      {/* Discount */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-sm">
                          <Percent className="w-3 h-3" />
                          {coupon.discount}% OFF
                        </span>
                      </td>

                      {/* Description */}
                      <td className="py-3 px-4 max-w-xs">
                        <p className="text-gray-700 truncate">
                          {coupon.description || (
                            <span className="text-gray-400 italic">
                              No description
                            </span>
                          )}
                        </p>
                      </td>

                      {/* Applicable Plans */}
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1">
                          {coupon.applicable_plans &&
                          coupon.applicable_plans.length > 0 ? (
                            coupon.applicable_plans.map((plan) => (
                              <Badge
                                key={plan}
                                variant="outline"
                                className="text-xs font-medium bg-slate-50 text-slate-700 border-slate-200 rounded-sm"
                              >
                                {plan}
                              </Badge>
                            ))
                          ) : (
                            <Badge
                              variant="outline"
                              className="text-xs font-medium bg-indigo-50 text-indigo-700 border-indigo-200 rounded-sm"
                            >
                              All Plans
                            </Badge>
                          )}
                        </div>
                      </td>

                      {/* Usage */}
                      <td className="py-3 px-4 whitespace-nowrap min-w-[130px]">
                        <div className="space-y-1">
                          <div className="text-xs font-medium text-gray-700">
                            {usageCount} /{" "}
                            {usageLimit !== null && usageLimit !== undefined
                              ? usageLimit
                              : "Unlimited"}
                          </div>
                          {usageLimit !== null && usageLimit !== undefined && (
                            <div className="w-24 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  usagePct >= 100
                                    ? "bg-amber-500"
                                    : "bg-blue-600"
                                }`}
                                style={{ width: `${usagePct}%` }}
                              />
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Expires At */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 text-gray-700">
                          <Calendar className="w-3.5 h-3.5 text-gray-400" />
                          <span>{formatDate(coupon.expires_at)}</span>
                        </div>
                      </td>

                      {/* Status Badge */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <Badge
                          variant="outline"
                          className={`text-xs font-medium rounded-sm ${badgeInfo.className}`}
                        >
                          {badgeInfo.label}
                        </Badge>
                      </td>

                      {/* Active Toggle */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <Switch
                          checked={Boolean(coupon.valid)}
                          disabled={togglingIds.has(coupon._id)}
                          onCheckedChange={(checked) =>
                            toggleValidMutation.mutate({
                              id: coupon._id,
                              valid: checked,
                            })
                          }
                          aria-label={`Toggle ${coupon.code} active status`}
                        />
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openEditModal(coupon)}
                            className="h-8 px-2.5 rounded-sm"
                            title="Edit coupon"
                          >
                            <Edit2 className="w-3.5 h-3.5 text-gray-600" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setDeleteConfirm({ isOpen: true, coupon })
                            }
                            className="h-8 px-2.5 rounded-sm text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200"
                            title="Delete coupon"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Coupon Modal */}
      <Dialog
        open={isFormOpen}
        onOpenChange={(open) => {
          if (!isMutating) {
            setIsFormOpen(open);
            if (!open) {
              setEditingCoupon(null);
              setFormError("");
            }
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-gray-900">
              {editingCoupon ? "Update Discount Coupon" : "Create Discount Coupon"}
            </DialogTitle>
            <DialogDescription className="text-sm text-gray-600">
              {editingCoupon
                ? "Modify coupon discount, expiry, usage limit, or applicable plans."
                : "Create a promotional discount code for TaskSetu license purchases."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4 mt-1">
            {formError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-sm flex items-start gap-2 text-sm text-red-700">
                <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="coupon-code">
                  Coupon Code <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="coupon-code"
                  type="text"
                  placeholder="e.g. MARKETTING99"
                  value={formData.code}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      code: e.target.value.toUpperCase(),
                    }))
                  }
                  className="font-mono uppercase rounded-sm"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="coupon-discount">
                  Discount (%) <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="coupon-discount"
                  type="number"
                  min="1"
                  max="100"
                  placeholder="e.g. 99"
                  value={formData.discount}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      discount: e.target.value,
                    }))
                  }
                  className="rounded-sm"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="coupon-expiry">
                  Expires At <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="coupon-expiry"
                  type="date"
                  value={formData.expires_at}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      expires_at: e.target.value,
                    }))
                  }
                  className="rounded-sm"
                  required
                />
                <p className="text-[11px] text-gray-500">
                  Valid until 23:59:59 UTC on selected date
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="coupon-usage-limit">Usage Limit</Label>
                <Input
                  id="coupon-usage-limit"
                  type="number"
                  min="1"
                  step="1"
                  placeholder="Unlimited if blank"
                  value={formData.usage_limit}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      usage_limit: e.target.value,
                    }))
                  }
                  className="rounded-sm"
                />
                <p className="text-[11px] text-gray-500">
                  Leave empty for unlimited redemptions
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label>Applicable Plans</Label>
                <button
                  type="button"
                  onClick={() =>
                    setFormData((prev) => ({
                      ...prev,
                      applicable_plans:
                        prev.applicable_plans.length === PLAN_OPTIONS.length
                          ? []
                          : PLAN_OPTIONS.map((p) => p.code),
                    }))
                  }
                  className="text-xs text-blue-600 hover:underline font-medium"
                >
                  {formData.applicable_plans.length === PLAN_OPTIONS.length
                    ? "Clear (Apply to All)"
                    : "Select All Paid Plans"}
                </button>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {PLAN_OPTIONS.map((plan) => {
                  const selected = formData.applicable_plans.includes(plan.code);
                  return (
                    <button
                      key={plan.code}
                      type="button"
                      onClick={() => handlePlanToggle(plan.code)}
                      className={`px-3 py-1.5 rounded-sm text-xs font-medium border transition-colors ${
                        selected
                          ? "bg-blue-600 text-white border-blue-600"
                          : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
                      }`}
                    >
                      {plan.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-gray-500">
                {formData.applicable_plans.length === 0
                  ? "No plans selected — coupon will apply to all plans."
                  : `Applies to: ${formData.applicable_plans.join(", ")}`}
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="coupon-description">Description</Label>
              <Textarea
                id="coupon-description"
                rows={2}
                placeholder="e.g. 99% off marketing campaign"
                value={formData.description}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    description: e.target.value,
                  }))
                }
                className="rounded-sm"
              />
            </div>

            <div className="flex items-center justify-between p-3 bg-gray-50 rounded-sm border border-gray-200">
              <div>
                <p className="text-sm font-medium text-gray-900">
                  Coupon Active
                </p>
                <p className="text-xs text-gray-500">
                  Enable or disable redemption for this coupon
                </p>
              </div>
              <Switch
                checked={formData.valid}
                onCheckedChange={(checked) =>
                  setFormData((prev) => ({ ...prev, valid: checked }))
                }
              />
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsFormOpen(false)}
                disabled={isMutating}
                className="rounded-sm"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isMutating}
                className="bg-blue-600 hover:bg-blue-700 text-white rounded-sm"
              >
                {isMutating
                  ? editingCoupon
                    ? "Updating..."
                    : "Creating..."
                  : editingCoupon
                    ? "Update Coupon"
                    : "Create Coupon"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
