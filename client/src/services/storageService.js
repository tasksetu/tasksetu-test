const getHeaders = (json = true) => {
  const token = localStorage.getItem("token") || sessionStorage.getItem("token");
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (json) headers["Content-Type"] = "application/json";
  return headers;
};

const handleResponse = async (res) => {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || `Request failed (${res.status})`);
    err.code = data.code;
    err.storage = data.storage;
    err.status = res.status;
    throw err;
  }
  return data;
};

export const formatStorageSize = (bytes = 0) => {
  const value = Number(bytes || 0);
  if (value <= 0) return "0 MB";
  if (value >= 1024 * 1024 * 1024) {
    return `${(value / (1024 * 1024 * 1024)).toFixed(2).replace(/\.00$/, "")} GB`;
  }
  if (value >= 1024 * 1024) {
    return `${(value / (1024 * 1024)).toFixed(2).replace(/\.00$/, "")} MB`;
  }
  if (value >= 1024) {
    return `${(value / 1024).toFixed(1).replace(/\.0$/, "")} KB`;
  }
  return `${value} Bytes`;
};

export const getVisualStateColor = (state) => {
  switch (state) {
    case "FULL":
    case "OVER_QUOTA":
    case "EXPIRED":
      return {
        bar: "bg-red-600",
        badge: "bg-red-100 text-red-700 border-red-200",
        text: "text-red-600",
        label: state === "EXPIRED" ? "Expired" : state === "OVER_QUOTA" ? "Over Quota" : "Full",
      };
    case "CRITICAL":
      return {
        bar: "bg-orange-500",
        badge: "bg-orange-100 text-orange-700 border-orange-200",
        text: "text-orange-600",
        label: "Critical",
      };
    case "WARNING":
      return {
        bar: "bg-amber-500",
        badge: "bg-amber-100 text-amber-800 border-amber-200",
        text: "text-amber-600",
        label: "Warning",
      };
    default:
      return {
        bar: "bg-blue-600",
        badge: "bg-emerald-100 text-emerald-700 border-emerald-200",
        text: "text-emerald-600",
        label: "Normal",
      };
  }
};

export const CATEGORY_LABELS = {
  IMAGES: "Images",
  DOCUMENTS: "Documents",
  PDFS: "PDFs",
  TASK_ATTACHMENTS: "Task Attachments",
  OTHER: "Other Files",
};

