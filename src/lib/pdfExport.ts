import { jsPDF } from "jspdf";
import autoTable, { type RowInput } from "jspdf-autotable";
import { getExportFilename } from "@/lib/csvExport";
import { describeDateFilter, formatDisplayDate } from "@/lib/dateUtils";
import type { DateFilterState, Purchase } from "@/types/purchase";

const plainInrNumberFormatter = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

function formatPdfRs(amount: number): string {
  if (!Number.isFinite(amount)) return "Rs. 0";
  return `Rs. ${plainInrNumberFormatter.format(amount)}`;
}

export function downloadPurchasesPdf(
  purchases: Purchase[],
  filter: DateFilterState
): void {
  if (purchases.length === 0) return;

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const totalAmount = purchases.reduce((sum, p) => sum + Number(p.amount), 0);
  const filterLabel = describeDateFilter(filter);

  // Group purchases supplier-wise (A -> Z)
  const groupedMap = new Map<
    string,
    { displayName: string; items: Purchase[] }
  >();

  for (const p of purchases) {
    const key = p.supplier_name.trim().toLowerCase();
    const existing = groupedMap.get(key);
    if (existing) {
      existing.items.push(p);
    } else {
      groupedMap.set(key, {
        displayName: p.supplier_name.trim(),
        items: [p],
      });
    }
  }

  const supplierGroups = Array.from(groupedMap.values()).sort((a, b) =>
    a.displayName.localeCompare(b.displayName, undefined, {
      sensitivity: "base",
    })
  );

  const bodyRows: RowInput[] = [];
  for (const group of supplierGroups) {
    const sortedItems = [...group.items].sort((a, b) => {
      if (a.purchase_date !== b.purchase_date) {
        return b.purchase_date.localeCompare(a.purchase_date);
      }
      return a.product_name.localeCompare(b.product_name, undefined, {
        sensitivity: "base",
      });
    });

    for (const p of sortedItems) {
      bodyRows.push([
        formatDisplayDate(p.purchase_date),
        p.supplier_name,
        p.product_name,
        formatPdfRs(Number(p.purchase_rate)),
        `${p.quantity} Pcs`,
        formatPdfRs(Number(p.amount)),
      ]);
    }

    const groupQty = sortedItems.reduce((sum, p) => sum + Number(p.quantity), 0);
    const groupAmount = sortedItems.reduce(
      (sum, p) => sum + Number(p.amount),
      0
    );

    bodyRows.push([
      {
        content: `${group.displayName} Subtotal (${sortedItems.length})`,
        colSpan: 4,
        styles: {
          fontStyle: "bold",
          fillColor: [241, 245, 249],
          textColor: [30, 41, 59],
          halign: "right",
        },
      },
      {
        content: `${groupQty} Pcs`,
        styles: {
          fontStyle: "bold",
          fillColor: [241, 245, 249],
          textColor: [30, 41, 59],
          halign: "right",
        },
      },
      {
        content: formatPdfRs(groupAmount),
        styles: {
          fontStyle: "bold",
          fillColor: [241, 245, 249],
          textColor: [15, 23, 42],
          halign: "right",
        },
      },
    ]);
  }

  // Header
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text("Daily Purchase Log (Supplier-Wise)", 14, 18);

  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(`Date Range: ${filterLabel}`, 14, 25);
  doc.text(
    `Total Entries: ${purchases.length}   |   Suppliers: ${supplierGroups.length}   |   Total Amount: ${formatPdfRs(totalAmount)}`,
    14,
    31
  );

  // Table
  autoTable(doc, {
    startY: 37,
    head: [["Date", "Supplier", "Product", "Rate", "Qty", "Amount"]],
    body: bodyRows,
    foot: [["", "", "", "", "Grand Total", formatPdfRs(totalAmount)]],
    styles: {
      fontSize: 9,
      cellPadding: 3,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: "bold",
    },
    footStyles: {
      fillColor: [226, 232, 240],
      textColor: [15, 23, 42],
      fontStyle: "bold",
    },
    columnStyles: {
      3: { halign: "right" },
      4: { halign: "right" },
      5: { halign: "right" },
    },
  });

  doc.save(getExportFilename(filter, purchases, "pdf"));
}
