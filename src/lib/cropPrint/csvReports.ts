import { getTodayString } from "@/lib/dateUtils";
import type { AnalyzedPage } from "@/lib/cropPrint/types";

function esc(val: string | number): string {
  const s = String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function triggerCsvDownload(filename: string, lines: string[]): void {
  const content = "\uFEFF" + lines.join("\r\n");
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportSkuPicklistCsv(pages: AnalyzedPage[]): void {
  const labelPages = pages.filter((p) => p.pageRole !== "invoice");
  const map = new Map<
    string,
    {
      sku: string;
      product: string;
      matched: boolean;
      orders: number;
      totalQty: number;
    }
  >();

  for (const p of labelPages) {
    const key = (p.sku || "UNSPECIFIED").toUpperCase();
    const existing = map.get(key);
    if (existing) {
      existing.orders += 1;
      existing.totalQty += p.quantity;
    } else {
      map.set(key, {
        sku: p.sku || "UNSPECIFIED",
        product: p.matchedProductName ?? "Unmatched",
        matched: p.isSkuMatched,
        orders: 1,
        totalQty: p.quantity,
      });
    }
  }

  const rows = Array.from(map.values()).sort((a, b) =>
    a.sku.localeCompare(b.sku)
  );
  const totalOrders = rows.reduce((s, r) => s + r.orders, 0);
  const grandTotalQty = rows.reduce((s, r) => s + r.totalQty, 0);

  const lines = [
    ["SKU", "Matched Product", "Status", "Orders", "Total Quantity"].join(","),
    ...rows.map((r) =>
      [
        esc(r.sku),
        esc(r.product),
        esc(r.matched ? "Matched" : "Unmatched"),
        r.orders,
        r.totalQty,
      ].join(",")
    ),
    ["TOTAL", "", "", totalOrders, grandTotalQty].join(","),
  ];

  triggerCsvDownload(`sku-picklist_${getTodayString()}.csv`, lines);
}

export function exportOrderListCsv(pages: AnalyzedPage[]): void {
  const labelPages = pages.filter((p) => p.pageRole !== "invoice");
  const lines = [
    [
      "Page",
      "Marketplace",
      "Order / AWB",
      "SKU",
      "Matched Product",
      "Quantity",
      "Courier",
      "Payment",
      "File",
    ].join(","),
    ...labelPages.map((p, idx) =>
      [
        idx + 1,
        esc(p.marketplace.toUpperCase()),
        esc(p.orderId || "-"),
        esc(p.sku || "-"),
        esc(p.matchedProductName ?? "Unmatched"),
        p.quantity,
        esc(p.courier || "-"),
        esc(p.paymentType),
        esc(p.fileName),
      ].join(",")
    ),
  ];

  triggerCsvDownload(`order-list_${getTodayString()}.csv`, lines);
}

export function exportCourierManifestCsv(pages: AnalyzedPage[]): void {
  const labelPages = pages.filter((p) => p.pageRole !== "invoice");
  const sorted = [...labelPages].sort((a, b) =>
    (a.courier || "ZZZ").localeCompare(b.courier || "ZZZ")
  );

  const lines = [
    [
      "S.No",
      "Courier",
      "Marketplace",
      "Order / AWB",
      "SKU",
      "Qty",
      "Payment",
      "Pickup Signature",
    ].join(","),
    ...sorted.map((p, idx) =>
      [
        idx + 1,
        esc(p.courier || "Unknown"),
        esc(p.marketplace.toUpperCase()),
        esc(p.orderId || "-"),
        esc(p.sku || "-"),
        p.quantity,
        esc(p.paymentType),
        "",
      ].join(",")
    ),
  ];

  triggerCsvDownload(`courier-manifest_${getTodayString()}.csv`, lines);
}
