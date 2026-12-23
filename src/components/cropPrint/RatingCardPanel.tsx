"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import QRCode from "qrcode";
import type { RatingCardSettings } from "@/lib/cropPrint/types";

interface RatingCardPanelProps {
  settings: RatingCardSettings;
  onChange: (next: RatingCardSettings) => void;
}

export function RatingCardPanel({ settings, onChange }: RatingCardPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [generatedQr, setGeneratedQr] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(settings.meeshoLink || "https://meesho.com", {
      width: 240,
      margin: 1,
      errorCorrectionLevel: "M",
    })
      .then((url) => {
        if (!cancelled) setGeneratedQr(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [settings.meeshoLink]);

  function handleCustomQrUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onChange({ ...settings, customQrDataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  }

  const activeQr = settings.customQrDataUrl || generatedQr;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Meesho Rating / Thank You Card
          </h3>
          <p className="text-xs text-slate-500">
            Automatically placed below Meesho labels only (shrinks label
            proportionally so barcodes stay untouched).
          </p>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2.5">
          <input
            type="checkbox"
            checked={settings.enabled}
            onChange={(e) =>
              onChange({ ...settings, enabled: e.target.checked })
            }
            className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
          />
          <span className="text-xs font-semibold text-slate-800">
            Rating card generator
          </span>
        </label>
      </div>

      {settings.enabled && (
        <div className="grid grid-cols-1 gap-5 border-t border-slate-100 pt-4 lg:grid-cols-2">
          {/* Settings Form */}
          <div className="space-y-3">
            <div>
              <label
                htmlFor="rc-link"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Meesho Review / Store Link
              </label>
              <input
                id="rc-link"
                type="url"
                value={settings.meeshoLink}
                onChange={(e) =>
                  onChange({ ...settings, meeshoLink: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="rc-heading"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Heading
                </label>
                <input
                  id="rc-heading"
                  type="text"
                  value={settings.heading}
                  onChange={(e) =>
                    onChange({ ...settings, heading: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="rc-subheading"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Subheading
                </label>
                <input
                  id="rc-subheading"
                  type="text"
                  value={settings.subheading}
                  onChange={(e) =>
                    onChange({ ...settings, subheading: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="rc-note"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Return & Support Note
              </label>
              <textarea
                id="rc-note"
                rows={3}
                value={settings.returnNote}
                onChange={(e) =>
                  onChange({ ...settings, returnNote: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleCustomQrUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Upload custom QR
              </button>
              {settings.customQrDataUrl && (
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...settings, customQrDataUrl: null })
                  }
                  className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                >
                  Remove
                </button>
              )}
            </div>
          </div>

          {/* Live B&W Card Preview */}
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Card Preview (Black & White Vector Print)
            </p>
            <div className="space-y-1 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="border border-black bg-white px-2 py-1 text-center text-[10px] font-bold tracking-wide text-black">
                QUALITY PRODUCTS - SAFE PACKAGING - BEST SERVICE
              </div>
              <div className="flex items-stretch gap-2.5 border border-black bg-white p-2">
                <div className="flex w-20 shrink-0 items-center justify-center">
                  {activeQr ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={activeQr}
                      alt="QR Preview"
                      className="h-20 w-20 object-contain"
                    />
                  ) : (
                    <div className="h-20 w-20 bg-slate-100" />
                  )}
                </div>

                <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
                  <div className="bg-black px-2 py-1 text-center text-[10px] font-bold italic text-white">
                    THANK YOU FOR SHOPPING WITH US
                  </div>

                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-bold text-black">
                        {settings.heading || "RATE US 5 STARS ON MEESHO"}
                      </p>
                      <p className="truncate text-[10px] font-bold text-black">
                        {settings.subheading || "YOUR SUPPORT MATTERS!"}
                      </p>
                    </div>
                    <div className="shrink-0 bg-black px-1.5 py-0.5 text-[10px] tracking-tight text-white">
                      ★★★★★
                    </div>
                  </div>

                  <p className="whitespace-pre-line text-[9px] leading-tight text-black">
                    {settings.returnNote}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
