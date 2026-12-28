export type ProductCategory =
  | 'CPU'
  | 'Mainboard'
  | 'RAM'
  | 'VGA'
  | 'SSD/HDD'
  | 'PSU'
  | 'Case'
  | 'Tản nhiệt'
  | 'Laptop'
  | 'Màn hình'
  | 'Gaming Gear'
  | 'Phụ kiện';

export const PRODUCT_CATEGORIES: ProductCategory[] = [
  'CPU',
  'Mainboard',
  'RAM',
  'VGA',
  'SSD/HDD',
  'PSU',
  'Case',
  'Tản nhiệt',
  'Laptop',
  'Màn hình',
  'Gaming Gear',
  'Phụ kiện',
];

export interface HardwareSpecs {
  socket?: string;           // LGA1700, LGA1200, LGA1851, AM4, AM5
  chipset?: string;          // H610, B760, Z790, B550, B650...
  ramType?: 'DDR4' | 'DDR5' | 'DDR3' | '';
  ramSlots?: number;         // For Mainboard: 2 or 4
  ramSticks?: number;        // For RAM kit: 1 or 2
  ramGb?: number;            // Total GB per SKU
  maxRamGb?: number;         // Max GB supported by Mainboard
  formFactor?: 'ATX' | 'mATX' | 'ITX' | 'E-ATX' | '';
  tdpWatts?: number;         // CPU / VGA power draw
  psuWatts?: number;         // PSU rated wattage
  hasIGPU?: boolean;         // Does CPU have integrated graphics?
  storageInterface?: string; // NVMe PCIe 4.0, NVMe PCIe 3.0, SATA
  gpuLengthMm?: number;      // GPU length
  maxGpuLengthMm?: number;   // Case clearance
  coolerHeightMm?: number;
  maxCoolerHeightMm?: number;
  summary?: string;          // Short specs summary for invoice/quote
}

export interface Product {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  category: ProductCategory;
  brand: string;
  unit: string;
  costPrice: number;         // Weighted avg cost in integer VND
  sellPrice: number;         // Retail price in integer VND
  wholesalePrice: number;    // Dealer/wholesale price in integer VND
  vatRate: number;           // 0, 8, or 10
  stock: number;             // On-hand quantity
  minStock: number;          // Low-stock alert threshold
  warrantyMonths: number;
  imageUrl: string;          // Compressed Data URL or HTTPS image URL
  specs: HardwareSpecs;
  serials: string[];         // Available serial numbers in stock
  status: 'active' | 'inactive';
  notes: string;
  updatedAt: string;
}

export interface OrderLineItem {
  productId: string;
  sku: string;
  name: string;
  category: ProductCategory;
  unit: string;
  quantity: number;
  unitPrice: number;
  costPriceSnapshot: number; // Cost at time of sale for accurate profit reporting
  discountType: 'vnd' | 'percent';
  discountValue: number;
  vatRate: number;
  warrantyMonths: number;
  serials: string[];
}

export type PaymentMethod = 'cash' | 'transfer' | 'card' | 'mixed' | 'debt';

export interface Order {
  id: string;
  code: string;              // HD00001
  createdAt: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  items: OrderLineItem[];
  subtotal: number;
  itemDiscountTotal: number;
  orderDiscountType: 'vnd' | 'percent';
  orderDiscountValue: number;
  orderDiscountAmount: number;
  taxTotal: number;
  shippingFee: number;
  grandTotal: number;
  costTotal: number;
  grossProfit: number;
  paidCash: number;
  paidTransfer: number;
  paidCard: number;
  paidAmount: number;
  debtAmount: number;
  changeAmount: number;
  paymentMethod: PaymentMethod;
  status: 'completed' | 'cancelled';
  notes: string;
  createdBy: string;
}

export interface Quotation {
  id: string;
  code: string;              // BG00001
  title: string;
  createdAt: string;
  validUntil: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  items: OrderLineItem[];
  orderDiscountType: 'vnd' | 'percent';
  orderDiscountValue: number;
  shippingFee: number;
  grandTotal: number;
  costTotal: number;
  grossProfit: number;
  estimatedWattage: number;
  aiPrompt?: string;
  status: 'draft' | 'sent' | 'converted';
  notes: string;
}

export interface Customer {
  id: string;
  code: string;              // KH00001
  name: string;
  phone: string;
  email: string;
  address: string;
  type: 'retail' | 'wholesale' | 'company';
  taxCode: string;
  totalSpent: number;
  debt: number;              // Receivable amount customer owes shop
  points: number;
  notes: string;
  createdAt: string;
}

export interface Supplier {
  id: string;
  code: string;              // NCC00001
  name: string;
  phone: string;
  email: string;
  address: string;
  taxCode: string;
  totalPurchased: number;
  debt: number;              // Payable amount shop owes supplier
  notes: string;
  createdAt: string;
}

export interface PurchaseLineItem {
  productId: string;
  sku: string;
  name: string;
  quantity: number;
  unitCost: number;
  vatRate: number;
  serials: string[];
}

export interface PurchaseOrder {
  id: string;
  code: string;              // PN00001
  createdAt: string;
  supplierId: string;
  supplierName: string;
  items: PurchaseLineItem[];
  subtotal: number;
  taxTotal: number;
  discountAmount: number;
  grandTotal: number;
  paidAmount: number;
  debtAmount: number;
  paymentMethod: 'cash' | 'transfer';
  notes: string;
}

export interface WarrantyRecord {
  id: string;
  code: string;              // BH00001
  serial: string;
  productId: string;
  productName: string;
  orderCode: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  soldDate: string;
  warrantyUntil: string;
  issueDescription: string;
  resolutionNotes: string;
  serviceFee: number;
  status: 'sold' | 'received' | 'sent_brand' | 'ready' | 'returned';
  updatedAt: string;
}

