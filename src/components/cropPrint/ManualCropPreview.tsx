"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { renderPageToDataUrl } from "@/lib/cropPrint/pdfAnalyzer";
import type {
  AnalyzedPage,
  LoadedPdfFile,
  NormalizedBox,
} from "@/lib/cropPrint/types";

interface ManualCropPreviewProps {
  page: AnalyzedPage;
  loadedFiles: LoadedPdfFile[];
  activeBox: NormalizedBox;
  onApplySingle: (box: NormalizedBox) => void;
  onApplyAll: (box: NormalizedBox) => void;
  onResetAuto: () => void;
}

export function ManualCropPreview({
  page,
  loadedFiles,
  activeBox,
  onApplySingle,
  onApplyAll,
  onResetAuto,
}: ManualCropPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState(false);
  const [draftBox, setDraftBox] = useState<NormalizedBox>(activeBox);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(
    null
  );

  useEffect(() => {
    const file = loadedFiles.find((f) => f.id === page.fileId);
    if (!file) return;
    let cancelled = false;

    renderPageToDataUrl(file.bytes, page.pageIndex, 1.3)
      .then((url) => {
        if (!cancelled) {
          setImageUrl(url);
          setPreviewError(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setImageUrl(null);
          setPreviewError(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [loadedFiles, page.fileId, page.pageIndex]);

  const loadingPreview = imageUrl === null && !previewError;

  function getRelativePoint(e: PointerEvent<HTMLDivElement>) {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) {
      return { x: 0, y: 0 };
    }
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  }

  function handlePointerDown(e: PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getRelativePoint(e);
    setDragStart(pt);
    setDraftBox({ x: pt.x, y: pt.y, width: 0.02, height: 0.02 });
  }

  function handlePointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!dragStart) return;
    const pt = getRelativePoint(e);
    const x = Math.min(dragStart.x, pt.x);
    const y = Math.min(dragStart.y, pt.y);
    const width = Math.max(0.03, Math.abs(pt.x - dragStart.x));
    const height = Math.max(0.03, Math.abs(pt.y - dragStart.y));
    setDraftBox({ x, y, width, height });
  }

  function handlePointerUp() {
    setDragStart(null);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-600">
          Drag a box over the label area below to adjust crop manually.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onApplySingle(draftBox)}
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Apply to This Page
          </button>
          <button
            type="button"
            onClick={() => onApplyAll(draftBox)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Apply to All Pages
          </button>
          {page.manualBox && (
            <button
              type="button"
              onClick={onResetAuto}
              className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
            >
              Reset Auto-Crop
            </button>
          )}
        </div>
      </div>

      <div className="flex justify-center rounded-xl border border-slate-200 bg-slate-100 p-3">
        {loadingPreview ? (
          <div className="py-20 text-xs text-slate-500">
            Rendering page preview...
          </div>
        ) : !imageUrl ? (
          <div className="py-20 text-xs text-red-600">
            Could not render preview for this page.
          </div>
        ) : (
          <div
            ref={containerRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            className="relative inline-block max-h-[520px] cursor-crosshair touch-none select-none overflow-hidden rounded border border-slate-300 bg-white shadow-sm"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageUrl}
              alt={`Page ${page.globalIndex + 1}`}
              draggable={false}
              className="block max-h-[520px] w-auto"
            />
            {/* Crop Overlay Box */}
            <div
              style={{
                left: `${draftBox.x * 100}%`,
                top: `${draftBox.y * 100}%`,
                width: `${draftBox.width * 100}%`,
                height: `${draftBox.height * 100}%`,
              }}
              className="pointer-events-none absolute border-2 border-emerald-600 bg-emerald-500/15 shadow-[0_0_0_9999px_rgba(15,23,42,0.35)]"
            />
          </div>
        )}
      </div>
    </div>
  );
}
