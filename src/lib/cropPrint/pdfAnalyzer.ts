import type {
  AnalyzedPage,
  LoadedPdfFile,
  Marketplace,
  NormalizedBox,
  PlatformTab,
  SortOrder,
} from "@/lib/cropPrint/types";
import type { Product } from "@/types/purchase";

interface TextRun {
  str: string;
  x: number; // left in viewport (top-left origin, 0..width)
  y: number; // top in viewport (top-left origin, 0..height)
  w: number;
  h: number;
}

let pdfjsPromise: Promise<typeof import("pdfjs-dist")> | null = null;

async function getPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist").then((mod) => {
      mod.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      return mod;
    });
  }
  return pdfjsPromise;
}

function clampBox(box: NormalizedBox): NormalizedBox {
  const x = Math.max(0, Math.min(0.95, box.x));
  const y = Math.max(0, Math.min(0.95, box.y));
  const width = Math.max(0.05, Math.min(1 - x, box.width));
  const height = Math.max(0.05, Math.min(1 - y, box.height));
  return { x, y, width, height };
}

function detectMarketplace(fullText: string): Marketplace {
  const lower = fullText.toLowerCase();
  if (lower.includes("meesho") || lower.includes("fashnear")) return "meesho";
  if (lower.includes("flipkart") || lower.includes("ekart")) return "flipkart";
  if (
    lower.includes("amazon") ||
    lower.includes("atspl") ||
    lower.includes("asspl")
  ) {
    return "amazon";
  }
  if (lower.includes("snapdeal") || lower.includes("jasper infotech")) {
    return "snapdeal";
  }
  return "unknown";
}

function detectCourier(fullText: string): string {
  const patterns: [RegExp, string][] = [
    [/\bdelhivery\b/i, "Delhivery"],
    [/\bxpress\s*bees\b/i, "Xpressbees"],
    [/\bshadowfax\b/i, "Shadowfax"],
    [/\becom\s*express\b/i, "Ecom Express"],
    [/\bekart\b/i, "Ekart"],
    [/\bvalmo\b/i, "Valmo"],
    [/\bblue\s*dart\b/i, "Blue Dart"],
    [/\bdtdc\b/i, "DTDC"],
    [/\bamazon\s*transportation|\bats\b/i, "Amazon ATS"],
    [/\bindia\s*post\b/i, "India Post"],
  ];
  for (const [rx, label] of patterns) {
    if (rx.test(fullText)) return label;
  }
  return "Standard";
}

function detectPaymentType(fullText: string): "COD" | "PREPAID" | "UNKNOWN" {
  if (/\b(cod|cash\s*on\s*delivery)\b/i.test(fullText)) return "COD";
  if (/\bprepaid\b/i.test(fullText)) return "PREPAID";
  return "UNKNOWN";
}

