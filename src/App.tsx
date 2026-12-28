import React, { useCallback, useEffect, useRef, useState } from 'react';
import { type User } from 'firebase/auth';
import {
  LayoutDashboard,
  ShoppingCart,
  Cpu,
  Package,
  PackagePlus,
  FileText,
  Receipt,
  ShieldCheck,
  Users,
  Wallet,
  BarChart3,
  Settings,
  RefreshCw,
  LogOut,
  Menu,
  X,
  Download,
  Smartphone,
  ExternalLink,
  WifiOff,
  CheckCircle2,
  AlertCircle,
  UserCog,
  UserCheck,
  Lock,
} from 'lucide-react';
import {
  ALL_PERMISSIONS_OWNER,
  CashbookEntry,
  Customer,
  EMPTY_DATABASE,
  NavTab,
  Order,
  OrderLineItem,
  Product,
  PurchaseOrder,
  Quotation,
  ROLE_LABELS,
  StaffMember,
  StaffPermissions,
  StoreDatabase,
  StoreSettings,
  Supplier,
  WarrantyRecord,
} from './types';
import { googleSignIn, initAuth, logout } from './services/googleAuth';
import {
  DEFAULT_SHEET_TITLE,
  SheetTabName,
  UnauthorizedError,
  createStoreSpreadsheet,
  extractSpreadsheetId,
  findExistingSpreadsheets,
  loadDatabaseFromSheet,
  saveAllToSheet,
  syncTabsToSheet,
} from './services/googleSheets';
import {
  addMonthsToDate,
  calcWeightedAvgCost,
  generateNextCode,
} from './utils/moneyMath';
import { buildSamplePcCatalog } from './data/sampleCatalog';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import { SignedOutLanding } from './components/SignedOutLanding';
import { MobileAppModal } from './components/MobileAppModal';
import { DashboardView } from './components/views/DashboardView';
import { ProductsView } from './components/views/ProductsView';
import { PosCartTab, PosView } from './components/views/PosView';
import { AiBuilderView } from './components/views/AiBuilderView';
import {
  OrdersView,
  PurchasesView,
  QuotationsView,
  WarrantyView,
} from './components/views/OperationsViews';
import {
  CashbookView,
  PartnersView,
  ReportsView,
  SettingsView,
} from './components/views/FinanceViews';
import { StaffView } from './components/views/StaffView';
import { StaffSwitchModal } from './components/StaffSwitchModal';

interface NavItem {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Tổng quan', icon: LayoutDashboard },
  { id: 'pos', label: 'Bán hàng POS', icon: ShoppingCart },
  { id: 'ai-builder', label: 'AI Build PC', icon: Cpu },
  { id: 'products', label: 'Hàng hóa', icon: Package },
  { id: 'purchases', label: 'Nhập hàng', icon: PackagePlus },
  { id: 'quotations', label: 'Báo giá', icon: FileText },
  { id: 'orders', label: 'Hóa đơn', icon: Receipt },
  { id: 'warranty', label: 'Bảo hành', icon: ShieldCheck },
  { id: 'partners', label: 'Đối tác', icon: Users },
  { id: 'cashbook', label: 'Sổ quỹ', icon: Wallet },
  { id: 'reports', label: 'Báo cáo', icon: BarChart3 },
  { id: 'staff', label: 'Nhân viên', icon: UserCog },
  { id: 'settings', label: 'Cài đặt', icon: Settings },
];

function canAccessTab(tab: NavTab, perms: StaffPermissions, isOwner: boolean): boolean {
  switch (tab) {
    case 'dashboard':
      return isOwner || perms.canViewReports;
    case 'pos':
      return perms.canSellPos;
    case 'ai-builder':
      return perms.canUseAiBuilder;
    case 'products':
      return perms.canViewProducts;
    case 'purchases':
      return perms.canCreatePurchase;
    case 'quotations':
      return perms.canManageQuotations;
    case 'orders':
      return perms.canViewOrders;
    case 'warranty':
      return perms.canManageWarranty;
    case 'partners':
      return perms.canManagePartners;
    case 'cashbook':
      return perms.canManageCashbook;
    case 'reports':
      return perms.canViewReports;
    case 'staff':
    case 'settings':
      return isOwner || perms.canManageSettings;
    default:
      return false;
  }
}

const INITIAL_CART: PosCartTab = {
  id: 'cart-1',
  label: 'Hóa đơn 1',
  items: [],
  customerId: '',
  orderDiscountType: 'vnd',
  orderDiscountValue: 0,
  shippingFee: 0,
  paymentMethod: 'cash',
  paidCash: 0,
  paidTransfer: 0,
  paidCard: 0,
  notes: '',
};

