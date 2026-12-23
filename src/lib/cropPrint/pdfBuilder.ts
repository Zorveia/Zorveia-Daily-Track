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
  LoadedPdfFile,
  NormalizedBox,
  PaperSize,
  PrintMode,
  RatingCardSettings,
  StampOptions,
} from "@/lib/cropPrint/types";
import { getTodayString } from "@/lib/dateUtils";

const PT_PER_INCH = 72;
const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;

function getPaperConfig(paperSize: PaperSize): {
  width: number;
  height: number;
  cols: number;
  rows: number;
  isThermal: boolean;
} {
  switch (paperSize) {
    case "4x6":
      return {
        width: 4 * PT_PER_INCH,
        height: 6 * PT_PER_INCH,
        cols: 1,
        rows: 1,
        isThermal: true,
      };
    case "4x4":
      return {
        width: 4 * PT_PER_INCH,
        height: 4 * PT_PER_INCH,
        cols: 1,
        rows: 1,
        isThermal: true,
      };
    case "3x5":
      return {
        width: 3 * PT_PER_INCH,
        height: 5 * PT_PER_INCH,
        cols: 1,
        rows: 1,
        isThermal: true,
      };
    case "a4_1":
      return { width: A4_WIDTH, height: A4_HEIGHT, cols: 1, rows: 1, isThermal: false };
    case "a4_2":
      return { width: A4_WIDTH, height: A4_HEIGHT, cols: 1, rows: 2, isThermal: false };
    case "a4_4":
      return { width: A4_WIDTH, height: A4_HEIGHT, cols: 2, rows: 2, isThermal: false };
    case "a4_6":
      return { width: A4_WIDTH, height: A4_HEIGHT, cols: 2, rows: 3, isThermal: false };
    case "a4_8":
      return { width: A4_WIDTH, height: A4_HEIGHT, cols: 2, rows: 4, isThermal: false };
  }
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
  page.drawRectangle({
    x,
    y,
    width: boxW,
    height: boxH,
    color: rgb(0, 0, 0),
  });

  const starSpacing = boxW / 5;
  const radius = Math.min(starSpacing * 0.34, boxH * 0.34);
  const innerRadius = radius * 0.42;
  const cy = y + boxH / 2;

  for (let s = 0; s < 5; s++) {
    const cx = x + starSpacing * (s + 0.5);
    const pts: string[] = [];
    for (let i = 0; i < 10; i++) {
      const angle = (Math.PI / 2) + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? radius : innerRadius;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;
      pts.push(`${i === 0 ? "M" : "L"} ${px.toFixed(2)} ${py.toFixed(2)}`);
    }
    pts.push("Z");
    page.drawSvgPath(pts.join(" "), {
      x: 0,
      y: 0,
      color: rgb(1, 1, 1),
    });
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

  page.drawRectangle({
    x,
    y,
    width: size,
    height: size,
    color: rgb(1, 1, 1),
  });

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
  settings: RatingCardSettings,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const topStripH = Math.max(12, h * 0.14);
  const gap = 2;
  const boxH = h - topStripH - gap;

  // 1. Top bordered strip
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

  // 2. Main bordered box below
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
  const qrSize = Math.min(boxH - pad * 2, w * 0.32);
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
      drawVectorQr(page, settings.meeshoLink, qrX, qrY, qrSize);
    }
  } else {
    drawVectorQr(page, settings.meeshoLink, qrX, qrY, qrSize);
  }

  // Right column
  const rightX = qrX + qrSize + pad * 1.5;
  const rightW = x + w - pad - rightX;

  // Right top black bar
  const bannerH = Math.max(12, boxH * 0.2);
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

  // Right middle: heading + subheading + 5 stars box
  const starsW = Math.min(54, rightW * 0.32);
  const starsH = Math.max(11, boxH * 0.17);
  const textColW = rightW - starsW - 4;
  const midTopY = bannerY - 4;

  let headSize = Math.min(8, boxH * 0.11);
  while (
    headSize > 4.2 &&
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

  let subSize = Math.max(4, headSize * 0.85);
  while (
    subSize > 3.8 &&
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

  // Right bottom: return note
  const noteTopY = midTopY - headSize - subSize - 6;
  const noteBottomY = y + pad;
  const availNoteH = Math.max(8, noteTopY - noteBottomY);
  let noteSize = Math.min(6, availNoteH * 0.28);
  let noteLines = wrapText(settings.returnNote, fonts.regular, noteSize, rightW);
  while (noteSize > 3.5 && noteLines.length * (noteSize + 1.5) > availNoteH) {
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
    cursorY -= noteSize + 1.5;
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
  isMeeshoLabel: boolean;
}

export async function buildPrintReadyPdf(params: {
  loadedFiles: LoadedPdfFile[];
  pages: AnalyzedPage[];
  printMode: PrintMode;
  paperSize: PaperSize;
  autoRotate: boolean;
  showCutGuides: boolean;
  ratingCard: RatingCardSettings;
  stamp: StampOptions;
  onProgress?: (done: number, total: number, msg: string) => void;
}): Promise<BuildPrintPdfResult> {
  const {
    loadedFiles,
    pages,
    printMode,
    paperSize,
    autoRotate,
    showCutGuides,
    ratingCard,
    stamp,
    onProgress,
  } = params;

  const fileBytesMap = new Map<string, Uint8Array>();
  for (const f of loadedFiles) {
    fileBytesMap.set(f.id, f.bytes);
  }

  const loadedSrcDocs = new Map<string, PDFDocument>();
  for (const [id, bytes] of fileBytesMap.entries()) {
    loadedSrcDocs.set(id, await PDFDocument.load(bytes));
  }

  // Expand pages into RenderItems according to printMode
  const items: RenderItem[] = [];
  for (const p of pages) {
    const activeManual = p.manualBox;
    if (printMode === "original_trimmed") {
      items.push({
        analyzed: p,
        box: activeManual ?? p.trimmedBox,
        isMeeshoLabel: p.marketplace === "meesho" && p.pageRole !== "invoice",
      });
    } else if (printMode === "label_only") {
      if (p.pageRole === "invoice") continue;
      items.push({
        analyzed: p,
        box: activeManual ?? p.labelBox,
        isMeeshoLabel: p.marketplace === "meesho",
      });
    } else if (printMode === "invoice_only") {
      if (p.pageRole === "invoice") {
        items.push({
          analyzed: p,
          box: activeManual ?? p.trimmedBox,
          isMeeshoLabel: false,
        });
      } else if (p.invoiceBox) {
        items.push({
          analyzed: p,
          box: p.invoiceBox,
          isMeeshoLabel: false,
        });
      }
    } else {
      // label_invoice
      if (p.pageRole === "invoice") {
        items.push({
          analyzed: p,
          box: activeManual ?? p.trimmedBox,
          isMeeshoLabel: false,
        });
      } else {
        items.push({
          analyzed: p,
          box: activeManual ?? p.labelBox,
          isMeeshoLabel: p.marketplace === "meesho",
        });
        if (p.invoiceBox) {
          items.push({
            analyzed: p,
            box: p.invoiceBox,
            isMeeshoLabel: false,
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

  const paper = getPaperConfig(paperSize);
  const perPage = paper.cols * paper.rows;
  const pageMargin = paper.isThermal ? 6 : 12;
  const cellPad = paper.isThermal ? 2 : 6;
  const cellW = (paper.width - pageMargin * 2) / paper.cols;
  const cellH = (paper.height - pageMargin * 2) / paper.rows;
  const todayStr = getTodayString();

  let currentOutPage: PDFPage | null = null;

  for (let i = 0; i < items.length; i++) {
    const slotIdx = i % perPage;
    if (slotIdx === 0) {
      currentOutPage = outDoc.addPage([paper.width, paper.height]);
      // Draw cut guides on A4 multi-up
      if (!paper.isThermal && showCutGuides && perPage > 1) {
        for (let c = 1; c < paper.cols; c++) {
          const gx = pageMargin + c * cellW;
          currentOutPage.drawLine({
            start: { x: gx, y: pageMargin },
            end: { x: gx, y: paper.height - pageMargin },
            thickness: 0.5,
            dashArray: [3, 3],
            color: rgb(0.65, 0.65, 0.65),
          });
        }
        for (let r = 1; r < paper.rows; r++) {
          const gy = pageMargin + r * cellH;
          currentOutPage.drawLine({
            start: { x: pageMargin, y: gy },
            end: { x: paper.width - pageMargin, y: gy },
            thickness: 0.5,
            dashArray: [3, 3],
            color: rgb(0.65, 0.65, 0.65),
          });
        }
      }
    }

    const item = items[i];
    const srcDoc = loadedSrcDocs.get(item.analyzed.fileId);
    if (!srcDoc || !currentOutPage) continue;

    const srcPage = srcDoc.getPage(item.analyzed.pageIndex);
    const media = srcPage.getMediaBox();

    // Convert normalized top-left box to PDF bottom-left coordinates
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

    const col = slotIdx % paper.cols;
    const row = Math.floor(slotIdx / paper.cols);
    const slotX = pageMargin + col * cellW + cellPad;
    const slotY =
      paper.height - pageMargin - (row + 1) * cellH + cellPad;
    const availW = cellW - cellPad * 2;
    let availH = cellH - cellPad * 2;

    // Reserve safe strip for optional SKU/Qty/Date stamp
    const stampH = stamp.enabled ? 11 : 0;
    if (stampH > 0) {
      const parts: string[] = [];
      if (stamp.showSku) parts.push(`SKU: ${item.analyzed.sku || "N/A"}`);
      if (stamp.showQty) parts.push(`Qty: ${item.analyzed.quantity}`);
      if (stamp.showDate) parts.push(todayStr);
      const stampText = parts.join("  |  ");
      if (stampText) {
        currentOutPage.drawText(stampText, {
          x: slotX + 2,
          y: slotY + 2,
          size: 7.5,
          font: fonts.bold,
          color: rgb(0.1, 0.1, 0.1),
        });
      }
      availH -= stampH;
    }

    const labelStartY = slotY + stampH;

    // Reserve space for Meesho Rating / Thank You Card below label
    let cardH = 0;
    if (ratingCard.enabled && item.isMeeshoLabel) {
      cardH = Math.min(Math.max(58, availH * 0.25), 92);
      await drawRatingCardVector(
        outDoc,
        currentOutPage,
        fonts,
        ratingCard,
        slotX,
        labelStartY,
        availW,
        cardH
      );
      availH -= cardH + 4;
    }

    const labelAreaY = labelStartY + (cardH > 0 ? cardH + 4 : 0);
    const embW = embedded.width;
    const embH = embedded.height;

    const normalScale = Math.min(availW / embW, availH / embH);
    const rotatedScale = autoRotate
      ? Math.min(availW / embH, availH / embW)
      : 0;
    const shouldRotate = autoRotate && rotatedScale > normalScale * 1.15;

    if (shouldRotate) {
      const drawW = embW * rotatedScale;
      const drawH = embH * rotatedScale;
      const cx = slotX + (availW - drawH) / 2 + drawH;
      const cy = labelAreaY + (availH - drawW) / 2;
      currentOutPage.drawPage(embedded, {
        x: cx,
        y: cy,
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
        `Building PDF (${i + 1}/${items.length})...`
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  const bytes = await outDoc.save();
  return {
    bytes,
    outputPageCount: outDoc.getPageCount(),
    filename: `crop-print_${paperSize}_${todayStr}.pdf`,
  };
}
