"use client";

import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  downloadSupplierTemplate,
  parseSuppliersSheet,
} from "@/lib/sheetImport";
import type { Supplier, SupplierInput } from "@/types/purchase";

interface SuppliersManagerProps {
  suppliers: Supplier[];
  loading: boolean;
  setupRequired: boolean;
  onAdd: (input: SupplierInput) => Promise<void>;
  onUpdate: (id: string, input: SupplierInput) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onBulkImport: (rows: SupplierInput[]) => Promise<void>;
}

export function SuppliersManager({
  suppliers,
  loading,
  setupRequired,
  onAdd,
  onUpdate,
  onDelete,
  onBulkImport,
}: SuppliersManagerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.phone ?? "").toLowerCase().includes(q) ||
        (s.notes ?? "").toLowerCase().includes(q)
    );
  }, [suppliers, search]);

  function startEdit(s: Supplier) {
    setEditingId(s.id);
    setName(s.name);
    setPhone(s.phone ?? "");
    setNotes(s.notes ?? "");
    setError(null);
  }

  function resetForm() {
    setEditingId(null);
    setName("");
    setPhone("");
    setNotes("");
    setError(null);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Supplier Name is required.");
      return;
    }

    const payload: SupplierInput = {
      name: trimmedName,
      phone: phone.trim() || null,
      notes: notes.trim() || null,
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
        err instanceof Error ? err.message : "Failed to save supplier."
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
        err instanceof Error ? err.message : "Failed to delete supplier."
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
      const { rows, skippedCount } = await parseSuppliersSheet(file);
      await onBulkImport(rows);
      setImportSuccess(
        `Imported ${rows.length} supplier${rows.length === 1 ? "" : "s"}${
          skippedCount > 0 ? ` (${skippedCount} empty row(s) skipped)` : ""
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
          <p className="font-semibold">Suppliers table not created yet</p>
          <p className="mt-1 text-xs">
            Run the updated <code className="font-mono">supabase/schema.sql</code>{" "}
            in your Supabase SQL Editor to enable saving Suppliers and Products.
          </p>
        </div>
      )}

      {/* Add / Edit Supplier Form */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            {editingId ? "Edit Supplier" : "Add Supplier"}
          </h2>
          <span className="text-xs text-slate-500">
            {suppliers.length} saved
          </span>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="supplier-name"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Supplier Name *
              </label>
              <input
                id="supplier-name"
                type="text"
                placeholder="e.g. Shreeji Traders"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={setupRequired || submitting}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="supplier-phone"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Phone (optional)
              </label>
              <input
                id="supplier-phone"
                type="text"
                placeholder="e.g. 9876543210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                disabled={setupRequired || submitting}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="supplier-notes"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Notes / Market (optional)
              </label>
              <input
                id="supplier-notes"
                type="text"
                placeholder="e.g. Surat Textile Market"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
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
                  ? "Update Supplier"
                  : "Save Supplier"}
            </button>
          </div>
        </form>
      </section>

      {/* Excel / CSV Bulk Upload */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Upload Suppliers Excel / CSV
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Columns: <code className="font-mono">Supplier Name</code>,{" "}
              <code className="font-mono">Phone</code> (optional),{" "}
              <code className="font-mono">Notes</code> (optional). Existing
              names are updated automatically.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={downloadSupplierTemplate}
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

      {/* Suppliers List */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <h3 className="text-sm font-semibold text-slate-900">
            Saved Suppliers
          </h3>
          <input
            type="search"
            placeholder="Search suppliers..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 sm:max-w-xs"
          />
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Loading suppliers...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            {suppliers.length === 0
              ? "No suppliers saved yet. Add your first supplier above."
              : "No suppliers match your search."}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((s) => (
              <div
                key={s.id}
                className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-semibold text-slate-900">{s.name}</p>
                  {(s.phone || s.notes) && (
                    <p className="mt-0.5 text-xs text-slate-500">
                      {[s.phone, s.notes].filter(Boolean).join(" • ")}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => startEdit(s)}
                    className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Edit
                  </button>
                  {confirmDeleteId === s.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleDelete(s.id)}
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
                      onClick={() => setConfirmDeleteId(s.id)}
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

