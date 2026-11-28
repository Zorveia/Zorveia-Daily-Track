"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  SearchableSelect,
  type SelectOption,
} from "@/components/SearchableSelect";
import { formatINR } from "@/lib/currency";
import type {
  Product,
  Purchase,
  PurchaseInput,
  Supplier,
} from "@/types/purchase";

interface EditPurchaseModalProps {
  purchase: Purchase;
  suppliers: Supplier[];
  products: Product[];
  onSave: (id: string, input: PurchaseInput) => Promise<void>;
  onClose: () => void;
}

const MAX_RATE = 10_000_000;
const MAX_QUANTITY = 2_000_000_000;

export function EditPurchaseModal({
  purchase,
  suppliers,
  products,
  onSave,
  onClose,
}: EditPurchaseModalProps) {
  const [purchaseDate, setPurchaseDate] = useState(purchase.purchase_date);
  const [supplierName, setSupplierName] = useState(purchase.supplier_name);
  const [productName, setProductName] = useState(purchase.product_name);
  const [rateInput, setRateInput] = useState(String(purchase.purchase_rate));
  const [quantityInput, setQuantityInput] = useState(String(purchase.quantity));
  const [saving, setSaving] = useState(false);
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

  const productOptions: SelectOption[] = useMemo(
    () =>
      products.map((p) => ({
        id: p.id,
        label: p.name,
        sublabel:
          p.default_rate !== null
            ? formatINR(Number(p.default_rate))
            : undefined,
      })),
    [products]
  );

  const parsedRate = Number(rateInput);
  const parsedQty = Number(quantityInput);
  const calculatedAmount =
    rateInput !== "" &&
    quantityInput !== "" &&
    Number.isFinite(parsedRate) &&
    Number.isFinite(parsedQty) &&
    parsedRate >= 0 &&
    parsedQty > 0
      ? parsedRate * parsedQty
      : 0;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const trimmedSupplier = supplierName.trim();
    const trimmedProduct = productName.trim();

    if (!purchaseDate) {
      setError("Please select a purchase date.");
      return;
    }
    if (!trimmedSupplier) {
      setError("Supplier Name is required.");
      return;
    }
    if (!trimmedProduct) {
      setError("Product Name is required.");
      return;
    }
    if (
      rateInput.trim() === "" ||
      !Number.isFinite(parsedRate) ||
      parsedRate < 0 ||
      parsedRate > MAX_RATE
    ) {
      setError(`Enter a valid Purchase Rate (0 to ${MAX_RATE.toLocaleString("en-IN")}).`);
      return;
    }
    if (
      quantityInput.trim() === "" ||
      !Number.isInteger(parsedQty) ||
      parsedQty <= 0 ||
      parsedQty > MAX_QUANTITY
    ) {
      setError(`Enter a valid whole-number Quantity (1 to ${MAX_QUANTITY.toLocaleString("en-IN")}).`);
      return;
    }

    setSaving(true);
    try {
      await onSave(purchase.id, {
        purchase_date: purchaseDate,
        supplier_name: trimmedSupplier,
        product_name: trimmedProduct,
        purchase_rate: parsedRate,
        quantity: parsedQty,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update purchase."
      );
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2
            id="edit-modal-title"
            className="text-lg font-semibold text-slate-900"
          >
            Edit Purchase
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="edit-date"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Date
              </label>
              <input
                id="edit-date"
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                disabled={saving}
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="edit-supplier"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Supplier Name
              </label>
              <SearchableSelect
                id="edit-supplier"
                value={supplierName}
                onChange={setSupplierName}
                options={supplierOptions}
                placeholder="Select or type supplier"
                disabled={saving}
                required
              />
            </div>

            <div>
              <label
                htmlFor="edit-product"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Product Name
              </label>
              <SearchableSelect
                id="edit-product"
                value={productName}
                onChange={setProductName}
                options={productOptions}
                placeholder="Select or type product"
                disabled={saving}
                required
              />
            </div>

            <div>
              <label
                htmlFor="edit-rate"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Purchase Rate
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-sm font-medium text-slate-500">
                  ₹
                </span>
                <input
                  id="edit-rate"
                  type="number"
                  min="0"
                  max={MAX_RATE}
                  step="0.01"
                  value={rateInput}
                  onKeyDown={(e) => {
                    if (["e", "E", "+", "-"].includes(e.key)) {
                      e.preventDefault();
                    }
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === "") {
                      setRateInput("");
                      return;
                    }
                    if (val.length > 10) return;
                    const num = Number(val);
                    if (Number.isFinite(num) && num >= 0 && num <= MAX_RATE) {
                      setRateInput(val);
                    }
                  }}
                  disabled={saving}
                  required
                  className="w-full rounded-lg border border-slate-300 py-2 pl-7 pr-3 text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="edit-qty"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Quantity
              </label>
              <div className="relative">
                <input
                  id="edit-qty"
                  type="number"
                  min="1"
                  max={MAX_QUANTITY}
                  step="1"
                  value={quantityInput}
                  onKeyDown={(e) => {
                    if (["e", "E", "+", "-", "."].includes(e.key)) {
                      e.preventDefault();
                    }
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === "") {
                      setQuantityInput("");
                      return;
                    }
                    if (val.length > 10 || /^0\d/.test(val)) return;
                    const num = Number(val);
                    if (
                      Number.isFinite(num) &&
                      num >= 0 &&
                      num <= MAX_QUANTITY
                    ) {
                      setQuantityInput(val);
                    }
                  }}
                  disabled={saving}
                  required
                  className="w-full rounded-lg border border-slate-300 py-2 pl-3 pr-11 text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
                />
                <span className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-xs font-medium text-slate-500">
                  Pcs
                </span>
              </div>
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

          <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="min-w-0 break-all text-sm font-medium text-slate-700">
              Calculated Amount:{" "}
              <span className="font-bold text-slate-900 tabular-nums">
                {formatINR(calculatedAmount)}
              </span>
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Update Purchase"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

