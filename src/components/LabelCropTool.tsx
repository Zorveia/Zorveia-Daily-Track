"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import { ManualCropPreview } from "@/components/cropPrint/ManualCropPreview";
import { RatingCardPanel } from "@/components/cropPrint/RatingCardPanel";
import {
  exportCourierManifestCsv,
  exportOrderListCsv,
  exportPicklistPdf,
} from "@/lib/cropPrint/csvReports";
import {
  analyzeUploadedPdfs,
  renderOutputThumbnails,
  sortAnalyzedPages,
} from "@/lib/cropPrint/pdfAnalyzer";
import { buildPrintReadyPdf } from "@/lib/cropPrint/pdfBuilder";
import {
  DEFAULT_RATING_CARD_BY_PLATFORM,
  type AnalyzedPage,
  type LayoutOptions,
  type LoadedPdfFile,
  type Marketplace,
  type PaperSize,
  type PlatformTab,
  type PrintMode,
  type RatingCardSettingsByPlatform,
  type SortOrder,
  type StampOptions,
} from "@/lib/cropPrint/types";
import type { Product } from "@/types/purchase";

interface LabelCropToolProps {
  products?: Product[];
}

const RATING_STORAGE_KEY = "zorveia_rating_cards_by_platform_v1";

const PLATFORM_TABS: {
  key: PlatformTab;
  label: string;
  dotColor?: string;
}[] = [
  { key: "auto", label: "Auto-detect" },
  { key: "meesho", label: "Meesho", dotColor: "bg-pink-500" },
  { key: "flipkart", label: "Flipkart", dotColor: "bg-blue-500" },
  { key: "amazon", label: "Amazon", dotColor: "bg-amber-500" },
  { key: "snapdeal", label: "Snapdeal", dotColor: "bg-rose-500" },
];

const PAPER_OPTIONS: {
  key: PaperSize;
  title: string;
  subtitle: string;
}[] = [
  { key: "4x6", title: "4 × 6 in", subtitle: "Thermal 100×150 mm" },
  { key: "4x4", title: "4 × 4 in", subtitle: "Thermal 100×100 mm" },
  { key: "3x5", title: "3 × 5 in", subtitle: "Thermal 75×125 mm" },
  { key: "a4_1", title: "A4 · 1 up", subtitle: "Laser / inkjet" },
  { key: "a4_2", title: "A4 · 2 up", subtitle: "Half-sheet stickers" },
  { key: "a4_4", title: "A4 · 4 up", subtitle: "Saves 75% paper" },
  { key: "a4_6", title: "A4 · 6 up", subtitle: "6-division sticker sheet" },
  { key: "a4_smart", title: "A4 · Smart fit", subtitle: "6 up · 4 + 2 rotated" },
  { key: "a4_8", title: "A4 · 8 up", subtitle: "Most labels per sheet" },
  { key: "original", title: "Original", subtitle: "Exact crop, no scaling" },
];

const PROCESSING_STEPS = [
  "Reading pages",
  "Finding labels & invoices",
  "Reading SKU, courier & payment mode",
  "Building your print-ready PDF",
];

function formatBytes(len: number): string {
  if (len < 1024) return `${len} B`;
  if (len < 1024 * 1024) return `${Math.round(len / 1024)} KB`;
  return `${(len / (1024 * 1024)).toFixed(1)} MB`;
}

