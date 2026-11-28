import type { DateFilterState, Purchase } from "@/types/purchase";

function escapeCsvField(value: string | number): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildPurchaseCsv(purchases: Purchase[]): string {
  const header = [
    "Date",
    "Supplier",
    "Product",
    "Purchase Rate",
    "Quantity",
    "Amount",
  ].join(",");

  const rows = purchases.map((p) =>
    [
      escapeCsvField(p.purchase_date),
      escapeCsvField(p.supplier_name),
      escapeCsvField(p.product_name),
      Number(p.purchase_rate),
      Number(p.quantity),
      Number(p.amount),
    ].join(",")
  );

  // Prepend UTF-8 BOM for clean Excel compatibility
  return "\uFEFF" + [header, ...rows].join("\r\n");
}

export function getExportFilename(
  filter: DateFilterState,
  purchases: Purchase[],
  extension: "csv" | "pdf"
): string {
  if (filter.preset !== "all" && filter.fromDate && filter.toDate) {
    if (filter.fromDate === filter.toDate) {
      return `purchase-log_${filter.fromDate}.${extension}`;
    }
    return `purchase-log_${filter.fromDate}_to_${filter.toDate}.${extension}`;
  }

  // For "All Dates", derive range from the exported records
  if (purchases.length > 0) {
    const dates = purchases.map((p) => p.purchase_date).sort();
    const minDate = dates[0];
    const maxDate = dates[dates.length - 1];
    if (minDate === maxDate) {
      return `purchase-log_${minDate}.${extension}`;
    }
    return `purchase-log_${minDate}_to_${maxDate}.${extension}`;
  }

  return `purchase-log_all-dates.${extension}`;
}

export function getCsvFilename(
  filter: DateFilterState,
  purchases: Purchase[]
): string {
  return getExportFilename(filter, purchases, "csv");
}

export function downloadPurchasesCsv(
  purchases: Purchase[],
  filter: DateFilterState
): void {
  if (purchases.length === 0) return;

  const csvContent = buildPurchaseCsv(purchases);
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = getCsvFilename(filter, purchases);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

