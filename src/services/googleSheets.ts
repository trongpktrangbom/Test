import {
  CashbookEntry,
  Customer,
  DEFAULT_STORE_SETTINGS,
  EMPTY_DATABASE,
  Order,
  Product,
  PurchaseOrder,
  Quotation,
  StaffMember,
  StoreDatabase,
  StoreSettings,
  Supplier,
  WarrantyRecord,
} from '../types';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets';
export const DEFAULT_SHEET_TITLE = 'TechPOS_PC_Database';

export const SHEET_TABS = [
  'SanPham',
  'HoaDon',
  'BaoGia',
  'KhachHang',
  'NhaCungCap',
  'PhieuNhap',
  'BaoHanhSerial',
  'SoQuy',
  'CauHinh',
  'NhanVien',
] as const;

export type SheetTabName = (typeof SHEET_TABS)[number];

export interface DriveSheetFile {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export class UnauthorizedError extends Error {
  constructor() {
    super('Phiên đăng nhập Google đã hết hạn. Vui lòng đăng nhập lại.');
    this.name = 'UnauthorizedError';
  }
}

async function apiFetch(url: string, token: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  if (res.status === 401) {
    throw new UnauthorizedError();
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    let message = `Lỗi Google API (${res.status})`;
    try {
      const parsed = JSON.parse(errText);
      if (parsed?.error?.message) message = parsed.error.message;
    } catch {
      if (errText) message = errText.slice(0, 200);
    }
    throw new Error(message);
  }
  return res;
}

/**
 * Extract spreadsheet ID from either a raw ID or full Google Sheets URL.
 */
export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match) return match[1];
  return trimmed;
}

/**
 * Search Google Drive for existing TechPOS_PC_ spreadsheets owned/accessible by this user.
 * Works across devices (desktop & Android phone) when logging into the same Google account.
 */
export async function findExistingSpreadsheets(token: string): Promise<DriveSheetFile[]> {
  const q = encodeURIComponent(
    "name contains 'TechPOS_PC_' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false"
  );
  const fields = encodeURIComponent('files(id,name,modifiedTime,webViewLink)');
  const orderBy = encodeURIComponent('modifiedTime desc');
  const url = `${DRIVE_API}/files?q=${q}&fields=${fields}&orderBy=${orderBy}&pageSize=10`;
  const res = await apiFetch(url, token);
  const data = await res.json();
  return (data.files || []) as DriveSheetFile[];
}

function getTabHeaders(tab: SheetTabName): string[] {
  switch (tab) {
    case 'SanPham':
      return ['ID', 'SKU', 'MaVach', 'TenSanPham', 'NhomHang', 'Hang', 'DonVi', 'GiaVon', 'GiaBan', 'TonKho', 'BaoHanhThang', 'Socket_RAM', 'JSON_Data'];
    case 'HoaDon':
      return ['ID', 'MaHD', 'NgayBan', 'KhachHang', 'SDT', 'TongTien', 'GiaVon', 'LoiNhuan', 'DaTra', 'CongNo', 'TrangThai', 'JSON_Data'];
    case 'BaoGia':
      return ['ID', 'MaBG', 'TieuDe', 'NgayTao', 'KhachHang', 'TongTien', 'CongSuatW', 'TrangThai', 'JSON_Data'];
    case 'KhachHang':
      return ['ID', 'MaKH', 'TenKH', 'SDT', 'Email', 'LoaiKH', 'TongMua', 'CongNo', 'Diem', 'JSON_Data'];
    case 'NhaCungCap':
      return ['ID', 'MaNCC', 'TenNCC', 'SDT', 'Email', 'TongNhap', 'CongNo', 'JSON_Data'];
    case 'PhieuNhap':
      return ['ID', 'MaPN', 'NgayNhap', 'NhaCungCap', 'TongTien', 'DaTra', 'CongNo', 'JSON_Data'];
    case 'BaoHanhSerial':
      return ['ID', 'MaBH', 'Serial', 'SanPham', 'MaHD', 'KhachHang', 'NgayBan', 'HanBH', 'TrangThai', 'JSON_Data'];
    case 'SoQuy':
      return ['ID', 'MaPhieu', 'Loai', 'HangMuc', 'SoTien', 'HinhThuc', 'DoiTuong', 'NgayTao', 'JSON_Data'];
    case 'CauHinh':
      return ['Key', 'Value', 'JSON_Data'];
    case 'NhanVien':
      return ['ID', 'TenNV', 'EmailGoogle', 'SDT', 'VaiTro', 'TrangThai', 'JSON_Data'];
  }
}

