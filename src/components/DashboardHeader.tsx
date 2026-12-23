"use client";

import { formatINR } from "@/lib/currency";
import { describeDateFilter } from "@/lib/dateUtils";
import type { DateFilterState } from "@/types/purchase";

export type AppSection = "daily-track" | "label-crop";

interface DashboardHeaderProps {
  totalAmount: number;
  totalEntries: number;
  dateFilter: DateFilterState;
  loading: boolean;
  activeSection: AppSection;
  onSectionChange: (section: AppSection) => void;
}

export function DashboardHeader({
  totalAmount,
  totalEntries,
  dateFilter,
  loading,
  activeSection,
  onSectionChange,
}: DashboardHeaderProps) {
  const filterLabel = describeDateFilter(dateFilter);

  return (
    <header className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/zorveia-logo.png"
            alt="Zorveia Daily Track"
            className="h-12 w-12 shrink-0 rounded-full shadow-xs sm:h-14 sm:w-14"
          />
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#3b0764]">
              Zorveia
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {activeSection === "daily-track"
                ? "Daily Purchase Log"
                : "Label Crop"}
            </h1>
            <p className="text-sm text-slate-500">
              {activeSection === "daily-track" ? (
                <>
                  Showing records for{" "}
                  <span className="font-medium text-slate-700">
                    {filterLabel}
                  </span>
                </>
              ) : (
                "Crop Flipkart & Meesho shipping label PDFs for printing"
              )}
            </p>
          </div>
        </div>

        {/* Right-side Section Tabs */}
        <div
          role="tablist"
          aria-label="Workspace mode"
          className="inline-flex self-start rounded-xl border border-slate-200 bg-white p-1 shadow-xs sm:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeSection === "daily-track"}
            onClick={() => onSectionChange("daily-track")}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeSection === "daily-track"
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Daily Track
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSection === "label-crop"}
            onClick={() => onSectionChange("label-crop")}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeSection === "label-crop"
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Label Crop
          </button>
        </div>
      </div>

      {activeSection === "daily-track" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Purchase Amount
            </p>
            <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
              {loading ? "—" : formatINR(totalAmount)}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Entries
            </p>
            <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
              {loading ? "—" : totalEntries}
            </p>
          </div>
        </div>
      )}
    </header>
  );
}

