import type { DateFilterState, DatePreset } from "@/types/purchase";

export function toLocalDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getTodayString(): string {
  return toLocalDateString(new Date());
}

export function getYesterdayString(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return toLocalDateString(d);
}

export function getPresetDateRange(
  preset: Exclude<DatePreset, "custom">
): DateFilterState {
  const today = new Date();
  const todayStr = toLocalDateString(today);

  switch (preset) {
    case "today":
      return { preset: "today", fromDate: todayStr, toDate: todayStr };

    case "yesterday": {
      const yStr = getYesterdayString();
      return { preset: "yesterday", fromDate: yStr, toDate: yStr };
    }

    case "this_week": {
      // Monday-start business week
      const dayOfWeek = today.getDay(); // 0 = Sun, 1 = Mon, ...
      const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
      const monday = new Date(today);
      monday.setDate(today.getDate() - diffToMonday);
      return {
        preset: "this_week",
        fromDate: toLocalDateString(monday),
        toDate: todayStr,
      };
    }

    case "this_month": {
      const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
      return {
        preset: "this_month",
        fromDate: toLocalDateString(firstOfMonth),
        toDate: todayStr,
      };
    }

    case "all":
      return { preset: "all", fromDate: "", toDate: "" };
  }
}

export function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return "";
  const [year, month, day] = dateStr.split("-").map(Number);
  if (!year || !month || !day) return dateStr;
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return "";
  const [year, month, day] = dateStr.split("-").map(Number);
  if (!year || !month || !day) return dateStr;
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "2-digit",
  });
}

export function describeDateFilter(filter: DateFilterState): string {
  if (filter.preset === "all") return "All Dates";
  if (filter.fromDate && filter.toDate) {
    if (filter.fromDate === filter.toDate) {
      return formatDisplayDate(filter.fromDate);
    }
    return `${formatDisplayDate(filter.fromDate)} – ${formatDisplayDate(filter.toDate)}`;
  }
  return "Selected Dates";
}