/**
 * Create a brand-new multi-tab Google Spreadsheet styled for direct human inspection in Sheets.
 */
export async function createStoreSpreadsheet(
  token: string,
  title: string = DEFAULT_SHEET_TITLE
): Promise<DriveSheetFile> {
  const createRes = await apiFetch(SHEETS_API, token, {
    method: 'POST',
    body: JSON.stringify({
      properties: {
        title,
        locale: 'vi_VN',
      },
      sheets: SHEET_TABS.map((name, idx) => ({
        properties: {
          sheetId: idx + 1,
          title: name,
          gridProperties: {
            frozenRowCount: 1,
            rowCount: 1000,
            columnCount: getTabHeaders(name).length + 2,
          },
        },
      })),
    }),
  });
  const created = await createRes.json();
  const spreadsheetId: string = created.spreadsheetId;

  // Populate headers row & clean visual header formatting
  const valueData = SHEET_TABS.map((tab) => ({
    range: `${tab}!A1`,
    values: [getTabHeaders(tab)],
  }));

  await apiFetch(`${SHEETS_API}/${spreadsheetId}/values:batchUpdate`, token, {
    method: 'POST',
    body: JSON.stringify({
      valueInputOption: 'RAW',
      data: valueData,
    }),
  });

  // Format header rows cleanly (dark slate background + bold white text)
  const formatRequests = SHEET_TABS.map((_tab, idx) => ({
    repeatCell: {
      range: {
        sheetId: idx + 1,
        startRowIndex: 0,
        endRowIndex: 1,
      },
      cell: {
        userEnteredFormat: {
          backgroundColor: { red: 0.06, green: 0.09, blue: 0.16 },
          textFormat: {
            foregroundColor: { red: 1, green: 1, blue: 1 },
            bold: true,
          },
        },
      },
      fields: 'userEnteredFormat(backgroundColor,textFormat)',
    },
  }));

  await apiFetch(`${SHEETS_API}/${spreadsheetId}:batchUpdate`, token, {
    method: 'POST',
    body: JSON.stringify({ requests: formatRequests }),
  }).catch(() => {
    // Non-fatal formatting failure
  });

  return {
    id: spreadsheetId,
    name: title,
    webViewLink: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    modifiedTime: new Date().toISOString(),
  };
}

/**
 * Ensure all 9 required tabs exist inside a linked spreadsheet.
 */
async function ensureTabsExist(token: string, spreadsheetId: string): Promise<string[]> {
  const metaRes = await apiFetch(
    `${SHEETS_API}/${spreadsheetId}?fields=sheets(properties(title,sheetId))`,
    token
  );
  const meta = await metaRes.json();
  const existingTitles: string[] = (meta.sheets || []).map(
    (s: { properties?: { title?: string } }) => s.properties?.title || ''
  );

  const missingTabs = SHEET_TABS.filter((tab) => !existingTitles.includes(tab));
  if (missingTabs.length > 0) {
    await apiFetch(`${SHEETS_API}/${spreadsheetId}:batchUpdate`, token, {
      method: 'POST',
      body: JSON.stringify({
        requests: missingTabs.map((title) => ({
          addSheet: {
            properties: {
              title,
              gridProperties: { frozenRowCount: 1 },
            },
          },
        })),
      }),
    });

    await apiFetch(`${SHEETS_API}/${spreadsheetId}/values:batchUpdate`, token, {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: missingTabs.map((tab) => ({
          range: `${tab}!A1`,
          values: [getTabHeaders(tab)],
        })),
      }),
    });
  }
  return SHEET_TABS.slice();
}

