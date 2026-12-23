export interface Purchase {
  id: string;
  purchase_date: string; // YYYY-MM-DD
  supplier_name: string;
  product_name: string;
  purchase_rate: number;
  quantity: number;
  amount: number;
  created_at: string;
}

export interface PurchaseInput {
  purchase_date: string;
  supplier_name: string;
  product_name: string;
  purchase_rate: number;
  quantity: number;
}

export type DatePreset =
  | "today"
  | "yesterday"
  | "this_week"
  | "this_month"
  | "all"
  | "custom";

export interface DateFilterState {
  preset: DatePreset;
  fromDate: string; // YYYY-MM-DD or "" when preset === "all"
  toDate: string; // YYYY-MM-DD or "" when preset === "all"
}

export type SortField =
  | "purchase_date"
  | "supplier_name"
  | "product_name"
  | "purchase_rate"
  | "quantity"
  | "amount";
export type SortDirection = "asc" | "desc";

export interface SortConfig {
  field: SortField;
  direction: SortDirection;
}

export interface Supplier {
  id: string;
  name: string;
  phone: string | null;
  notes: string | null;
  created_at: string;
}

export interface SupplierInput {
  name: string;
  phone: string | null;
  notes: string | null;
}

export interface Product {
  id: string;
  name: string;
  default_rate: number | null;
  default_supplier: string | null;
  skus?: string[];
  created_at: string;
}

export interface ProductInput {
  name: string;
  default_rate: number | null;
  default_supplier: string | null;
  skus?: string[];
}

export type ActiveTab = "purchases" | "suppliers" | "products" | "settings";

export interface GoogleDriveStatus {
  configured: boolean;
  connected: boolean;
  needsReconnect: boolean;
  email: string | null;
  folderId: string | null;
  folderName: string | null;
}

