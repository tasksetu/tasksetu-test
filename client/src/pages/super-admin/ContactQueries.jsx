import React, { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { contactAPI } from "@/api/contactAPI";
import {
  MessageSquare,
  Search,
  Filter,
  Mail,
  Phone,
  Building2,
  Users,
  Briefcase,
  Calendar,
  Eye,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const STATUS_OPTIONS = [
  { value: "open", label: "Open" },
  { value: "in_progress", label: "In Progress" },
  { value: "completed", label: "Completed" },
];

const TOPIC_OPTIONS = [
  "Product Demo",
  "Onboarding Help",
  "Billing & Plans",
  "Product Support",
  "Feedback",
  "Partnership",
  "Other",
];

const INDUSTRY_OPTIONS = [
  "Information Technology & Software",
  "Manufacturing & Industrial",
  "Retail & E-Commerce",
  "Healthcare & Medical",
  "Financial Services & Accounting",
  "Consulting & Professional Services",
  "Marketing & Creative Agencies",
  "Real Estate & Construction",
  "Education & EdTech",
  "Logistics & Supply Chain",
  "Hospitality & Travel",
  "Non-Profit & NGO",
  "Other",
];

const STATUS_BADGE_STYLES = {
  open: "bg-indigo-100 text-indigo-800 border-indigo-200",
  in_progress: "bg-amber-100 text-amber-800 border-amber-200",
  completed: "bg-emerald-100 text-emerald-800 border-emerald-200",
};

const STATUS_LABELS = {
  open: "Open",
  in_progress: "In Progress",
  completed: "Completed",
};

const normalizeDisplayStatus = (status) => {
  if (!status || status === "new") return "open";
  if (status === "inprogress") return "in_progress";
  return STATUS_LABELS[status] ? status : "open";
};

const formatDateTime = (isoDate) => {
  if (!isoDate) return "—";
  try {
    return new Date(isoDate).toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return isoDate;
  }
};

export default function ContactQueries() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [topicFilter, setTopicFilter] = useState("all");
  const [industryFilter, setIndustryFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [selectedContact, setSelectedContact] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const queryParams = {
    status: statusFilter,
    topic: topicFilter,
    industry: industryFilter,
    search: debouncedSearch,
    page,
    limit: 15,
  };

  const {
    data: contactsResponse,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["super-admin-contacts", queryParams],
    queryFn: () => contactAPI.getContacts(queryParams),
    placeholderData: (previousData) => previousData,
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, status }) => contactAPI.updateContactStatus(id, status),
    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: ["super-admin-contacts"] });

      const previousQueries = queryClient.getQueriesData({
        queryKey: ["super-admin-contacts"],
      });

      queryClient.setQueriesData(
        { queryKey: ["super-admin-contacts"] },
        (old) => {
          if (!old?.data?.contacts) return old;
          const targetItem = old.data.contacts.find((item) => item._id === id);
          const prevStatus = normalizeDisplayStatus(targetItem?.status);

          let nextStatusCounts = old.data.statusCounts;
          if (nextStatusCounts && targetItem && prevStatus !== status) {
            nextStatusCounts = {
              ...nextStatusCounts,
              [prevStatus]: Math.max(0, (nextStatusCounts[prevStatus] || 0) - 1),
              [status]: (nextStatusCounts[status] || 0) + 1,
            };
          }

          return {
            ...old,
            data: {
              ...old.data,
              statusCounts: nextStatusCounts,
              contacts: old.data.contacts.map((item) =>
                item._id === id ? { ...item, status } : item,
              ),
            },
          };
        },
      );

      setSelectedContact((prev) =>
        prev && prev._id === id ? { ...prev, status } : prev,
      );

      return { previousQueries };
    },
    onSuccess: (res) => {
      if (res?.data) {
        setSelectedContact((prev) =>
          prev && prev._id === res.data._id ? res.data : prev,
        );
      }
      toast({
        title: "Status updated",
        description: "Contact query status updated instantly.",
      });
    },
    onError: (err, _variables, context) => {
      if (context?.previousQueries) {
        context.previousQueries.forEach(([key, data]) => {
          queryClient.setQueryData(key, data);
        });
      }
      toast({
        title: "Update failed",
        description:
          err?.response?.data?.message ||
          err?.message ||
          "Could not update status",
        variant: "destructive",
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["super-admin-contacts"] });
    },
  });

  const contacts = contactsResponse?.data?.contacts || [];
  const statusCounts = contactsResponse?.data?.statusCounts;
  const pagination = contactsResponse?.data?.pagination || {
    currentPage: 1,
    totalPages: 1,
    totalCount: 0,
    limit: 15,
  };

  const pageStats = React.useMemo(() => {
    if (statusCounts) {
      return {
        total: statusCounts.total ?? pagination.totalCount ?? 0,
        openCount: statusCounts.open ?? 0,
        inProgressCount: statusCounts.in_progress ?? 0,
        completedCount: statusCounts.completed ?? 0,
      };
    }
    return {
      total: pagination.totalCount || 0,
      openCount: contacts.filter((c) => normalizeDisplayStatus(c.status) === "open").length,
      inProgressCount: contacts.filter((c) => normalizeDisplayStatus(c.status) === "in_progress").length,
      completedCount: contacts.filter((c) => normalizeDisplayStatus(c.status) === "completed").length,
    };
  }, [contacts, statusCounts, pagination.totalCount]);

  return (
    <div className="space-y-4 p-4 min-h-screen bg-gray-50/50">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 bg-indigo-100 rounded-sm flex items-center justify-center border border-indigo-200">
          <MessageSquare className="w-5 h-5 text-indigo-600" />
        </div>
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Contact Queries</h2>
          <p className="text-gray-600 text-sm">
            View and manage Contact Us submissions from your website
          </p>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => {
            setStatusFilter("all");
            setPage(1);
          }}
          className={`text-left bg-white rounded-sm border p-3.5 shadow-xs transition-all cursor-pointer ${
            statusFilter === "all"
              ? "border-gray-400 ring-1 ring-gray-300"
              : "border-gray-200 hover:border-gray-300"
          }`}
        >
          <p className="text-xs font-medium text-gray-500">Total Queries</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{pageStats.total}</p>
        </button>
        <button
          type="button"
          onClick={() => {
            setStatusFilter("open");
            setPage(1);
          }}
          className={`text-left bg-white rounded-sm border p-3.5 shadow-xs transition-all cursor-pointer ${
            statusFilter === "open"
              ? "border-indigo-400 ring-1 ring-indigo-300"
              : "border-gray-200 hover:border-indigo-200"
          }`}
        >
          <p className="text-xs font-medium text-gray-500">Open</p>
          <p className="text-2xl font-bold text-indigo-600 mt-1">{pageStats.openCount}</p>
        </button>
        <button
          type="button"
          onClick={() => {
            setStatusFilter("in_progress");
            setPage(1);
          }}
          className={`text-left bg-white rounded-sm border p-3.5 shadow-xs transition-all cursor-pointer ${
            statusFilter === "in_progress"
              ? "border-amber-400 ring-1 ring-amber-300"
              : "border-gray-200 hover:border-amber-200"
          }`}
        >
          <p className="text-xs font-medium text-gray-500">In Progress</p>
          <p className="text-2xl font-bold text-amber-600 mt-1">{pageStats.inProgressCount}</p>
        </button>
        <button
          type="button"
          onClick={() => {
            setStatusFilter("completed");
            setPage(1);
          }}
          className={`text-left bg-white rounded-sm border p-3.5 shadow-xs transition-all cursor-pointer ${
            statusFilter === "completed"
              ? "border-emerald-400 ring-1 ring-emerald-300"
              : "border-gray-200 hover:border-emerald-200"
          }`}
        >
          <p className="text-xs font-medium text-gray-500">Completed</p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{pageStats.completedCount}</p>
        </button>
      </div>

      {/* Search & Filters */}
      <div className="bg-white rounded-sm border border-gray-200 p-4 shadow-sm">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="flex-1 relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 h-4 w-4 text-gray-500" />
            <Input
              type="text"
              placeholder="Search by name, email, company, phone, industry, or message..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-9 h-9 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-gray-500" />
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 px-3 border border-gray-300 rounded-sm text-sm bg-white"
              >
                <option value="all">All Statuses</option>
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <select
              value={topicFilter}
              onChange={(e) => {
                setTopicFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 px-3 border border-gray-300 rounded-sm text-sm bg-white"
            >
              <option value="all">All Topics</option>
              {TOPIC_OPTIONS.map((topic) => (
                <option key={topic} value={topic}>
                  {topic}
                </option>
              ))}
            </select>

            <select
              value={industryFilter}
              onChange={(e) => {
                setIndustryFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 px-3 border border-gray-300 rounded-sm text-sm bg-white max-w-[200px]"
            >
              <option value="all">All Industries</option>
              {INDUSTRY_OPTIONS.map((ind) => (
                <option key={ind} value={ind}>
                  {ind}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Table Container */}
      <div className="bg-white rounded-sm border border-gray-200 overflow-hidden shadow-sm">
        {isLoading ? (
          <div className="p-12 text-center text-gray-500 text-sm">
            Loading contact queries...
          </div>
        ) : isError ? (
          <div className="p-12 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
            <p className="text-sm font-medium text-gray-900">
              Failed to load contact queries
            </p>
            <p className="text-xs text-gray-500">
              {error?.response?.data?.message || error?.message || "Please try again."}
            </p>
            <Button size="sm" variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : contacts.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <MessageSquare className="w-8 h-8 text-gray-300 mx-auto" />
            <p className="text-sm font-medium text-gray-700">No contact queries found</p>
            <p className="text-xs text-gray-500">
              New Contact Us form submissions will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Contact
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Company & Industry
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Employees
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Topic
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Submitted
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-sm">
                {contacts.map((item) => (
                  <tr
                    key={item._id}
                    className="hover:bg-gray-50/80 transition-colors"
                  >
                    <td className="px-4 py-3 align-top">
                      <div className="font-semibold text-gray-900">{item.name}</div>
                      <div className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">
                        <Mail className="w-3 h-3" />
                        <span>{item.email}</span>
                      </div>
                      <div className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">
                        <Phone className="w-3 h-3" />
                        <span>{item.phone}</span>
                      </div>
                    </td>

                    <td className="px-4 py-3 align-top">
                      <div className="font-medium text-gray-900 flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                        <span>{item.companyName}</span>
                      </div>
                      <div className="text-xs text-gray-500 mt-0.5">{item.industry}</div>
                      {item.role && (
                        <div className="text-xs text-gray-400 mt-0.5">Role: {item.role}</div>
                      )}
                    </td>

                    <td className="px-4 py-3 align-top">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-gray-100 text-gray-700 text-xs font-medium">
                        <Users className="w-3 h-3 text-gray-500" />
                        {item.employeeCount}
                      </span>
                    </td>

                    <td className="px-4 py-3 align-top">
                      <Badge variant="outline" className="text-xs font-medium bg-slate-50">
                        {item.topic || "Other"}
                      </Badge>
                      <p className="text-xs text-gray-500 mt-1 line-clamp-2 max-w-xs">
                        {item.description}
                      </p>
                    </td>

                    <td className="px-4 py-3 align-top">
                      <select
                        value={normalizeDisplayStatus(item.status)}
                        onChange={(e) =>
                          updateStatusMutation.mutate({
                            id: item._id,
                            status: e.target.value,
                          })
                        }
                        aria-label={`Update status for ${item.name}`}
                        className={`h-7 px-2 rounded-sm border text-xs font-medium cursor-pointer ${
                          STATUS_BADGE_STYLES[normalizeDisplayStatus(item.status)] ||
                          STATUS_BADGE_STYLES.open
                        }`}
                      >
                        {STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value} className="bg-white text-gray-900">
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="px-4 py-3 align-top text-xs text-gray-500 whitespace-nowrap">
                      {formatDateTime(item.createdAt)}
                    </td>

                    <td className="px-4 py-3 align-top text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setSelectedContact(item)}
                        className="h-8 gap-1 text-xs"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div className="px-4 py-3 border-t border-gray-200 bg-gray-50/60 flex items-center justify-between text-xs text-gray-600">
            <span>
              Page {pagination.currentPage} of {pagination.totalPages} ({pagination.totalCount} total)
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-7 px-2.5 gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="h-7 px-2.5 gap-1"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Contact Query Detail Dialog */}
      <Dialog
        open={Boolean(selectedContact)}
        onOpenChange={(open) => {
          if (!open) setSelectedContact(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          {selectedContact && (
            <>
              <DialogHeader>
                <div className="flex items-center justify-between gap-3 pr-6">
                  <div>
                    <DialogTitle className="text-xl font-bold text-gray-900">
                      {selectedContact.companyName}
                    </DialogTitle>
                    <DialogDescription className="text-xs text-gray-500 mt-1">
                      Submitted on {formatDateTime(selectedContact.createdAt)}
                    </DialogDescription>
                  </div>
                  <Badge
                    variant="outline"
                    className={
                      STATUS_BADGE_STYLES[normalizeDisplayStatus(selectedContact.status)] ||
                      STATUS_BADGE_STYLES.open
                    }
                  >
                    {STATUS_LABELS[normalizeDisplayStatus(selectedContact.status)] || "Open"}
                  </Badge>
                </div>
              </DialogHeader>

              <div className="space-y-4 py-2 text-sm">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-gray-50 border border-gray-200 rounded-sm p-4">
                  <div className="flex items-start gap-2">
                    <Briefcase className="w-4 h-4 text-gray-400 mt-0.5" />
                    <div>
                      <p className="text-xs text-gray-500">Contact Name & Role</p>
                      <p className="font-semibold text-gray-900">
                        {selectedContact.name}
                        {selectedContact.role ? ` • ${selectedContact.role}` : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-2">
                    <Mail className="w-4 h-4 text-gray-400 mt-0.5" />
                    <div>
                      <p className="text-xs text-gray-500">Work Email</p>
                      <a
                        href={`mailto:${selectedContact.email}`}
                        className="font-semibold text-indigo-600 hover:underline break-all"
                      >
                        {selectedContact.email}
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start gap-2">
                    <Phone className="w-4 h-4 text-gray-400 mt-0.5" />
                    <div>
                      <p className="text-xs text-gray-500">Phone Number</p>
                      <a
                        href={`tel:${selectedContact.phone}`}
                        className="font-semibold text-indigo-600 hover:underline"
                      >
                        {selectedContact.phone}
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start gap-2">
                    <Building2 className="w-4 h-4 text-gray-400 mt-0.5" />
                    <div>
                      <p className="text-xs text-gray-500">Industry</p>
                      <p className="font-semibold text-gray-900">{selectedContact.industry}</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-2">
                    <Users className="w-4 h-4 text-gray-400 mt-0.5" />
                    <div>
                      <p className="text-xs text-gray-500">Number of Employees</p>
                      <p className="font-semibold text-gray-900">
                        {selectedContact.employeeCount}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-2">
                    <Calendar className="w-4 h-4 text-gray-400 mt-0.5" />
                    <div>
                      <p className="text-xs text-gray-500">Inquiry Topic</p>
                      <p className="font-semibold text-gray-900">
                        {selectedContact.topic || "Other"}
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
                    Description
                  </p>
                  <div className="bg-white border border-gray-200 rounded-sm p-3.5 text-sm text-gray-800 whitespace-pre-line leading-relaxed">
                    {selectedContact.description}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-gray-600">Status:</span>
                    <select
                      value={normalizeDisplayStatus(selectedContact.status)}
                      onChange={(e) =>
                        updateStatusMutation.mutate({
                          id: selectedContact._id,
                          status: e.target.value,
                        })
                      }
                      className="h-8 px-2.5 border border-gray-300 rounded-sm text-xs bg-white"
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <a
                      href={`mailto:${selectedContact.email}?subject=${encodeURIComponent(
                        `Re: TaskSetu Inquiry (${selectedContact.companyName})`,
                      )}`}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-sm text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      Reply via Email
                    </a>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setSelectedContact(null)}
                      className="h-8"
                    >
                      Close
                    </Button>
                  </div>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
