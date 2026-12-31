import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { History, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { storageApi, formatStorageSize } from "@/services/storageService";
import { SuperAdminStorageNav } from "./SuperAdminStorageSubNav";

export default function StorageTransactionsPage() {
  const [transactionType, setTransactionType] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ["/api/admin/storage/transactions", { transactionType, dateFrom, dateTo, page }],
    queryFn: () =>
      storageApi.adminGetTransactions({ transactionType, dateFrom, dateTo, page, limit: 25 }),
    keepPreviousData: true,
  });

  const transactions = data?.data?.transactions || [];
  const pagination = data?.data?.pagination || { page: 1, totalPages: 1, total: 0 };

  return (
    <div className="min-h-screen bg-gray-50 p-6 space-y-5">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-[#253140] rounded-sm shadow-xs">
            <History className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              Storage Transaction History
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">
              Immutable ledger of uploads, deletions, restores, quota changes, and reconciliations
            </p>
          </div>
        </div>
        <SuperAdminStorageNav />
      </div>

      <div className="bg-white rounded-sm border border-gray-200 p-5 shadow-xs space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={transactionType}
            onChange={(e) => {
              setTransactionType(e.target.value);
              setPage(1);
            }}
            className="h-8 rounded-sm border border-gray-300 bg-white px-3 text-sm"
          >
            <option value="ALL">All Transaction Types</option>
            <option value="UPLOAD">UPLOAD</option>
            <option value="DELETE">DELETE</option>
            <option value="RESTORE">RESTORE</option>
            <option value="PERMANENT_DELETE">PERMANENT_DELETE</option>
            <option value="RESERVATION">RESERVATION</option>
            <option value="RESERVATION_RELEASE">RESERVATION_RELEASE</option>
            <option value="QUOTA_CHANGE">QUOTA_CHANGE</option>
            <option value="RECONCILIATION">RECONCILIATION</option>
          </select>
          <Input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            className="h-8 rounded-sm bg-white"
          />
          <Input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
            className="h-8 rounded-sm bg-white"
          />
        </div>

        {isLoading ? (
          <div className="space-y-2">
            {[...Array(8)].map((_, i) => (
              <Skeleton key={i} className="h-11 w-full rounded-sm" />
            ))}
          </div>
        ) : transactions.length === 0 ? (
          <p className="text-center py-10 text-sm text-gray-500">No storage transactions found</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-600">
                <tr>
                  <th className="py-3 px-3 text-left">Type</th>
                  <th className="py-3 px-3 text-left">User</th>
                  <th className="py-3 px-3 text-left">Organization</th>
                  <th className="py-3 px-3 text-right">Size</th>
                  <th className="py-3 px-3 text-right">Before → After</th>
                  <th className="py-3 px-3 text-left">Description</th>
                  <th className="py-3 px-3 text-left">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {transactions.map((tx) => (
                  <tr key={tx._id} className="hover:bg-gray-50/70">
                    <td className="py-2.5 px-3">
                      <Badge variant="outline" className="text-[11px] rounded-sm">
                        {tx.transactionType}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3 text-xs">
                      {tx.userId ? (
                        <div>
                          <p className="font-medium text-gray-900">
                            {`${tx.userId.firstName || ""} ${tx.userId.lastName || ""}`.trim() ||
                              tx.userId.email}
                          </p>
                          <p className="text-gray-400">{tx.userId.email}</p>
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-gray-600">
                      {tx.organizationId?.name || "Individual"}
                    </td>
                    <td className="py-2.5 px-3 text-right text-xs font-semibold whitespace-nowrap">
                      {formatStorageSize(tx.sizeBytes)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-xs text-gray-500 whitespace-nowrap">
                      {formatStorageSize(tx.previousUsedBytes)} → {formatStorageSize(tx.newUsedBytes)}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-gray-700 max-w-md">{tx.description}</td>
                    <td className="py-2.5 px-3 text-xs text-gray-500 whitespace-nowrap">
                      {new Date(tx.createdAt).toLocaleString()}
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
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} records)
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
    </div>
  );
}
