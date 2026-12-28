import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  UserPlus,
  CheckCircle2,
  ShoppingBag,
  AlertCircle,
  Hash,
} from 'lucide-react';
import {
  Customer,
  Order,
  OrderLineItem,
  PRODUCT_CATEGORIES,
  PaymentMethod,
  Product,
  StoreSettings,
} from '../../types';
import {
  calcLineTotals,
  calcOrderTotals,
  formatVND,
  generateNextCode,
  toSafeInt,
} from '../../utils/moneyMath';
import { ProductThumb } from '../ProductThumb';
import { PrintDocumentModal } from '../PrintDocumentModal';

export interface PosCartTab {
  id: string;
  label: string;
  items: OrderLineItem[];
  customerId: string;
  orderDiscountType: 'vnd' | 'percent';
  orderDiscountValue: number;
  shippingFee: number;
  paymentMethod: PaymentMethod;
  paidCash: number;
  paidTransfer: number;
  paidCard: number;
  notes: string;
}

interface PosViewProps {
  products: Product[];
  customers: Customer[];
  orders: Order[];
  settings: StoreSettings;
  userName: string;
  canViewCostPrice?: boolean;
  carts: PosCartTab[];
  activeCartId: string;
  onCartsChange: (carts: PosCartTab[], nextActiveId?: string) => void;
  onCompleteOrder: (order: Order) => Promise<void>;
  onQuickAddCustomer: (customer: Customer) => Promise<void>;
}

