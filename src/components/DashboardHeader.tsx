"use client";

import { formatINR } from "@/lib/currency";
import { describeDateFilter } from "@/lib/dateUtils";
import type { DateFilterState } from "@/types/purchase";

interface DashboardHeaderProps {
  totalAmount: number;
  totalEntries: number;
  dateFilter: DateFilterState;
  loading: boolean;
}

export function DashboardHeader({
  totalAmount,
  totalEntries,
  dateFilter,
  loading,
}: DashboardHeaderProps) {
  const filterLabel = describeDateFilter(dateFilter);

  return (
    <header className="space-y-4">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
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
              Daily Purchase Log
            </h1>
            <p className="text-sm text-slate-500">
              Showing records for{" "}
              <span className="font-medium text-slate-700">{filterLabel}</span>
            </p>
          </div>
        </div>
      </div>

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
    </header>
  );
}