// Note: Google Sheets has a 50,000 character limit per cell.
// Product images are compressed strictly <= 35KB Data URLs so every JSON row fits safely inside 1 cell!
function safeJsonStringify(obj: unknown): string {
  const str = JSON.stringify(obj);
  if (str.length <= 49000) return str;
  // Strip oversized inline image only if user bypassed compression somehow
  const cloned = JSON.parse(str);
  if (cloned && typeof cloned.imageUrl === 'string' && cloned.imageUrl.length > 38000) {
    cloned.imageUrl = '';
  }
  return JSON.stringify(cloned);
}

function parseJsonColumn<T>(rows: string[][], jsonColIndex: number): T[] {
  const items: T[] = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0) continue;
    const raw = row[jsonColIndex] || row[row.length - 1];
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw) as T;
      if (parsed && typeof parsed === 'object') {
        items.push(parsed);
      }
    } catch {
      // Skip malformed manually edited rows gracefully
    }
  }
  return items;
}

/**
 * Load entire StoreDatabase from Google Sheets in a single batchGet call.
 */
export async function loadDatabaseFromSheet(
  token: string,
  spreadsheetId: string
): Promise<{ database: StoreDatabase; name: string; webViewLink: string }> {
  const metaRes = await apiFetch(
    `${SHEETS_API}/${spreadsheetId}?fields=properties(title),spreadsheetUrl,sheets(properties(title))`,
    token
  );
  const meta = await metaRes.json();
  await ensureTabsExist(token, spreadsheetId);

  const rangesQuery = SHEET_TABS.map((t) => `ranges=${encodeURIComponent(`${t}!A1:P`)}`).join('&');
  const valRes = await apiFetch(`${SHEETS_API}/${spreadsheetId}/values:batchGet?${rangesQuery}`, token);
  const valData = await valRes.json();
  const valueRanges: Array<{ range?: string; values?: string[][] }> = valData.valueRanges || [];

  const getRows = (tabIndex: number): string[][] => valueRanges[tabIndex]?.values || [];

  const products = parseJsonColumn<Product>(getRows(0), 12);
  const orders = parseJsonColumn<Order>(getRows(1), 11);
  const quotations = parseJsonColumn<Quotation>(getRows(2), 8);
  const customers = parseJsonColumn<Customer>(getRows(3), 9);
  const suppliers = parseJsonColumn<Supplier>(getRows(4), 7);
  const purchaseOrders = parseJsonColumn<PurchaseOrder>(getRows(5), 7);
  const warrantyRecords = parseJsonColumn<WarrantyRecord>(getRows(6), 9);
  const cashbook = parseJsonColumn<CashbookEntry>(getRows(7), 8);

  const settingsRows = getRows(8);
  let settings: StoreSettings = { ...DEFAULT_STORE_SETTINGS };
  for (let i = 1; i < settingsRows.length; i++) {
    const r = settingsRows[i];
    if (r?.[0] === 'STORE_SETTINGS' && r[2]) {
      try {
        settings = { ...DEFAULT_STORE_SETTINGS, ...JSON.parse(r[2]) };
      } catch {
        // Keep defaults
      }
    }
  }

  const staff = parseJsonColumn<StaffMember>(getRows(9), 6);

  return {
    database: {
      ...EMPTY_DATABASE,
      products,
      orders,
      quotations,
      customers,
      suppliers,
      purchaseOrders,
      warrantyRecords,
      cashbook,
      staff,
      settings,
    },
    name: meta.properties?.title || DEFAULT_SHEET_TITLE,
    webViewLink: meta.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
  };
}

