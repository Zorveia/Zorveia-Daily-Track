import {
  PDFDocument,
  StandardFonts,
  degrees,
  rgb,
  type PDFPage,
} from "pdf-lib";
import QRCode from "qrcode";
import type {
  AnalyzedPage,
  LayoutOptions,
  LoadedPdfFile,
  NormalizedBox,
  PaperSize,
  PlatformRatingCardConfig,
  PrintMode,
  RatingCardSettingsByPlatform,
  StampOptions,
} from "@/lib/cropPrint/types";
import { getTodayString } from "@/lib/dateUtils";

const PT_PER_INCH = 72;
const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;

interface SlotRect {
  x: number;
  y: number;
  w: number;
  h: number;
  preferRotate?: boolean;
}

function getPaperDimensions(
  paperSize: PaperSize,
  fallbackW: number,
  fallbackH: number
): { width: number; height: number; isThermal: boolean; isA4: boolean } {
  switch (paperSize) {
    case "4x6":
      return { width: 4 * PT_PER_INCH, height: 6 * PT_PER_INCH, isThermal: true, isA4: false };
    case "4x4":
      return { width: 4 * PT_PER_INCH, height: 4 * PT_PER_INCH, isThermal: true, isA4: false };
    case "3x5":
      return { width: 3 * PT_PER_INCH, height: 5 * PT_PER_INCH, isThermal: true, isA4: false };
    case "original":
      return { width: fallbackW, height: fallbackH, isThermal: true, isA4: false };
    default:
      return { width: A4_WIDTH, height: A4_HEIGHT, isThermal: false, isA4: true };
  }
}

function getA4Slots(
  paperSize: PaperSize,
  margin: number,
  pad: number
): { slots: SlotRect[]; cols: number; rows: number } {
  const usableW = A4_WIDTH - margin * 2;
  const usableH = A4_HEIGHT - margin * 2;

  if (paperSize === "a4_smart") {
    // 6-up Smart fit: top 4 portrait (2x2) + bottom 2 rotated landscape (2x1)
    const topH = usableH * 0.66;
    const botH = usableH * 0.34;
    const colW = usableW / 2;
    const rowTopH = topH / 2;

    const slots: SlotRect[] = [
      { x: margin + pad, y: A4_HEIGHT - margin - rowTopH + pad, w: colW - pad * 2, h: rowTopH - pad * 2 },
      { x: margin + colW + pad, y: A4_HEIGHT - margin - rowTopH + pad, w: colW - pad * 2, h: rowTopH - pad * 2 },
      { x: margin + pad, y: A4_HEIGHT - margin - rowTopH * 2 + pad, w: colW - pad * 2, h: rowTopH - pad * 2 },
      { x: margin + colW + pad, y: A4_HEIGHT - margin - rowTopH * 2 + pad, w: colW - pad * 2, h: rowTopH - pad * 2 },
      { x: margin + pad, y: margin + pad, w: colW - pad * 2, h: botH - pad * 2, preferRotate: true },
      { x: margin + colW + pad, y: margin + pad, w: colW - pad * 2, h: botH - pad * 2, preferRotate: true },
    ];
    return { slots, cols: 2, rows: 3 };
  }

  const gridMap: Record<string, { cols: number; rows: number }> = {
    a4_1: { cols: 1, rows: 1 },
    a4_2: { cols: 1, rows: 2 },
    a4_4: { cols: 2, rows: 2 },
    a4_6: { cols: 2, rows: 3 },
    a4_8: { cols: 2, rows: 4 },
  };
  const { cols, rows } = gridMap[paperSize] ?? { cols: 2, rows: 2 };
  const cellW = usableW / cols;
  const cellH = usableH / rows;
  const slots: SlotRect[] = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      slots.push({
        x: margin + c * cellW + pad,
        y: A4_HEIGHT - margin - (r + 1) * cellH + pad,
        w: cellW - pad * 2,
        h: cellH - pad * 2,
      });
    }
  }
  return { slots, cols, rows };
}

interface VectorFonts {
  regular: Awaited<ReturnType<PDFDocument["embedFont"]>>;
  bold: Awaited<ReturnType<PDFDocument["embedFont"]>>;
  boldOblique: Awaited<ReturnType<PDFDocument["embedFont"]>>;
}