export interface CashbookEntry {
  id: string;
  code: string;              // PT00001 / PC00001
  type: 'receipt' | 'payment';
  category: string;          // Bán hàng, Thu nợ, Nhập hàng, Trả nợ NCC, Thuê mặt bằng, Lương, Điện nước, Khác
  amount: number;
  paymentMethod: 'cash' | 'transfer';
  relatedCode: string;
  partyName: string;
  notes: string;
  createdAt: string;
}

export interface StoreSettings {
  storeName: string;
  storePhone: string;
  storeAddress: string;
  storeTaxCode: string;
  bankName: string;
  bankAccount: string;
  bankHolder: string;
  defaultVatRate: number;
  invoiceFooter: string;
  autoSyncSeconds: number;   // 0 = manual, 30, 60
  currencyUnit: string;
}

export type StaffRole = 'owner' | 'manager' | 'sales' | 'warehouse' | 'custom';

export interface StaffPermissions {
  canViewProducts: boolean;
  canViewCostPrice: boolean;
  canEditProducts: boolean;
  canCreatePurchase: boolean;
  canSellPos: boolean;
  canUseAiBuilder: boolean;
  canManageQuotations: boolean;
  canViewOrders: boolean;
  canCancelOrders: boolean;
  canManageWarranty: boolean;
  canManagePartners: boolean;
  canManageCashbook: boolean;
  canViewReports: boolean;
  canManageSettings: boolean;
}

export interface StaffMember {
  id: string;
  name: string;
  email: string;             // Google email for remote login auto-detection
  phone: string;
  role: StaffRole;
  pin: string;               // Optional 4-digit PIN for quick shift switching at counter
  permissions: StaffPermissions;
  active: boolean;
  notes: string;
  createdAt: string;
}

export const ROLE_LABELS: Record<StaffRole, string> = {
  owner: 'Chủ cửa hàng',
  manager: 'Quản lý',
  sales: 'Nhân viên bán hàng',
  warehouse: 'Nhân viên kho',
  custom: 'Tùy chỉnh riêng',
};

export const ALL_PERMISSIONS_OWNER: StaffPermissions = {
  canViewProducts: true,
  canViewCostPrice: true,
  canEditProducts: true,
  canCreatePurchase: true,
  canSellPos: true,
  canUseAiBuilder: true,
  canManageQuotations: true,
  canViewOrders: true,
  canCancelOrders: true,
  canManageWarranty: true,
  canManagePartners: true,
  canManageCashbook: true,
  canViewReports: true,
  canManageSettings: true,
};

export const DEFAULT_ROLE_PERMISSIONS: Record<StaffRole, StaffPermissions> = {
  owner: { ...ALL_PERMISSIONS_OWNER },
  manager: {
    ...ALL_PERMISSIONS_OWNER,
    canManageSettings: false,
  },
  sales: {
    canViewProducts: true,
    canViewCostPrice: false,
    canEditProducts: false,
    canCreatePurchase: false,
    canSellPos: true,
    canUseAiBuilder: true,
    canManageQuotations: true,
    canViewOrders: true,
    canCancelOrders: false,
    canManageWarranty: true,
    canManagePartners: true,
    canManageCashbook: false,
    canViewReports: false,
    canManageSettings: false,
  },
  warehouse: {
    canViewProducts: true,
    canViewCostPrice: false,
    canEditProducts: true,
    canCreatePurchase: true,
    canSellPos: false,
    canUseAiBuilder: false,
    canManageQuotations: false,
    canViewOrders: false,
    canCancelOrders: false,
    canManageWarranty: true,
    canManagePartners: false,
    canManageCashbook: false,
    canViewReports: false,
    canManageSettings: false,
  },
  custom: {
    canViewProducts: true,
    canViewCostPrice: false,
    canEditProducts: false,
    canCreatePurchase: false,
    canSellPos: false,
    canUseAiBuilder: false,
    canManageQuotations: false,
    canViewOrders: false,
    canCancelOrders: false,
    canManageWarranty: false,
    canManagePartners: false,
    canManageCashbook: false,
    canViewReports: false,
    canManageSettings: false,
  },
};

export interface StoreDatabase {
  products: Product[];
  orders: Order[];
  quotations: Quotation[];
  customers: Customer[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  warrantyRecords: WarrantyRecord[];
  cashbook: CashbookEntry[];
  staff: StaffMember[];
  settings: StoreSettings;
}

export type NavTab =
  | 'dashboard'
  | 'pos'
  | 'ai-builder'
  | 'products'
  | 'purchases'
  | 'quotations'
  | 'orders'
  | 'warranty'
  | 'partners'
  | 'cashbook'
  | 'reports'
  | 'staff'
  | 'settings';

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeName: 'Smart Bàu Hàm - PC & Laptop',
  storePhone: '',
  storeAddress: '',
  storeTaxCode: '',
  bankName: '',
  bankAccount: '',
  bankHolder: '',
  defaultVatRate: 0,
  invoiceFooter: 'Cảm ơn quý khách đã tin tưởng Smart Bàu Hàm! Vui lòng giữ tem bảo hành và số Serial.',
  autoSyncSeconds: 30,
  currencyUnit: '₫',
};

export const EMPTY_DATABASE: StoreDatabase = {
  products: [],
  orders: [],
  quotations: [],
  customers: [],
  suppliers: [],
  purchaseOrders: [],
  warrantyRecords: [],
  cashbook: [],
  staff: [],
  settings: DEFAULT_STORE_SETTINGS,
};