function ToggleRow({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition ${
          checked ? "bg-emerald-600" : "bg-slate-300"
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition ${
            checked ? "translate-x-4.5" : "translate-x-1"
          }`}
        />
      </button>
      <span className="text-xs font-medium text-slate-700">{label}</span>
    </label>
  );
}

export function LabelCropTool({ products = [] }: LabelCropToolProps) {
  const [platformTab, setPlatformTab] = useState<PlatformTab>("auto");
  const [loadedFiles, setLoadedFiles] = useState<LoadedPdfFile[]>([]);
  const [pages, setPages] = useState<AnalyzedPage[]>([]);
  const [screen, setScreen] = useState<"upload" | "processing" | "result">(
    "upload"
  );
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stepIndex, setStepIndex] = useState<0 | 1 | 2 | 3>(0);
  const [progress, setProgress] = useState({ done: 0, total: 1, text: "" });

  // Settings
  const [printMode, setPrintMode] = useState<PrintMode>("label_only");
  const [paperSize, setPaperSize] = useState<PaperSize>("4x6");
  const [sortOrder, setSortOrder] = useState<SortOrder>("original");
  const [stamp, setStamp] = useState<StampOptions>({
    showSkuSizeQty: false,
    highlightMultiQty: true,
    showDate: false,
    customText: "",
  });
  const [layout, setLayout] = useState<LayoutOptions>({
    autoRotate: true,
    smartFit: false,
    removeMargins: false,
    enlargeQr: true,
    cutGuides: true,
  });

  // Per-platform Rating Card settings
  const [ratingPlatform, setRatingPlatform] =
    useState<Exclude<Marketplace, "unknown">>("meesho");
  const [ratingCards, setRatingCards] =
    useState<RatingCardSettingsByPlatform>(DEFAULT_RATING_CARD_BY_PLATFORM);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      try {
        const saved = localStorage.getItem(RATING_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(
            saved
          ) as Partial<RatingCardSettingsByPlatform>;
          setRatingCards({
            meesho: {
              ...DEFAULT_RATING_CARD_BY_PLATFORM.meesho,
              ...parsed.meesho,
            },
            flipkart: {
              ...DEFAULT_RATING_CARD_BY_PLATFORM.flipkart,
              ...parsed.flipkart,
            },
            amazon: {
              ...DEFAULT_RATING_CARD_BY_PLATFORM.amazon,
              enabled: parsed.amazon?.enabled ?? false,
              ...parsed.amazon,
            },
            snapdeal: {
              ...DEFAULT_RATING_CARD_BY_PLATFORM.snapdeal,
              ...parsed.snapdeal,
            },
          });
        }
      } catch {
        // Ignore storage errors
      }
    });
    return () => cancelAnimationFrame(id);
  }, []);

  function updateRatingCards(next: RatingCardSettingsByPlatform) {
    setRatingCards(next);
    try {
      localStorage.setItem(RATING_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }

  // Output PDF & live thumbnails
  const [outputPdfBytes, setOutputPdfBytes] = useState<Uint8Array | null>(null);
  const [outputPageCount, setOutputPageCount] = useState(0);
  const [outputFilename, setOutputFilename] = useState("labels.pdf");
  const [thumbnails, setThumbnails] = useState<
    { pageNumber: number; dataUrl: string }[]
  >([]);
  const [buildingOutput, setBuildingOutput] = useState(false);

  // Manual Crop Modal
  const [showManualCrop, setShowManualCrop] = useState(false);
  const [manualPageIdx, setManualPageIdx] = useState(0);
  const [shareMsg, setShareMsg] = useState<string | null>(null);

  const sortedPages = useMemo(
    () => sortAnalyzedPages(pages, sortOrder),
    [pages, sortOrder]
  );

  const stats = useMemo(() => {
    const labelPages = sortedPages.filter((p) => p.pageRole !== "invoice");
    const invoiceCount = sortedPages.filter(
      (p) => p.pageRole === "invoice" || p.invoiceBox !== null
    ).length;

    const courierCounts = new Map<string, number>();
    let codCount = 0;
    let prepaidCount = 0;
    const mktCounts = new Map<string, number>();

    for (const p of labelPages) {
      courierCounts.set(p.courier, (courierCounts.get(p.courier) ?? 0) + 1);
      if (p.paymentType === "COD") codCount++;
      if (p.paymentType === "PREPAID") prepaidCount++;
      if (p.marketplace !== "unknown") {
        mktCounts.set(
          p.marketplace,
          (mktCounts.get(p.marketplace) ?? 0) + 1
        );
      }
    }

    const topMarketplace =
      Array.from(mktCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ??
      "auto";
    const unmatchedSkus = Array.from(
      new Set(
        labelPages
          .filter((p) => p.sku && !p.isSkuMatched)
          .map((p) => p.sku)
      )
    );

    return {
      totalPages: sortedPages.length,
      labelCount: labelPages.length,
      invoiceCount,
      courierList: Array.from(courierCounts.entries()),
      codCount,
      prepaidCount,
      topMarketplace,
      unmatchedSkus,
    };
  }, [sortedPages]);

  const rebuildOutputPdf = useCallback(
    async (
      filesToUse: LoadedPdfFile[],
      pagesToUse: AnalyzedPage[],
      mode: PrintMode,
      paper: PaperSize,
      lay: LayoutOptions,
      cards: RatingCardSettingsByPlatform,
      fallbackPlatform: Exclude<Marketplace, "unknown">,
      st: StampOptions
    ) => {
      if (pagesToUse.length === 0) return;
      setBuildingOutput(true);
      try {
        const res = await buildPrintReadyPdf({
          loadedFiles: filesToUse,
          pages: pagesToUse,
          printMode: mode,
          paperSize: paper,
          layout: lay,
          ratingCards: cards,
          fallbackRatingPlatform: fallbackPlatform,
          stamp: st,
        });
        setOutputPdfBytes(res.bytes);
        setOutputPageCount(res.outputPageCount);
        setOutputFilename(res.filename);
        const thumbs = await renderOutputThumbnails(res.bytes, 40);
        setThumbnails(thumbs);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to build output PDF."
        );
      } finally {
        setBuildingOutput(false);
      }
    },
    []
  );

  useEffect(() => {
    if (screen !== "result" || sortedPages.length === 0) return;
    const timer = setTimeout(() => {
      rebuildOutputPdf(
        loadedFiles,
        sortedPages,
        printMode,
        paperSize,
        layout,
        ratingCards,
        ratingPlatform,
        stamp
      );
    }, 150);
    return () => clearTimeout(timer);
  }, [
    screen,
    loadedFiles,
    sortedPages,
    printMode,
    paperSize,
    layout,
    ratingCards,
    ratingPlatform,
    stamp,
    rebuildOutputPdf,
  ]);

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
    setScreen("processing");
    setStepIndex(0);
    setProgress({ done: 0, total: 1, text: "Reading PDF files..." });

    try {
      const analyzed = await analyzeUploadedPdfs(
        pdfs,
        products,
        platformTab,
        (done, total, step, text) => {
          setStepIndex(step);
          setProgress({ done, total, text });
        }
      );

      setStepIndex(3);
      setProgress({
        done: analyzed.pages.length,
        total: analyzed.pages.length,
        text: "Building your print-ready PDF...",
      });

      const initialSorted = sortAnalyzedPages(analyzed.pages, sortOrder);
      const detectedFirst = initialSorted.find(
        (p) => p.marketplace !== "unknown"
      )?.marketplace;
      const activeFallback =
        detectedFirst && detectedFirst !== "unknown"
          ? detectedFirst
          : ratingPlatform;

      const built = await buildPrintReadyPdf({
        loadedFiles: analyzed.loadedFiles,
        pages: initialSorted,
        printMode,
        paperSize,
        layout,
        ratingCards,
        fallbackRatingPlatform: activeFallback,
        stamp,
      });

      const thumbs = await renderOutputThumbnails(built.bytes, 40);

      setLoadedFiles(analyzed.loadedFiles);
      setPages(analyzed.pages);
      setOutputPdfBytes(built.bytes);
      setOutputPageCount(built.outputPageCount);
      setOutputFilename(built.filename);
      setThumbnails(thumbs);

      if (detectedFirst && detectedFirst !== "unknown") {
        setRatingPlatform(detectedFirst);
      }

      setScreen("result");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to process PDFs."
      );
      setScreen("upload");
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

  function handleDownloadPdf() {
    if (!outputPdfBytes) return;
    const blob = new Blob([new Uint8Array(outputPdfBytes)], {
      type: "application/pdf",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = outputFilename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function handlePrintPdf() {
    if (!outputPdfBytes) return;
    const blob = new Blob([new Uint8Array(outputPdfBytes)], {
      type: "application/pdf",
    });
    const url = URL.createObjectURL(blob);
    const win = window.open(url, "_blank");
    if (win) {
      win.addEventListener("load", () => win.print());
    }
  }

  async function handleSharePdf() {
    if (!outputPdfBytes) return;
    const blob = new Blob([new Uint8Array(outputPdfBytes)], {
      type: "application/pdf",
    });
    const file = new File([blob], outputFilename, { type: "application/pdf" });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({
          title: "Zorveia Crop & Print Labels",
          files: [file],
        });
        return;
      } catch {
        // User cancelled or unsupported
      }
    }
    handleDownloadPdf();
    setShareMsg("Downloaded PDF (Web Share not supported on this browser).");
    setTimeout(() => setShareMsg(null), 3500);
  }

  async function handleDownloadInvoicesA4() {
    if (sortedPages.length === 0) return;
    const res = await buildPrintReadyPdf({
      loadedFiles,
      pages: sortedPages,
      printMode: "invoice_only",
      paperSize: "a4_1",
      layout: { ...layout, smartFit: false },
      ratingCards,
      stamp: {
        ...stamp,
        showSkuSizeQty: false,
        showDate: false,
        customText: "",
      },
    });
    const blob = new Blob([new Uint8Array(res.bytes)], {
      type: "application/pdf",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "zorveia-invoices-a4.pdf";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  const safeManualIdx = Math.min(
    manualPageIdx,
    Math.max(0, sortedPages.length - 1)
  );
  const manualPage = sortedPages[safeManualIdx] ?? null;
  const scannedWarnings = loadedFiles.filter((f) => f.isScannedWarning);
  const activePaperTitle =
    PAPER_OPTIONS.find((p) => p.key === paperSize)?.title ?? paperSize;

  return (
    <div className="space-y-6">
      {/* Top Platform Bar + On-Device Badge */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
          {PLATFORM_TABS.map((tab) => {
            const active = platformTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setPlatformTab(tab.key)}
                className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                {tab.dotColor ? (
                  <span className={`h-2 w-2 rounded-full ${tab.dotColor}`} />
                ) : (
                  <span className={active ? "text-emerald-400" : "text-emerald-600"}>
                    ✦
                  </span>
                )}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="inline-flex self-start items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 sm:self-auto">
          <svg
            className="h-3.5 w-3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
            />
          </svg>
          On-device
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700"
        >
          {error}
        </div>
      )}

      {/* SCREEN 1: UPLOAD */}
      {screen === "upload" && (
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`flex min-h-[300px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed bg-white p-8 text-center shadow-xs transition ${
            dragging
              ? "border-emerald-600 bg-emerald-50/40"
              : "border-slate-300 hover:border-slate-400 hover:bg-slate-50/60"
          }`}
        >
          <input
            type="file"
            accept=".pdf,application/pdf"
            multiple
            onChange={handleFileChange}
            className="hidden"
          />

          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700">
            <svg
              className="h-6 w-6"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M12 4v12m0-12l-4 4m4-4l4 4"
              />
            </svg>
          </div>

          <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
            Drop your label PDFs here
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            or{" "}
            <span className="font-semibold text-slate-900 underline decoration-emerald-600 decoration-2 underline-offset-4">
              browse files
            </span>{" "}
            · select several PDFs to merge them
          </p>

          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {["Meesho", "Flipkart", "Amazon", "Snapdeal"].map((m) => (
              <span
                key={m}
                className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700"
              >
                ✓ {m}
              </span>
            ))}
          </div>
        </label>
      )}

      {/* SCREEN 2: PROCESSING */}
      {screen === "processing" && (
        <div className="flex flex-col items-center gap-8 rounded-2xl border border-slate-200 bg-white p-8 shadow-xs sm:flex-row sm:p-10">
          <div className="relative flex h-44 w-32 shrink-0 flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-3 shadow-xs">
            <div className="h-1.5 w-full rounded bg-emerald-600" />
            <div className="space-y-1.5">
              <div className="h-2 w-20 rounded bg-slate-300" />
              <div className="flex h-10 items-center justify-between gap-0.5">
                {[3, 1, 2, 1, 3, 2, 1, 2, 3, 1, 2].map((w, idx) => (
                  <div
                    key={idx}
                    style={{ width: `${w * 2}px` }}
                    className="h-full bg-slate-900"
                  />
                ))}
              </div>
              <div className="border-t border-dashed border-slate-300 pt-2" />
              <div className="h-2 w-16 rounded bg-slate-300" />
              <div className="h-2 w-24 rounded bg-slate-200" />
            </div>
            <div className="h-1 w-12 rounded bg-slate-300" />
          </div>

          <div className="w-full flex-1 space-y-5">
            <h2 className="text-xl font-bold text-slate-900">
              Smart Detect is reading your PDFs...
            </h2>

            <div className="space-y-2.5">
              {PROCESSING_STEPS.map((label, idx) => {
                const isDone = idx < stepIndex;
                const isCurrent = idx === stepIndex;
                return (
                  <div key={label} className="flex items-center gap-3 text-sm">
                    {isDone ? (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                        ✓
                      </span>
                    ) : isCurrent ? (
                      <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-slate-900" />
                    ) : (
                      <span className="h-5 w-5 rounded-full border border-slate-300" />
                    )}
                    <span
                      className={
                        isCurrent
                          ? "font-semibold text-slate-900"
                          : isDone
                            ? "text-slate-700"
                            : "text-slate-400"
                      }
                    >
                      {label}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="space-y-1.5">
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full bg-emerald-600 transition-all"
                  style={{
                    width: `${
                      progress.total > 0
                        ? Math.round((progress.done / progress.total) * 100)
                        : 10
                    }%`,
                  }}
                />
              </div>
              <p className="text-xs text-slate-500 tabular-nums">
                {progress.text}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SCREEN 3: RESULT */}
      {screen === "result" && (
        <div className="space-y-5">
          {/* Result Header */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                — {stats.topMarketplace.toUpperCase()} (
                {platformTab === "auto" ? "AUTO-DETECTED" : "SELECTED"}) ·{" "}
                {loadedFiles.length} FILE{loadedFiles.length === 1 ? "" : "S"} ·{" "}
                {stats.totalPages} PAGES
              </p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                {stats.labelCount} labels ready · {stats.invoiceCount} invoices
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {stats.courierList.map(([courier, count]) => (
                <span
                  key={courier}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-xs tabular-nums"
                >
                  {courier} {count}
                </span>
              ))}
              <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-xs tabular-nums">
                COD {stats.codCount}
              </span>
              <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-xs tabular-nums">
                Prepaid {stats.prepaidCount}
              </span>
            </div>
          </div>

          {scannedWarnings.length > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
              Scanned/image-only PDF detected (
              {scannedWarnings.map((w) => w.name).join(", ")}). Use{" "}
              <strong>Adjust crop</strong> to manually frame labels if needed.
            </div>
          )}

          {stats.unmatchedSkus.length > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
              <span className="font-semibold">
                Unmatched SKUs ({stats.unmatchedSkus.length}):
              </span>{" "}
              {stats.unmatchedSkus.slice(0, 10).join(", ")}
              {stats.unmatchedSkus.length > 10 ? "..." : ""} — map them in{" "}
              <strong>Daily Track → Products</strong>.
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* LEFT PANEL: SETTINGS */}
            <aside className="space-y-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-4">
              {/* PRINT MODE */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Print
                </p>
                <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 sm:grid-cols-4 lg:grid-cols-2">
                  {(
                    [
                      { key: "label_only", label: "Labels" },
                      { key: "label_invoice", label: "Label + invoice" },
                      { key: "invoice_only", label: "Invoices" },
                      { key: "original_trimmed", label: "Original" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setPrintMode(m.key)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                        printMode === m.key
                          ? "bg-slate-900 text-white shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* PAPER SIZE */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Paper
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {PAPER_OPTIONS.map((p) => {
                    const active = paperSize === p.key;
                    return (
                      <button
                        key={p.key}
                        type="button"
                        onClick={() => setPaperSize(p.key)}
                        className={`rounded-xl border p-2.5 text-left transition ${
                          active
                            ? "border-emerald-600 bg-emerald-50"
                            : "border-slate-200 bg-slate-50/50 hover:border-slate-300"
                        }`}
                      >
                        <p className="text-xs font-bold text-slate-900">
                          {p.title}
                        </p>
                        <p className="mt-0.5 text-[10px] text-slate-500">
                          {p.subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* SORT ORDERS */}
              <div className="space-y-2">
                <label
                  htmlFor="cp-sort"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-500"
                >
                  Sort Orders
                </label>
                <select
                  id="cp-sort"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value as SortOrder)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  <option value="original">Original order</option>
                  <option value="sku">SKU (A → Z)</option>
                  <option value="courier">Courier (A → Z)</option>
                  <option value="cod_prepaid">COD / Prepaid</option>
                  <option value="multi_qty">Multi-quantity first</option>
                </select>
              </div>

              {/* PRINT ON EACH LABEL */}
              <div className="space-y-2.5 border-t border-slate-100 pt-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Print on Each Label
                </p>
                <ToggleRow
                  checked={stamp.showSkuSizeQty}
                  onChange={(v) =>
                    setStamp((s) => ({ ...s, showSkuSizeQty: v }))
                  }
                  label="SKU, size & qty"
                />
                <ToggleRow
                  checked={stamp.highlightMultiQty}
                  onChange={(v) =>
                    setStamp((s) => ({ ...s, highlightMultiQty: v }))
                  }
                  label="Highlight multi-qty orders"
                />
                <ToggleRow
                  checked={stamp.showDate}
                  onChange={(v) => setStamp((s) => ({ ...s, showDate: v }))}
                  label="Print date"
                />
                <input
                  type="text"
                  placeholder="Custom text, e.g. Handle with care"
                  value={stamp.customText}
                  onChange={(e) =>
                    setStamp((s) => ({ ...s, customText: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                />
              </div>

              {/* RATING / THANK YOU CARD */}
              <div className="border-t border-slate-100 pt-4">
                <RatingCardPanel
                  activePlatform={ratingPlatform}
                  onPlatformChange={setRatingPlatform}
                  settingsByPlatform={ratingCards}
                  onChange={updateRatingCards}
                />
              </div>

              {/* LAYOUT TOGGLES */}
              <div className="space-y-2.5 border-t border-slate-100 pt-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Layout
                </p>
                <ToggleRow
                  checked={layout.autoRotate}
                  onChange={(v) =>
                    setLayout((l) => ({ ...l, autoRotate: v }))
                  }
                  label="Auto-rotate to fill the paper"
                />
                <ToggleRow
                  checked={layout.smartFit}
                  onChange={(v) => setLayout((l) => ({ ...l, smartFit: v }))}
                  label="Smart fit (4 + 2 rotated to save space)"
                />
                <ToggleRow
                  checked={layout.removeMargins}
                  onChange={(v) =>
                    setLayout((l) => ({ ...l, removeMargins: v }))
                  }
                  label="Remove margins (larger QR & barcode)"
                />
                <ToggleRow
                  checked={layout.enlargeQr}
                  onChange={(v) => setLayout((l) => ({ ...l, enlargeQr: v }))}
                  label="Enlarge QR (clearer courier scanning)"
                />
                <ToggleRow
                  checked={layout.cutGuides}
                  onChange={(v) => setLayout((l) => ({ ...l, cutGuides: v }))}
                  label="Cut guides on A4 sheets"
                />
              </div>
            </aside>

            {/* RIGHT PANEL: THUMBNAILS & ACTIONS */}
            <div className="flex flex-col justify-between space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-8">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-slate-600 tabular-nums">
                    {buildingOutput
                      ? "Updating preview..."
                      : `${outputPageCount} pages · ${activePaperTitle} · ${
                          outputPdfBytes
                            ? formatBytes(outputPdfBytes.byteLength)
                            : "0 KB"
                        }`}
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowManualCrop(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Adjust crop
                  </button>
                </div>

                {/* Live Page Thumbnails Grid */}
                <div className="grid max-h-[560px] grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3 md:grid-cols-4">
                  {thumbnails.map((thumb) => (
                    <div key={thumb.pageNumber} className="space-y-1 text-center">
                      <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-1 shadow-xs">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={thumb.dataUrl}
                          alt={`Page ${thumb.pageNumber}`}
                          className="mx-auto max-h-56 w-auto bg-white object-contain"
                        />
                      </div>
                      <p className="text-[11px] font-medium text-slate-500">
                        Page {thumb.pageNumber}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-3 border-t border-slate-100 pt-4">
                {shareMsg && (
                  <p className="text-xs font-medium text-emerald-700">
                    {shareMsg}
                  </p>
                )}

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    disabled={!outputPdfBytes || buildingOutput}
                    className="rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white transition hover:bg-slate-800 disabled:opacity-50"
                  >
                    Download PDF
                  </button>
                  <button
                    type="button"
                    onClick={handlePrintPdf}
                    disabled={!outputPdfBytes || buildingOutput}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50"
                  >
                    Print
                  </button>
                  <button
                    type="button"
                    onClick={handleSharePdf}
                    disabled={!outputPdfBytes || buildingOutput}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50"
                  >
                    Share
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-4 pt-1 text-xs font-medium text-slate-600">
                  <button
                    type="button"
                    onClick={handleDownloadInvoicesA4}
                    className="hover:text-slate-900 hover:underline"
                  >
                    Invoices (A4)
                  </button>
                  <button
                    type="button"
                    onClick={() => exportPicklistPdf(sortedPages)}
                    className="hover:text-slate-900 hover:underline"
                  >
                    Picklist PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => exportCourierManifestCsv(sortedPages)}
                    className="hover:text-slate-900 hover:underline"
                  >
                    Courier Manifest
                  </button>
                  <button
                    type="button"
                    onClick={() => exportOrderListCsv(sortedPages)}
                    className="hover:text-slate-900 hover:underline"
                  >
                    Orders CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLoadedFiles([]);
                      setPages([]);
                      setThumbnails([]);
                      setOutputPdfBytes(null);
                      setError(null);
                      setScreen("upload");
                    }}
                    className="hover:text-slate-900 hover:underline"
                  >
                    New files
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Manual Crop Modal */}
      {showManualCrop && manualPage && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
        >
          <div className="w-full max-w-3xl space-y-4 rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <h3 className="text-base font-bold">Adjust Crop</h3>
                <div className="flex items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      setManualPageIdx((i) => Math.max(0, i - 1))
                    }
                    disabled={safeManualIdx === 0}
                    className="rounded border border-slate-300 px-2 py-1 disabled:opacity-40"
                  >
                    Prev
                  </button>
                  <span className="tabular-nums text-slate-600">
                    {safeManualIdx + 1} / {sortedPages.length}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setManualPageIdx((i) =>
                        Math.min(sortedPages.length - 1, i + 1)
                      )
                    }
                    disabled={safeManualIdx >= sortedPages.length - 1}
                    className="rounded border border-slate-300 px-2 py-1 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowManualCrop(false)}
                className="rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                Close ✕
              </button>
            </div>

            <ManualCropPreview
              key={`${manualPage.id}-${printMode}`}
              page={manualPage}
              loadedFiles={loadedFiles}
              activeBox={
                manualPage.manualBox ??
                (printMode === "invoice_only" && manualPage.invoiceBox
                  ? manualPage.invoiceBox
                  : printMode === "original_trimmed"
                    ? manualPage.trimmedBox
                    : manualPage.labelBox)
              }
              onApplySingle={(box) => {
                setPages((prev) =>
                  prev.map((p) =>
                    p.id === manualPage.id ? { ...p, manualBox: box } : p
                  )
                );
                setShowManualCrop(false);
              }}
              onApplyAll={(box) => {
                setPages((prev) => prev.map((p) => ({ ...p, manualBox: box })));
                setShowManualCrop(false);
              }}
              onResetAuto={() => {
                setPages((prev) =>
                  prev.map((p) =>
                    p.id === manualPage.id ? { ...p, manualBox: null } : p
                  )
                );
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