function serializeTabRows(tab: SheetTabName, db: StoreDatabase): (string | number)[][] {
  const header = getTabHeaders(tab);
  switch (tab) {
    case 'SanPham':
      return [
        header,
        ...db.products.map((p) => [
          p.id,
          p.sku,
          p.barcode,
          p.name,
          p.category,
          p.brand,
          p.unit,
          p.costPrice,
          p.sellPrice,
          p.stock,
          p.warrantyMonths,
          [p.specs?.socket, p.specs?.ramType, p.specs?.formFactor].filter(Boolean).join(' / '),
          safeJsonStringify(p),
        ]),
      ];
    case 'HoaDon':
      return [
        header,
        ...db.orders.map((o) => [
          o.id,
          o.code,
          o.createdAt,
          o.customerName,
          o.customerPhone,
          o.grandTotal,
          o.costTotal,
          o.grossProfit,
          o.paidAmount,
          o.debtAmount,
          o.status,
          safeJsonStringify(o),
        ]),
      ];
    case 'BaoGia':
      return [
        header,
        ...db.quotations.map((q) => [
          q.id,
          q.code,
          q.title,
          q.createdAt,
          q.customerName,
          q.grandTotal,
          q.estimatedWattage,
          q.status,
          safeJsonStringify(q),
        ]),
      ];
    case 'KhachHang':
      return [
        header,
        ...db.customers.map((c) => [
          c.id,
          c.code,
          c.name,
          c.phone,
          c.email,
          c.type,
          c.totalSpent,
          c.debt,
          c.points,
          safeJsonStringify(c),
        ]),
      ];
    case 'NhaCungCap':
      return [
        header,
        ...db.suppliers.map((s) => [
          s.id,
          s.code,
          s.name,
          s.phone,
          s.email,
          s.totalPurchased,
          s.debt,
          safeJsonStringify(s),
        ]),
      ];
    case 'PhieuNhap':
      return [
        header,
        ...db.purchaseOrders.map((po) => [
          po.id,
          po.code,
          po.createdAt,
          po.supplierName,
          po.grandTotal,
          po.paidAmount,
          po.debtAmount,
          safeJsonStringify(po),
        ]),
      ];
    case 'BaoHanhSerial':
      return [
        header,
        ...db.warrantyRecords.map((w) => [
          w.id,
          w.code,
          w.serial,
          w.productName,
          w.orderCode,
          w.customerName,
          w.soldDate,
          w.warrantyUntil,
          w.status,
          safeJsonStringify(w),
        ]),
      ];
    case 'SoQuy':
      return [
        header,
        ...db.cashbook.map((cb) => [
          cb.id,
          cb.code,
          cb.type === 'receipt' ? 'Thu' : 'Chi',
          cb.category,
          cb.amount,
          cb.paymentMethod === 'cash' ? 'Tiền mặt' : 'Chuyển khoản',
          cb.partyName,
          cb.createdAt,
          safeJsonStringify(cb),
        ]),
      ];
    case 'CauHinh':
      return [
        header,
        ['STORE_SETTINGS', db.settings.storeName, JSON.stringify(db.settings)],
        ['LAST_SYNC', new Date().toISOString(), ''],
      ];
    case 'NhanVien':
      return [
        header,
        ...db.staff.map((nv) => [
          nv.id,
          nv.name,
          nv.email,
          nv.phone,
          nv.role,
          nv.active ? 'Đang hoạt động' : 'Tạm khóa',
          safeJsonStringify(nv),
        ]),
      ];
  }
}

/**
 * Save specific modified tab(s) back to Google Sheets cleanly (clears old tail rows first).
 */
export async function syncTabsToSheet(
  token: string,
  spreadsheetId: string,
  db: StoreDatabase,
  tabs: SheetTabName[]
): Promise<void> {
  const uniqueTabs = Array.from(new Set(tabs));
  if (uniqueTabs.length === 0) return;

  // Clear affected tab ranges before writing so deleted records don't linger
  await apiFetch(`${SHEETS_API}/${spreadsheetId}/values:batchClear`, token, {
    method: 'POST',
    body: JSON.stringify({
      ranges: uniqueTabs.map((t) => `${t}!A1:P`),
    }),
  });

  await apiFetch(`${SHEETS_API}/${spreadsheetId}/values:batchUpdate`, token, {
    method: 'POST',
    body: JSON.stringify({
      valueInputOption: 'RAW',
      data: uniqueTabs.map((tab) => ({
        range: `${tab}!A1`,
        values: serializeTabRows(tab, db),
      })),
    }),
  });
}

export async function saveAllToSheet(
  token: string,
  spreadsheetId: string,
  db: StoreDatabase
): Promise<void> {
  await syncTabsToSheet(token, spreadsheetId, db, [...SHEET_TABS]);
}

/**
 * Export any tabular array to a UTF-8 BOM CSV file compatible with Excel in Vietnamese.
 */
export function downloadCSV(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escape = (val: string | number) => {
    const s = String(val ?? '');
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
