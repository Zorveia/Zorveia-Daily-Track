"use client";

import { useEffect, useMemo, useState, type ChangeEvent, type DragEvent } from "react";
import { ManualCropPreview } from "@/components/cropPrint/ManualCropPreview";
import { RatingCardPanel } from "@/components/cropPrint/RatingCardPanel";
import {
  exportCourierManifestCsv,
  exportOrderListCsv,
  exportSkuPicklistCsv,
} from "@/lib/cropPrint/csvReports";
import {
  analyzeUploadedPdfs,
  sortAnalyzedPages,
} from "@/lib/cropPrint/pdfAnalyzer";
import { buildPrintReadyPdf } from "@/lib/cropPrint/pdfBuilder";
import {
  DEFAULT_RATING_CARD_SETTINGS,
  type AnalyzedPage,
  type LoadedPdfFile,
  type NormalizedBox,
  type PaperSize,
  type PrintMode,
  type RatingCardSettings,
  type SortOrder,
  type StampOptions,
} from "@/lib/cropPrint/types";
import type { Product } from "@/types/purchase";

interface LabelCropToolProps {
  products?: Product[];
}

const RATING_STORAGE_KEY = "zorveia_rating_card_settings_v1";

export function LabelCropTool({ products = [] }: LabelCropToolProps) {
  const [loadedFiles, setLoadedFiles] = useState<LoadedPdfFile[]>([]);
  const [pages, setPages] = useState<AnalyzedPage[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [building, setBuilding] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
    text: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Print & Layout Controls
  const [printMode, setPrintMode] = useState<PrintMode>("label_only");
  const [paperSize, setPaperSize] = useState<PaperSize>("4x6");
  const [sortOrder, setSortOrder] = useState<SortOrder>("original");
  const [autoRotate, setAutoRotate] = useState(true);
  const [showCutGuides, setShowCutGuides] = useState(true);
  const [stamp, setStamp] = useState<StampOptions>({
    enabled: false,
    showSku: true,
    showQty: true,
    showDate: true,
  });

  // Rating Card Settings (persisted locally)
  const [ratingCard, setRatingCard] = useState<RatingCardSettings>(
    DEFAULT_RATING_CARD_SETTINGS
  );

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      try {
        const saved = localStorage.getItem(RATING_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as Partial<RatingCardSettings>;
          setRatingCard({ ...DEFAULT_RATING_CARD_SETTINGS, ...parsed });
        }
      } catch {
        // Ignore storage errors
      }
    });
    return () => cancelAnimationFrame(id);
  }, []);

  function updateRatingCard(next: RatingCardSettings) {
    setRatingCard(next);
    try {
      localStorage.setItem(RATING_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }

  // Interactive page preview & output PDF preview
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);
  const [previewFilename, setPreviewFilename] = useState<string>("");

  useEffect(() => {
    return () => {
      if (previewPdfUrl) URL.revokeObjectURL(previewPdfUrl);
    };
  }, [previewPdfUrl]);

  const sortedPages = useMemo(
    () => sortAnalyzedPages(pages, sortOrder),
    [pages, sortOrder]
  );

  const safeActiveIndex = Math.min(
    activePageIndex,
    Math.max(0, sortedPages.length - 1)
  );
  const currentPage = sortedPages[safeActiveIndex] ?? null;

  const stats = useMemo(() => {
    const labelPages = sortedPages.filter((p) => p.pageRole !== "invoice");
    const totalQty = labelPages.reduce((s, p) => s + p.quantity, 0);
    const unmatchedSkus = Array.from(
      new Set(
        labelPages
          .filter((p) => p.sku && !p.isSkuMatched)
          .map((p) => p.sku)
      )
    );
    const marketplaces = new Set(
      labelPages.map((p) => p.marketplace).filter((m) => m !== "unknown")
    );
    return {
      totalPages: sortedPages.length,
      labelCount: labelPages.length,
      totalQty,
      unmatchedSkus,
      marketplaces: Array.from(marketplaces),
    };
  }, [sortedPages]);

  async function processFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const pdfs = Array.from(fileList).filter(
      (f) =>
        f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")
    );
    if (pdfs.length === 0) {
      setError("Please select valid PDF files.");
      return;
    }

    setError(null);
    setAnalyzing(true);
    setPreviewPdfUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });

    try {
      const result = await analyzeUploadedPdfs(
        pdfs,
        products,
        (done, total, text) => setProgress({ done, total, text })
      );
      setLoadedFiles(result.loadedFiles);
      setPages(result.pages);
      setActivePageIndex(0);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to analyze PDFs."
      );
    } finally {
      setAnalyzing(false);
      setProgress(null);
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    processFiles(e.target.files);
    e.target.value = "";
  }

  function handleDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragging(false);
    processFiles(e.dataTransfer.files);
  }

  function applyManualBoxSingle(pageId: string, box: NormalizedBox) {
    setPages((prev) =>
      prev.map((p) => (p.id === pageId ? { ...p, manualBox: box } : p))
    );
  }

  function applyManualBoxAll(box: NormalizedBox) {
    setPages((prev) => prev.map((p) => ({ ...p, manualBox: box })));
  }

  function resetManualBoxSingle(pageId: string) {
    setPages((prev) =>
      prev.map((p) => (p.id === pageId ? { ...p, manualBox: null } : p))
    );
  }

  async function generateOutput(action: "preview" | "download" | "print") {
    if (sortedPages.length === 0) return;
    setError(null);
    setBuilding(true);

    try {
      const result = await buildPrintReadyPdf({
        loadedFiles,
        pages: sortedPages,
        printMode,
        paperSize,
        autoRotate,
        showCutGuides,
        ratingCard,
        stamp,
        onProgress: (done, total, msg) =>
          setProgress({ done, total, text: msg }),
      });

      const blob = new Blob([new Uint8Array(result.bytes)], {
        type: "application/pdf",
      });
      const url = URL.createObjectURL(blob);

      if (action === "preview") {
        setPreviewPdfUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
        setPreviewFilename(result.filename);
      } else if (action === "download") {
        const a = document.createElement("a");
        a.href = url;
        a.download = result.filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      } else {
        const win = window.open(url, "_blank");
        if (win) {
          win.addEventListener("load", () => win.print());
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to build output PDF."
      );
    } finally {
      setBuilding(false);
      setProgress(null);
    }
  }

  const scannedWarnings = loadedFiles.filter((f) => f.isScannedWarning);

  return (
    <div className="space-y-6">
      {/* Upload Dropzone */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Crop &amp; Print — Multi-Marketplace Label Processor
            </h2>
            <p className="text-xs text-slate-500">
              100% local in your browser (Meesho, Flipkart, Amazon, Snapdeal).
              No customer data is uploaded.
            </p>
          </div>
          {pages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setLoadedFiles([]);
                setPages([]);
                setError(null);
                setPreviewPdfUrl((prev) => {
                  if (prev) URL.revokeObjectURL(prev);
                  return null;
                });
              }}
              className="self-start rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Clear PDFs
            </button>
          )}
        </div>

        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-7 text-center transition ${
            dragging
              ? "border-slate-900 bg-slate-50"
              : "border-slate-300 bg-slate-50/50 hover:border-slate-400 hover:bg-slate-50"
          }`}
        >
          <input
            type="file"
            accept=".pdf,application/pdf"
            multiple
            onChange={handleFileChange}
            disabled={analyzing || building}
            className="hidden"
          />
          <p className="text-sm font-semibold text-slate-800">
            {loadedFiles.length > 0
              ? `${loadedFiles.length} PDF(s) merged — ${stats.totalPages} pages (${stats.labelCount} labels, ${stats.totalQty} total qty)`
              : "Click to upload or drag & drop shipping label PDF(s)"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Supports batch merging for 500+ pages • Preserves sharp vector
            barcodes
          </p>
        </label>

        {progress && (
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-medium text-slate-700">
              <span>{progress.text}</span>
              <span>
                {progress.done} / {progress.total}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full bg-slate-900 transition-all"
                style={{
                  width: `${
                    progress.total > 0
                      ? Math.round((progress.done / progress.total) * 100)
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
          >
            {error}
          </p>
        )}

        {scannedWarnings.length > 0 && (
          <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
            Scanned/image-only PDF detected ({scannedWarnings.map((w) => w.name).join(", ")}):
            no selectable text was found, so auto SKU/marketplace detection is
            limited. Use Manual Crop below if needed.
          </p>
        )}

        {stats.unmatchedSkus.length > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <span className="font-semibold">
              Unmatched SKUs ({stats.unmatchedSkus.length}):
            </span>{" "}
            {stats.unmatchedSkus.slice(0, 12).join(", ")}
            {stats.unmatchedSkus.length > 12 ? "..." : ""} — add them in the{" "}
            <strong>Products</strong> tab to match automatically.
          </div>
        )}
      </section>

      {/* Rating / Thank You Card Settings (always accessible) */}
      <RatingCardPanel settings={ratingCard} onChange={updateRatingCard} />

      {/* Print, Paper, Sort & Output Controls */}
      {sortedPages.length > 0 && (
        <>
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label
                  htmlFor="cp-mode"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Print Mode
                </label>
                <select
                  id="cp-mode"
                  value={printMode}
                  onChange={(e) => setPrintMode(e.target.value as PrintMode)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  <option value="label_only">Label Only</option>
                  <option value="label_invoice">Label + Invoice</option>
                  <option value="invoice_only">Invoice Only</option>
                  <option value="original_trimmed">Original Trimmed</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="cp-paper"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Paper Size
                </label>
                <select
                  id="cp-paper"
                  value={paperSize}
                  onChange={(e) => setPaperSize(e.target.value as PaperSize)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  <option value="4x6">4 × 6 in (Thermal)</option>
                  <option value="4x4">4 × 4 in (Thermal)</option>
                  <option value="3x5">3 × 5 in (Thermal)</option>
                  <option value="a4_1">A4 — 1 per page</option>
                  <option value="a4_2">A4 — 2 per page</option>
                  <option value="a4_4">A4 — 4 per page</option>
                  <option value="a4_6">A4 — 6 per page</option>
                  <option value="a4_8">A4 — 8 per page</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="cp-sort"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Sort Labels By
                </label>
                <select
                  id="cp-sort"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value as SortOrder)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  <option value="original">Original Order</option>
                  <option value="sku">SKU (A → Z)</option>
                  <option value="courier">Courier (A → Z)</option>
                  <option value="cod_prepaid">COD / Prepaid</option>
                  <option value="multi_qty">Multi-Quantity First</option>
                </select>
              </div>

              <div className="flex flex-col justify-end gap-2 text-xs text-slate-700">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={autoRotate}
                    onChange={(e) => setAutoRotate(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-slate-900"
                  />
                  Auto-rotate to fit
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={showCutGuides}
                    onChange={(e) => setShowCutGuides(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-slate-900"
                  />
                  Cut guides (A4)
                </label>
              </div>
            </div>

            {/* Optional Safe Stamp */}
            <div className="flex flex-wrap items-center gap-4 border-t border-slate-100 pt-3 text-xs text-slate-700">
              <label className="inline-flex items-center gap-2 font-semibold text-slate-900">
                <input
                  type="checkbox"
                  checked={stamp.enabled}
                  onChange={(e) =>
                    setStamp((s) => ({ ...s, enabled: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-slate-900"
                />
                Print info strip below label:
              </label>
              {stamp.enabled && (
                <>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={stamp.showSku}
                      onChange={(e) =>
                        setStamp((s) => ({ ...s, showSku: e.target.checked }))
                      }
                      className="h-3.5 w-3.5 rounded border-slate-300"
                    />
                    SKU
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={stamp.showQty}
                      onChange={(e) =>
                        setStamp((s) => ({ ...s, showQty: e.target.checked }))
                      }
                      className="h-3.5 w-3.5 rounded border-slate-300"
                    />
                    Qty
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={stamp.showDate}
                      onChange={(e) =>
                        setStamp((s) => ({ ...s, showDate: e.target.checked }))
                      }
                      className="h-3.5 w-3.5 rounded border-slate-300"
                    />
                    Date
                  </label>
                </>
              )}
            </div>

            {/* Action Buttons: Preview, Download, Print & CSV Reports */}
            <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => exportSkuPicklistCsv(sortedPages)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  CSV: SKU Picklist
                </button>
                <button
                  type="button"
                  onClick={() => exportOrderListCsv(sortedPages)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  CSV: Order List
                </button>
                <button
                  type="button"
                  onClick={() => exportCourierManifestCsv(sortedPages)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  CSV: Courier Manifest
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => generateOutput("preview")}
                  disabled={building}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                >
                  Preview PDF
                </button>
                <button
                  type="button"
                  onClick={() => generateOutput("print")}
                  disabled={building}
                  className="rounded-lg border border-slate-800 bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
                >
                  Print
                </button>
                <button
                  type="button"
                  onClick={() => generateOutput("download")}
                  disabled={building}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {building ? "Building..." : "Download PDF"}
                </button>
              </div>
            </div>
          </section>

          {/* Final Output Preview */}
          {previewPdfUrl && (
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  Output Preview ({previewFilename})
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(previewPdfUrl);
                    setPreviewPdfUrl(null);
                  }}
                  className="text-xs font-medium text-slate-600 underline hover:text-slate-900"
                >
                  Close Preview
                </button>
              </div>
              <iframe
                src={previewPdfUrl}
                title="Output PDF Preview"
                className="h-[540px] w-full rounded-lg border border-slate-200"
              />
            </section>
          )}

          {/* Interactive Page Inspector & Manual Crop */}
          {currentPage && (
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-full bg-slate-900 px-2.5 py-0.5 font-semibold uppercase text-white">
                    {currentPage.marketplace}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700">
                    Courier: {currentPage.courier}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700">
                    Qty: {currentPage.quantity}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-medium ${
                      currentPage.isSkuMatched
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    SKU: {currentPage.sku || "N/A"}
                    {currentPage.matchedProductName
                      ? ` (${currentPage.matchedProductName})`
                      : " (Unmatched)"}
                  </span>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      setActivePageIndex((i) => Math.max(0, i - 1))
                    }
                    disabled={safeActiveIndex === 0}
                    className="rounded-md border border-slate-300 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    Prev
                  </button>
                  <span className="font-medium text-slate-700 tabular-nums">
                    Page {safeActiveIndex + 1} / {sortedPages.length}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setActivePageIndex((i) =>
                        Math.min(sortedPages.length - 1, i + 1)
                      )
                    }
                    disabled={safeActiveIndex >= sortedPages.length - 1}
                    className="rounded-md border border-slate-300 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>

              <ManualCropPreview
                key={`${currentPage.id}-${printMode}`}
                page={currentPage}
                loadedFiles={loadedFiles}
                activeBox={
                  currentPage.manualBox ??
                  (printMode === "invoice_only" && currentPage.invoiceBox
                    ? currentPage.invoiceBox
                    : printMode === "original_trimmed"
                      ? currentPage.trimmedBox
                      : currentPage.labelBox)
                }
                onApplySingle={(box) =>
                  applyManualBoxSingle(currentPage.id, box)
                }
                onApplyAll={applyManualBoxAll}
                onResetAuto={() => resetManualBoxSingle(currentPage.id)}
              />
            </section>
          )}
        </>
      )}
    </div>
  );
}