function drawFiveStarsVector(
  page: PDFPage,
  x: number,
  y: number,
  boxW: number,
  boxH: number
) {
  page.drawRectangle({ x, y, width: boxW, height: boxH, color: rgb(0, 0, 0) });

  const starSpacing = boxW / 5;
  const radius = Math.min(starSpacing * 0.34, boxH * 0.34);
  const innerRadius = radius * 0.42;
  const cy = y + boxH / 2;

  for (let s = 0; s < 5; s++) {
    const cx = x + starSpacing * (s + 0.5);
    const pts: string[] = [];
    for (let i = 0; i < 10; i++) {
      const angle = Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? radius : innerRadius;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;
      pts.push(`${i === 0 ? "M" : "L"} ${px.toFixed(2)} ${py.toFixed(2)}`);
    }
    pts.push("Z");
    page.drawSvgPath(pts.join(" "), { x: 0, y: 0, color: rgb(1, 1, 1) });
  }
}

function drawVectorQr(
  page: PDFPage,
  link: string,
  x: number,
  y: number,
  size: number
) {
  const qr = QRCode.create(link || "https://meesho.com", {
    errorCorrectionLevel: "M",
  });
  const count = qr.modules.size;
  const quiet = 1;
  const moduleSize = size / (count + quiet * 2);

  page.drawRectangle({ x, y, width: size, height: size, color: rgb(1, 1, 1) });

  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qr.modules.get(r, c)) {
        page.drawRectangle({
          x: x + (c + quiet) * moduleSize,
          y: y + size - (r + 1 + quiet) * moduleSize,
          width: moduleSize + 0.05,
          height: moduleSize + 0.05,
          color: rgb(0, 0, 0),
        });
      }
    }
  }
}