export const PosView: React.FC<PosViewProps> = ({
  products,
  customers,
  orders,
  settings,
  userName,
  canViewCostPrice = true,
  carts,
  activeCartId,
  onCartsChange,
  onCompleteOrder,
  onQuickAddCustomer,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [mobilePane, setMobilePane] = useState<'catalog' | 'cart'>('catalog');
  const [checkingOut, setCheckingOut] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [serialEditIdx, setSerialEditIdx] = useState<number | null>(null);

  const activeCart = carts.find((c) => c.id === activeCartId) || carts[0];

  const updateCart = (patch: Partial<PosCartTab>) => {
    const next = carts.map((c) => (c.id === activeCart.id ? { ...c, ...patch } : c));
    onCartsChange(next);
  };

  const addNewCartTab = () => {
    const id = `cart-${Date.now()}`;
    const nextNum = carts.length + 1;
    onCartsChange(
      [
        ...carts,
        {
          id,
          label: `Đơn ${nextNum}`,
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
        },
      ],
      id
    );
  };

  const closeCartTab = (id: string) => {
    if (carts.length === 1) {
      updateCart({
        items: [],
        customerId: '',
        orderDiscountValue: 0,
        shippingFee: 0,
        paidCash: 0,
        paidTransfer: 0,
        paidCard: 0,
        notes: '',
      });
      return;
    }
    const remaining = carts.filter((c) => c.id !== id);
    const nextActive = id === activeCartId ? remaining[0].id : activeCartId;
    onCartsChange(remaining, nextActive);
  };

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (p.status !== 'active') return false;
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.serials.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [products, search, categoryFilter]);

  const addProductToCart = (p: Product) => {
    setErrorMsg(null);
    if (p.stock <= 0) {
      setErrorMsg(`"${p.name}" hiện đã hết hàng trong kho.`);
      return;
    }
    const existing = activeCart.items.find((i) => i.productId === p.id);
    if (existing) {
      if (existing.quantity >= p.stock) {
        setErrorMsg(`Chỉ còn tối đa ${p.stock} "${p.name}" trong kho.`);
        return;
      }
      updateCart({
        items: activeCart.items.map((i) =>
          i.productId === p.id ? { ...i, quantity: i.quantity + 1 } : i
        ),
      });
    } else {
      updateCart({
        items: [
          ...activeCart.items,
          {
            productId: p.id,
            sku: p.sku,
            name: p.name,
            category: p.category,
            unit: p.unit,
            quantity: 1,
            unitPrice: p.sellPrice,
            costPriceSnapshot: p.costPrice,
            discountType: 'vnd',
            discountValue: 0,
            vatRate: p.vatRate ?? settings.defaultVatRate ?? 0,
            warrantyMonths: p.warrantyMonths,
            serials: [],
          },
        ],
      });
    }
  };

  const updateLine = (idx: number, patch: Partial<OrderLineItem>) => {
    const nextItems = activeCart.items.map((item, i) => {
      if (i !== idx) return item;
      const merged = { ...item, ...patch };
      if (patch.quantity !== undefined) {
        const prod = products.find((p) => p.id === item.productId);
        const maxQty = prod ? prod.stock : 9999;
        merged.quantity = Math.max(1, Math.min(maxQty, Math.round(patch.quantity) || 1));
      }
      return merged;
    });
    updateCart({ items: nextItems });
  };

  const removeLine = (idx: number) => {
    updateCart({ items: activeCart.items.filter((_, i) => i !== idx) });
  };

  const baseTotals = calcOrderTotals({
    items: activeCart.items,
    orderDiscountType: activeCart.orderDiscountType,
    orderDiscountValue: activeCart.orderDiscountValue,
    shippingFee: activeCart.shippingFee,
  });

  const effectivePaid =
    activeCart.paymentMethod === 'debt'
      ? 0
      : activeCart.paymentMethod === 'mixed'
        ? toSafeInt(activeCart.paidCash) +
          toSafeInt(activeCart.paidTransfer) +
          toSafeInt(activeCart.paidCard)
        : activeCart.paymentMethod === 'cash'
          ? activeCart.paidCash > 0
            ? toSafeInt(activeCart.paidCash)
            : baseTotals.grandTotal
          : baseTotals.grandTotal;

  const totals = calcOrderTotals({
    items: activeCart.items,
    orderDiscountType: activeCart.orderDiscountType,
    orderDiscountValue: activeCart.orderDiscountValue,
    shippingFee: activeCart.shippingFee,
    paidAmount: effectivePaid,
  });

  const selectedCustomer = customers.find((c) => c.id === activeCart.customerId);
  const totalItemCount = activeCart.items.reduce((sum, i) => sum + i.quantity, 0);

  const handleCheckout = async () => {
    setErrorMsg(null);
    if (activeCart.items.length === 0) {
      setErrorMsg('Giỏ hàng đang trống. Vui lòng chọn sản phẩm.');
      return;
    }
    if (totals.debtAmount > 0 && !selectedCustomer) {
      setErrorMsg('Đơn có công nợ phải chọn khách hàng cụ thể để theo dõi thu hồi nợ.');
      return;
    }

    setCheckingOut(true);
    try {
      const code = generateNextCode(
        'HD',
        orders.map((o) => o.code)
      );
      const order: Order = {
        id: `hd-${Date.now()}`,
        code,
        createdAt: new Date().toISOString(),
        customerId: selectedCustomer?.id || '',
        customerName: selectedCustomer?.name || 'Khách lẻ',
        customerPhone: selectedCustomer?.phone || '',
        items: activeCart.items,
        subtotal: totals.subtotal,
        itemDiscountTotal: totals.itemDiscountTotal,
        orderDiscountType: activeCart.orderDiscountType,
        orderDiscountValue: activeCart.orderDiscountValue,
        orderDiscountAmount: totals.orderDiscountAmount,
        taxTotal: totals.taxTotal,
        shippingFee: totals.shippingFee,
        grandTotal: totals.grandTotal,
        costTotal: totals.costTotal,
        grossProfit: totals.grossProfit,
        paidCash:
          activeCart.paymentMethod === 'cash'
            ? totals.paidAmount
            : activeCart.paymentMethod === 'mixed'
              ? toSafeInt(activeCart.paidCash)
              : 0,
        paidTransfer:
          activeCart.paymentMethod === 'transfer'
            ? totals.grandTotal
            : activeCart.paymentMethod === 'mixed'
              ? toSafeInt(activeCart.paidTransfer)
              : 0,
        paidCard:
          activeCart.paymentMethod === 'card'
            ? totals.grandTotal
            : activeCart.paymentMethod === 'mixed'
              ? toSafeInt(activeCart.paidCard)
              : 0,
        paidAmount: Math.min(totals.paidAmount, totals.grandTotal),
        debtAmount: totals.debtAmount,
        changeAmount: totals.changeAmount,
        paymentMethod: activeCart.paymentMethod,
        status: 'completed',
        notes: activeCart.notes,
        createdBy: userName,
      };
      await onCompleteOrder(order);
      setCompletedOrder(order);
      closeCartTab(activeCart.id);
      setMobilePane('catalog');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu hóa đơn.');
    } finally {
      setCheckingOut(false);
    }
  };

  const handleQuickCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustName.trim()) return;
    const cust: Customer = {
      id: `kh-${Date.now()}`,
      code: generateNextCode(
        'KH',
        customers.map((c) => c.code)
      ),
      name: newCustName.trim(),
      phone: newCustPhone.trim(),
      email: '',
      address: '',
      type: 'retail',
      taxCode: '',
      totalSpent: 0,
      debt: 0,
      points: 0,
      notes: '',
      createdAt: new Date().toISOString(),
    };
    await onQuickAddCustomer(cust);
    updateCart({ customerId: cust.id });
    setNewCustName('');
    setNewCustPhone('');
    setShowNewCustomer(false);
  };

  return (
    <div className="space-y-4">
      {/* Top row: Order Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {carts.map((c) => {
            const count = c.items.reduce((s, x) => s + x.quantity, 0);
            const active = c.id === activeCart.id;
            return (
              <div
                key={c.id}
                className={`flex min-h-[40px] items-center gap-2 rounded-xl border px-3.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#168bc7] bg-[#168bc7] text-white shadow-xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onCartsChange(carts, c.id)}
                  className="py-1"
                >
                  {c.label}
                  {count > 0 ? ` (${count})` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => closeCartTab(c.id)}
                  className={`rounded-full px-1 text-base leading-none ${
                    active ? 'text-white/80 hover:text-white' : 'text-slate-400 hover:text-red-600'
                  }`}
                  title="Đóng / Xóa hóa đơn"
                >
                  ×
                </button>
              </div>
            );
          })}
          <button
            type="button"
            onClick={addNewCartTab}
            className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-600 hover:border-slate-400 hover:text-slate-900 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Thêm đơn chờ
          </button>
        </div>
      </div>

      {/* Mobile View Switcher (Catalog | Cart) */}
      <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-200/80 p-1 xl:hidden">
        <button
          type="button"
          onClick={() => setMobilePane('catalog')}
          className={`min-h-[44px] rounded-lg text-sm font-bold transition-colors ${
            mobilePane === 'catalog'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600'
          }`}
        >
          Chọn hàng ({filteredProducts.length})
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('cart')}
          className={`min-h-[44px] rounded-lg text-sm font-bold transition-colors ${
            mobilePane === 'cart'
              ? 'bg-[#168bc7] text-white shadow-xs'
              : 'text-slate-700'
          }`}
        >
          Giỏ hàng ({totalItemCount}) · {formatVND(totals.grandTotal, false)}
        </button>
      </div>

      {/* Main Split Layout */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 items-start">
        {/* LEFT: Product Catalog */}
        <div
          className={`${
            mobilePane === 'catalog' ? 'flex' : 'hidden xl:flex'
          } flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white xl:col-span-7 xl:h-[calc(100vh-148px)]`}
        >
          {/* Search & Category Tabs */}
          <div className="space-y-3 border-b border-slate-200 p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm tên sản phẩm, mã SKU, mã vạch hoặc quét Serial..."
                className="h-12 w-full rounded-xl border border-slate-300 bg-slate-50 pl-11 pr-4 text-sm font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-[#168bc7] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setCategoryFilter('ALL')}
                className={`min-h-[38px] rounded-lg px-3.5 text-sm font-semibold whitespace-nowrap transition-colors ${
                  categoryFilter === 'ALL'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Tất cả
              </button>
              {PRODUCT_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`min-h-[38px] rounded-lg px-3.5 text-sm font-semibold whitespace-nowrap transition-colors ${
                    categoryFilter === cat
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Product Grid */}
          <div className="flex-1 overflow-y-auto p-3.5">
            {filteredProducts.length === 0 ? (
              <div className="py-16 text-center text-sm text-slate-500">
                Không tìm thấy sản phẩm phù hợp trong kho.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-2 2xl:grid-cols-3">
                {filteredProducts.map((p) => {
                  const inCart = activeCart.items.find((x) => x.productId === p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => addProductToCart(p)}
                      disabled={p.stock <= 0}
                      className={`group relative flex items-center gap-3.5 rounded-xl border p-3 text-left transition-all active:scale-[0.98] ${
                        p.stock <= 0
                          ? 'cursor-not-allowed border-slate-100 bg-slate-50 opacity-55'
                          : inCart
                            ? 'border-[#168bc7] bg-sky-50/40 ring-1 ring-[#168bc7]/30'
                            : 'border-slate-200 bg-white hover:border-[#168bc7] hover:bg-slate-50/70'
                      }`}
                    >
                      <ProductThumb
                        src={p.imageUrl}
                        alt={p.name}
                        category={p.category}
                        size="lg"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900">
                          {p.name}
                        </div>
                        <div className="mt-1.5 flex items-baseline justify-between gap-2">
                          <span className="font-mono-num text-[15px] font-bold text-[#ea6a1a]">
                            {formatVND(p.sellPrice)}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between text-xs text-slate-500">
                          <span className={p.stock <= p.minStock ? 'font-semibold text-red-600' : ''}>
                            Tồn: {p.stock}
                          </span>
                          {inCart && (
                            <span className="rounded bg-[#168bc7] px-1.5 py-0.5 text-[11px] font-bold text-white">
                              Đã chọn {inCart.quantity}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: Sticky Checkout Panel */}
        <div
          className={`${
            mobilePane === 'cart' ? 'flex' : 'hidden xl:flex'
          } flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs xl:col-span-5 xl:h-[calc(100vh-148px)]`}
        >
          {/* Customer Picker */}
          <div className="flex items-center gap-2 border-b border-slate-200 p-4">
            <select
              value={activeCart.customerId}
              onChange={(e) => updateCart({ customerId: e.target.value })}
              className="h-11 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-sm font-medium text-slate-900 focus:border-[#168bc7] focus:bg-white focus:outline-none"
            >
              <option value="">Khách lẻ (bán trực tiếp)</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.phone ? `— ${c.phone}` : ''}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setShowNewCustomer(true)}
              className="flex h-11 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              <UserPlus className="h-4 w-4" />
              Mới
            </button>
          </div>

          {/* Spacious Cart Lines */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 min-h-[180px]">
            {activeCart.items.length === 0 ? (
              <div className="flex h-full min-h-[200px] flex-col items-center justify-center px-6 text-center text-sm text-slate-400">
                <ShoppingBag className="mb-3 h-10 w-10 text-slate-300" />
                Chạm vào sản phẩm bên trái để thêm vào hóa đơn.
              </div>
            ) : (
              activeCart.items.map((item, idx) => {
                const line = calcLineTotals(item);
                const prod = products.find((p) => p.id === item.productId);
                return (
                  <div key={`${item.productId}-${idx}`} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold leading-snug text-slate-900">
                          {item.name}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span>{item.sku}</span>
                          <span>·</span>
                          <span>BH {item.warrantyMonths}T</span>
                          {prod && prod.serials.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setSerialEditIdx(idx)}
                              className="inline-flex items-center gap-1 font-semibold text-[#168bc7] hover:underline"
                            >
                              <Hash className="h-3 w-3" />
                              {item.serials.length > 0
                                ? `${item.serials.length} Serial`
                                : 'Gán Serial'}
                            </button>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeLine(idx)}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                        title="Xóa dòng"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {/* Touch-friendly stepper */}
                      <div className="flex items-center overflow-hidden rounded-lg border border-slate-300 bg-white">
                        <button
                          type="button"
                          onClick={() => updateLine(idx, { quantity: item.quantity - 1 })}
                          className="flex h-9 w-9 items-center justify-center text-slate-700 hover:bg-slate-100 active:bg-slate-200"
                          aria-label="Giảm số lượng"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          value={item.quantity}
                          onChange={(e) => updateLine(idx, { quantity: Number(e.target.value) })}
                          className="h-9 w-12 text-center font-mono-num text-sm font-bold text-slate-900 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => updateLine(idx, { quantity: item.quantity + 1 })}
                          className="flex h-9 w-9 items-center justify-center text-slate-700 hover:bg-slate-100 active:bg-slate-200"
                          aria-label="Tăng số lượng"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>

                      {/* Price & VAT */}
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          step={1000}
                          value={item.unitPrice}
                          onChange={(e) => updateLine(idx, { unitPrice: toSafeInt(e.target.value) })}
                          className="h-9 w-28 rounded-lg border border-slate-300 px-2.5 text-right font-mono-num text-sm font-medium focus:border-[#168bc7] focus:outline-none"
                          title="Đơn giá bán"
                        />
                        <select
                          value={item.vatRate}
                          onChange={(e) => updateLine(idx, { vatRate: Number(e.target.value) })}
                          className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700"
                          title="Thuế VAT"
                        >
                          <option value={0}>0%</option>
                          <option value={8}>8%</option>
                          <option value={10}>10%</option>
                        </select>
                      </div>

                      <div className="font-mono-num text-[15px] font-bold text-slate-900 ml-auto">
                        {formatVND(line.netBeforeTax)}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Checkout Summary Footer */}
          <div className="space-y-3 border-t border-slate-200 bg-slate-50 p-4">
            {/* Compact Discount & Shipping */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Giảm giá đơn</label>
                <div className="flex">
                  <input
                    type="number"
                    min={0}
                    value={activeCart.orderDiscountValue || ''}
                    placeholder="0"
                    onChange={(e) =>
                      updateCart({ orderDiscountValue: Number(e.target.value) || 0 })
                    }
                    className="h-9 w-full rounded-l-lg border border-slate-300 bg-white px-2.5 font-mono-num text-sm focus:border-[#168bc7] focus:outline-none"
                  />
                  <select
                    value={activeCart.orderDiscountType}
                    onChange={(e) =>
                      updateCart({ orderDiscountType: e.target.value as 'vnd' | 'percent' })
                    }
                    className="h-9 rounded-r-lg border border-l-0 border-slate-300 bg-slate-100 px-2 text-xs font-bold text-slate-700"
                  >
                    <option value="vnd">₫</option>
                    <option value="percent">%</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Phí giao / lắp ráp</label>
                <input
                  type="number"
                  min={0}
                  step={10000}
                  value={activeCart.shippingFee || ''}
                  placeholder="0"
                  onChange={(e) => updateCart({ shippingFee: toSafeInt(e.target.value) })}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono-num text-sm focus:border-[#168bc7] focus:outline-none"
                />
              </div>
            </div>

            {/* Grand Total Row */}
            <div className="space-y-1 border-t border-slate-200 pt-2.5">
              {(totals.orderDiscountAmount + totals.itemDiscountTotal > 0 || totals.taxTotal > 0) && (
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span>
                    Tiền hàng: <strong className="font-mono-num">{formatVND(totals.subtotal)}</strong>
                    {totals.taxTotal > 0 ? ` · VAT: ${formatVND(totals.taxTotal)}` : ''}
                  </span>
                  {totals.orderDiscountAmount + totals.itemDiscountTotal > 0 && (
                    <span className="font-mono-num text-red-600">
                      -{formatVND(totals.orderDiscountAmount + totals.itemDiscountTotal)}
                    </span>
                  )}
                </div>
              )}

              <div className="flex items-baseline justify-between">
                <span className="text-sm font-bold text-slate-800">
                  Khách cần trả ({totalItemCount} SP)
                </span>
                <span className="font-mono-num text-2xl font-extrabold text-[#168bc7]">
                  {formatVND(totals.grandTotal)}
                </span>
              </div>

              {canViewCostPrice && activeCart.items.length > 0 && (
                <div className="flex justify-between text-xs text-slate-500">
                  <span>Lãi gộp ước tính (biên {totals.marginPercent}%)</span>
                  <span className="font-mono-num font-semibold text-emerald-700">
                    {formatVND(totals.grossProfit)}
                  </span>
                </div>
              )}
            </div>

            {/* Payment Method Buttons (Big & Clear) */}
            <div className="grid grid-cols-5 gap-1.5">
              {(
                [
                  ['cash', 'Tiền mặt'],
                  ['transfer', 'CK'],
                  ['card', 'Thẻ'],
                  ['mixed', 'Kết hợp'],
                  ['debt', 'Ghi nợ'],
                ] as const
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => updateCart({ paymentMethod: m })}
                  className={`min-h-[40px] rounded-lg border text-xs font-bold transition-colors ${
                    activeCart.paymentMethod === m
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {activeCart.paymentMethod === 'cash' && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium text-slate-700">Khách đưa:</span>
                <input
                  type="number"
                  min={0}
                  step={10000}
                  value={activeCart.paidCash || ''}
                  placeholder={String(totals.grandTotal)}
                  onChange={(e) => updateCart({ paidCash: toSafeInt(e.target.value) })}
                  className="h-10 w-44 rounded-lg border border-slate-300 bg-white px-3 text-right font-mono-num text-sm font-bold text-slate-900 focus:border-[#168bc7] focus:outline-none"
                />
              </div>
            )}

            {activeCart.paymentMethod === 'mixed' && (
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[11px] font-medium text-slate-600">Tiền mặt</label>
                  <input
                    type="number"
                    min={0}
                    value={activeCart.paidCash || ''}
                    onChange={(e) => updateCart({ paidCash: toSafeInt(e.target.value) })}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 font-mono-num text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600">Chuyển khoản</label>
                  <input
                    type="number"
                    min={0}
                    value={activeCart.paidTransfer || ''}
                    onChange={(e) => updateCart({ paidTransfer: toSafeInt(e.target.value) })}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 font-mono-num text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600">Quẹt thẻ</label>
                  <input
                    type="number"
                    min={0}
                    value={activeCart.paidCard || ''}
                    onChange={(e) => updateCart({ paidCard: toSafeInt(e.target.value) })}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 font-mono-num text-xs"
                  />
                </div>
              </div>
            )}

            {totals.changeAmount > 0 && (
              <div className="flex justify-between text-sm font-bold text-emerald-700">
                <span>Tiền thừa trả khách:</span>
                <span className="font-mono-num">{formatVND(totals.changeAmount)}</span>
              </div>
            )}
            {totals.debtAmount > 0 && (
              <div className="flex justify-between text-sm font-bold text-red-700">
                <span>Ghi công nợ khách hàng:</span>
                <span className="font-mono-num">{formatVND(totals.debtAmount)}</span>
              </div>
            )}

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Big Prominent Checkout Button */}
            <button
              type="button"
              onClick={handleCheckout}
              disabled={checkingOut || activeCart.items.length === 0}
              className="flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-[#ea6a1a] text-base font-bold text-white shadow-sm transition-colors hover:bg-[#d1580d] active:scale-[0.99] disabled:bg-slate-300"
            >
              <CheckCircle2 className="h-5 w-5" />
              {checkingOut ? 'Đang lưu & đồng bộ...' : `THANH TOÁN · ${formatVND(totals.grandTotal)}`}
            </button>
          </div>
        </div>
      </div>

      {/* Quick add customer modal */}
      {showNewCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleQuickCreateCustomer}
            className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <h3 className="text-base font-bold text-slate-900">Thêm nhanh khách hàng</h3>
            <div className="space-y-3">
              <input
                type="text"
                required
                value={newCustName}
                onChange={(e) => setNewCustName(e.target.value)}
                placeholder="Tên khách hàng *"
                className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-[#168bc7] focus:outline-none"
              />
              <input
                type="tel"
                value={newCustPhone}
                onChange={(e) => setNewCustPhone(e.target.value)}
                placeholder="Số điện thoại"
                className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-[#168bc7] focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewCustomer(false)}
                className="min-h-[40px] rounded-xl border border-slate-200 px-4 text-sm font-medium text-slate-700"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="min-h-[40px] rounded-xl bg-[#168bc7] px-5 text-sm font-semibold text-white"
              >
                Lưu &amp; Chọn
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Serial assignment modal */}
      {serialEditIdx !== null && activeCart.items[serialEditIdx] && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          {(() => {
            const item = activeCart.items[serialEditIdx];
            const prod = products.find((p) => p.id === item.productId);
            const available = prod?.serials || [];
            return (
              <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
                <h3 className="text-base font-bold text-slate-900">
                  Gán Serial / IMEI ({item.serials.length}/{item.quantity})
                </h3>
                <p className="text-sm text-slate-600">{item.name}</p>
                <div className="max-h-60 space-y-2 overflow-y-auto">
                  {available.map((sn) => {
                    const checked = item.serials.includes(sn);
                    return (
                      <label
                        key={sn}
                        className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm hover:bg-slate-50"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          className="h-4 w-4 accent-[#168bc7]"
                          onChange={() => {
                            const nextSerials = checked
                              ? item.serials.filter((s) => s !== sn)
                              : item.serials.length < item.quantity
                                ? [...item.serials, sn]
                                : item.serials;
                            updateLine(serialEditIdx, { serials: nextSerials });
                          }}
                        />
                        <span className="font-mono-num font-semibold">{sn}</span>
                      </label>
                    );
                  })}
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setSerialEditIdx(null)}
                    className="min-h-[40px] rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white"
                  >
                    Xong
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      <PrintDocumentModal
        open={!!completedOrder}
        settings={settings}
        order={completedOrder}
        onClose={() => setCompletedOrder(null)}
      />
    </div>
  );
};
