"use client";

import { useState } from "react";
import { getPresetDateRange } from "@/lib/dateUtils";
import type { DateFilterState, DatePreset } from "@/types/purchase";

interface DateFilterBarProps {
  dateFilter: DateFilterState;
  onFilterChange: (nextFilter: DateFilterState) => void;
  onDownloadCsv: () => void;
  onDownloadPdf: () => void;
  recordCount: number;
  loading: boolean;
}

const PRESETS: { key: Exclude<DatePreset, "custom">; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "this_week", label: "This Week" },
  { key: "this_month", label: "This Month" },
  { key: "all", label: "All Dates" },
];

export function DateFilterBar({
  dateFilter,
  onFilterChange,
  onDownloadCsv,
  onDownloadPdf,
  recordCount,
  loading,
}: DateFilterBarProps) {
  const [customFrom, setCustomFrom] = useState(dateFilter.fromDate);
  const [customTo, setCustomTo] = useState(dateFilter.toDate);
  const [rangeError, setRangeError] = useState<string | null>(null);

  function handlePresetClick(preset: Exclude<DatePreset, "custom">) {
    const next = getPresetDateRange(preset);
    setCustomFrom(next.fromDate);
    setCustomTo(next.toDate);
    setRangeError(null);
    onFilterChange(next);
  }

  function handleApplyCustom() {
    setRangeError(null);
    if (!customFrom || !customTo) {
      setRangeError("Select both From Date and To Date.");
      return;
    }
    if (customFrom > customTo) {
      setRangeError("From Date cannot be after To Date.");
      return;
    }
    onFilterChange({
      preset: "custom",
      fromDate: customFrom,
      toDate: customTo,
    });
  }

  function handleReset() {
    const next = getPresetDateRange("today");
    setCustomFrom(next.fromDate);
    setCustomTo(next.toDate);
    setRangeError(null);
    onFilterChange(next);
  }

  const canDownload = !loading && recordCount > 0;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        {/* Preset buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Date Filter:
          </span>
          {PRESETS.map((p) => {
            const active = dateFilter.preset === p.key;
            return (
              <button
                key={p.key}
                type="button"
                onClick={() => handlePresetClick(p.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {/* Export buttons (CSV & PDF) */}
        <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-2">
          {!loading && recordCount === 0 && (
            <span className="text-xs text-slate-500">
              No records to export for this date range
            </span>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onDownloadCsv}
              disabled={!canDownload}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
            >
              <svg
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5m0 0l5-5m-5 5V3"
                />
              </svg>
              Download CSV
            </button>

            <button
              type="button"
              onClick={onDownloadPdf}
              disabled={!canDownload}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:ring-offset-2 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
            >
              <svg
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"
                />
              </svg>
              Download PDF
            </button>
          </div>
        </div>
      </div>

      {/* Custom range controls */}
      <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:flex-wrap sm:items-end">
        <div>
          <label
            htmlFor="filter-from"
            className="mb-1 block text-xs font-medium text-slate-600"
          >
            From Date
          </label>
          <input
            id="filter-from"
            type="date"
            value={customFrom}
            onChange={(e) => setCustomFrom(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
        </div>

        <div>
          <label
            htmlFor="filter-to"
            className="mb-1 block text-xs font-medium text-slate-600"
          >
            To Date
          </label>
          <input
            id="filter-to"
            type="date"
            value={customTo}
            onChange={(e) => setCustomTo(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleApplyCustom}
            className="rounded-lg bg-slate-800 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-700"
          >
            Apply
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Reset
          </button>
        </div>

        {rangeError && (
          <p className="text-xs font-medium text-red-600">{rangeError}</p>
        )}
      </div>
    </section>
  );
}
