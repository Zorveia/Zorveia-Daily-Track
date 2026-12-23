"use client";

import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  SearchableSelect,
  type SelectOption,
} from "@/components/SearchableSelect";
import { formatINR } from "@/lib/currency";
import {
  downloadProductTemplate,
  parseProductsSheet,
} from "@/lib/sheetImport";
import type { Product, ProductInput, Supplier } from "@/types/purchase";

interface ProductsManagerProps {
  products: Product[];
  suppliers: Supplier[];
  loading: boolean;
  setupRequired: boolean;
  onAdd: (input: ProductInput) => Promise<void>;
  onUpdate: (id: string, input: ProductInput) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onBulkImport: (rows: ProductInput[]) => Promise<void>;
}

export function ProductsManager({
  products,
  suppliers,
  loading,
  setupRequired,
  onAdd,
  onUpdate,
  onDelete,
  onBulkImport,
}: ProductsManagerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [rateInput, setRateInput] = useState("");
  const [defaultSupplier, setDefaultSupplier] = useState("");
  const [skusInput, setSkusInput] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const supplierOptions: SelectOption[] = useMemo(
    () =>
      suppliers.map((s) => ({
        id: s.id,
        label: s.name,
        sublabel: s.phone ?? undefined,
      })),
    [suppliers]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.default_supplier ?? "").toLowerCase().includes(q) ||
        (p.skus ?? []).some((sku) => sku.toLowerCase().includes(q))
    );
  }, [products, search]);

  function startEdit(p: Product) {
    setEditingId(p.id);
    setName(p.name);
    setRateInput(p.default_rate !== null ? String(p.default_rate) : "");
    setDefaultSupplier(p.default_supplier ?? "");
    setSkusInput((p.skus ?? []).join(", "));
    setError(null);
  }

  function resetForm() {
    setEditingId(null);
    setName("");
    setRateInput("");
    setDefaultSupplier("");
    setSkusInput("");
    setError(null);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Product Name is required.");
      return;
    }

    let defaultRate: number | null = null;
    if (rateInput.trim() !== "") {
      const parsed = Number(rateInput);
      if (!Number.isFinite(parsed) || parsed < 0) {
        setError("Default Rate must be 0 or greater.");
        return;
      }
      defaultRate = parsed;
    }

    const skus = Array.from(
      new Set(
        skusInput
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );

    const payload: ProductInput = {
      name: trimmedName,
      default_rate: defaultRate,
      default_supplier: defaultSupplier.trim() || null,
      skus,
    };

    setSubmitting(true);
    try {
      if (editingId) {
        await onUpdate(editingId, payload);
      } else {
        await onAdd(payload);
      }
      resetForm();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save product."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    try {
      await onDelete(id);
      if (editingId === id) resetForm();
      setConfirmDeleteId(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete product."
      );
    }
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError(null);
    setImportSuccess(null);
    setImporting(true);
    try {
      const { rows, skippedCount } = await parseProductsSheet(file);
      await onBulkImport(rows);
      setImportSuccess(
        `Imported ${rows.length} product${rows.length === 1 ? "" : "s"}${
          skippedCount > 0 ? ` (${skippedCount} invalid/empty row(s) skipped)` : ""
        }.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to import Excel sheet."
      );
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-6">
      {setupRequired && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">Products table not created yet</p>
          <p className="mt-1 text-xs">
            Run the updated <code className="font-mono">supabase/schema.sql</code>{" "}
            in your Supabase SQL Editor to enable saving Suppliers and Products.
          </p>
        </div>
      )}

      {/* Add / Edit Product Form */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            {editingId ? "Edit Product" : "Add Product"}
          </h2>
          <span className="text-xs text-slate-500">
            {products.length} saved
          </span>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="product-name"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Product Name *
              </label>
              <input
                id="product-name"
                type="text"
                placeholder="e.g. Cotton Kurti"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={setupRequired || submitting}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="product-rate"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Default Purchase Rate (optional)
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-sm font-medium text-slate-500">
                  ₹
                </span>
                <input
                  id="product-rate"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Auto-fills rate when selected"
                  value={rateInput}
                  onChange={(e) => setRateInput(e.target.value)}
                  disabled={setupRequired || submitting}
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-7 pr-3 text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 disabled:bg-slate-100"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="product-supplier"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Supplier (optional)
              </label>
              <SearchableSelect
                id="product-supplier"
                value={defaultSupplier}
                onChange={setDefaultSupplier}
                options={supplierOptions}
                placeholder="Select or type supplier"
                disabled={setupRequired || submitting}
              />
            </div>

            <div className="sm:col-span-3">
              <label
                htmlFor="product-skus"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                SKUs for Label Matching (optional, comma-separated)
              </label>
              <input
                id="product-skus"
                type="text"
                placeholder="e.g. KURTI-BLK-M, KURTI-BLK-L"
                value={skusInput}
                onChange={(e) => setSkusInput(e.target.value)}
                disabled={setupRequired || submitting}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 disabled:bg-slate-100"
              />
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
            >
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2">
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                disabled={submitting}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={setupRequired || submitting}
              className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting
                ? "Saving..."
                : editingId
                  ? "Update Product"
                  : "Save Product"}
            </button>
          </div>
        </form>
      </section>

      {/* Excel / CSV Bulk Upload */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Upload Products Excel / CSV
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Columns: <code className="font-mono">Product Name</code>,{" "}
              <code className="font-mono">Default Rate</code> (optional),{" "}
              <code className="font-mono">Default Supplier</code> (optional).
              Existing product names are updated automatically.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={downloadProductTemplate}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Sample .xlsx
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={setupRequired || importing}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {importing ? "Importing..." : "Upload Excel / CSV"}
            </button>
          </div>
        </div>

        {importSuccess && (
          <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
            {importSuccess}
          </p>
        )}
      </section>

      {/* Products List */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <h3 className="text-sm font-semibold text-slate-900">
            Saved Products
          </h3>
          <input
            type="search"
            placeholder="Search products..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 sm:max-w-xs"
          />
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Loading products...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            {products.length === 0
              ? "No products saved yet. Add your first product above."
              : "No products match your search."}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((p) => (
              <div
                key={p.id}
                className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-semibold text-slate-900">{p.name}</p>
                  <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                    {[
                      p.default_rate !== null
                        ? `Default Rate: ${formatINR(Number(p.default_rate))}`
                        : "No default rate",
                      p.default_supplier
                        ? `Supplier: ${p.default_supplier}`
                        : null,
                      p.skus && p.skus.length > 0
                        ? `SKUs: ${p.skus.join(", ")}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" • ")}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => startEdit(p)}
                    className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Edit
                  </button>
                  {confirmDeleteId === p.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleDelete(p.id)}
                        className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(p.id)}
                      className="rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

