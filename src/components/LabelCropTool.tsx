"use client";

import { useState, type ChangeEvent, type DragEvent } from "react";
import { PDFDocument } from "pdf-lib";
import { getTodayString } from "@/lib/dateUtils";

type CropPreset = "meesho" | "flipkart" | "custom";

interface CropMargins {
  top: number; // % from top
  bottom: number; // % from bottom
  left: number; // % from left
  right: number; // % from right
}

const PRESET_MARGINS: Record<Exclude<CropPreset, "custom">, CropMargins> = {
  meesho: { top: 2, bottom: 53, left: 3, right: 3 },
  flipkart: { top: 2, bottom: 54, left: 18, right: 18 },
};

export function LabelCropTool() {
  const [files, setFiles] = useState<File[]>([]);
  const [preset, setPreset] = useState<CropPreset>("meesho");
  const [margins, setMargins] = useState<CropMargins>(PRESET_MARGINS.meesho);
  const [processing, setProcessing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  function handlePresetSelect(nextPreset: CropPreset) {
    setPreset(nextPreset);
    setStatus(null);
    if (nextPreset !== "custom") {
      setMargins(PRESET_MARGINS[nextPreset]);
    }
  }

  function handleMarginChange(key: keyof CropMargins, raw: string) {
    const num = Math.max(0, Math.min(90, Number(raw) || 0));
    setPreset("custom");
    setMargins((prev) => ({ ...prev, [key]: num }));
  }

  function addPdfFiles(incoming: FileList | null) {
    if (!incoming) return;
    const pdfs = Array.from(incoming).filter(
      (f) =>
        f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")
    );
    if (pdfs.length === 0) {
      setStatus({ type: "error", text: "Please select valid PDF file(s)." });
      return;
    }
    setFiles(pdfs);
    setStatus(null);
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    addPdfFiles(e.target.files);
    e.target.value = "";
  }

  function handleDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragging(false);
    addPdfFiles(e.dataTransfer.files);
  }

  async function handleCropAndDownload() {
    if (files.length === 0) {
      setStatus({ type: "error", text: "Upload at least one PDF first." });
      return;
    }

    if (margins.left + margins.right >= 95 || margins.top + margins.bottom >= 95) {
      setStatus({
        type: "error",
        text: "Crop margins are too large — leave at least 5% width and height.",
      });
      return;
    }

    setProcessing(true);
    setStatus(null);
    try {
      const outDoc = await PDFDocument.create();
      let totalPages = 0;

      for (const file of files) {
        const bytes = await file.arrayBuffer();
        const srcDoc = await PDFDocument.load(bytes);
        const indices = srcDoc.getPageIndices();
        const copiedPages = await outDoc.copyPages(srcDoc, indices);

        for (const page of copiedPages) {
          const { width, height } = page.getSize();
          const x = (margins.left / 100) * width;
          const y = (margins.bottom / 100) * height;
          const cropWidth = Math.max(
            10,
            width - ((margins.left + margins.right) / 100) * width
          );
          const cropHeight = Math.max(
            10,
            height - ((margins.top + margins.bottom) / 100) * height
          );

          page.setCropBox(x, y, cropWidth, cropHeight);
          page.setMediaBox(x, y, cropWidth, cropHeight);
          outDoc.addPage(page);
          totalPages++;
        }
      }

      const pdfBytes = await outDoc.save();
      const blob = new Blob([new Uint8Array(pdfBytes)], {
        type: "application/pdf",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${preset}-labels_${getTodayString()}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setStatus({
        type: "success",
        text: `Cropped ${totalPages} label page${totalPages === 1 ? "" : "s"} and downloaded "${link.download}".`,
      });
    } catch (err) {
      setStatus({
        type: "error",
        text:
          err instanceof Error
            ? `Failed to crop PDF: ${err.message}`
            : "Failed to crop PDF.",
      });
    } finally {
      setProcessing(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Platform Preset & Upload */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Shipping Label Cropper
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Upload Flipkart or Meesho A4 label PDFs to crop out invoices and
              download print-ready labels.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: "meesho", label: "Meesho" },
                { key: "flipkart", label: "Flipkart" },
                { key: "custom", label: "Custom Crop" },
              ] as const
            ).map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => handlePresetSelect(p.key)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  preset === p.key
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* File Dropzone */}
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition ${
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
            className="hidden"
          />
          <p className="text-sm font-semibold text-slate-800">
            {files.length > 0
              ? `${files.length} PDF file${files.length === 1 ? "" : "s"} selected`
              : "Click to upload or drag & drop label PDF(s)"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {files.length > 0
              ? files.map((f) => f.name).join(", ")
              : "Supports single or multiple Flipkart / Meesho PDF files"}
          </p>
        </label>

        {/* Crop Margins (always visible for quick tweaking) */}
        <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-4">
          {(
            [
              { key: "top", label: "Top Trim (%)" },
              { key: "bottom", label: "Bottom Trim (%)" },
              { key: "left", label: "Left Trim (%)" },
              { key: "right", label: "Right Trim (%)" },
            ] as const
          ).map(({ key, label }) => (
            <div key={key}>
              <label
                htmlFor={`crop-${key}`}
                className="mb-1 block text-xs font-medium text-slate-600"
              >
                {label}
              </label>
              <input
                id={`crop-${key}`}
                type="number"
                min={0}
                max={90}
                value={margins[key]}
                onChange={(e) => handleMarginChange(key, e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
              />
            </div>
          ))}
        </div>

        {status && (
          <p
            role="status"
            className={`rounded-lg border px-3 py-2 text-xs font-medium ${
              status.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {status.text}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4">
          {files.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setFiles([]);
                setStatus(null);
              }}
              disabled={processing}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={handleCropAndDownload}
            disabled={files.length === 0 || processing}
            className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {processing ? "Cropping..." : "Crop & Download PDF"}
          </button>
        </div>
      </section>
    </div>
  );
}
