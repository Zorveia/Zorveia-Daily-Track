export type Marketplace =
  | "meesho"
  | "flipkart"
  | "amazon"
  | "snapdeal"
  | "unknown";

export type PlatformTab = "auto" | Exclude<Marketplace, "unknown">;

export type PrintMode =
  | "label_only"
  | "label_invoice"
  | "invoice_only"
  | "original_trimmed";

export type PaperSize =
  | "4x6"
  | "4x4"
  | "3x5"
  | "a4_1"
  | "a4_2"
  | "a4_4"
  | "a4_6"
  | "a4_smart"
  | "a4_8"
  | "original";

export type SortOrder =
  | "original"
  | "sku"
  | "courier"
  | "cod_prepaid"
  | "multi_qty";

/** Normalized 0..1 box using top-left origin for intuitive UI & PDF mapping */
export interface NormalizedBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LoadedPdfFile {
  id: string;
  name: string;
  bytes: Uint8Array;
  pageCount: number;
  isScannedWarning: boolean;
}

export interface AnalyzedPage {
  id: string;
  fileId: string;
  fileName: string;
  pageIndex: number; // 0-based inside file
  globalIndex: number; // 0-based across all merged files
  width: number; // PDF points
  height: number; // PDF points
  rotation: number; // 0 | 90 | 180 | 270
  marketplace: Marketplace;
  pageRole: "label" | "invoice" | "label_and_invoice" | "unknown";
  sku: string;
  sizeText: string;
  matchedProductName: string | null;
  isSkuMatched: boolean;
  quantity: number;
  courier: string;
  paymentType: "COD" | "PREPAID" | "UNKNOWN";
  orderId: string;
  labelBox: NormalizedBox;
  invoiceBox: NormalizedBox | null;
  trimmedBox: NormalizedBox;
  manualBox: NormalizedBox | null;
  hasText: boolean;
}

export interface PlatformRatingCardConfig {
  enabled: boolean;
  link: string;
  heading: string;
  subheading: string;
  returnNote: string;
  customQrDataUrl: string | null;
}

export type RatingCardSettingsByPlatform = Record<
  Exclude<Marketplace, "unknown">,
  PlatformRatingCardConfig
>;

const DEFAULT_RETURN_NOTE =
  "BEFORE RETURNING: Please Scan QR Code or Contact Us for Quick Support.\nKindly Return Only Damaged, Defective or Wrong Products.";

export const DEFAULT_RATING_CARD_BY_PLATFORM: RatingCardSettingsByPlatform = {
  meesho: {
    enabled: false,
    link: "https://meesho.com",
    heading: "RATE US 5 STARS ON MEESHO",
    subheading: "YOUR SUPPORT MATTERS!",
    returnNote: DEFAULT_RETURN_NOTE,
    customQrDataUrl: null,
  },
  flipkart: {
    enabled: false,
    link: "https://flipkart.com",
    heading: "RATE US 5 STARS ON FLIPKART",
    subheading: "YOUR SUPPORT MATTERS!",
    returnNote: DEFAULT_RETURN_NOTE,
    customQrDataUrl: null,
  },
  amazon: {
    enabled: false,
    link: "https://amazon.in",
    heading: "THANK YOU FOR YOUR ORDER",
    subheading: "YOUR SUPPORT MATTERS!",
    returnNote: DEFAULT_RETURN_NOTE,
    customQrDataUrl: null,
  },
  snapdeal: {
    enabled: false,
    link: "https://snapdeal.com",
    heading: "RATE US 5 STARS ON SNAPDEAL",
    subheading: "YOUR SUPPORT MATTERS!",
    returnNote: DEFAULT_RETURN_NOTE,
    customQrDataUrl: null,
  },
};

export interface StampOptions {
  showSkuSizeQty: boolean;
  highlightMultiQty: boolean;
  showDate: boolean;
  customText: string;
}

export interface LayoutOptions {
  autoRotate: boolean;
  smartFit: boolean;
  removeMargins: boolean;
  enlargeQr: boolean;
  cutGuides: boolean;
}