function extractSkuAndQty(fullText: string): {
  sku: string;
  sizeText: string;
  quantity: number;
  orderId: string;
} {
  let sku = "";
  const skuMatch =
    fullText.match(/SKU\s*(?:ID|Code)?\s*[:\-]\s*([A-Za-z0-9._\-\/]+)/i) ??
    fullText.match(/\bSKU\b\s+([A-Za-z0-9._\-\/]{2,})/i);
  if (skuMatch?.[1]) {
    sku = skuMatch[1].trim();
  }

  let sizeText = "";
  const sizeMatch = fullText.match(
    /\bSize\s*[:\-]?\s*(Free\s*Size|[A-Za-z0-9\-]{1,10})\b/i
  );
  if (sizeMatch?.[1]) {
    sizeText = sizeMatch[1].trim();
  }

  let quantity = 1;
  const qtyMatch =
    fullText.match(/(?:Qty|Quantity)\s*[:\-]?\s*(\d{1,4})\b/i) ??
    fullText.match(/\b(\d{1,3})\s*Pcs\b/i);
  if (qtyMatch?.[1]) {
    const parsed = Number(qtyMatch[1]);
    if (Number.isInteger(parsed) && parsed > 0 && parsed < 10000) {
      quantity = parsed;
    }
  }

  let orderId = "";
  const orderMatch = fullText.match(
    /(?:Order\s*(?:ID|No\.?)|AWB(?:\s*No\.?)?)\s*[:#\-]?\s*([A-Za-z0-9\-]{6,})/i
  );
  if (orderMatch?.[1]) {
    orderId = orderMatch[1].trim();
  }

  return { sku, sizeText, quantity, orderId };
}

export function matchSkuToProducts(
  sku: string,
  products: Product[]
): { matchedProductName: string | null; isSkuMatched: boolean } {
  const clean = sku.trim().toLowerCase();
  if (!clean) return { matchedProductName: null, isSkuMatched: false };

  for (const p of products) {
    if (
      (p.skus ?? []).some((s) => s.trim().toLowerCase() === clean) ||
      p.name.trim().toLowerCase() === clean
    ) {
      return { matchedProductName: p.name, isSkuMatched: true };
    }
  }
  return { matchedProductName: null, isSkuMatched: false };
}

function computeContentRegions(
  runs: TextRun[],
  pageW: number,
  pageH: number,
  marketplace: Marketplace,
  fullText: string
): {
  trimmedBox: NormalizedBox;
  labelBox: NormalizedBox;
  invoiceBox: NormalizedBox | null;
  pageRole: AnalyzedPage["pageRole"];
} {
  if (runs.length === 0) {
    return {
      trimmedBox: { x: 0.02, y: 0.02, width: 0.96, height: 0.96 },
      labelBox: { x: 0.02, y: 0.02, width: 0.96, height: 0.48 },
      invoiceBox: { x: 0.02, y: 0.51, width: 0.96, height: 0.47 },
      pageRole: "label_and_invoice",
    };
  }

  let minX = pageW;
  let minY = pageH;
  let maxX = 0;
  let maxY = 0;
  for (const r of runs) {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.w);
    maxY = Math.max(maxY, r.y + r.h);
  }

  const padX = pageW * 0.02;
  const padY = pageH * 0.015;
  const trimmedBox = clampBox({
    x: (minX - padX) / pageW,
    y: (minY - padY) / pageH,
    width: (maxX - minX + padX * 2) / pageW,
    height: (maxY - minY + padY * 2) / pageH,
  });

  // Look for explicit Fold Here / Tax Invoice split marker
  const splitRun = runs.find((r) =>
    /(fold\s*here|tax\s*invoice|retail\s*invoice)/i.test(r.str)
  );
  const lowerText = fullText.toLowerCase();

  // Amazon separate invoice page detection
  if (
    marketplace === "amazon" &&
    lowerText.includes("tax invoice") &&
    !lowerText.includes("awb") &&
    !lowerText.includes("ship to")
  ) {
    return {
      trimmedBox,
      labelBox: trimmedBox,
      invoiceBox: trimmedBox,
      pageRole: "invoice",
    };
  }

  // Snapdeal side-by-side layout (landscape or wide page)
  if (marketplace === "snapdeal" && pageW > pageH) {
    const labelBox = clampBox({
      x: trimmedBox.x,
      y: trimmedBox.y,
      width: trimmedBox.width * 0.49,
      height: trimmedBox.height,
    });
    const invoiceBox = clampBox({
      x: trimmedBox.x + trimmedBox.width * 0.51,
      y: trimmedBox.y,
      width: trimmedBox.width * 0.49,
      height: trimmedBox.height,
    });
    return {
      trimmedBox,
      labelBox,
      invoiceBox,
      pageRole: "label_and_invoice",
    };
  }

  // Split horizontally at Fold Here / Tax Invoice if found in middle of page
  if (splitRun) {
    const splitRatioY = splitRun.y / pageH;
    if (splitRatioY > 0.25 && splitRatioY < 0.78) {
      const labelBox = clampBox({
        x: trimmedBox.x,
        y: trimmedBox.y,
        width: trimmedBox.width,
        height: splitRatioY - trimmedBox.y - 0.01,
      });
      const invoiceBox = clampBox({
        x: trimmedBox.x,
        y: splitRatioY,
        width: trimmedBox.width,
        height: trimmedBox.y + trimmedBox.height - splitRatioY,
      });
      return {
        trimmedBox,
        labelBox,
        invoiceBox,
        pageRole: "label_and_invoice",
      };
    }
  }

  // Marketplace-specific default label boxes
  if (marketplace === "flipkart") {
    return {
      trimmedBox,
      labelBox: clampBox({ x: 0.16, y: 0.02, width: 0.68, height: 0.46 }),
      invoiceBox: clampBox({ x: 0.03, y: 0.5, width: 0.94, height: 0.48 }),
      pageRole: "label_and_invoice",
    };
  }

  if (marketplace === "meesho") {
    return {
      trimmedBox,
      labelBox: clampBox({ x: 0.03, y: 0.02, width: 0.94, height: 0.46 }),
      invoiceBox: clampBox({ x: 0.03, y: 0.5, width: 0.94, height: 0.48 }),
      pageRole: "label_and_invoice",
    };
  }

  if (marketplace === "amazon") {
    return {
      trimmedBox,
      labelBox: trimmedBox,
      invoiceBox: null,
      pageRole: "label",
    };
  }

  return {
    trimmedBox,
    labelBox: trimmedBox,
    invoiceBox: null,
    pageRole: "label",
  };
}

