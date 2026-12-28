import { OrderLineItem } from '../types';

/**
 * Exact integer-safe arithmetic engine for Vietnamese Dong (VND).
 * All intermediate monetary values are rounded to safe integers to eliminate
 * IEEE 754 floating-point drift (e.g. 0.1 + 0.2 !== 0.3).
 */
export function toSafeInt(value: number | string | undefined | null): number {
  const num = typeof value === 'string' ? Number(value.replace(/[^\d.-]/g, '')) : Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num);
}

export function clampNonNegative(value: number): number {
  const safe = toSafeInt(value);
  return safe < 0 ? 0 : safe;
}

export function lineSubtotal(unitPrice: number, quantity: number): number {
  const p = clampNonNegative(unitPrice);
  const q = Math.max(0, Math.round(Number(quantity) || 0));
  return p * q;
}

export function calcDiscountAmount(
  baseAmount: number,
  discountType: 'vnd' | 'percent',
  discountValue: number
): number {
  const base = clampNonNegative(baseAmount);
  const val = Math.max(0, Number(discountValue) || 0);
  if (val <= 0 || base <= 0) return 0;

  if (discountType === 'percent') {
    const pct = Math.min(100, val);
    // Multiply by basis points (x100) before rounding to prevent float inaccuracy
    return Math.round((base * Math.round(pct * 100)) / 10000);
  }
  return Math.min(base, toSafeInt(val));
}

export function calcVatAmount(taxableAmount: number, vatRate: number): number {
  const base = clampNonNegative(taxableAmount);
  const rate = Math.max(0, Math.min(100, Number(vatRate) || 0));
  if (base <= 0 || rate <= 0) return 0;
  return Math.round((base * Math.round(rate * 100)) / 10000);
}

export interface CalculatedLineTotals {
  rawSubtotal: number;
  discountAmount: number;
  netBeforeTax: number;
  taxAmount: number;
  lineTotal: number;
  lineCost: number;
  lineProfit: number;
}

export function calcLineTotals(item: OrderLineItem): CalculatedLineTotals {
  const rawSubtotal = lineSubtotal(item.unitPrice, item.quantity);
  const discountAmount = calcDiscountAmount(rawSubtotal, item.discountType, item.discountValue);
  const netBeforeTax = Math.max(0, rawSubtotal - discountAmount);
  const taxAmount = calcVatAmount(netBeforeTax, item.vatRate);
  const lineTotal = netBeforeTax + taxAmount;
  const lineCost = lineSubtotal(item.costPriceSnapshot, item.quantity);
  const lineProfit = netBeforeTax - lineCost;

  return {
    rawSubtotal,
    discountAmount,
    netBeforeTax,
    taxAmount,
    lineTotal,
    lineCost,
    lineProfit,
  };
}

export interface CalculatedOrderTotals {
  subtotal: number;
  itemDiscountTotal: number;
  afterItemDiscount: number;
  orderDiscountAmount: number;
  taxTotal: number;
  shippingFee: number;
  grandTotal: number;
  costTotal: number;
  grossProfit: number;
  marginPercent: number;
  paidAmount: number;
  changeAmount: number;
  debtAmount: number;
}