export default function App() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [db, setDb] = useState<StoreDatabase>(EMPTY_DATABASE);
  const [spreadsheetId, setSpreadsheetId] = useState<string | null>(null);
  const [spreadsheetName, setSpreadsheetName] = useState<string | null>(null);
  const [sheetUrl, setSheetUrl] = useState<string | null>(null);
  const [isLoadingSheet, setIsLoadingSheet] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [activeStaff, setActiveStaff] = useState<StaffMember | null>(null);
  const [staffBlockedNotice, setStaffBlockedNotice] = useState<string | null>(null);
  const [showStaffSwitch, setShowStaffSwitch] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showMobileModal, setShowMobileModal] = useState(false);
  const [carts, setCarts] = useState<PosCartTab[]>([INITIAL_CART]);
  const [activeCartId, setActiveCartId] = useState<string>('cart-1');

  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const busySyncRef = useRef(false);

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 3600);
  }, []);

  const handleUnauthorized = useCallback(() => {
    setToken(null);
    setUser(null);
    setNeedsAuth(true);
    setAuthNotice('Phiên đăng nhập Google đã hết hạn. Vui lòng đăng nhập lại để tiếp tục đồng bộ.');
  }, []);

  const applyStaffAutoMatch = useCallback(
    (database: StoreDatabase, signedInEmail?: string | null) => {
      const normalized = signedInEmail?.trim().toLowerCase() || '';
      if (!normalized) {
        setStaffBlockedNotice(null);
        return;
      }
      const matched = database.staff.find(
        (m) => m.email && m.email.trim().toLowerCase() === normalized
      );
      if (matched) {
        if (!matched.active) {
          setActiveStaff(matched);
          setStaffBlockedNotice(
            `Tài khoản nhân viên "${matched.name}" (${matched.email}) hiện đang bị tạm khóa. Vui lòng liên hệ chủ cửa hàng.`
          );
          return;
        }
        setStaffBlockedNotice(null);
        setActiveStaff(matched);
      } else {
        setStaffBlockedNotice(null);
      }
    },
    []
  );

  const discoverAndLoadSheet = useCallback(
    async (accessToken: string, preferredSheetId?: string, signedInEmail?: string | null) => {
      setIsLoadingSheet(true);
      try {
        const urlSheetParam =
          typeof window !== 'undefined'
            ? new URLSearchParams(window.location.search).get('sheet')?.trim()
            : '';
        let targetId = preferredSheetId || (urlSheetParam ? extractSpreadsheetId(urlSheetParam) : '') || '';
        if (!targetId) {
          const existing = await findExistingSpreadsheets(accessToken);
          if (existing.length > 0) {
            targetId = existing[0].id;
          } else {
            const created = await createStoreSpreadsheet(accessToken, DEFAULT_SHEET_TITLE);
            targetId = created.id;
            showToast('ok', 'Đã tự động tạo file bảng tính Smart BH POS trên Google Drive.');
          }
        }
        const loaded = await loadDatabaseFromSheet(accessToken, targetId);
        setSpreadsheetId(targetId);
        setSpreadsheetName(loaded.name);
        setSheetUrl(loaded.webViewLink);
        setDb(loaded.database);
        applyStaffAutoMatch(loaded.database, signedInEmail ?? user?.email);
        setLastSyncedAt(new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }));
      } catch (err) {
        if (err instanceof UnauthorizedError) {
          handleUnauthorized();
          return;
        }
        showToast(
          'err',
          err instanceof Error ? err.message : 'Không thể tải dữ liệu từ Google Sheets.'
        );
      } finally {
        setIsLoadingSheet(false);
      }
    },
    [applyStaffAutoMatch, handleUnauthorized, showToast, user?.email]
  );

  // Initialize auth listener
  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  // Periodic background sync across desktop & Android devices
  useEffect(() => {
    const sec = db.settings.autoSyncSeconds || 0;
    if (!token || !spreadsheetId || sec <= 0 || !isOnline) return;
    const timer = window.setInterval(async () => {
      if (busySyncRef.current) return;
      try {
        const loaded = await loadDatabaseFromSheet(token, spreadsheetId);
        setDb(loaded.database);
        setLastSyncedAt(new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }));
      } catch (err) {
        if (err instanceof UnauthorizedError) {
          handleUnauthorized();
        }
      }
    }, sec * 1000);
    return () => window.clearInterval(timer);
  }, [token, spreadsheetId, db.settings.autoSyncSeconds, isOnline, handleUnauthorized]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setToken(result.accessToken);
        setNeedsAuth(false);
        await discoverAndLoadSheet(result.accessToken, undefined, result.user.email);
      }
    } catch (err: unknown) {
      console.error('Google sign-in error:', err);
      const errMsg = err instanceof Error ? err.message : String(err);
      if (errMsg.includes('access_denied')) {
        setAuthNotice(
          'Google chặn quyền truy cập (Lỗi 403: access_denied) vì ứng dụng đang ở chế độ Thử nghiệm. Chủ cửa hàng cần thêm Gmail này vào mục "Test users" (Người dùng thử nghiệm) trên Google Cloud Console.'
        );
      } else {
        setAuthNotice(
          'Đăng nhập chưa thành công (bị hủy, chặn pop-up, hoặc Gmail này chưa được thêm vào "Test users" trên Google Cloud Console). Vui lòng kiểm tra lại.'
        );
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setDb(EMPTY_DATABASE);
    setSpreadsheetId(null);
    setSpreadsheetName(null);
    setSheetUrl(null);
    setActiveStaff(null);
    setStaffBlockedNotice(null);
    setToken(null);
    setUser(null);
    setNeedsAuth(true);
  };

  // Sync active staff profile when DB refreshes (e.g. role changed or deactivated remotely)
  useEffect(() => {
    if (!activeStaff) return;
    const latest = db.staff.find((s) => s.id === activeStaff.id);
    if (!latest) {
      setActiveStaff(null);
      setStaffBlockedNotice(null);
      return;
    }
    const isEmailMatch =
      user?.email && latest.email && latest.email.trim().toLowerCase() === user.email.trim().toLowerCase();
    if (!latest.active) {
      if (isEmailMatch) {
        setStaffBlockedNotice(
          `Tài khoản nhân viên "${latest.name}" (${latest.email}) hiện đang bị tạm khóa. Vui lòng liên hệ chủ cửa hàng.`
        );
      } else {
        setActiveStaff(null);
      }
    } else if (latest !== activeStaff) {
      setActiveStaff(latest);
      setStaffBlockedNotice(null);
    }
  }, [db.staff, activeStaff, user?.email]);

  const isOwner = activeStaff === null;
  const currentPermissions: StaffPermissions = activeStaff
    ? activeStaff.permissions
    : ALL_PERMISSIONS_OWNER;
  const visibleNavItems = NAV_ITEMS.filter((item) =>
    canAccessTab(item.id, currentPermissions, isOwner)
  );

  // Auto-redirect away from forbidden tabs when switching staff role
  useEffect(() => {
    if (visibleNavItems.length === 0) return;
    if (!canAccessTab(activeTab, currentPermissions, isOwner)) {
      setActiveTab(visibleNavItems[0].id);
    }
  }, [activeTab, currentPermissions, isOwner, visibleNavItems]);

  // Helper to commit updated database state + push affected tabs to Google Sheets
  const commitAndSync = useCallback(
    async (nextDb: StoreDatabase, tabs: SheetTabName[], successMsg?: string) => {
      setDb(nextDb);
      if (!token || !spreadsheetId) return;
      busySyncRef.current = true;
      setIsSyncing(true);
      try {
        await syncTabsToSheet(token, spreadsheetId, nextDb, tabs);
        setLastSyncedAt(new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }));
        if (successMsg) showToast('ok', successMsg);
      } catch (err) {
        if (err instanceof UnauthorizedError) {
          handleUnauthorized();
          return;
        }
        showToast(
          'err',
          err instanceof Error ? `Lỗi đồng bộ Sheet: ${err.message}` : 'Không thể ghi lên Google Sheets.'
        );
        throw err;
      } finally {
        busySyncRef.current = false;
        setIsSyncing(false);
      }
    },
    [token, spreadsheetId, handleUnauthorized, showToast]
  );

  // Domain Mutations
  const handleSaveProduct = async (product: Product) => {
    const exists = db.products.some((p) => p.id === product.id);
    const nextProducts = exists
      ? db.products.map((p) => (p.id === product.id ? product : p))
      : [product, ...db.products];
    await commitAndSync({ ...db, products: nextProducts }, ['SanPham'], exists ? 'Đã cập nhật sản phẩm.' : 'Đã thêm sản phẩm mới.');
  };

  const handleDeleteProduct = async (productId: string) => {
    const nextProducts = db.products.filter((p) => p.id !== productId);
    await commitAndSync({ ...db, products: nextProducts }, ['SanPham'], 'Đã xóa sản phẩm khỏi Google Sheets.');
  };

  const handleLoadSampleCatalog = async () => {
    const samples = buildSamplePcCatalog();
    const existingIds = new Set(db.products.map((p) => p.id));
    const toAdd = samples.filter((s) => !existingIds.has(s.id));
    if (toAdd.length === 0) {
      showToast('ok', 'Bộ linh kiện mẫu đã có sẵn trong kho.');
      return;
    }
    await commitAndSync(
      { ...db, products: [...toAdd, ...db.products] },
      ['SanPham'],
      `Đã nạp ${toAdd.length} linh kiện PC/Laptop mẫu vào Google Sheets.`
    );
  };

  const handleCompleteOrder = async (order: Order) => {
    // 1. Update stock & remove sold serials
    const nextProducts = db.products.map((prod) => {
      const line = order.items.find((i) => i.productId === prod.id);
      if (!line) return prod;
      const soldSerialSet = new Set(line.serials);
      return {
        ...prod,
        stock: Math.max(0, prod.stock - line.quantity),
        serials: prod.serials.filter((s) => !soldSerialSet.has(s)),
        updatedAt: new Date().toISOString(),
      };
    });

    // 2. Update customer totals & debt
    const nextCustomers = order.customerId
      ? db.customers.map((c) =>
          c.id === order.customerId
            ? {
                ...c,
                totalSpent: c.totalSpent + order.grandTotal,
                debt: c.debt + order.debtAmount,
                points: c.points + Math.floor(order.grandTotal / 100000),
              }
            : c
        )
      : db.customers;

    // 3. Auto-create warranty records for sold serials
    const newWarranties: WarrantyRecord[] = [];
    for (const line of order.items) {
      for (const sn of line.serials) {
        newWarranties.push({
          id: `bh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          code: generateNextCode(
            'BH',
            [...db.warrantyRecords, ...newWarranties].map((w) => w.code)
          ),
          serial: sn,
          productId: line.productId,
          productName: line.name,
          orderCode: order.code,
          customerId: order.customerId,
          customerName: order.customerName,
          customerPhone: order.customerPhone,
          soldDate: order.createdAt,
          warrantyUntil: addMonthsToDate(order.createdAt, line.warrantyMonths),
          issueDescription: '',
          resolutionNotes: '',
          serviceFee: 0,
          status: 'sold',
          updatedAt: order.createdAt,
        });
      }
    }

    // 4. Auto-create Cashbook receipts
    const newEntries: CashbookEntry[] = [];
    const pushReceipt = (amt: number, method: 'cash' | 'transfer') => {
      if (amt <= 0) return;
      newEntries.push({
        id: `sq-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        code: generateNextCode(
          'PT',
          [...db.cashbook, ...newEntries].map((e) => e.code)
        ),
        type: 'receipt',
        category: 'Bán hàng',
        amount: amt,
        paymentMethod: method,
        relatedCode: order.code,
        partyName: order.customerName,
        notes: `Thu tiền hóa đơn ${order.code}`,
        createdAt: order.createdAt,
      });
    };
    const cashReceived = Math.min(order.paidCash, order.grandTotal);
    const nonCashReceived = Math.min(order.paidTransfer + order.paidCard, Math.max(0, order.grandTotal - cashReceived));
    pushReceipt(cashReceived, 'cash');
    pushReceipt(nonCashReceived, 'transfer');

    const tabs: SheetTabName[] = ['HoaDon', 'SanPham'];
    if (order.customerId) tabs.push('KhachHang');
    if (newWarranties.length > 0) tabs.push('BaoHanhSerial');
    if (newEntries.length > 0) tabs.push('SoQuy');

    await commitAndSync(
      {
        ...db,
        orders: [order, ...db.orders],
        products: nextProducts,
        customers: nextCustomers,
        warrantyRecords: [...newWarranties, ...db.warrantyRecords],
        cashbook: [...newEntries, ...db.cashbook],
      },
      tabs,
      `Đã lưu hóa đơn ${order.code} và đồng bộ Google Sheets.`
    );
  };

  const handleCancelOrder = async (orderId: string) => {
    const target = db.orders.find((o) => o.id === orderId);
    if (!target || target.status === 'cancelled') return;

    const nextOrders = db.orders.map((o) => (o.id === orderId ? { ...o, status: 'cancelled' as const } : o));
    const nextProducts = db.products.map((prod) => {
      const line = target.items.find((i) => i.productId === prod.id);
      if (!line) return prod;
      const mergedSerials = Array.from(new Set([...prod.serials, ...line.serials]));
      return { ...prod, stock: prod.stock + line.quantity, serials: mergedSerials };
    });
    const nextCustomers = target.customerId
      ? db.customers.map((c) =>
          c.id === target.customerId
            ? {
                ...c,
                totalSpent: Math.max(0, c.totalSpent - target.grandTotal),
                debt: Math.max(0, c.debt - target.debtAmount),
              }
            : c
        )
      : db.customers;

    const tabs: SheetTabName[] = ['HoaDon', 'SanPham'];
    if (target.customerId) tabs.push('KhachHang');

    await commitAndSync(
      { ...db, orders: nextOrders, products: nextProducts, customers: nextCustomers },
      tabs,
      `Đã hủy ${target.code} và hoàn lại tồn kho.`
    );
  };

  const handleCreatePurchase = async (po: PurchaseOrder) => {
    const nextProducts = db.products.map((prod) => {
      const line = po.items.find((i) => i.productId === prod.id);
      if (!line) return prod;
      const newAvgCost = calcWeightedAvgCost(prod.stock, prod.costPrice, line.quantity, line.unitCost);
      const mergedSerials = Array.from(new Set([...prod.serials, ...line.serials]));
      return {
        ...prod,
        stock: prod.stock + line.quantity,
        costPrice: newAvgCost,
        serials: mergedSerials,
        updatedAt: po.createdAt,
      };
    });

    const nextSuppliers = po.supplierId
      ? db.suppliers.map((s) =>
          s.id === po.supplierId
            ? {
                ...s,
                totalPurchased: s.totalPurchased + po.grandTotal,
                debt: s.debt + po.debtAmount,
              }
            : s
        )
      : db.suppliers;

    const nextCashbook =
      po.paidAmount > 0
        ? [
            {
              id: `sq-${Date.now()}`,
              code: generateNextCode('PC', db.cashbook.map((e) => e.code)),
              type: 'payment' as const,
              category: 'Nhập hàng',
              amount: po.paidAmount,
              paymentMethod: po.paymentMethod,
              relatedCode: po.code,
              partyName: po.supplierName,
              notes: `Thanh toán phiếu nhập ${po.code}`,
              createdAt: po.createdAt,
            },
            ...db.cashbook,
          ]
        : db.cashbook;

    const tabs: SheetTabName[] = ['PhieuNhap', 'SanPham'];
    if (po.supplierId) tabs.push('NhaCungCap');
    if (po.paidAmount > 0) tabs.push('SoQuy');

    await commitAndSync(
      {
        ...db,
        purchaseOrders: [po, ...db.purchaseOrders],
        products: nextProducts,
        suppliers: nextSuppliers,
        cashbook: nextCashbook,
      },
      tabs,
      `Đã nhập kho ${po.code} và cập nhật giá vốn bình quân.`
    );
  };

  const handleSaveQuotation = async (quote: Quotation) => {
    await commitAndSync(
      { ...db, quotations: [quote, ...db.quotations] },
      ['BaoGia'],
      `Đã lưu báo giá ${quote.code}.`
    );
  };

  const handleDeleteQuotation = async (id: string) => {
    await commitAndSync(
      { ...db, quotations: db.quotations.filter((q) => q.id !== id) },
      ['BaoGia'],
      'Đã xóa báo giá.'
    );
  };

  const handleSaveWarranty = async (record: WarrantyRecord) => {
    const exists = db.warrantyRecords.some((w) => w.id === record.id);
    const next = exists
      ? db.warrantyRecords.map((w) => (w.id === record.id ? record : w))
      : [record, ...db.warrantyRecords];
    await commitAndSync({ ...db, warrantyRecords: next }, ['BaoHanhSerial'], 'Đã lưu phiếu bảo hành.');
  };

  const handleSaveCustomer = async (customer: Customer) => {
    await commitAndSync(
      { ...db, customers: [customer, ...db.customers] },
      ['KhachHang'],
      `Đã thêm khách hàng ${customer.name}.`
    );
  };

  const handleSaveSupplier = async (supplier: Supplier) => {
    await commitAndSync(
      { ...db, suppliers: [supplier, ...db.suppliers] },
      ['NhaCungCap'],
      `Đã thêm nhà cung cấp ${supplier.name}.`
    );
  };

  const handleCollectCustomerDebt = async (
    customerId: string,
    amount: number,
    method: 'cash' | 'transfer'
  ) => {
    const target = db.customers.find((c) => c.id === customerId);
    if (!target) return;
    const nextCustomers = db.customers.map((c) =>
      c.id === customerId ? { ...c, debt: Math.max(0, c.debt - amount) } : c
    );
    const entry: CashbookEntry = {
      id: `sq-${Date.now()}`,
      code: generateNextCode('PT', db.cashbook.map((e) => e.code)),
      type: 'receipt',
      category: 'Thu nợ khách hàng',
      amount,
      paymentMethod: method,
      relatedCode: target.code,
      partyName: target.name,
      notes: `Thu nợ khách hàng ${target.name}`,
      createdAt: new Date().toISOString(),
    };
    await commitAndSync(
      { ...db, customers: nextCustomers, cashbook: [entry, ...db.cashbook] },
      ['KhachHang', 'SoQuy'],
      'Đã ghi nhận thu nợ và cập nhật sổ quỹ.'
    );
  };

  const handlePaySupplierDebt = async (
    supplierId: string,
    amount: number,
    method: 'cash' | 'transfer'
  ) => {
    const target = db.suppliers.find((s) => s.id === supplierId);
    if (!target) return;
    const nextSuppliers = db.suppliers.map((s) =>
      s.id === supplierId ? { ...s, debt: Math.max(0, s.debt - amount) } : s
    );
    const entry: CashbookEntry = {
      id: `sq-${Date.now()}`,
      code: generateNextCode('PC', db.cashbook.map((e) => e.code)),
      type: 'payment',
      category: 'Trả nợ nhà cung cấp',
      amount,
      paymentMethod: method,
      relatedCode: target.code,
      partyName: target.name,
      notes: `Trả nợ nhà cung cấp ${target.name}`,
      createdAt: new Date().toISOString(),
    };
    await commitAndSync(
      { ...db, suppliers: nextSuppliers, cashbook: [entry, ...db.cashbook] },
      ['NhaCungCap', 'SoQuy'],
      'Đã ghi nhận trả nợ nhà cung cấp.'
    );
  };

  const handleAddCashbookEntry = async (entry: CashbookEntry) => {
    await commitAndSync(
      { ...db, cashbook: [entry, ...db.cashbook] },
      ['SoQuy'],
      `Đã lưu phiếu ${entry.code}.`
    );
  };

  const handleSaveSettings = async (settings: StoreSettings) => {
    await commitAndSync({ ...db, settings }, ['CauHinh'], 'Đã lưu cấu hình cửa hàng.');
  };

  const handleSaveStaff = async (member: StaffMember) => {
    const exists = db.staff.some((m) => m.id === member.id);
    const nextStaff = exists
      ? db.staff.map((m) => (m.id === member.id ? member : m))
      : [member, ...db.staff];
    await commitAndSync(
      { ...db, staff: nextStaff },
      ['NhanVien'],
      exists ? `Đã cập nhật phân quyền cho ${member.name}.` : `Đã thêm nhân viên ${member.name}.`
    );
  };

  const handleDeleteStaff = async (id: string) => {
    const nextStaff = db.staff.filter((m) => m.id !== id);
    await commitAndSync({ ...db, staff: nextStaff }, ['NhanVien'], 'Đã xóa nhân viên.');
  };

  const handleSwitchStaff = (member: StaffMember | null) => {
    setActiveStaff(member);
    setStaffBlockedNotice(null);
    if (member) {
      showToast('ok', `Đã chuyển sang quyền: ${member.name} (${ROLE_LABELS[member.role]}).`);
    } else {
      showToast('ok', 'Đã chuyển về quyền Chủ cửa hàng.');
    }
  };

  const handlePushItemsToPos = (items: OrderLineItem[], note: string) => {
    const id = `cart-${Date.now()}`;
    setCarts((prev) => [
      ...prev,
      {
        id,
        label: note.slice(0, 18) || `Cấu hình ${prev.length + 1}`,
        items,
        customerId: '',
        orderDiscountType: 'vnd',
        orderDiscountValue: 0,
        shippingFee: 0,
        paymentMethod: 'cash',
        paidCash: 0,
        paidTransfer: 0,
        paidCard: 0,
        notes: note,
      },
    ]);
    setActiveCartId(id);
    setActiveTab('pos');
    showToast('ok', 'Đã đưa cấu hình vào hóa đơn POS mới.');
  };

  const handleSyncNow = async () => {
    if (!token || !spreadsheetId) return;
    setIsSyncing(true);
    try {
      const loaded = await loadDatabaseFromSheet(token, spreadsheetId);
      setDb(loaded.database);
      setLastSyncedAt(new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }));
      showToast('ok', 'Đã đồng bộ dữ liệu mới nhất từ Google Sheets.');
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        handleUnauthorized();
        return;
      }
      showToast('err', err instanceof Error ? err.message : 'Lỗi đồng bộ.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleCreateNewSheet = async () => {
    if (!token) return;
    setIsLoadingSheet(true);
    try {
      const title = `TechPOS_PC_${new Date().toISOString().slice(0, 10)}`;
      const created = await createStoreSpreadsheet(token, title);
      await saveAllToSheet(token, created.id, db);
      setSpreadsheetId(created.id);
      setSpreadsheetName(created.name);
      setSheetUrl(created.webViewLink || `https://docs.google.com/spreadsheets/d/${created.id}/edit`);
      showToast('ok', `Đã tạo file mới "${title}" và sao chép dữ liệu hiện tại.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Không thể tạo file mới.');
    } finally {
      setIsLoadingSheet(false);
    }
  };

  const handleLinkExistingSheet = async (idOrUrl: string) => {
    if (!token) return;
    const id = extractSpreadsheetId(idOrUrl);
    if (!id) return;
    await discoverAndLoadSheet(token, id);
    showToast('ok', 'Đã liên kết bảng tính Google Sheets thành công.');
  };

  // Loading auth check
  if (isCheckingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex items-center gap-2.5 text-sm font-medium text-slate-600">
          <RefreshCw className="h-4 w-4 animate-spin" />
          Đang kiểm tra phiên đăng nhập Google...
        </div>
      </div>
    );
  }

  // Signed-out gate (NO fake seeded data)
  if (needsAuth) {
    return (
      <SignedOutLanding
        onSignIn={handleLogin}
        isSigningIn={isLoggingIn}
        notice={authNotice}
      />
    );
  }

  if (staffBlockedNotice) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md rounded-2xl border border-red-200 bg-white p-7 text-center shadow-sm space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-red-600">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="font-display text-xl font-bold text-slate-900">Tài khoản bị tạm khóa</h2>
          <p className="text-sm leading-relaxed text-slate-600">{staffBlockedNotice}</p>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <LogOut className="h-4 w-4" />
            Đăng xuất tài khoản
          </button>
        </div>
      </div>
    );
  }

  const activeNavLabel = visibleNavItems.find((n) => n.id === activeTab)?.label || 'Smart BH POS';

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-[70px] items-center gap-3 border-b border-slate-200 px-5">
          <img
            src="/assets/aistudio/logo_7d230f22.png"
            alt="Smart BH POS"
            className="h-10 w-10 rounded-lg border border-slate-100 bg-white object-contain p-0.5"
          />
          <div className="min-w-0 leading-tight">
            <div className="font-display text-base font-extrabold tracking-tight whitespace-nowrap">
              <span className="text-[#168bc7]">Smart</span>{' '}
              <span className="text-[#ea6a1a]">BH POS</span>
            </div>
            <div className="truncate text-xs text-slate-500">Smart Bàu Hàm</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#168bc7] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-3 space-y-2">
          {db.staff.length > 0 && (
            <button
              type="button"
              onClick={() => setShowStaffSwitch(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <UserCheck className="h-4 w-4 text-[#ea6a1a]" />
              {activeStaff ? 'Đổi ca / Về chủ shop' : 'Đổi ca nhân viên'}
            </button>
          )}
          {!isInstalled && (
            <button
              type="button"
              onClick={isInstallable ? install : () => setShowMobileModal(true)}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#ea6a1a] px-3 py-2.5 text-xs font-bold text-white hover:bg-[#d45d13]"
            >
              {isInstallable ? <Download className="h-4 w-4" /> : <Smartphone className="h-4 w-4" />}
              Cài app Windows / ĐT
            </button>
          )}
          <div className="flex items-center justify-between gap-2 px-1 pt-1">
            <div className="min-w-0">
              <div className="truncate text-xs font-bold text-slate-900">
                {activeStaff ? activeStaff.name : user?.displayName || 'Chủ cửa hàng'}
              </div>
              <div className="truncate text-xs text-slate-500">
                {activeStaff ? ROLE_LABELS[activeStaff.role] : user?.email}
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-red-600"
              title="Đăng xuất"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 flex-col bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
              <div className="flex items-center gap-2.5">
                <img
                  src="/assets/aistudio/logo_7d230f22.png"
                  alt="Smart BH POS"
                  className="h-9 w-9 rounded-lg border border-slate-100 object-contain"
                />
                <span className="font-display text-base font-extrabold">
                  <span className="text-[#168bc7]">Smart</span>{' '}
                  <span className="text-[#ea6a1a]">BH POS</span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto p-3">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-semibold ${
                      active ? 'bg-[#168bc7] text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="h-5 w-5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-slate-200 p-3 space-y-2">
              {db.staff.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setShowStaffSwitch(true);
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-700"
                >
                  <UserCheck className="h-4 w-4 text-[#ea6a1a]" />
                  {activeStaff ? `Đổi ca (${activeStaff.name})` : 'Đổi ca nhân viên'}
                </button>
              )}
              {!isInstalled && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    if (isInstallable) install();
                    else setShowMobileModal(true);
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#ea6a1a] px-3 py-2.5 text-sm font-bold text-white"
                >
                  <Smartphone className="h-4 w-4" />
                  Cài app Windows / ĐT
                </button>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50"
              >
                <LogOut className="h-4 w-4" />
                Đăng xuất ({user?.email})
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean compact top bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Mở menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="truncate text-base font-bold text-slate-900">
              {activeNavLabel}
            </div>
            {spreadsheetName && (
              <span className="hidden text-xs text-slate-400 md:inline truncate">
                · {spreadsheetName}
                {lastSyncedAt ? ` (${lastSyncedAt})` : ''}
              </span>
            )}
            {activeStaff && (
              <button
                type="button"
                onClick={() => setShowStaffSwitch(true)}
                className="hidden items-center gap-1.5 rounded-lg border border-[#ea6a1a]/30 bg-[#ea6a1a]/10 px-2.5 py-1 text-xs font-semibold text-[#c5520d] sm:inline-flex whitespace-nowrap"
              >
                <UserCheck className="h-3.5 w-3.5" />
                {activeStaff.name} · {ROLE_LABELS[activeStaff.role]}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isInstalled && (
              <button
                type="button"
                onClick={isInstallable ? install : () => setShowMobileModal(true)}
                className="flex items-center gap-1.5 rounded-xl border border-[#168bc7]/30 bg-[#168bc7]/10 px-3 py-2 text-xs font-semibold text-[#1171a4] hover:bg-[#168bc7]/15 whitespace-nowrap"
              >
                <Smartphone className="h-4 w-4" />
                <span>Cài app</span>
              </button>
            )}
            {sheetUrl && (isOwner || currentPermissions.canManageSettings) && (
              <a
                href={sheetUrl}
                target="_blank"
                rel="noreferrer"
                className="hidden items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:flex whitespace-nowrap"
              >
                <ExternalLink className="h-4 w-4" />
                Google Sheet
              </a>
            )}
            <button
              type="button"
              onClick={handleSyncNow}
              disabled={isSyncing || isLoadingSheet}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              title="Đồng bộ từ Google Sheets"
            >
              <RefreshCw className={`h-4 w-4 ${isSyncing || isLoadingSheet ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{isSyncing ? 'Đang đồng bộ' : 'Làm mới'}</span>
            </button>
          </div>
        </header>

        {/* Scrollable view body */}
        <main className="flex-1 overflow-y-auto px-4 py-5 pb-24 lg:px-6 lg:py-6 lg:pb-8">
          {isLoadingSheet ? (
            <div className="flex min-h-[55vh] flex-col items-center justify-center gap-3 text-sm text-slate-600">
              <RefreshCw className="h-6 w-6 animate-spin text-slate-900" />
              <span>Đang nhận diện và tải dữ liệu từ Google Sheets của bạn...</span>
            </div>
          ) : visibleNavItems.length === 0 ? (
            <div className="mx-auto flex min-h-[55vh] max-w-md flex-col items-center justify-center gap-3 text-center">
              <Lock className="h-10 w-10 text-slate-300" />
              <h2 className="text-lg font-bold text-slate-900">Chưa được cấp quyền truy cập</h2>
              <p className="text-sm text-slate-600">
                Tài khoản hiện tại chưa được bật quyền xem mục nào. Vui lòng liên hệ chủ cửa hàng để cấp quyền.
              </p>
            </div>
          ) : (
            <div className="mx-auto max-w-[1440px]">
              {activeTab === 'dashboard' && canAccessTab('dashboard', currentPermissions, isOwner) && (
                <DashboardView
                  db={db}
                  sheetUrl={sheetUrl}
                  canViewCostPrice={currentPermissions.canViewCostPrice}
                  onNavigate={setActiveTab}
                  onLoadSampleCatalog={handleLoadSampleCatalog}
                />
              )}
              {activeTab === 'pos' && canAccessTab('pos', currentPermissions, isOwner) && (
                <PosView
                  products={db.products}
                  customers={db.customers}
                  orders={db.orders}
                  settings={db.settings}
                  userName={activeStaff?.name || user?.displayName || user?.email || 'Nhân viên'}
                  canViewCostPrice={currentPermissions.canViewCostPrice}
                  carts={carts}
                  activeCartId={activeCartId}
                  onCartsChange={(next, nextActiveId) => {
                    setCarts(next);
                    if (nextActiveId) setActiveCartId(nextActiveId);
                  }}
                  onCompleteOrder={handleCompleteOrder}
                  onQuickAddCustomer={handleSaveCustomer}
                />
              )}
              {activeTab === 'ai-builder' && canAccessTab('ai-builder', currentPermissions, isOwner) && (
                <AiBuilderView
                  products={db.products}
                  quotations={db.quotations}
                  onPushToPos={handlePushItemsToPos}
                  onSaveQuotation={handleSaveQuotation}
                  onLoadSampleCatalog={handleLoadSampleCatalog}
                />
              )}
              {activeTab === 'products' && canAccessTab('products', currentPermissions, isOwner) && (
                <ProductsView
                  products={db.products}
                  canEditProducts={currentPermissions.canEditProducts}
                  canViewCostPrice={currentPermissions.canViewCostPrice}
                  onSaveProduct={handleSaveProduct}
                  onDeleteProduct={handleDeleteProduct}
                  onLoadSampleCatalog={handleLoadSampleCatalog}
                />
              )}
              {activeTab === 'purchases' && canAccessTab('purchases', currentPermissions, isOwner) && (
                <PurchasesView
                  products={db.products}
                  suppliers={db.suppliers}
                  purchaseOrders={db.purchaseOrders}
                  onCreatePurchase={handleCreatePurchase}
                />
              )}
              {activeTab === 'quotations' && canAccessTab('quotations', currentPermissions, isOwner) && (
                <QuotationsView
                  quotations={db.quotations}
                  settings={db.settings}
                  onPushToPos={handlePushItemsToPos}
                  onDeleteQuotation={handleDeleteQuotation}
                />
              )}
              {activeTab === 'orders' && canAccessTab('orders', currentPermissions, isOwner) && (
                <OrdersView
                  orders={db.orders}
                  settings={db.settings}
                  canCancelOrders={currentPermissions.canCancelOrders}
                  canViewCostPrice={currentPermissions.canViewCostPrice}
                  onCancelOrder={handleCancelOrder}
                />
              )}
              {activeTab === 'warranty' && canAccessTab('warranty', currentPermissions, isOwner) && (
                <WarrantyView
                  records={db.warrantyRecords}
                  onSaveRecord={handleSaveWarranty}
                />
              )}
              {activeTab === 'partners' && canAccessTab('partners', currentPermissions, isOwner) && (
                <PartnersView
                  customers={db.customers}
                  suppliers={db.suppliers}
                  onSaveCustomer={handleSaveCustomer}
                  onSaveSupplier={handleSaveSupplier}
                  onCollectCustomerDebt={handleCollectCustomerDebt}
                  onPaySupplierDebt={handlePaySupplierDebt}
                />
              )}
              {activeTab === 'cashbook' && canAccessTab('cashbook', currentPermissions, isOwner) && (
                <CashbookView entries={db.cashbook} onAddEntry={handleAddCashbookEntry} />
              )}
              {activeTab === 'reports' && canAccessTab('reports', currentPermissions, isOwner) && (
                <ReportsView db={db} />
              )}
              {activeTab === 'staff' && canAccessTab('staff', currentPermissions, isOwner) && (
                <StaffView
                  staff={db.staff}
                  ownerEmail={user?.email || ''}
                  spreadsheetId={spreadsheetId}
                  sheetUrl={sheetUrl}
                  onSaveStaff={handleSaveStaff}
                  onDeleteStaff={handleDeleteStaff}
                  onSwitchToStaff={handleSwitchStaff}
                />
              )}
              {activeTab === 'settings' && canAccessTab('settings', currentPermissions, isOwner) && (
                <SettingsView
                  settings={db.settings}
                  spreadsheetId={spreadsheetId}
                  spreadsheetName={spreadsheetName}
                  sheetUrl={sheetUrl}
                  syncing={isSyncing}
                  onSaveSettings={handleSaveSettings}
                  onSyncNow={handleSyncNow}
                  onLinkExistingSheet={handleLinkExistingSheet}
                  onCreateNewSheet={handleCreateNewSheet}
                  onLoadSampleCatalog={handleLoadSampleCatalog}
                />
              )}
            </div>
          )}
        </main>

        {/* Mobile Bottom Navigation Bar (Android / iPhone App Feel) */}
        <nav className="fixed bottom-0 left-0 right-0 z-30 flex h-16 items-center justify-around border-t border-slate-200 bg-white/95 backdrop-blur-xs lg:hidden">
          {visibleNavItems.slice(0, 5).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[11px] font-semibold ${
                  active ? 'text-[#168bc7]' : 'text-slate-500'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'text-[#168bc7]' : ''}`} />
                <span className="truncate max-w-[68px]">{item.label.replace('Bán hàng ', '')}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Offline Banner */}
      {!isOnline && (
        <div className="fixed bottom-20 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-2 text-xs font-medium text-white shadow-lg lg:bottom-4">
          <WifiOff className="h-4 w-4" />
          Đang ngoại tuyến — kiểm tra mạng để đồng bộ Google Sheets.
        </div>
      )}

      {/* Action Toast */}
      {toast && (
        <div
          className={`fixed right-4 top-16 z-50 flex max-w-sm items-center gap-2 rounded-lg border px-4 py-2.5 text-xs font-medium shadow-lg ${
            toast.type === 'ok'
              ? 'border-emerald-200 bg-white text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {toast.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          )}
          <span>{toast.text}</span>
        </div>
      )}
      <MobileAppModal open={showMobileModal} onClose={() => setShowMobileModal(false)} />
      <StaffSwitchModal
        open={showStaffSwitch}
        staff={db.staff}
        activeStaff={activeStaff}
        ownerName={user?.displayName || user?.email || 'Chủ cửa hàng'}
        onSelect={handleSwitchStaff}
        onClose={() => setShowStaffSwitch(false)}
      />
    </div>
  );
}
