import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Printer,
  ShoppingCart,
  Trash2,
  XCircle,
  ShieldCheck,
  PackagePlus,
} from 'lucide-react';
import {
  Order,
  OrderLineItem,
  Product,
  PurchaseLineItem,
  PurchaseOrder,
  Quotation,
  StoreSettings,
  Supplier,
  WarrantyRecord,
} from '../../types';
import {
  calcVatAmount,
  formatDateVN,
  formatVND,
  generateNextCode,
  toSafeInt,
} from '../../utils/moneyMath';
import { PrintDocumentModal } from '../PrintDocumentModal';
import { ConfirmModal } from '../ConfirmModal';

/* ========================== PURCHASES VIEW (NHẬP HÀNG) ========================== */

interface PurchasesViewProps {
  products: Product[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  onCreatePurchase: (po: PurchaseOrder) => Promise<void>;
}

export const PurchasesView: React.FC<PurchasesViewProps> = ({
  products,
  suppliers,
  purchaseOrders,
  onCreatePurchase,
}) => {
  const [creating, setCreating] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [items, setItems] = useState<PurchaseLineItem[]>([]);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [paidAmount, setPaidAmount] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'transfer'>('transfer');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [pickProdId, setPickProdId] = useState('');

  const totals = useMemo(() => {
    let subtotal = 0;
    let taxTotal = 0;
    for (const it of items) {
      const line = toSafeInt(it.unitCost) * Math.max(1, it.quantity);
      subtotal += line;
      taxTotal += calcVatAmount(line, it.vatRate);
    }
    const disc = Math.min(subtotal, toSafeInt(discountAmount));
    const grandTotal = Math.max(0, subtotal - disc + taxTotal);
    const paid = paidAmount === '' ? grandTotal : Math.min(grandTotal, toSafeInt(paidAmount));
    const debt = grandTotal - paid;
    return { subtotal, taxTotal, disc, grandTotal, paid, debt };
  }, [items, discountAmount, paidAmount]);

  const addItem = () => {
    const p = products.find((x) => x.id === pickProdId);
    if (!p) return;
    if (items.some((i) => i.productId === p.id)) return;
    setItems([
      ...items,
      {
        productId: p.id,
        sku: p.sku,
        name: p.name,
        quantity: 1,
        unitCost: p.costPrice,
        vatRate: p.vatRate || 0,
        serials: [],
      },
    ]);
    setPickProdId('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;
    setSaving(true);
    try {
      const sup = suppliers.find((s) => s.id === supplierId);
      const po: PurchaseOrder = {
        id: `pn-${Date.now()}`,
        code: generateNextCode(
          'PN',
          purchaseOrders.map((p) => p.code)
        ),
        createdAt: new Date().toISOString(),
        supplierId: sup?.id || '',
        supplierName: sup?.name || 'Nhà cung cấp lẻ',
        items,
        subtotal: totals.subtotal,
        taxTotal: totals.taxTotal,
        discountAmount: totals.disc,
        grandTotal: totals.grandTotal,
        paidAmount: totals.paid,
        debtAmount: totals.debt,
        paymentMethod,
        notes,
      };
      await onCreatePurchase(po);
      setCreating(false);
      setItems([]);
      setPaidAmount('');
      setDiscountAmount(0);
      setNotes('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Nhập hàng &amp; Giá vốn bình quân
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Tự động tăng tồn kho, tính lại giá vốn bình quân gia quyền chuẩn kế toán và ghi nhận công nợ nhà cung cấp.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
        >
          <PackagePlus className="h-4 w-4" />
          Tạo phiếu nhập hàng
        </button>
      </div>

      {creating && (
        <form onSubmit={handleSave} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Phiếu nhập hàng mới</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="">Chọn nhà cung cấp (tùy chọn)</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>
            <div className="flex gap-2 sm:col-span-2">
              <select
                value={pickProdId}
                onChange={(e) => setPickProdId(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="">-- Chọn sản phẩm cần nhập --</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} · {p.name} (tồn {p.stock})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={addItem}
                className="rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
              >
                + Thêm dòng
              </button>
            </div>
          </div>

          {items.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-left text-slate-600">
                  <tr>
                    <th className="py-2 pl-3 pr-2 font-semibold">Sản phẩm</th>
                    <th className="py-2 pr-2 font-semibold">SL nhập</th>
                    <th className="py-2 pr-2 font-semibold">Giá nhập (VNĐ)</th>
                    <th className="py-2 pr-2 font-semibold">Serial mới (cách phẩy)</th>
                    <th className="py-2 pr-2 text-right font-semibold">Thành tiền</th>
                    <th className="py-2 pr-3"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((it, idx) => (
                    <tr key={it.productId}>
                      <td className="py-2 pl-3 pr-2 font-medium text-slate-900">{it.name}</td>
                      <td className="py-2 pr-2">
                        <input
                          type="number"
                          min={1}
                          value={it.quantity}
                          onChange={(e) =>
                            setItems(
                              items.map((x, i) =>
                                i === idx ? { ...x, quantity: Math.max(1, Number(e.target.value) || 1) } : x
                              )
                            )
                          }
                          className="w-16 rounded border border-slate-300 px-2 py-1 font-mono-num"
                        />
                      </td>
                      <td className="py-2 pr-2">
                        <input
                          type="number"
                          min={0}
                          step={1000}
                          value={it.unitCost}
                          onChange={(e) =>
                            setItems(
                              items.map((x, i) =>
                                i === idx ? { ...x, unitCost: toSafeInt(e.target.value) } : x
                              )
                            )
                          }
                          className="w-28 rounded border border-slate-300 px-2 py-1 font-mono-num"
                        />
                      </td>
                      <td className="py-2 pr-2">
                        <input
                          type="text"
                          value={it.serials.join(', ')}
                          onChange={(e) =>
                            setItems(
                              items.map((x, i) =>
                                i === idx
                                  ? {
                                      ...x,
                                      serials: e.target.value
                                        .split(',')
                                        .map((s) => s.trim())
                                        .filter(Boolean),
                                    }
                                  : x
                              )
                            )
                          }
                          placeholder="SN1, SN2..."
                          className="w-36 rounded border border-slate-300 px-2 py-1 font-mono-num"
                        />
                      </td>
                      <td className="py-2 pr-2 text-right font-mono-num font-semibold">
                        {formatVND(it.quantity * it.unitCost)}
                      </td>
                      <td className="py-2 pr-3 text-right">
                        <button
                          type="button"
                          onClick={() => setItems(items.filter((_, i) => i !== idx))}
                          className="text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 text-xs">
            <div>
              <label className="mb-1 block text-slate-500">Chiết khấu NCC</label>
              <input
                type="number"
                min={0}
                value={discountAmount}
                onChange={(e) => setDiscountAmount(toSafeInt(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono-num"
              />
            </div>
            <div>
              <label className="mb-1 block text-slate-500">Đã trả NCC (để trống = trả đủ)</label>
              <input
                type="number"
                min={0}
                value={paidAmount}
                placeholder={String(totals.grandTotal)}
                onChange={(e) => setPaidAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono-num"
              />
            </div>
            <div>
              <label className="mb-1 block text-slate-500">Hình thức thanh toán</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as 'cash' | 'transfer')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              >
                <option value="transfer">Chuyển khoản</option>
                <option value="cash">Tiền mặt</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-slate-500">Ghi chú</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Số HĐ VAT đầu vào..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
            <div className="text-xs text-slate-600">
              Tổng phiếu nhập:{' '}
              <strong className="font-mono-num text-sm text-slate-900">
                {formatVND(totals.grandTotal)}
              </strong>{' '}
              · Nợ lại NCC:{' '}
              <strong className="font-mono-num text-red-700">{formatVND(totals.debt)}</strong>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving || items.length === 0}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white disabled:bg-slate-400"
              >
                {saving ? 'Đang lưu...' : 'Hoàn thành nhập kho'}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {purchaseOrders.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">Chưa có phiếu nhập hàng nào.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="py-3 pl-4 pr-3 font-semibold">Mã phiếu</th>
                  <th className="py-3 pr-3 font-semibold">Ngày nhập</th>
                  <th className="py-3 pr-3 font-semibold">Nhà cung cấp</th>
                  <th className="py-3 pr-3 text-right font-semibold">Số mặt hàng</th>
                  <th className="py-3 pr-3 text-right font-semibold">Tổng tiền</th>
                  <th className="py-3 pr-4 text-right font-semibold">Còn nợ NCC</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchaseOrders.map((po) => (
                  <tr key={po.id} className="hover:bg-slate-50">
                    <td className="py-3 pl-4 pr-3 font-mono-num font-semibold text-slate-900">{po.code}</td>
                    <td className="py-3 pr-3 text-slate-600">{formatDateVN(po.createdAt, true)}</td>
                    <td className="py-3 pr-3 text-slate-800">{po.supplierName}</td>
                    <td className="py-3 pr-3 text-right font-mono-num">{po.items.length}</td>
                    <td className="py-3 pr-3 text-right font-mono-num font-semibold text-slate-900">
                      {formatVND(po.grandTotal)}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono-num text-red-700">
                      {po.debtAmount > 0 ? formatVND(po.debtAmount) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

/* ========================== QUOTATIONS VIEW (BÁO GIÁ) ========================== */

interface QuotationsViewProps {
  quotations: Quotation[];
  settings: StoreSettings;
  onPushToPos: (items: OrderLineItem[], note: string) => void;
  onDeleteQuotation: (id: string) => Promise<void>;
}

export const QuotationsView: React.FC<QuotationsViewProps> = ({
  quotations,
  settings,
  onPushToPos,
  onDeleteQuotation,
}) => {
  const [previewQuote, setPreviewQuote] = useState<Quotation | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Quotation | null>(null);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Báo giá cấu hình PC &amp; Laptop
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          In phiếu báo giá chuyên nghiệp cho khách hoặc đẩy trực tiếp vào hóa đơn POS.
        </p>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {quotations.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">
            Chưa có báo giá nào. Hãy dùng tính năng AI Build PC để lưu báo giá cấu hình đầu tiên.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="py-3 pl-4 pr-3 font-semibold">Mã BG</th>
                  <th className="py-3 pr-3 font-semibold">Tên cấu hình</th>
                  <th className="py-3 pr-3 font-semibold">Ngày tạo</th>
                  <th className="py-3 pr-3 text-right font-semibold">Tổng tiền</th>
                  <th className="py-3 pr-3 text-right font-semibold">Lãi dự kiến</th>
                  <th className="py-3 pr-4 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {quotations.map((q) => (
                  <tr key={q.id} className="hover:bg-slate-50">
                    <td className="py-3 pl-4 pr-3 font-mono-num font-semibold text-slate-900">{q.code}</td>
                    <td className="py-3 pr-3">
                      <div className="font-medium text-slate-900">{q.title}</div>
                      <div className="text-[11px] text-slate-500">{q.items.length} linh kiện</div>
                    </td>
                    <td className="py-3 pr-3 text-slate-600">{formatDateVN(q.createdAt)}</td>
                    <td className="py-3 pr-3 text-right font-mono-num font-bold text-slate-900">
                      {formatVND(q.grandTotal)}
                    </td>
                    <td className="py-3 pr-3 text-right font-mono-num text-emerald-700">
                      {formatVND(q.grossProfit)}
                    </td>
                    <td className="py-3 pr-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onPushToPos(q.items, `Chuyển từ báo giá ${q.code}`)}
                          className="rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                        >
                          <ShoppingCart className="mr-1 inline h-3 w-3" />
                          Chốt đơn
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewQuote(q)}
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title="In báo giá"
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(q)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="Xóa báo giá"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <PrintDocumentModal
        open={!!previewQuote}
        settings={settings}
        quotation={previewQuote}
        onClose={() => setPreviewQuote(null)}
      />

      <ConfirmModal
        open={!!deleteTarget}
        title="Xóa báo giá?"
        description={`Xóa báo giá ${deleteTarget?.code} khỏi Google Sheets?`}
        confirmLabel="Xóa"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await onDeleteQuotation(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};

/* ========================== ORDERS VIEW (HÓA ĐƠN) ========================== */

interface OrdersViewProps {
  orders: Order[];
  settings: StoreSettings;
  canCancelOrders?: boolean;
  canViewCostPrice?: boolean;
  onCancelOrder: (orderId: string) => Promise<void>;
}

export const OrdersView: React.FC<OrdersViewProps> = ({
  orders,
  settings,
  canCancelOrders = true,
  canViewCostPrice = true,
  onCancelOrder,
}) => {
  const [search, setSearch] = useState('');
  const [printOrder, setPrintOrder] = useState<Order | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      (o) =>
        o.code.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q)
    );
  }, [orders, search]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Hóa đơn bán hàng
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Tra cứu lịch sử giao dịch, in lại hóa đơn hoặc hủy đơn hoàn tồn kho tự động.
          </p>
        </div>
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm mã HĐ, tên/SĐT khách..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs focus:outline-none"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">Chưa có hóa đơn nào.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="py-3.5 pl-4 pr-3 font-semibold">Mã HĐ</th>
                  <th className="py-3.5 pr-3 font-semibold">Thời gian</th>
                  <th className="py-3.5 pr-3 font-semibold">Khách hàng</th>
                  <th className="py-3.5 pr-3 text-right font-semibold">Tổng tiền</th>
                  {canViewCostPrice && (
                    <th className="py-3.5 pr-3 text-right font-semibold">Lãi gộp</th>
                  )}
                  <th className="py-3.5 pr-3 text-right font-semibold">Công nợ</th>
                  <th className="py-3.5 pr-3 font-semibold">Trạng thái</th>
                  <th className="py-3.5 pr-4 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50">
                    <td className="py-3.5 pl-4 pr-3 font-mono-num font-semibold text-slate-900">{o.code}</td>
                    <td className="py-3.5 pr-3 text-xs text-slate-600">{formatDateVN(o.createdAt, true)}</td>
                    <td className="py-3.5 pr-3 text-slate-800">{o.customerName}</td>
                    <td className="py-3.5 pr-3 text-right font-mono-num font-semibold text-slate-900">
                      {formatVND(o.grandTotal)}
                    </td>
                    {canViewCostPrice && (
                      <td className="py-3.5 pr-3 text-right font-mono-num text-emerald-700">
                        {o.status === 'completed' ? formatVND(o.grossProfit) : '—'}
                      </td>
                    )}
                    <td className="py-3.5 pr-3 text-right font-mono-num text-red-700">
                      {o.debtAmount > 0 && o.status === 'completed' ? formatVND(o.debtAmount) : '—'}
                    </td>
                    <td className="py-3.5 pr-3">
                      <span
                        className={`text-xs font-semibold ${
                          o.status === 'completed' ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {o.status === 'completed' ? 'Hoàn thành' : 'Đã hủy'}
                      </span>
                    </td>
                    <td className="py-3.5 pr-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPrintOrder(o)}
                          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                          title="In hóa đơn"
                        >
                          <Printer className="h-4 w-4" />
                        </button>
                        {canCancelOrders && o.status === 'completed' && (
                          <button
                            type="button"
                            onClick={() => setCancelTarget(o)}
                            className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            title="Hủy hóa đơn & hoàn kho"
                          >
                            <XCircle className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <PrintDocumentModal
        open={!!printOrder}
        settings={settings}
        order={printOrder}
        onClose={() => setPrintOrder(null)}
      />

      <ConfirmModal
        open={!!cancelTarget}
        title={`Hủy hóa đơn ${cancelTarget?.code}?`}
        description="Hóa đơn sẽ được đánh dấu Đã hủy và hệ thống sẽ tự động hoàn lại số lượng tồn kho cùng số Serial cho các sản phẩm trong đơn."
        confirmLabel="Xác nhận hủy đơn"
        onCancel={() => setCancelTarget(null)}
        onConfirm={async () => {
          if (!cancelTarget) return;
          await onCancelOrder(cancelTarget.id);
          setCancelTarget(null);
        }}
      />
    </div>
  );
};

/* ========================== WARRANTY VIEW (BẢO HÀNH SERIAL) ========================== */

interface WarrantyViewProps {
  records: WarrantyRecord[];
  onSaveRecord: (record: WarrantyRecord) => Promise<void>;
}

const STATUS_LABELS: Record<WarrantyRecord['status'], string> = {
  sold: 'Đang bảo hành',
  received: 'Đã tiếp nhận',
  sent_brand: 'Gửi hãng xử lý',
  ready: 'Sẵn sàng trả khách',
  returned: 'Đã trả khách',
};

export const WarrantyView: React.FC<WarrantyViewProps> = ({ records, onSaveRecord }) => {
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<WarrantyRecord | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return records;
    return records.filter(
      (w) =>
        w.serial.toLowerCase().includes(q) ||
        w.productName.toLowerCase().includes(q) ||
        w.customerName.toLowerCase().includes(q) ||
        w.customerPhone.toLowerCase().includes(q) ||
        w.orderCode.toLowerCase().includes(q)
    );
  }, [records, search]);

  const openNew = () => {
    const today = new Date().toISOString();
    setEditing({
      id: `bh-${Date.now()}`,
      code: generateNextCode(
        'BH',
        records.map((r) => r.code)
      ),
      serial: '',
      productId: '',
      productName: '',
      orderCode: '',
      customerId: '',
      customerName: '',
      customerPhone: '',
      soldDate: today,
      warrantyUntil: today,
      issueDescription: '',
      resolutionNotes: '',
      serviceFee: 0,
      status: 'received',
      updatedAt: today,
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Bảo hành &amp; Tra cứu Serial / IMEI
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Tự động lưu Serial khi bán hàng, tra cứu hạn bảo hành và theo dõi phiếu sửa chữa / RMA.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nhập Serial, SĐT hoặc tên máy..."
              className="rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={openNew}
            className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Tiếp nhận bảo hành
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center text-xs text-slate-500">
            <ShieldCheck className="mb-2 h-8 w-8 text-slate-300" />
            Chưa có dữ liệu Serial hoặc phiếu tiếp nhận bảo hành.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="py-3 pl-4 pr-3 font-semibold">Serial / IMEI</th>
                  <th className="py-3 pr-3 font-semibold">Sản phẩm</th>
                  <th className="py-3 pr-3 font-semibold">Khách hàng</th>
                  <th className="py-3 pr-3 font-semibold">Hạn bảo hành</th>
                  <th className="py-3 pr-3 font-semibold">Trạng thái</th>
                  <th className="py-3 pr-4 text-right font-semibold">Xử lý</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((w) => {
                  const expired = new Date(w.warrantyUntil) < new Date();
                  return (
                    <tr key={w.id} className="hover:bg-slate-50">
                      <td className="py-3 pl-4 pr-3 font-mono-num font-semibold text-slate-900">
                        {w.serial || w.code}
                      </td>
                      <td className="py-3 pr-3">
                        <div className="font-medium text-slate-900">{w.productName}</div>
                        {w.issueDescription && (
                          <div className="text-[11px] text-slate-500">Lỗi: {w.issueDescription}</div>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-slate-700">
                        {w.customerName} {w.customerPhone ? `· ${w.customerPhone}` : ''}
                      </td>
                      <td className="py-3 pr-3">
                        <span className={`font-mono-num ${expired ? 'text-red-600' : 'text-slate-700'}`}>
                          {formatDateVN(w.warrantyUntil)} {expired ? '(Hết hạn)' : ''}
                        </span>
                      </td>
                      <td className="py-3 pr-3 font-medium text-slate-800">
                        {STATUS_LABELS[w.status]}
                      </td>
                      <td className="py-3 pr-4 text-right">
                        <button
                          type="button"
                          onClick={() => setEditing({ ...w })}
                          className="text-xs font-medium text-blue-600 hover:underline"
                        >
                          Cập nhật
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSaveRecord({ ...editing, updatedAt: new Date().toISOString() });
              setEditing(null);
            }}
            className="w-full max-w-lg space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xl text-xs"
          >
            <h3 className="text-sm font-semibold text-slate-900">Phiếu bảo hành / Sửa chữa</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                value={editing.productName}
                onChange={(e) => setEditing({ ...editing, productName: e.target.value })}
                placeholder="Tên sản phẩm / Laptop *"
                className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2"
              />
              <input
                type="text"
                value={editing.serial}
                onChange={(e) => setEditing({ ...editing, serial: e.target.value })}
                placeholder="Số Serial / IMEI"
                className="rounded-lg border border-slate-300 px-3 py-2 font-mono-num"
              />
              <select
                value={editing.status}
                onChange={(e) =>
                  setEditing({ ...editing, status: e.target.value as WarrantyRecord['status'] })
                }
                className="rounded-lg border border-slate-300 px-3 py-2"
              >
                {Object.entries(STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={editing.customerName}
                onChange={(e) => setEditing({ ...editing, customerName: e.target.value })}
                placeholder="Tên khách hàng"
                className="rounded-lg border border-slate-300 px-3 py-2"
              />
              <input
                type="tel"
                value={editing.customerPhone}
                onChange={(e) => setEditing({ ...editing, customerPhone: e.target.value })}
                placeholder="Số điện thoại"
                className="rounded-lg border border-slate-300 px-3 py-2"
              />
              <textarea
                rows={2}
                value={editing.issueDescription}
                onChange={(e) => setEditing({ ...editing, issueDescription: e.target.value })}
                placeholder="Tình trạng lỗi khách báo..."
                className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2"
              />
              <textarea
                rows={2}
                value={editing.resolutionNotes}
                onChange={(e) => setEditing({ ...editing, resolutionNotes: e.target.value })}
                placeholder="Kết quả kiểm tra / hướng xử lý..."
                className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white"
              >
                Lưu phiếu
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
