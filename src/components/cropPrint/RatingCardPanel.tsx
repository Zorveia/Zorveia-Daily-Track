"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import QRCode from "qrcode";
import type {
  Marketplace,
  PlatformRatingCardConfig,
  RatingCardSettingsByPlatform,
} from "@/lib/cropPrint/types";

interface RatingCardPanelProps {
  activePlatform: Exclude<Marketplace, "unknown">;
  onPlatformChange: (p: Exclude<Marketplace, "unknown">) => void;
  settingsByPlatform: RatingCardSettingsByPlatform;
  onChange: (next: RatingCardSettingsByPlatform) => void;
}

const PLATFORMS: {
  key: Exclude<Marketplace, "unknown">;
  label: string;
}[] = [
  { key: "meesho", label: "Meesho" },
  { key: "flipkart", label: "Flipkart" },
  { key: "amazon", label: "Amazon" },
  { key: "snapdeal", label: "Snapdeal" },
];

export function RatingCardPanel({
  activePlatform,
  onPlatformChange,
  settingsByPlatform,
  onChange,
}: RatingCardPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [generatedQr, setGeneratedQr] = useState<string>("");
  const current = settingsByPlatform[activePlatform];

  function updateCurrent(patch: Partial<PlatformRatingCardConfig>) {
    onChange({
      ...settingsByPlatform,
      [activePlatform]: { ...current, ...patch },
    });
  }

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(current.link || "https://meesho.com", {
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
  }, [current.link]);

  function handleCustomQrUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        updateCurrent({ customQrDataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  }

  const activeQr = current.customQrDataUrl || generatedQr;
  const platformTitle =
    PLATFORMS.find((p) => p.key === activePlatform)?.label ?? "Meesho";

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Rating / Thank You Card
        </span>
      </div>

      {/* Platform selector for per-platform saved text & link */}
      <div className="flex flex-wrap gap-1.5">
        {PLATFORMS.map((p) => {
          const isSel = activePlatform === p.key;
          const isOn = settingsByPlatform[p.key].enabled;
          return (
            <button
              key={p.key}
              type="button"
              onClick={() => onPlatformChange(p.key)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                isSel
                  ? "bg-slate-700 text-white"
                  : "bg-[#1a1f2b] text-slate-400 hover:text-slate-200"
              }`}
            >
              <span>{p.label}</span>
              {isOn && (
                <span className="h-1.5 w-1.5 rounded-full bg-[#b6f542]" />
              )}
            </button>
          );
        })}
      </div>

      {/* Toggle */}
      <label className="flex cursor-pointer items-center gap-2.5">
        <button
          type="button"
          role="switch"
          aria-checked={current.enabled}
          onClick={() => updateCurrent({ enabled: !current.enabled })}
          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition ${
            current.enabled ? "bg-[#b6f542]" : "bg-slate-700"
          }`}
        >
          <span
            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition ${
              current.enabled ? "translate-x-4.5" : "translate-x-1"
            }`}
          />
        </button>
        <span className="text-xs font-semibold text-slate-200">
          Rating card generator ({platformTitle})
        </span>
      </label>

      {current.enabled && (
        <div className="space-y-3 rounded-xl border border-slate-800 bg-[#0f131b] p-3">
          <div>
            <label
              htmlFor="rc-link"
              className="mb-1 block text-[11px] font-medium text-slate-400"
            >
              {platformTitle} review / store link
            </label>
            <input
              id="rc-link"
              type="url"
              value={current.link}
              onChange={(e) => updateCurrent({ link: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-[#141923] px-3 py-1.5 text-xs text-white focus:border-[#b6f542] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="rc-heading"
              className="mb-1 block text-[11px] font-medium text-slate-400"
            >
              Text 1 (Heading)
            </label>
            <input
              id="rc-heading"
              type="text"
              value={current.heading}
              onChange={(e) => updateCurrent({ heading: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-[#141923] px-3 py-1.5 text-xs font-semibold text-white focus:border-[#b6f542] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="rc-subheading"
              className="mb-1 block text-[11px] font-medium text-slate-400"
            >
              Text 2 (Subheading)
            </label>
            <input
              id="rc-subheading"
              type="text"
              value={current.subheading}
              onChange={(e) => updateCurrent({ subheading: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-[#141923] px-3 py-1.5 text-xs font-semibold text-white focus:border-[#b6f542] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="rc-note"
              className="mb-1 block text-[11px] font-medium text-slate-400"
            >
              Text 3 (Return &amp; support note)
            </label>
            <textarea
              id="rc-note"
              rows={3}
              value={current.returnNote}
              onChange={(e) => updateCurrent({ returnNote: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-[#141923] px-3 py-1.5 text-xs text-white focus:border-[#b6f542] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-3 border-t border-slate-800 pt-2.5">
            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-white p-1">
              {activeQr ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={activeQr}
                  alt="QR Preview"
                  className="h-full w-full object-contain"
                />
              ) : null}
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#141923] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500"
              >
                Upload custom QR
              </button>
              {current.customQrDataUrl && (
                <button
                  type="button"
                  onClick={() => updateCurrent({ customQrDataUrl: null })}
                  className="rounded-lg border border-red-900/60 bg-red-950/40 px-2.5 py-1.5 text-xs font-medium text-red-300 hover:bg-red-950"
                >
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
