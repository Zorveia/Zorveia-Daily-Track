"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AddPurchaseForm } from "@/components/AddPurchaseForm";
import {
  DashboardHeader,
  type AppSection,
} from "@/components/DashboardHeader";
import { DateFilterBar } from "@/components/DateFilterBar";
import { DeleteConfirmModal } from "@/components/DeleteConfirmModal";
import { EditPurchaseModal } from "@/components/EditPurchaseModal";
import { GoogleDriveSettings } from "@/components/GoogleDriveSettings";
import { LabelCropTool } from "@/components/LabelCropTool";
import { ProductsManager } from "@/components/ProductsManager";
import { PurchaseTable } from "@/components/PurchaseTable";
import { SuppliersManager } from "@/components/SuppliersManager";
import { downloadPurchasesCsv } from "@/lib/csvExport";
import { getPresetDateRange } from "@/lib/dateUtils";
import { generateAndDownloadPurchasesPdf } from "@/lib/pdfExport";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";
import type {
  ActiveTab,
  DateFilterState,
  GoogleDriveStatus,
  Product,
  ProductInput,
  Purchase,
  PurchaseInput,
  Supplier,
  SupplierInput,
} from "@/types/purchase";

function isMissingTableError(message: string): boolean {
  return (
    message.includes("PGRST205") ||
    message.includes("Could not find the table") ||
    message.includes("does not exist")
  );
}