function wrapText(
  text: string,
  font: VectorFonts["regular"],
  fontSize: number,
  maxWidth: number
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

async function drawRatingCardVector(
  outDoc: PDFDocument,
  page: PDFPage,
  fonts: VectorFonts,
  settings: PlatformRatingCardConfig,
  enlargeQr: boolean,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const topStripH = Math.max(11, h * 0.14);
  const gap = 2;
  const boxH = h - topStripH - gap;

  page.drawRectangle({
    x,
    y: y + boxH + gap,
    width: w,
    height: topStripH,
    borderColor: rgb(0, 0, 0),
    borderWidth: 0.9,
    color: rgb(1, 1, 1),
  });
  const stripText = "QUALITY PRODUCTS - SAFE PACKAGING - BEST SERVICE";
  let stripSize = Math.min(8, topStripH * 0.56);
  while (
    stripSize > 4 &&
    fonts.bold.widthOfTextAtSize(stripText, stripSize) > w - 8
  ) {
    stripSize -= 0.3;
  }
  const stripTextW = fonts.bold.widthOfTextAtSize(stripText, stripSize);
  page.drawText(stripText, {
    x: x + (w - stripTextW) / 2,
    y: y + boxH + gap + (topStripH - stripSize) / 2 + 1,
    size: stripSize,
    font: fonts.bold,
    color: rgb(0, 0, 0),
  });

  page.drawRectangle({
    x,
    y,
    width: w,
    height: boxH,
    borderColor: rgb(0, 0, 0),
    borderWidth: 0.9,
    color: rgb(1, 1, 1),
  });

  const pad = 4;
  const maxQrFrac = enlargeQr ? 0.36 : 0.3;
  const qrSize = Math.min(boxH - pad * 2, w * maxQrFrac);
  const qrX = x + pad;
  const qrY = y + (boxH - qrSize) / 2;

  if (settings.customQrDataUrl) {
    try {
      const res = await fetch(settings.customQrDataUrl);
      const buf = await res.arrayBuffer();
      const img = settings.customQrDataUrl.includes("image/png")
        ? await outDoc.embedPng(buf)
        : await outDoc.embedJpg(buf);
      page.drawImage(img, { x: qrX, y: qrY, width: qrSize, height: qrSize });
    } catch {
      drawVectorQr(page, settings.link, qrX, qrY, qrSize);
    }
  } else {
    drawVectorQr(page, settings.link, qrX, qrY, qrSize);
  }

  const rightX = qrX + qrSize + pad * 1.4;
  const rightW = x + w - pad - rightX;

  const bannerH = Math.max(11, boxH * 0.2);
  const bannerY = y + boxH - pad - bannerH;
  page.drawRectangle({
    x: rightX,
    y: bannerY,
    width: rightW,
    height: bannerH,
    color: rgb(0, 0, 0),
  });
  const bannerText = "THANK YOU FOR SHOPPING WITH US";
  let bannerSize = Math.min(8.5, bannerH * 0.56);
  while (
    bannerSize > 4 &&
    fonts.boldOblique.widthOfTextAtSize(bannerText, bannerSize) > rightW - 6
  ) {
    bannerSize -= 0.3;
  }
  const bannerTextW = fonts.boldOblique.widthOfTextAtSize(
    bannerText,
    bannerSize
  );
  page.drawText(bannerText, {
    x: rightX + (rightW - bannerTextW) / 2,
    y: bannerY + (bannerH - bannerSize) / 2 + 1,
    size: bannerSize,
    font: fonts.boldOblique,
    color: rgb(1, 1, 1),
  });

  const starsW = Math.min(54, rightW * 0.32);
  const starsH = Math.max(10, boxH * 0.17);
  const textColW = rightW - starsW - 4;
  const midTopY = bannerY - 4;

  let headSize = Math.min(8, boxH * 0.11);
  while (
    headSize > 4 &&
    fonts.bold.widthOfTextAtSize(settings.heading, headSize) > textColW
  ) {
    headSize -= 0.3;
  }
  page.drawText(settings.heading, {
    x: rightX,
    y: midTopY - headSize,
    size: headSize,
    font: fonts.bold,
    color: rgb(0, 0, 0),
  });

  let subSize = Math.max(3.8, headSize * 0.85);
  while (
    subSize > 3.6 &&
    fonts.bold.widthOfTextAtSize(settings.subheading, subSize) > textColW
  ) {
    subSize -= 0.25;
  }
  page.drawText(settings.subheading, {
    x: rightX,
    y: midTopY - headSize - subSize - 2,
    size: subSize,
    font: fonts.bold,
    color: rgb(0, 0, 0),
  });

  drawFiveStarsVector(
    page,
    rightX + rightW - starsW,
    midTopY - starsH,
    starsW,
    starsH
  );

  const noteTopY = midTopY - headSize - subSize - 5;
  const noteBottomY = y + pad;
  const availNoteH = Math.max(8, noteTopY - noteBottomY);
  let noteSize = Math.min(6, availNoteH * 0.28);
  let noteLines = wrapText(settings.returnNote, fonts.regular, noteSize, rightW);
  while (noteSize > 3.3 && noteLines.length * (noteSize + 1.4) > availNoteH) {
    noteSize -= 0.3;
    noteLines = wrapText(settings.returnNote, fonts.regular, noteSize, rightW);
  }

  let cursorY = noteTopY - noteSize;
  for (const line of noteLines) {
    if (cursorY < noteBottomY) break;
    page.drawText(line, {
      x: rightX,
      y: cursorY,
      size: noteSize,
      font: fonts.regular,
      color: rgb(0, 0, 0),
    });
    cursorY -= noteSize + 1.4;
  }
}

export interface BuildPrintPdfResult {
  bytes: Uint8Array;
  outputPageCount: number;
  filename: string;
}

interface RenderItem {
  analyzed: AnalyzedPage;
  box: NormalizedBox;
  isLabelSlot: boolean;
}

export async function buildPrintReadyPdf(params: {
  loadedFiles: LoadedPdfFile[];
  pages: AnalyzedPage[];
  printMode: PrintMode;
  paperSize: PaperSize;
  layout: LayoutOptions;
  ratingCards: RatingCardSettingsByPlatform;
  fallbackRatingPlatform?: Exclude<
    keyof RatingCardSettingsByPlatform,
    never
  >;
  stamp: StampOptions;
  onProgress?: (done: number, total: number, msg: string) => void;
}): Promise<BuildPrintPdfResult> {
  const {
    loadedFiles,
    pages,
    printMode,
    paperSize,
    layout,
    ratingCards,
    fallbackRatingPlatform = "meesho",
    stamp,
    onProgress,
  } = params;

  const loadedSrcDocs = new Map<string, PDFDocument>();
  for (const f of loadedFiles) {
    loadedSrcDocs.set(f.id, await PDFDocument.load(f.bytes));
  }

  const items: RenderItem[] = [];
  for (const p of pages) {
    const activeManual = p.manualBox;
    if (printMode === "original_trimmed") {
      items.push({
        analyzed: p,
        box: activeManual ?? p.trimmedBox,
        isLabelSlot: p.pageRole !== "invoice",
      });
    } else if (printMode === "label_only") {
      if (p.pageRole === "invoice") continue;
      items.push({
        analyzed: p,
        box: activeManual ?? p.labelBox,
        isLabelSlot: true,
      });
    } else if (printMode === "invoice_only") {
      if (p.pageRole === "invoice") {
        items.push({
          analyzed: p,
          box: activeManual ?? p.trimmedBox,
          isLabelSlot: false,
        });
      } else if (p.invoiceBox) {
        items.push({
          analyzed: p,
          box: p.invoiceBox,
          isLabelSlot: false,
        });
      }
    } else {
      if (p.pageRole === "invoice") {
        items.push({
          analyzed: p,
          box: activeManual ?? p.trimmedBox,
          isLabelSlot: false,
        });
      } else {
        items.push({
          analyzed: p,
          box: activeManual ?? p.labelBox,
          isLabelSlot: true,
        });
        if (p.invoiceBox) {
          items.push({
            analyzed: p,
            box: p.invoiceBox,
            isLabelSlot: false,
          });
        }
      }
    }
  }

  const outDoc = await PDFDocument.create();
  const fonts: VectorFonts = {
    regular: await outDoc.embedFont(StandardFonts.Helvetica),
    bold: await outDoc.embedFont(StandardFonts.HelveticaBold),
    boldOblique: await outDoc.embedFont(StandardFonts.HelveticaBoldOblique),
  };

  const effectivePaper: PaperSize =
    layout.smartFit && paperSize.startsWith("a4_") ? "a4_smart" : paperSize;
  const paper = getPaperDimensions(
    effectivePaper,
    items[0]?.analyzed.width ?? A4_WIDTH,
    items[0]?.analyzed.height ?? A4_HEIGHT
  );

  const pageMargin = layout.removeMargins
    ? 0
    : paper.isThermal
      ? 4
      : 10;
  const cellPad = layout.removeMargins ? 0 : paper.isThermal ? 2 : 5;

  const a4Config = paper.isA4
    ? getA4Slots(effectivePaper, pageMargin, cellPad)
    : null;
  const perPage = a4Config ? a4Config.slots.length : 1;
  const todayStr = getTodayString();
  const hasStampText =
    stamp.showSkuSizeQty ||
    stamp.showDate ||
    stamp.customText.trim().length > 0;

  let currentOutPage: PDFPage | null = null;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const srcDoc = loadedSrcDocs.get(item.analyzed.fileId);
    if (!srcDoc) continue;

    const srcPage = srcDoc.getPage(item.analyzed.pageIndex);
    const media = srcPage.getMediaBox();

    const cropLeft = media.x + item.box.x * media.width;
    const cropRight = media.x + (item.box.x + item.box.width) * media.width;
    const cropTop = media.y + (1 - item.box.y) * media.height;
    const cropBottom =
      media.y + (1 - (item.box.y + item.box.height)) * media.height;

    const embedded = await outDoc.embedPage(srcPage, {
      left: cropLeft,
      bottom: cropBottom,
      right: cropRight,
      top: cropTop,
    });

    const slotIdx = i % perPage;
    if (slotIdx === 0) {
      const pageW =
        effectivePaper === "original"
          ? embedded.width + pageMargin * 2
          : paper.width;
      const pageH =
        effectivePaper === "original"
          ? embedded.height + pageMargin * 2
          : paper.height;
      currentOutPage = outDoc.addPage([pageW, pageH]);

      if (paper.isA4 && layout.cutGuides && a4Config && perPage > 1) {
        if (effectivePaper === "a4_smart") {
          const usableW = A4_WIDTH - pageMargin * 2;
          const usableH = A4_HEIGHT - pageMargin * 2;
          const gx = pageMargin + usableW / 2;
          currentOutPage.drawLine({
            start: { x: gx, y: pageMargin },
            end: { x: gx, y: A4_HEIGHT - pageMargin },
            thickness: 0.5,
            dashArray: [3, 3],
            color: rgb(0.65, 0.65, 0.65),
          });
          for (const yFrac of [0.34, 0.67]) {
            const gy = pageMargin + usableH * yFrac;
            currentOutPage.drawLine({
              start: { x: pageMargin, y: gy },
              end: { x: A4_WIDTH - pageMargin, y: gy },
              thickness: 0.5,
              dashArray: [3, 3],
              color: rgb(0.65, 0.65, 0.65),
            });
          }
        } else {
          const cellW = (A4_WIDTH - pageMargin * 2) / a4Config.cols;
          const cellH = (A4_HEIGHT - pageMargin * 2) / a4Config.rows;
          for (let c = 1; c < a4Config.cols; c++) {
            const gx = pageMargin + c * cellW;
            currentOutPage.drawLine({
              start: { x: gx, y: pageMargin },
              end: { x: gx, y: A4_HEIGHT - pageMargin },
              thickness: 0.5,
              dashArray: [3, 3],
              color: rgb(0.65, 0.65, 0.65),
            });
          }
          for (let r = 1; r < a4Config.rows; r++) {
            const gy = pageMargin + r * cellH;
            currentOutPage.drawLine({
              start: { x: pageMargin, y: gy },
              end: { x: A4_WIDTH - pageMargin, y: gy },
              thickness: 0.5,
              dashArray: [3, 3],
              color: rgb(0.65, 0.65, 0.65),
            });
          }
        }
      }
    }

    if (!currentOutPage) continue;

    const slot: SlotRect = a4Config
      ? a4Config.slots[slotIdx]
      : {
          x: pageMargin + cellPad,
          y: pageMargin + cellPad,
          w: currentOutPage.getWidth() - (pageMargin + cellPad) * 2,
          h: currentOutPage.getHeight() - (pageMargin + cellPad) * 2,
        };

    let availH = slot.h;
    const slotX = slot.x;
    const slotY = slot.y;
    const availW = slot.w;

    // Highlight multi-qty orders with crisp border + badge
    if (stamp.highlightMultiQty && item.analyzed.quantity > 1 && item.isLabelSlot) {
      currentOutPage.drawRectangle({
        x: slotX,
        y: slotY,
        width: availW,
        height: availH,
        borderColor: rgb(0, 0, 0),
        borderWidth: 1.5,
      });
    }

    // Reserve safe strip for SKU, size, qty, date, custom text
    const stampH = hasStampText && item.isLabelSlot ? 11 : 0;
    if (stampH > 0) {
      const parts: string[] = [];
      if (stamp.showSkuSizeQty) {
        const sizePart = item.analyzed.sizeText
          ? ` (${item.analyzed.sizeText})`
          : "";
        parts.push(
          `SKU: ${item.analyzed.sku || "N/A"}${sizePart} | Qty: ${item.analyzed.quantity}`
        );
      }
      if (stamp.showDate) parts.push(todayStr);
      if (stamp.customText.trim()) parts.push(stamp.customText.trim());
      const stampText = parts.join("  •  ");
      if (stampText) {
        currentOutPage.drawText(stampText, {
          x: slotX + 3,
          y: slotY + 2.5,
          size: 7,
          font: fonts.bold,
          color: rgb(0.05, 0.05, 0.05),
        });
      }
      availH -= stampH;
    }

    const labelStartY = slotY + stampH;

    // Platform-specific Rating / Thank You Card (72% label / 28% card on 4x6)
    const platformKey =
      item.analyzed.marketplace !== "unknown"
        ? item.analyzed.marketplace
        : fallbackRatingPlatform;
    const platformCard = ratingCards[platformKey];
    let cardH = 0;

    if (platformCard?.enabled && item.isLabelSlot) {
      cardH = Math.min(Math.max(54, availH * 0.28), 115);
      await drawRatingCardVector(
        outDoc,
        currentOutPage,
        fonts,
        platformCard,
        layout.enlargeQr,
        slotX + 1,
        labelStartY + 1,
        availW - 2,
        cardH - 2
      );
      availH -= cardH + 2;
    }

    const labelAreaY = labelStartY + (cardH > 0 ? cardH + 2 : 0);
    const embW = embedded.width;
    const embH = embedded.height;

    const normalScale = Math.min(availW / embW, availH / embH);
    const rotatedScale =
      layout.autoRotate || slot.preferRotate
        ? Math.min(availW / embH, availH / embW)
        : 0;
    const shouldRotate =
      Boolean(slot.preferRotate) ||
      (layout.autoRotate && rotatedScale > normalScale * 1.15);

    if (shouldRotate) {
      const scale = rotatedScale || normalScale;
      const drawW = embW * scale;
      const drawH = embH * scale;
      currentOutPage.drawPage(embedded, {
        x: slotX + (availW - drawH) / 2 + drawH,
        y: labelAreaY + (availH - drawW) / 2,
        width: drawW,
        height: drawH,
        rotate: degrees(90),
      });
    } else {
      const drawW = embW * normalScale;
      const drawH = embH * normalScale;
      currentOutPage.drawPage(embedded, {
        x: slotX + (availW - drawW) / 2,
        y: labelAreaY + (availH - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }

    if (onProgress && ((i + 1) % 15 === 0 || i + 1 === items.length)) {
      onProgress(
        i + 1,
        items.length,
        `Building print-ready PDF (${i + 1}/${items.length})...`
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  const bytes = await outDoc.save();
  return {
    bytes,
    outputPageCount: outDoc.getPageCount(),
    filename: `zorveia-labels_${effectivePaper}_${todayStr}.pdf`,
  };
}
