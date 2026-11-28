"use client";

import { useState } from "react";
import { formatINR } from "@/lib/currency";
import { formatDisplayDate } from "@/lib/dateUtils";
import type { Purchase } from "@/types/purchase";

interface DeleteConfirmModalProps {
  purchase: Purchase;
  onConfirm: (id: string) => Promise<void>;
  onClose: () => void;
}

export function DeleteConfirmModal({
  purchase,
  onConfirm,
  onClose,
}: DeleteConfirmModalProps) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    setError(null);
    setDeleting(true);
    try {
      await onConfirm(purchase.id);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete purchase."
      );
      setDeleting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6">
        <h2
          id="delete-modal-title"
          className="text-lg font-semibold text-slate-900"
        >
          Delete Purchase?
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Are you sure you want to delete this entry? This action cannot be
          undone.
        </p>

        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
          <p className="font-semibold text-slate-900">
            {purchase.product_name} — {purchase.supplier_name}
          </p>
          <p className="mt-1">
            {formatDisplayDate(purchase.purchase_date)} • {purchase.quantity}{" "}
            Pcs × {formatINR(Number(purchase.purchase_rate))} ={" "}
            <span className="font-semibold text-slate-900">
              {formatINR(Number(purchase.amount))}
            </span>
          </p>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
          >
            {error}
          </p>
        )}

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={deleting}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
          >
            {deleting ? "Deleting..." : "Delete"}
          </button>
        </div>
      </div>
    </div>
  );
}