export default function HomePage() {
  const [activeSection, setActiveSection] = useState<AppSection>("daily-track");
  const [activeTab, setActiveTab] = useState<ActiveTab>("purchases");
  const [dateFilter, setDateFilter] = useState<DateFilterState>({
    preset: "today",
    fromDate: "",
    toDate: "",
  });

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setDateFilter((prev) =>
        prev.preset === "today" && !prev.fromDate
          ? getPresetDateRange("today")
          : prev
      );
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);
  const [editingPurchase, setEditingPurchase] = useState<Purchase | null>(null);
  const [deletingPurchase, setDeletingPurchase] = useState<Purchase | null>(
    null
  );

  // Suppliers & Products master lists
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [catalogLoading, setCatalogLoading] =
    useState<boolean>(isSupabaseConfigured);
  const [suppliersSetupRequired, setSuppliersSetupRequired] = useState(false);
  const [productsSetupRequired, setProductsSetupRequired] = useState(false);

  // Google Drive integration state
  const [driveStatus, setDriveStatus] = useState<GoogleDriveStatus | null>(
    null
  );
  const [driveStatusLoading, setDriveStatusLoading] = useState(true);
  const [driveUploadState, setDriveUploadState] = useState<{
    status: "idle" | "uploading" | "success" | "error";
    message: string;
    webViewLink?: string | null;
    needsReconnect?: boolean;
    pendingBlob?: Blob;
    pendingFilename?: string;
  }>({ status: "idle", message: "" });

  const fetchDriveStatus = useCallback(async () => {
    setDriveStatusLoading(true);
    try {
      const res = await fetch("/api/google-drive/status");
      if (res.ok) {
        const data = (await res.json()) as GoogleDriveStatus;
        setDriveStatus(data);
      }
    } catch {
      // Ignore transient status fetch failure
    } finally {
      setDriveStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/google-drive/status")
      .then((res) => (res.ok ? (res.json() as Promise<GoogleDriveStatus>) : null))
      .then((data) => {
        if (!cancelled && data) {
          setDriveStatus(data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) {
          setDriveStatusLoading(false);
        }
      });

    const id = requestAnimationFrame(() => {
      const params = new URLSearchParams(window.location.search);
      const driveParam = params.get("drive");
      const reasonParam = params.get("reason");
      if (driveParam === "connected") {
        setActiveTab("settings");
        setDriveUploadState({
          status: "success",
          message: "Google Drive connected successfully.",
        });
        window.history.replaceState({}, "", "/");
      } else if (driveParam === "error") {
        setActiveTab("settings");
        setDriveUploadState({
          status: "error",
          message: reasonParam
            ? `Google Drive connection failed: ${reasonParam}`
            : "Google Drive connection failed.",
        });
        window.history.replaceState({}, "", "/");
      }
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(id);
    };
  }, []);

  const queryPurchases = useCallback(async (filter: DateFilterState) => {
    const supabase = getSupabaseClient();
    let query = supabase
      .from("purchases")
      .select(
        "id, purchase_date, supplier_name, product_name, purchase_rate, quantity, amount, created_at"
      )
      .order("purchase_date", { ascending: false })
      .order("created_at", { ascending: false });

    if (filter.preset !== "all") {
      if (filter.fromDate) {
        query = query.gte("purchase_date", filter.fromDate);
      }
      if (filter.toDate) {
        query = query.lte("purchase_date", filter.toDate);
      }
    }

    const { data, error: fetchError } = await query;
    if (fetchError) throw new Error(fetchError.message);
    return (data ?? []) as Purchase[];
  }, []);

  const fetchCatalogs = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    const supabase = getSupabaseClient();

    const [supRes, prodRes] = await Promise.all([
      supabase
        .from("suppliers")
        .select("id, name, phone, notes, created_at")
        .order("name", { ascending: true }),
      supabase
        .from("products")
        .select("id, name, default_rate, default_supplier, skus, created_at")
        .order("name", { ascending: true }),
    ]);

    if (supRes.error) {
      if (isMissingTableError(supRes.error.message)) {
        setSuppliersSetupRequired(true);
      }
    } else {
      setSuppliersSetupRequired(false);
      setSuppliers((supRes.data ?? []) as Supplier[]);
    }

    if (prodRes.error) {
      if (prodRes.error.message.includes("skus")) {
        const fallback = await supabase
          .from("products")
          .select("id, name, default_rate, default_supplier, created_at")
          .order("name", { ascending: true });
        if (!fallback.error) {
          setProductsSetupRequired(false);
          setProducts((fallback.data ?? []) as Product[]);
        } else if (isMissingTableError(fallback.error.message)) {
          setProductsSetupRequired(true);
        }
      } else if (isMissingTableError(prodRes.error.message)) {
        setProductsSetupRequired(true);
      }
    } else {
      setProductsSetupRequired(false);
      setProducts((prodRes.data ?? []) as Product[]);
    }
    setCatalogLoading(false);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;

    const load = async () => {
      await fetchCatalogs();
      if (cancelled) return;
    };
    load();

    return () => {
      cancelled = true;
    };
  }, [fetchCatalogs]);

  const refreshPurchases = useCallback(
    async (filter: DateFilterState) => {
      if (!isSupabaseConfigured) return;
      setLoading(true);
      setError(null);
      try {
        const rows = await queryPurchases(filter);
        setPurchases(rows);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load purchases."
        );
      } finally {
        setLoading(false);
      }
    },
    [queryPurchases]
  );

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    if (
      dateFilter.preset !== "all" &&
      (!dateFilter.fromDate || !dateFilter.toDate)
    ) {
      return;
    }
    let cancelled = false;

    queryPurchases(dateFilter)
      .then((rows) => {
        if (!cancelled) {
          setPurchases(rows);
          setError(null);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load purchases."
          );
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [dateFilter, queryPurchases]);

  function handleFilterChange(nextFilter: DateFilterState) {
    if (isSupabaseConfigured) {
      setLoading(true);
    }
    setDateFilter(nextFilter);
  }

  const { totalAmount, totalEntries } = useMemo(() => {
    const sum = purchases.reduce((acc, p) => acc + Number(p.amount), 0);
    return { totalAmount: sum, totalEntries: purchases.length };
  }, [purchases]);

  async function handleAddPurchase(input: PurchaseInput) {
    const supabase = getSupabaseClient();

    // Merge into an existing entry if Date, Supplier, Product, and Rate match
    const { data: sameDayRows, error: lookupError } = await supabase
      .from("purchases")
      .select("id, supplier_name, product_name, quantity")
      .eq("purchase_date", input.purchase_date)
      .eq("purchase_rate", input.purchase_rate);

    if (lookupError) throw new Error(lookupError.message);

    const existing = (sameDayRows ?? []).find(
      (row) =>
        row.supplier_name.trim().toLowerCase() ===
          input.supplier_name.trim().toLowerCase() &&
        row.product_name.trim().toLowerCase() ===
          input.product_name.trim().toLowerCase()
    );

    if (existing) {
      const { error: updateError } = await supabase
        .from("purchases")
        .update({ quantity: existing.quantity + input.quantity })
        .eq("id", existing.id);

      if (updateError) throw new Error(updateError.message);
    } else {
      const { error: insertError } = await supabase
        .from("purchases")
        .insert(input);

      if (insertError) throw new Error(insertError.message);
    }

    await refreshPurchases(dateFilter);
  }

  async function handleUpdatePurchase(id: string, input: PurchaseInput) {
    const supabase = getSupabaseClient();
    const { error: updateError } = await supabase
      .from("purchases")
      .update(input)
      .eq("id", id);

    if (updateError) throw new Error(updateError.message);
    await refreshPurchases(dateFilter);
  }

  async function handleDeletePurchase(id: string) {
    const supabase = getSupabaseClient();
    const { error: deleteError } = await supabase
      .from("purchases")
      .delete()
      .eq("id", id);

    if (deleteError) throw new Error(deleteError.message);
    await refreshPurchases(dateFilter);
  }

  async function handleBulkDeletePurchases(ids: string[]) {
    if (ids.length === 0) return;
    const supabase = getSupabaseClient();
    const { error: deleteError } = await supabase
      .from("purchases")
      .delete()
      .in("id", ids);

    if (deleteError) throw new Error(deleteError.message);
    await refreshPurchases(dateFilter);
  }

  async function handleAddSupplier(input: SupplierInput) {
    const supabase = getSupabaseClient();
    const { error: err } = await supabase.from("suppliers").insert(input);
    if (err) {
      if (err.code === "23505") {
        throw new Error("A supplier with this name already exists.");
      }
      throw new Error(err.message);
    }
    await fetchCatalogs();
  }

  async function handleUpdateSupplier(id: string, input: SupplierInput) {
    const supabase = getSupabaseClient();
    const { error: err } = await supabase
      .from("suppliers")
      .update(input)
      .eq("id", id);
    if (err) {
      if (err.code === "23505") {
        throw new Error("A supplier with this name already exists.");
      }
      throw new Error(err.message);
    }
    await fetchCatalogs();
  }

  async function handleDeleteSupplier(id: string) {
    const supabase = getSupabaseClient();
    const { error: err } = await supabase.from("suppliers").delete().eq("id", id);
    if (err) throw new Error(err.message);
    await fetchCatalogs();
  }

  async function handleAddProduct(input: ProductInput) {
    const supabase = getSupabaseClient();
    let { error: err } = await supabase.from("products").insert(input);
    if (err && err.message.includes("skus")) {
      const rest = {
        name: input.name,
        default_rate: input.default_rate,
        default_supplier: input.default_supplier,
      };
      ({ error: err } = await supabase.from("products").insert(rest));
    }
    if (err) {
      if (err.code === "23505") {
        throw new Error("A product with this name already exists.");
      }
      throw new Error(err.message);
    }
    await fetchCatalogs();
  }

  async function handleUpdateProduct(id: string, input: ProductInput) {
    const supabase = getSupabaseClient();
    let { error: err } = await supabase
      .from("products")
      .update(input)
      .eq("id", id);
    if (err && err.message.includes("skus")) {
      const rest = {
        name: input.name,
        default_rate: input.default_rate,
        default_supplier: input.default_supplier,
      };
      ({ error: err } = await supabase
        .from("products")
        .update(rest)
        .eq("id", id));
    }
    if (err) {
      if (err.code === "23505") {
        throw new Error("A product with this name already exists.");
      }
      throw new Error(err.message);
    }
    await fetchCatalogs();
  }

  async function handleDeleteProduct(id: string) {
    const supabase = getSupabaseClient();
    const { error: err } = await supabase.from("products").delete().eq("id", id);
    if (err) throw new Error(err.message);
    await fetchCatalogs();
  }

  async function handleBulkImportSuppliers(rows: SupplierInput[]) {
    const supabase = getSupabaseClient();
    const { error: err } = await supabase
      .from("suppliers")
      .upsert(rows, { onConflict: "name" });
    if (err) throw new Error(err.message);
    await fetchCatalogs();
  }

  async function handleBulkImportProducts(rows: ProductInput[]) {
    const supabase = getSupabaseClient();
    const { error: err } = await supabase
      .from("products")
      .upsert(rows, { onConflict: "name" });
    if (err) throw new Error(err.message);
    await fetchCatalogs();
  }

  function handleDownloadCsv() {
    downloadPurchasesCsv(purchases, dateFilter);
  }

  async function uploadPdfToDrive(blob: Blob, filename: string) {
    setDriveUploadState({
      status: "uploading",
      message: `PDF downloaded. Uploading "${filename}" to Google Drive...`,
      pendingBlob: blob,
      pendingFilename: filename,
    });

    try {
      const formData = new FormData();
      formData.append("file", blob, filename);
      formData.append("filename", filename);

      const res = await fetch("/api/google-drive/upload", {
        method: "POST",
        body: formData,
      });

      const data = (await res.json()) as {
        ok?: boolean;
        name?: string;
        webViewLink?: string | null;
        code?: string;
        message?: string;
      };

      if (!res.ok || !data.ok) {
        const needsReconnect = data.code === "RECONNECT_REQUIRED";
        if (needsReconnect) {
          await fetchDriveStatus();
        }
        setDriveUploadState({
          status: "error",
          message:
            data.message ??
            "PDF downloaded locally, but Google Drive upload failed.",
          needsReconnect,
          pendingBlob: blob,
          pendingFilename: filename,
        });
        return;
      }

      setDriveUploadState({
        status: "success",
        message: `PDF downloaded & uploaded to Google Drive as "${data.name ?? filename}".`,
        webViewLink: data.webViewLink,
      });
    } catch {
      setDriveUploadState({
        status: "error",
        message:
          "PDF downloaded locally, but Google Drive upload failed due to a network error.",
        pendingBlob: blob,
        pendingFilename: filename,
      });
    }
  }

  async function handleDownloadPdf() {
    const result = generateAndDownloadPurchasesPdf(purchases, dateFilter);
    if (!result) return;

    if (driveStatus?.connected) {
      await uploadPdfToDrive(result.blob, result.driveFilename);
    }
  }

  const tabs: {
    key: ActiveTab;
    label: string;
    count?: number;
    badge?: string;
  }[] = [
    { key: "purchases", label: "Purchase Log", count: totalEntries },
    { key: "suppliers", label: "Suppliers", count: suppliers.length },
    { key: "products", label: "Products", count: products.length },
    {
      key: "settings",
      label: "Settings",
      badge: driveStatus?.connected
        ? "Drive On"
        : driveStatus?.needsReconnect
          ? "Reconnect"
          : undefined,
    },
  ];

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <DashboardHeader
        totalAmount={totalAmount}
        totalEntries={totalEntries}
        dateFilter={dateFilter}
        loading={loading}
        activeSection={activeSection}
        onSectionChange={setActiveSection}
      />

      {activeSection === "label-crop" ? (
        <LabelCropTool products={products} />
      ) : (
        <>
          {/* Navigation Tabs */}
          <nav
            aria-label="Dashboard sections"
            className="flex flex-wrap gap-2 border-b border-slate-200 pb-3"
          >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
                isActive
                  ? "bg-slate-900 text-white shadow-xs"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined ? (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${
                    isActive
                      ? "bg-slate-700 text-slate-100"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {tab.count}
                </span>
              ) : tab.badge ? (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${
                    tab.badge === "Reconnect"
                      ? "bg-red-100 text-red-700"
                      : isActive
                        ? "bg-emerald-600 text-white"
                        : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {tab.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {!isSupabaseConfigured && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">Supabase connection required</p>
          <p className="mt-1 text-xs">
            Copy <code className="font-mono">.env.example</code> to{" "}
            <code className="font-mono">.env.local</code>, add your{" "}
            <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
            <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>,
            and run <code className="font-mono">supabase/schema.sql</code> in
            your Supabase SQL Editor.
          </p>
        </div>
      )}

      {driveUploadState.status !== "idle" && (
        <div
          role="status"
          className={`flex flex-col gap-2 rounded-xl border p-3.5 text-xs sm:flex-row sm:items-center sm:justify-between ${
            driveUploadState.status === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : driveUploadState.status === "error"
                ? "border-red-200 bg-red-50 text-red-800"
                : "border-slate-200 bg-white text-slate-700"
          }`}
        >
          <span className="font-medium">{driveUploadState.message}</span>
          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            {driveUploadState.webViewLink && (
              <a
                href={driveUploadState.webViewLink}
                target="_blank"
                rel="noreferrer"
                className="rounded-md bg-emerald-700 px-3 py-1 font-semibold text-white hover:bg-emerald-800"
              >
                Open in Drive
              </a>
            )}
            {driveUploadState.status === "error" &&
              driveUploadState.pendingBlob &&
              driveUploadState.pendingFilename && (
                <button
                  type="button"
                  onClick={() =>
                    uploadPdfToDrive(
                      driveUploadState.pendingBlob!,
                      driveUploadState.pendingFilename!
                    )
                  }
                  className="rounded-md bg-red-700 px-3 py-1 font-semibold text-white hover:bg-red-800"
                >
                  Retry Upload
                </button>
              )}
            {driveUploadState.needsReconnect && (
              <a
                href="/api/google-drive/auth"
                className="rounded-md bg-slate-900 px-3 py-1 font-semibold text-white hover:bg-slate-800"
              >
                Reconnect Google
              </a>
            )}
            {driveUploadState.status !== "uploading" && (
              <button
                type="button"
                onClick={() =>
                  setDriveUploadState({ status: "idle", message: "" })
                }
                className="rounded-md border border-current/20 px-2 py-1 font-medium hover:bg-black/5"
              >
                Dismiss
              </button>
            )}
          </div>
        </div>
      )}

      {activeTab === "purchases" && (
        <>
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <AddPurchaseForm
            onAdd={handleAddPurchase}
            suppliers={suppliers}
            products={products}
            disabled={!isSupabaseConfigured}
          />

          <DateFilterBar
            dateFilter={dateFilter}
            onFilterChange={handleFilterChange}
            onDownloadCsv={handleDownloadCsv}
            onDownloadPdf={handleDownloadPdf}
            recordCount={purchases.length}
            loading={loading}
          />

          <PurchaseTable
            purchases={purchases}
            loading={loading}
            onEdit={setEditingPurchase}
            onDelete={setDeletingPurchase}
            onBulkDelete={handleBulkDeletePurchases}
          />
        </>
      )}

      {activeTab === "suppliers" && (
        <SuppliersManager
          suppliers={suppliers}
          loading={catalogLoading}
          setupRequired={suppliersSetupRequired}
          onAdd={handleAddSupplier}
          onUpdate={handleUpdateSupplier}
          onDelete={handleDeleteSupplier}
          onBulkImport={handleBulkImportSuppliers}
        />
      )}

      {activeTab === "products" && (
        <ProductsManager
          products={products}
          suppliers={suppliers}
          loading={catalogLoading}
          setupRequired={productsSetupRequired}
          onAdd={handleAddProduct}
          onUpdate={handleUpdateProduct}
          onDelete={handleDeleteProduct}
          onBulkImport={handleBulkImportProducts}
        />
      )}

      {activeTab === "settings" && (
        <GoogleDriveSettings
          status={driveStatus}
          loadingStatus={driveStatusLoading}
          onRefreshStatus={fetchDriveStatus}
        />
      )}
        </>
      )}

      {editingPurchase && (
        <EditPurchaseModal
          purchase={editingPurchase}
          suppliers={suppliers}
          products={products}
          onSave={handleUpdatePurchase}
          onClose={() => setEditingPurchase(null)}
        />
      )}

      {deletingPurchase && (
        <DeleteConfirmModal
          purchase={deletingPurchase}
          onConfirm={handleDeletePurchase}
          onClose={() => setDeletingPurchase(null)}
        />
      )}
    </main>
  );
}