export const storageApi = {
  // User APIs
  getOverview: async () => {
    const res = await fetch("/api/storage/overview", { headers: getHeaders() });
    return handleResponse(res);
  },
  getAnalytics: async () => {
    const res = await fetch("/api/storage/analytics", { headers: getHeaders() });
    return handleResponse(res);
  },
  uploadFiles: async (files, taskId = null) => {
    const formData = new FormData();
    Array.from(files).forEach((f) => formData.append("files", f));
    if (taskId) formData.append("taskId", taskId);
    const res = await fetch("/api/storage/upload", {
      method: "POST",
      headers: getHeaders(false),
      body: formData,
    });
    return handleResponse(res);
  },
  listFiles: async (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== "" && v !== undefined && v !== null)
    ).toString();
    const res = await fetch(`/api/storage/files${qs ? `?${qs}` : ""}`, { headers: getHeaders() });
    return handleResponse(res);
  },
  getFileAccessUrl: async (fileId, inline = false) => {
    const res = await fetch(
      `/api/storage/files/${fileId}/download?format=json&inline=${inline ? "1" : "0"}`,
      { headers: getHeaders() }
    );
    return handleResponse(res);
  },
  softDeleteFile: async (fileId) => {
    const res = await fetch(`/api/storage/files/${fileId}`, {
      method: "DELETE",
      headers: getHeaders(),
    });
    return handleResponse(res);
  },

  // Recycle Bin APIs
  getRecycleBin: async (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== "" && v !== undefined && v !== null)
    ).toString();
    const res = await fetch(`/api/storage/recycle-bin${qs ? `?${qs}` : ""}`, {
      headers: getHeaders(),
    });
    return handleResponse(res);
  },
  restoreFile: async (fileId) => {
    const res = await fetch(`/api/storage/recycle-bin/${fileId}/restore`, {
      method: "POST",
      headers: getHeaders(),
    });
    return handleResponse(res);
  },
  permanentDeleteFile: async (fileId) => {
    const res = await fetch(`/api/storage/recycle-bin/${fileId}/permanent`, {
      method: "DELETE",
      headers: getHeaders(),
    });
    return handleResponse(res);
  },
  emptyRecycleBin: async () => {
    const res = await fetch("/api/storage/recycle-bin/empty", {
      method: "DELETE",
      headers: getHeaders(),
    });
    return handleResponse(res);
  },

  // Organization Admin / Manager APIs
  getOrgOverview: async () => {
    const res = await fetch("/api/storage/organization/overview", { headers: getHeaders() });
    return handleResponse(res);
  },
  getOrgMembers: async (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== "" && v !== undefined && v !== null)
    ).toString();
    const res = await fetch(`/api/storage/organization/members${qs ? `?${qs}` : ""}`, {
      headers: getHeaders(),
    });
    return handleResponse(res);
  },
  getOrgMemberDetail: async (userId) => {
    const res = await fetch(`/api/storage/organization/members/${userId}`, {
      headers: getHeaders(),
    });
    return handleResponse(res);
  },

  // Super Admin APIs
  adminGetOverview: async () => {
    const res = await fetch("/api/admin/storage/overview", { headers: getHeaders() });
    return handleResponse(res);
  },
  adminGetUsers: async (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== "" && v !== undefined && v !== null)
    ).toString();
    const res = await fetch(`/api/admin/storage/users${qs ? `?${qs}` : ""}`, {
      headers: getHeaders(),
    });
    return handleResponse(res);
  },
  adminGetUserDetail: async (userId) => {
    const res = await fetch(`/api/admin/storage/users/${userId}`, { headers: getHeaders() });
    return handleResponse(res);
  },
  adminUpdateUserQuota: async (userId, payload) => {
    const res = await fetch(`/api/admin/storage/users/${userId}/quota`, {
      method: "PUT",
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },
  adminUpdateUserRestriction: async (userId, payload) => {
    const res = await fetch(`/api/admin/storage/users/${userId}/restriction`, {
      method: "PUT",
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },
  adminGetTransactions: async (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== "" && v !== undefined && v !== null)
    ).toString();
    const res = await fetch(`/api/admin/storage/transactions${qs ? `?${qs}` : ""}`, {
      headers: getHeaders(),
    });
    return handleResponse(res);
  },
  adminGetPlans: async () => {
    const res = await fetch("/api/admin/storage/plans", { headers: getHeaders() });
    return handleResponse(res);
  },
  adminCreatePlan: async (payload) => {
    const res = await fetch("/api/admin/storage/plans", {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },
  adminUpdatePlan: async (licenceId, payload) => {
    const res = await fetch(`/api/admin/storage/plans/${licenceId}`, {
      method: "PUT",
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },
  adminUpdateSettings: async (payload) => {
    const res = await fetch("/api/admin/storage/settings", {
      method: "PUT",
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },
  adminGetSecurityEvents: async (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== "" && v !== undefined && v !== null)
    ).toString();
    const res = await fetch(`/api/admin/storage/security-events${qs ? `?${qs}` : ""}`, {
      headers: getHeaders(),
    });
    return handleResponse(res);
  },
  adminReviewSecurityEvent: async (eventId, payload) => {
    const res = await fetch(`/api/admin/storage/security-events/${eventId}/review`, {
      method: "PUT",
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },
  adminGetReconciliation: async () => {
    const res = await fetch("/api/admin/storage/reconciliation", { headers: getHeaders() });
    return handleResponse(res);
  },
  adminRunReconciliation: async () => {
    const res = await fetch("/api/admin/storage/reconcile", {
      method: "POST",
      headers: getHeaders(),
    });
    return handleResponse(res);
  },
  adminReconcileUser: async (userId) => {
    const res = await fetch(`/api/admin/storage/reconcile/users/${userId}`, {
      method: "POST",
      headers: getHeaders(),
    });
    return handleResponse(res);
  },
  adminGetConsumption: async () => {
    const res = await fetch("/api/admin/storage/consumption", { headers: getHeaders() });
    return handleResponse(res);
  },
};