export async function analyzeUploadedPdfs(
  files: File[],
  products: Product[],
  preferredPlatform: PlatformTab,
  onProgress: (
    done: number,
    total: number,
    stepIndex: 0 | 1 | 2 | 3,
    message: string
  ) => void
): Promise<{ loadedFiles: LoadedPdfFile[]; pages: AnalyzedPage[] }> {
  const pdfjs = await getPdfJs();
  const loadedFiles: LoadedPdfFile[] = [];
  const rawDocs: {
    fileId: string;
    name: string;
    bytes: Uint8Array;
    doc: import("pdfjs-dist").PDFDocumentProxy;
  }[] = [];

  let totalPages = 0;
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    try {
      const loadingTask = pdfjs.getDocument({ data: bytes.slice() });
      const doc = await loadingTask.promise;
      const fileId = `${Date.now()}-${i}-${file.name}`;
      totalPages += doc.numPages;
      rawDocs.push({ fileId, name: file.name, bytes, doc });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/password/i.test(msg)) {
        throw new Error(
          `"${file.name}" is encrypted/password-protected. Remove the password first and re-upload.`
        );
      }
      throw new Error(
        `"${file.name}" could not be read (${msg}). Ensure it is a valid PDF.`
      );
    }
  }

  const pages: AnalyzedPage[] = [];
  let donePages = 0;

  for (let fIdx = 0; fIdx < rawDocs.length; fIdx++) {
    const { fileId, name, bytes, doc } = rawDocs[fIdx];
    let textPageCount = 0;

    for (let pIdx = 0; pIdx < doc.numPages; pIdx++) {
      const page = await doc.getPage(pIdx + 1);
      const viewport = page.getViewport({ scale: 1 });
      const textContent = await page.getTextContent();

      const runs: TextRun[] = [];
      const textParts: string[] = [];

      for (const item of textContent.items) {
        if (!("str" in item) || !item.str.trim()) continue;
        const tx = pdfjs.Util.transform(viewport.transform, item.transform);
        const fontHeight = Math.hypot(tx[2], tx[3]) || item.height || 10;
        const x = tx[4];
        const y = tx[5] - fontHeight;
        const w = item.width || item.str.length * (fontHeight * 0.5);
        runs.push({ str: item.str, x, y, w, h: fontHeight });
        textParts.push(item.str);
      }

      if (runs.length > 0) textPageCount++;

      const fullText = textParts.join(" ");
      const marketplace =
        preferredPlatform === "auto"
          ? detectMarketplace(fullText)
          : preferredPlatform;
      const courier = detectCourier(fullText);
      const paymentType = detectPaymentType(fullText);
      const { sku, sizeText, quantity, orderId } = extractSkuAndQty(fullText);
      const { matchedProductName, isSkuMatched } = matchSkuToProducts(
        sku,
        products
      );

      const regions = computeContentRegions(
        runs,
        viewport.width,
        viewport.height,
        marketplace,
        fullText
      );

      pages.push({
        id: `${fileId}-p${pIdx}`,
        fileId,
        fileName: name,
        pageIndex: pIdx,
        globalIndex: pages.length,
        width: viewport.width,
        height: viewport.height,
        rotation: page.rotate % 360,
        marketplace,
        pageRole: regions.pageRole,
        sku,
        sizeText,
        matchedProductName,
        isSkuMatched,
        quantity,
        courier,
        paymentType,
        orderId,
        labelBox: regions.labelBox,
        invoiceBox: regions.invoiceBox,
        trimmedBox: regions.trimmedBox,
        manualBox: null,
        hasText: runs.length > 0,
      });

      donePages++;
      if (donePages % 8 === 0 || donePages === totalPages) {
        const ratio = donePages / Math.max(1, totalPages);
        const stepIndex: 0 | 1 | 2 | 3 =
          ratio < 0.35 ? 0 : ratio < 0.7 ? 1 : 2;
        onProgress(
          donePages,
          totalPages,
          stepIndex,
          `page ${donePages} of ${totalPages}`
        );
        // Yield to keep UI responsive for 500+ page batches
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }

    loadedFiles.push({
      id: fileId,
      name,
      bytes,
      pageCount: doc.numPages,
      isScannedWarning: textPageCount === 0,
    });
  }

  return { loadedFiles, pages };
}

