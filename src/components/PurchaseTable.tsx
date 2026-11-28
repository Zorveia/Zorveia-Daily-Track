"use client";

import { useEffect, useMemo, useState } from "react";
import { formatINR } from "@/lib/currency";
import {
  formatDisplayDate,
  formatShortDate,
  getTodayString,
} from "@/lib/dateUtils";
import type { Purchase, SortConfig, SortField } from "@/types/purchase";

interface PurchaseTableProps {
  purchases: Purchase[];
  loading: boolean;
  onEdit: (purchase: Purchase) => void;
  onDelete: (purchase: Purchase) => void;
  onBulkDelete: (ids: string[]) => Promise<void>;
}

const PAGE_SIZE = 20;

export function PurchaseTable({
  purchases,
  loading,
  onEdit,
  onDelete,
  onBulkDelete,
}: PurchaseTableProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [todayStr, setTodayStr] = useState("");
  // "auto" selects today's date by default when present; "all" shows all; otherwise YYYY-MM-DD
  const [selectedQuickDate, setSelectedQuickDate] = useState<string>("auto");

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setTodayStr(getTodayString());
    });
    return () => cancelAnimationFrame(id);
  }, []);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [sortConfig, setSortConfig] = useState<SortConfig>({
    field: "purchase_date",
    direction: "desc",
  });
  const [currentPage, setCurrentPage] = useState(1);

  const availableDates = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of purchases) {
      counts.set(p.purchase_date, (counts.get(p.purchase_date) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([date, count]) => ({ date, count }));
  }, [purchases]);

  const activeQuickDate = useMemo(() => {
    if (selectedQuickDate === "all") return null;
    if (selectedQuickDate === "auto") {
      return todayStr && availableDates.some((d) => d.date === todayStr)
        ? todayStr
        : null;
    }
    if (availableDates.some((d) => d.date === selectedQuickDate)) {
      return selectedQuickDate;
    }
    return todayStr && availableDates.some((d) => d.date === todayStr)
      ? todayStr
      : null;
  }, [availableDates, selectedQuickDate, todayStr]);

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const byDate = activeQuickDate
      ? purchases.filter((p) => p.purchase_date === activeQuickDate)
      : purchases;

    const searched = q
      ? byDate.filter(
          (p) =>
            p.supplier_name.toLowerCase().includes(q) ||
            p.product_name.toLowerCase().includes(q)
        )
      : byDate;

    const sorted = [...searched].sort((a, b) => {
      const dir = sortConfig.direction === "asc" ? 1 : -1;
      switch (sortConfig.field) {
        case "supplier_name":
          return (
            a.supplier_name.localeCompare(b.supplier_name, undefined, {
              sensitivity: "base",
            }) * dir
          );
        case "product_name":
          return (
            a.product_name.localeCompare(b.product_name, undefined, {
              sensitivity: "base",
            }) * dir
          );
        case "purchase_rate":
          return (Number(a.purchase_rate) - Number(b.purchase_rate)) * dir;
        case "quantity":
          return (Number(a.quantity) - Number(b.quantity)) * dir;
        case "amount":
          return (Number(a.amount) - Number(b.amount)) * dir;
        case "purchase_date":
        default:
          if (a.purchase_date !== b.purchase_date) {
            return a.purchase_date.localeCompare(b.purchase_date) * dir;
          }
          return a.created_at.localeCompare(b.created_at) * dir;
      }
    });

    return sorted;
  }, [purchases, activeQuickDate, searchQuery, sortConfig]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredAndSorted.length / PAGE_SIZE)
  );
  const displayedTotalAmount = useMemo(
    () => filteredAndSorted.reduce((sum, p) => sum + Number(p.amount), 0),
    [filteredAndSorted]
  );
  const safePage = Math.min(currentPage, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredAndSorted.slice(start, start + PAGE_SIZE);
  }, [filteredAndSorted, safePage]);

  const activePurchaseIds = useMemo(
    () => new Set(purchases.map((p) => p.id)),
    [purchases]
  );

  const selectedValidIds = useMemo(
    () => Array.from(selectedIds).filter((id) => activePurchaseIds.has(id)),
    [selectedIds, activePurchaseIds]
  );

  const allPageSelected =
    paginated.length > 0 &&
    paginated.every((item) => selectedIds.has(item.id));

  function toggleRowSelection(id: string) {
    setConfirmBulkDelete(false);
    setBulkError(null);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function toggleSelectAllOnPage() {
    setConfirmBulkDelete(false);
    setBulkError(null);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allPageSelected) {
        for (const item of paginated) next.delete(item.id);
      } else {
        for (const item of paginated) next.add(item.id);
      }
      return next;
    });
  }

  async function handleConfirmBulkDelete() {
    if (selectedValidIds.length === 0) return;
    setBulkError(null);
    setBulkDeleting(true);
    try {
      await onBulkDelete(selectedValidIds);
      setSelectedIds(new Set());
      setConfirmBulkDelete(false);
    } catch (err) {
      setBulkError(
        err instanceof Error ? err.message : "Failed to delete selected items."
      );
    } finally {
      setBulkDeleting(false);
    }
  }

  function toggleSort(field: SortField) {
    setCurrentPage(1);
    setSortConfig((prev) => {
      if (prev.field === field) {
        return {
          field,
          direction: prev.direction === "desc" ? "asc" : "desc",
        };
      }
      const defaultDir =
        field === "supplier_name" || field === "product_name" ? "asc" : "desc";
      return { field, direction: defaultDir };
    });
  }

  function handleSearchChange(value: string) {
    setSearchQuery(value);
    setCurrentPage(1);
  }

  function renderSortIndicator(field: SortField) {
    if (sortConfig.field !== field) {
      return <span className="ml-1 text-slate-300">↕</span>;
    }
    return (
      <span className="ml-1 text-slate-900">
        {sortConfig.direction === "desc" ? "↓" : "↑"}
      </span>
    );
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
      {/* Quick Date Pills + Selected Date Total Spent */}
      {!loading && availableDates.length > 0 && (
        <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Dates:
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedQuickDate("all");
                setCurrentPage(1);
              }}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                activeQuickDate === null
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              All ({purchases.length})
            </button>
            {availableDates.map(({ date, count }) => {
              const active = activeQuickDate === date;
              return (
                <button
                  key={date}
                  type="button"
                  onClick={() => {
                    setSelectedQuickDate(active ? "all" : date);
                    setCurrentPage(1);
                  }}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    active
                      ? "bg-slate-900 text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {formatShortDate(date)} ({count})
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-sm sm:shrink-0">
            <span className="text-xs font-medium text-slate-500">
              {activeQuickDate
                ? `${formatShortDate(activeQuickDate)} Total Spent:`
                : "Total Spent:"}
            </span>
            <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-bold text-slate-900 tabular-nums">
              {formatINR(displayedTotalAmount)}
            </span>
          </div>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="relative w-full sm:max-w-xs">
          <input
            type="search"
            placeholder="Search supplier or product..."
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
        </div>
      </div>

      {/* Bulk Selection Bar */}
      {selectedValidIds.length > 0 && (
        <div className="flex flex-col gap-2 border-b border-red-200 bg-red-50/70 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex items-center gap-3 text-xs font-semibold text-slate-800">
            <span>{selectedValidIds.length} selected</span>
            <button
              type="button"
              onClick={() => {
                setSelectedIds(new Set());
                setConfirmBulkDelete(false);
                setBulkError(null);
              }}
              className="text-slate-600 underline hover:text-slate-900"
            >
              Clear
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {bulkError && (
              <span className="text-xs font-medium text-red-700">
                {bulkError}
              </span>
            )}
            {confirmBulkDelete ? (
              <>
                <span className="text-xs font-medium text-red-700">
                  Delete {selectedValidIds.length} item(s)?
                </span>
                <button
                  type="button"
                  onClick={handleConfirmBulkDelete}
                  disabled={bulkDeleting}
                  className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {bulkDeleting ? "Deleting..." : "Confirm Delete"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmBulkDelete(false)}
                  disabled={bulkDeleting}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmBulkDelete(true)}
                className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-700"
              >
                Delete Selected ({selectedValidIds.length})
              </button>
            )}
          </div>
        </div>
      )}

      {/* Loading / Empty */}
      {loading ? (
        <div className="p-10 text-center text-sm text-slate-500">
          Loading purchases...
        </div>
      ) : filteredAndSorted.length === 0 ? (
        <div className="p-10 text-center">
          <p className="text-sm font-medium text-slate-700">
            {purchases.length === 0
              ? "No purchases recorded for this date range."
              : "No purchases match your search."}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {purchases.length === 0
              ? "Add a purchase above or switch the date filter."
              : "Try clearing the search box."}
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      aria-label="Select all on page"
                      checked={allPageSelected}
                      onChange={toggleSelectAllOnPage}
                      className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                    />
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("purchase_date")}
                      className="inline-flex items-center hover:text-slate-900"
                    >
                      Date {renderSortIndicator("purchase_date")}
                    </button>
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("supplier_name")}
                      className="inline-flex items-center hover:text-slate-900"
                    >
                      Supplier {renderSortIndicator("supplier_name")}
                    </button>
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("product_name")}
                      className="inline-flex items-center hover:text-slate-900"
                    >
                      Product {renderSortIndicator("product_name")}
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort("purchase_rate")}
                      className="inline-flex items-center hover:text-slate-900"
                    >
                      Rate ₹ {renderSortIndicator("purchase_rate")}
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort("quantity")}
                      className="inline-flex items-center hover:text-slate-900"
                    >
                      Qty {renderSortIndicator("quantity")}
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort("amount")}
                      className="inline-flex items-center hover:text-slate-900"
                    >
                      Amount ₹ {renderSortIndicator("amount")}
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginated.map((item) => {
                  const isSelected = selectedIds.has(item.id);
                  return (
                    <tr
                      key={item.id}
                      className={
                        isSelected
                          ? "bg-slate-50"
                          : "hover:bg-slate-50/75"
                      }
                    >
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${item.product_name}`}
                          checked={isSelected}
                          onChange={() => toggleRowSelection(item.id)}
                          className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                        />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                        {formatDisplayDate(item.purchase_date)}
                      </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {item.supplier_name}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {item.product_name}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-slate-700 tabular-nums">
                      {formatINR(Number(item.purchase_rate))}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-slate-700 tabular-nums">
                      {item.quantity} Pcs
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-slate-900 tabular-nums">
                      {formatINR(Number(item.amount))}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onEdit(item)}
                          className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(item)}
                          className="rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 transition hover:bg-red-50"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="divide-y divide-slate-100 md:hidden">
            <div className="flex items-center justify-between bg-slate-50 px-4 py-2 text-xs text-slate-600">
              <label className="inline-flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={allPageSelected}
                  onChange={toggleSelectAllOnPage}
                  className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                />
                Select all on page
              </label>
            </div>
            {paginated.map((item) => {
              const isSelected = selectedIds.has(item.id);
              return (
              <div
                key={item.id}
                className={`space-y-2 p-4 ${isSelected ? "bg-slate-50" : ""}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      aria-label={`Select ${item.product_name}`}
                      checked={isSelected}
                      onChange={() => toggleRowSelection(item.id)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                    />
                    <div>
                      <p className="font-semibold text-slate-900">
                        {item.product_name}
                      </p>
                      <p className="text-xs text-slate-600">
                        {item.supplier_name} •{" "}
                        {formatDisplayDate(item.purchase_date)}
                      </p>
                    </div>
                  </div>
                  <p className="text-base font-bold text-slate-900 tabular-nums">
                    {formatINR(Number(item.amount))}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <p className="text-xs text-slate-500 tabular-nums">
                    {formatINR(Number(item.purchase_rate))} × {item.quantity}{" "}
                    Pcs
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onEdit(item)}
                      className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(item)}
                      className="rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
              );
            })}
          </div>

          {/* Pagination (when > 20 rows) */}
          {filteredAndSorted.length > PAGE_SIZE && (
            <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-600 sm:flex-row">
              <span>
                Showing {(safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, filteredAndSorted.length)} of{" "}
                {filteredAndSorted.length} entries
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safePage === 1}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Previous
                </button>
                <span className="font-medium text-slate-800">
                  Page {safePage} of {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                  disabled={safePage === totalPages}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

