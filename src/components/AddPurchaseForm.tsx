"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  SearchableSelect,
  type SelectOption,
} from "@/components/SearchableSelect";
import { formatINR } from "@/lib/currency";
import { getTodayString } from "@/lib/dateUtils";
import type { Product, PurchaseInput, Supplier } from "@/types/purchase";

interface AddPurchaseFormProps {
  onAdd: (input: PurchaseInput) => Promise<void>;
  suppliers: Supplier[];
  products: Product[];
  disabled?: boolean;
}

const MAX_RATE = 10_000_000;
const MAX_QUANTITY = 2_000_000_000;

export function AddPurchaseForm({
  onAdd,
  suppliers,
  products,
  disabled,
}: AddPurchaseFormProps) {
  const [purchaseDate, setPurchaseDate] = useState<string>("");

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setPurchaseDate((prev) => prev || getTodayString());
    });
    return () => cancelAnimationFrame(id);
  }, []);
  const [supplierName, setSupplierName] = useState("");
  const [productName, setProductName] = useState("");
  const [rateInput, setRateInput] = useState("");
  const [quantityInput, setQuantityInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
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

    setSubmitting(true);
    try {
      await onAdd({
        purchase_date: purchaseDate,
        supplier_name: trimmedSupplier,
        product_name: trimmedProduct,
        purchase_rate: parsedRate,
        quantity: parsedQty,
      });
      setSupplierName("");
      setProductName("");
      setRateInput("");
      setQuantityInput("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save purchase."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-base font-semibold text-slate-900">
          Add New Purchase
        </h2>
        <span className="text-xs text-slate-500">All fields required</span>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label
              htmlFor="add-date"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Date
            </label>
            <input
              id="add-date"
              type="date"
              value={purchaseDate}
              onChange={(e) => setPurchaseDate(e.target.value)}
              disabled={disabled || submitting}
              required
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 disabled:bg-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="add-supplier"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Supplier Name
            </label>
            <SearchableSelect
              id="add-supplier"
              value={supplierName}
              onChange={setSupplierName}
              options={supplierOptions}
              placeholder="Select or type supplier"
              disabled={disabled || submitting}
              required
            />
          </div>

          <div>
            <label
              htmlFor="add-product"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Product Name
            </label>
            <SearchableSelect
              id="add-product"
              value={productName}
              onChange={(val) => {
                setProductName(val);
                const matched = products.find(
                  (p) => p.name.toLowerCase() === val.trim().toLowerCase()
                );
                if (matched) {
                  if (
                    matched.default_rate !== null &&
                    rateInput.trim() === ""
                  ) {
                    setRateInput(String(matched.default_rate));
                  }
                  if (
                    matched.default_supplier &&
                    supplierName.trim() === ""
                  ) {
                    setSupplierName(matched.default_supplier);
                  }
                }
              }}
              options={productOptions}
              placeholder="Select or type product"
              disabled={disabled || submitting}
              required
            />
          </div>

          <div>
            <label
              htmlFor="add-rate"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Purchase Rate
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-sm font-medium text-slate-500">
                ₹
              </span>
              <input
                id="add-rate"
                type="number"
                min="0"
                max={MAX_RATE}
                step="0.01"
                placeholder="0"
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
                disabled={disabled || submitting}
                required
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-7 pr-3 text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 disabled:bg-slate-100"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="add-qty"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Quantity
            </label>
            <div className="relative">
              <input
                id="add-qty"
                type="number"
                min="1"
                max={MAX_QUANTITY}
                step="1"
                placeholder="0"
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
                  if (Number.isFinite(num) && num >= 0 && num <= MAX_QUANTITY) {
                    setQuantityInput(val);
                  }
                }}
                disabled={disabled || submitting}
                required
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-11 text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 disabled:bg-slate-100"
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

        <div className="flex flex-col gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="min-w-0 break-all text-sm font-medium text-slate-700">
            Calculated Amount:{" "}
            <span className="text-base font-bold text-slate-900 tabular-nums">
              {formatINR(calculatedAmount)}
            </span>
          </p>

          <button
            type="submit"
            disabled={disabled || submitting}
            className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? "Saving..." : "Save Purchase"}
          </button>
        </div>
      </form>
    </section>
  );
}