export async function renderPageToDataUrl(
  fileBytes: Uint8Array,
  pageIndex: number,
  scale = 1.5
): Promise<string> {
  const pdfjs = await getPdfJs();
  const doc = await pdfjs.getDocument({ data: fileBytes.slice() }).promise;
  const page = await doc.getPage(pageIndex + 1);
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable.");

  await page.render({ canvasContext: ctx, viewport, canvas }).promise;
  return canvas.toDataURL("image/png");
}

export async function renderOutputThumbnails(
  pdfBytes: Uint8Array,
  maxThumbnails = 40
): Promise<{ pageNumber: number; dataUrl: string }[]> {
  const pdfjs = await getPdfJs();
  const doc = await pdfjs.getDocument({ data: pdfBytes.slice() }).promise;
  const count = Math.min(doc.numPages, maxThumbnails);
  const thumbs: { pageNumber: number; dataUrl: string }[] = [];

  for (let i = 0; i < count; i++) {
    const page = await doc.getPage(i + 1);
    const viewport = page.getViewport({ scale: 0.75 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    thumbs.push({ pageNumber: i + 1, dataUrl: canvas.toDataURL("image/png") });
    if ((i + 1) % 8 === 0) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  return thumbs;
}

export function sortAnalyzedPages(
  pages: AnalyzedPage[],
  sortOrder: SortOrder
): AnalyzedPage[] {
  if (sortOrder === "original") return pages;

  return [...pages].sort((a, b) => {
    switch (sortOrder) {
      case "sku":
        return (a.sku || "ZZZ").localeCompare(b.sku || "ZZZ");
      case "courier":
        return (a.courier || "ZZZ").localeCompare(b.courier || "ZZZ");
      case "cod_prepaid": {
        const rank = (t: AnalyzedPage["paymentType"]) =>
          t === "COD" ? 0 : t === "PREPAID" ? 1 : 2;
        return rank(a.paymentType) - rank(b.paymentType);
      }
      case "multi_qty":
        return b.quantity - a.quantity;
      default:
        return a.globalIndex - b.globalIndex;
    }
  });
}
