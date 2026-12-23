import * as XLSX from "xlsx";
import type { ProductInput, SupplierInput } from "@/types/purchase";

function normalizeHeader(key: string): string {
  return key.trim().toLowerCase().replace(/[\s_-]+/g, "");
}

function getField(
  row: Record<string, unknown>,
  candidates: string[]
): string {
  for (const [rawKey, rawVal] of Object.entries(row)) {
    const normalized = normalizeHeader(rawKey);
    if (candidates.includes(normalized)) {
      return String(rawVal ?? "").trim();
    }
  }
  return "";
}

async function readFirstSheetRows(
  file: File
): Promise<Record<string, unknown>[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error("The uploaded file has no sheets.");
  }
  const sheet = workbook.Sheets[firstSheetName];
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
  });
}

export async function parseSuppliersSheet(file: File): Promise<{
  rows: SupplierInput[];
  skippedCount: number;
}> {
  const rawRows = await readFirstSheetRows(file);
  if (rawRows.length === 0) {
    throw new Error("The sheet is empty.");
  }

  const deduped = new Map<string, SupplierInput>();
  let skippedCount = 0;

  for (const row of rawRows) {
    const name = getField(row, ["suppliername", "supplier", "name"]);
    if (!name) {
      skippedCount++;
      continue;
    }
    const phone = getField(row, ["phone", "mobile", "contact", "phonenumber"]);
    const notes = getField(row, ["notes", "note", "market", "address"]);

    deduped.set(name.toLowerCase(), {
      name,
      phone: phone || null,
      notes: notes || null,
    });
  }

  if (deduped.size === 0) {
    throw new Error(
      'No valid suppliers found. Make sure the sheet has a "Supplier Name" or "Name" column.'
    );
  }

  return { rows: Array.from(deduped.values()), skippedCount };
}

export async function parseProductsSheet(file: File): Promise<{
  rows: ProductInput[];
  skippedCount: number;
}> {
  const rawRows = await readFirstSheetRows(file);
  if (rawRows.length === 0) {
    throw new Error("The sheet is empty.");
  }

  const deduped = new Map<string, ProductInput>();
  let skippedCount = 0;

  for (const row of rawRows) {
    const name = getField(row, ["productname", "product", "name", "item"]);
    if (!name) {
      skippedCount++;
      continue;
    }

    const rateRaw = getField(row, [
      "defaultrate",
      "purchaserate",
      "rate",
      "price",
    ]);
    const supplier = getField(row, [
      "defaultsupplier",
      "suppliername",
      "supplier",
    ]);
    const skusRaw = getField(row, ["skus", "sku", "skucodes"]);
    const skus = skusRaw
      ? skusRaw
          .split(/[,;|]/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    let defaultRate: number | null = null;
    if (rateRaw !== "") {
      const cleaned = rateRaw.replace(/[₹,\s]/g, "");
      const parsed = Number(cleaned);
      if (!Number.isFinite(parsed) || parsed < 0) {
        skippedCount++;
        continue;
      }
      defaultRate = parsed;
    }

    deduped.set(name.toLowerCase(), {
      name,
      default_rate: defaultRate,
      default_supplier: supplier || null,
      ...(skus.length > 0 ? { skus } : {}),
    });
  }

  if (deduped.size === 0) {
    throw new Error(
      'No valid products found. Make sure the sheet has a "Product Name" or "Name" column.'
    );
  }

  return { rows: Array.from(deduped.values()), skippedCount };
}

export function downloadSupplierTemplate(): void {
  const sheet = XLSX.utils.json_to_sheet([
    {
      "Supplier Name": "Shreeji Traders",
      Phone: "9876543210",
      Notes: "Surat Textile Market",
    },
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheet, "Suppliers");
  XLSX.writeFile(wb, "suppliers-template.xlsx");
}

export function downloadProductTemplate(): void {
  const sheet = XLSX.utils.json_to_sheet([
    {
      "Product Name": "Cotton Kurti",
      "Default Rate": 250,
      "Default Supplier": "Shreeji Traders",
    },
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheet, "Products");
  XLSX.writeFile(wb, "products-template.xlsx");
}