export function calcOrderTotals(params: {
  items: OrderLineItem[];
  orderDiscountType: 'vnd' | 'percent';
  orderDiscountValue: number;
  shippingFee: number;
  paidAmount?: number;
}): CalculatedOrderTotals {
  let subtotal = 0;
  let itemDiscountTotal = 0;
  let costTotal = 0;

  // Track net values per item to compute VAT after pro-rating order-level discount
  const lineNets: { net: number; vatRate: number }[] = [];

  for (const item of params.items) {
    const line = calcLineTotals(item);
    subtotal += line.rawSubtotal;
    itemDiscountTotal += line.discountAmount;
    costTotal += line.lineCost;
    lineNets.push({ net: line.netBeforeTax, vatRate: item.vatRate });
  }

  const afterItemDiscount = Math.max(0, subtotal - itemDiscountTotal);
  const orderDiscountAmount = calcDiscountAmount(
    afterItemDiscount,
    params.orderDiscountType,
    params.orderDiscountValue
  );

  const taxableTotal = Math.max(0, afterItemDiscount - orderDiscountAmount);

  // Exact VAT calculation proportionally distributing order discount
  let taxTotal = 0;
  if (afterItemDiscount > 0 && taxableTotal > 0) {
    let remainingDiscount = orderDiscountAmount;
    lineNets.forEach((ln, idx) => {
      const share =
        idx === lineNets.length - 1
          ? remainingDiscount
          : Math.round((orderDiscountAmount * ln.net) / afterItemDiscount);
      remainingDiscount -= share;
      const lineTaxable = Math.max(0, ln.net - share);
      taxTotal += calcVatAmount(lineTaxable, ln.vatRate);
    });
  }

  const shippingFee = clampNonNegative(params.shippingFee);
  const grandTotal = taxableTotal + taxTotal + shippingFee;

  // Gross profit = Net revenue (excluding VAT and pass-through shipping) minus Cost of Goods Sold
  const grossProfit = taxableTotal - costTotal;
  const marginPercent = taxableTotal > 0 ? Math.round((grossProfit * 1000) / taxableTotal) / 10 : 0;

  const paid = params.paidAmount !== undefined ? clampNonNegative(params.paidAmount) : grandTotal;
  const changeAmount = paid > grandTotal ? paid - grandTotal : 0;
  const debtAmount = grandTotal > paid ? grandTotal - paid : 0;

  return {
    subtotal,
    itemDiscountTotal,
    afterItemDiscount,
    orderDiscountAmount,
    taxTotal,
    shippingFee,
    grandTotal,
    costTotal,
    grossProfit,
    marginPercent,
    paidAmount: paid,
    changeAmount,
    debtAmount,
  };
}

/**
 * Moving Weighted Average Cost calculation (Giá vốn bình quân gia quyền)
 * Standard accounting formula used by KiotViet & Sapo on stock receipts.
 */
export function calcWeightedAvgCost(
  currentQty: number,
  currentAvgCost: number,
  receivedQty: number,
  receivedUnitCost: number
): number {
  const cQty = Math.max(0, Math.round(currentQty));
  const cCost = clampNonNegative(currentAvgCost);
  const rQty = Math.max(0, Math.round(receivedQty));
  const rCost = clampNonNegative(receivedUnitCost);

  if (cQty + rQty <= 0) return rCost;
  if (cQty === 0) return rCost;

  const totalValue = cQty * cCost + rQty * rCost;
  return Math.round(totalValue / (cQty + rQty));
}

export function formatVND(amount: number, showSymbol = true): string {
  const safe = toSafeInt(amount);
  const formatted = new Intl.NumberFormat('vi-VN').format(safe);
  return showSymbol ? `${formatted} ₫` : formatted;
}

export function formatCompactVND(amount: number): string {
  const safe = toSafeInt(amount);
  const abs = Math.abs(safe);
  const sign = safe < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}${(abs / 1_000_000_000).toFixed(2).replace(/\.00$/, '')} tỷ`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')} tr`;
  }
  if (abs >= 1_000) {
    return `${sign}${Math.round(abs / 1_000)}k`;
  }
  return `${safe} ₫`;
}

export function generateNextCode(prefix: string, existingCodes: string[]): string {
  let maxNum = 0;
  const regex = new RegExp(`^${prefix}(\\d+)$`, 'i');
  for (const code of existingCodes) {
    const m = code.trim().match(regex);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${prefix}${String(maxNum + 1).padStart(5, '0')}`;
}

export function addMonthsToDate(isoDate: string, months: number): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  d.setMonth(d.getMonth() + Math.max(0, Math.round(months)));
  return d.toISOString();
}

export function formatDateVN(isoDate: string, withTime = false): string {
  if (!isoDate) return '—';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  if (withTime) {
    return d.toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return d.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}
