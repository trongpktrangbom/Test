import React from 'react';
import { Printer, X } from 'lucide-react';
import { Order, Quotation, StoreSettings } from '../types';
import { calcLineTotals, calcOrderTotals, formatDateVN, formatVND } from '../utils/moneyMath';

interface PrintDocumentModalProps {
  open: boolean;
  settings: StoreSettings;
  order?: Order | null;
  quotation?: Quotation | null;
  onClose: () => void;
}

export const PrintDocumentModal: React.FC<PrintDocumentModalProps> = ({
  open,
  settings,
  order,
  quotation,
  onClose,
}) => {
  if (!open || (!order && !quotation)) return null;

  const isOrder = !!order;
  const doc = order || quotation!;
  const totals = order
    ? {
        subtotal: order.subtotal,
        itemDiscountTotal: order.itemDiscountTotal,
        orderDiscountAmount: order.orderDiscountAmount,
        taxTotal: order.taxTotal,
        shippingFee: order.shippingFee,
        grandTotal: order.grandTotal,
        paidAmount: order.paidAmount,
        changeAmount: order.changeAmount,
        debtAmount: order.debtAmount,
      }
    : calcOrderTotals({
        items: quotation!.items,
        orderDiscountType: quotation!.orderDiscountType,
        orderDiscountValue: quotation!.orderDiscountValue,
        shippingFee: quotation!.shippingFee,
      });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="no-print flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">
            {isOrder ? `Xem trước Hóa đơn ${order!.code}` : `Xem trước Báo giá ${quotation!.code}`}
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" />
              In phiếu / Xuất PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              aria-label="Đóng"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-6">
          <div id="printable-document" className="mx-auto max-w-[210mm] bg-white text-slate-900">
            {/* Store header */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-300 pb-4">
              <div className="flex items-start gap-3">
                <img
                  src="/assets/aistudio/logo_7d230f22.png"
                  alt="Smart Bàu Hàm"
                  className="h-16 w-16 shrink-0 object-contain"
                />
                <div>
                  <h1 className="font-display text-xl font-bold uppercase tracking-tight">
                    {settings.storeName || 'Smart Bàu Hàm - PC & Laptop'}
                  </h1>
                  {settings.storeAddress && (
                    <p className="mt-1 text-xs text-slate-600">Địa chỉ: {settings.storeAddress}</p>
                  )}
                  <div className="mt-0.5 flex flex-wrap gap-3 text-xs text-slate-600">
                    {settings.storePhone && <span>ĐT: {settings.storePhone}</span>}
                    {settings.storeTaxCode && <span>MST: {settings.storeTaxCode}</span>}
                  </div>
                </div>
              </div>
              <div className="text-right">
                <h2 className="font-display text-lg font-bold uppercase text-slate-900">
                  {isOrder ? 'Hóa đơn bán hàng' : 'Bảng báo giá cấu hình'}
                </h2>
                <p className="mt-1 font-mono-num text-xs text-slate-700">Số phiếu: {doc.code}</p>
                <p className="text-xs text-slate-600">Ngày lập: {formatDateVN(doc.createdAt, true)}</p>
                {quotation?.validUntil && (
                  <p className="text-xs text-slate-600">
                    Hiệu lực đến: {formatDateVN(quotation.validUntil)}
                  </p>
                )}
              </div>
            </div>

            {/* Customer info */}
            <div className="mt-4 grid grid-cols-1 gap-2 rounded-lg bg-slate-50 p-3 text-xs sm:grid-cols-2">
              <div>
                <span className="text-slate-500">Khách hàng: </span>
                <span className="font-semibold text-slate-900">{doc.customerName || 'Khách lẻ'}</span>
              </div>
              <div>
                <span className="text-slate-500">Số điện thoại: </span>
                <span className="font-medium text-slate-900">{doc.customerPhone || '—'}</span>
              </div>
              {quotation?.title && (
                <div className="sm:col-span-2">
                  <span className="text-slate-500">Cấu hình / Yêu cầu: </span>
                  <span className="font-semibold text-slate-900">{quotation.title}</span>
                </div>
              )}
              {quotation && quotation.estimatedWattage > 0 && (
                <div className="sm:col-span-2">
                  <span className="text-slate-500">Công suất ước tính: </span>
                  <span className="font-mono-num font-medium">~{quotation.estimatedWattage}W</span>
                </div>
              )}
            </div>

            {/* Items table */}
            <table className="mt-4 w-full border-collapse text-xs">
              <thead>
                <tr className="border-y border-slate-300 bg-slate-100 text-left">
                  <th className="py-2 pl-2 pr-2 font-semibold">STT</th>
                  <th className="py-2 pr-2 font-semibold">Tên hàng hóa / Linh kiện</th>
                  <th className="py-2 pr-2 text-center font-semibold">SL</th>
                  <th className="py-2 pr-2 text-center font-semibold">BH</th>
                  <th className="py-2 pr-2 text-right font-semibold">Đơn giá</th>
                  <th className="py-2 pr-2 text-right font-semibold">Giảm</th>
                  <th className="py-2 pr-2 text-right font-semibold">Thành tiền</th>
                </tr>
              </thead>
              <tbody>
                {doc.items.map((item, idx) => {
                  const line = calcLineTotals(item);
                  return (
                    <tr key={`${item.productId}-${idx}`} className="border-b border-slate-200 align-top">
                      <td className="py-2 pl-2 pr-2 font-mono-num text-slate-500">{idx + 1}</td>
                      <td className="py-2 pr-2">
                        <div className="font-medium text-slate-900">{item.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {item.sku} · {item.category}
                        </div>
                        {item.serials && item.serials.length > 0 && (
                          <div className="mt-0.5 font-mono-num text-[11px] text-slate-700">
                            S/N: {item.serials.join(', ')}
                          </div>
                        )}
                      </td>
                      <td className="py-2 pr-2 text-center font-mono-num">{item.quantity}</td>
                      <td className="py-2 pr-2 text-center font-mono-num">
                        {item.warrantyMonths > 0 ? `${item.warrantyMonths}T` : '—'}
                      </td>
                      <td className="py-2 pr-2 text-right font-mono-num">
                        {formatVND(item.unitPrice, false)}
                      </td>
                      <td className="py-2 pr-2 text-right font-mono-num text-slate-600">
                        {line.discountAmount > 0 ? formatVND(line.discountAmount, false) : '—'}
                      </td>
                      <td className="py-2 pr-2 text-right font-mono-num font-semibold">
                        {formatVND(line.netBeforeTax, false)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Totals summary */}
            <div className="mt-4 flex flex-col justify-between gap-4 sm:flex-row">
              <div className="max-w-xs text-xs text-slate-600">
                {doc.notes && (
                  <p className="mb-2">
                    <span className="font-semibold text-slate-800">Ghi chú: </span>
                    {doc.notes}
                  </p>
                )}
                {settings.bankAccount && (
                  <div className="rounded-lg border border-slate-200 p-2.5 text-[11px]">
                    <div className="font-semibold text-slate-900">Thông tin chuyển khoản</div>
                    <div>Ngân hàng: {settings.bankName}</div>
                    <div className="font-mono-num">STK: {settings.bankAccount}</div>
                    <div>Chủ TK: {settings.bankHolder}</div>
                  </div>
                )}
              </div>

              <div className="w-full space-y-1.5 text-xs sm:w-72">
                <div className="flex justify-between">
                  <span className="text-slate-600">Tiền hàng (chưa VAT):</span>
                  <span className="font-mono-num">{formatVND(totals.subtotal)}</span>
                </div>
                {totals.itemDiscountTotal + totals.orderDiscountAmount > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Chiết khấu:</span>
                    <span className="font-mono-num">
                      -{formatVND(totals.itemDiscountTotal + totals.orderDiscountAmount)}
                    </span>
                  </div>
                )}
                {totals.taxTotal > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Thuế VAT:</span>
                    <span className="font-mono-num">{formatVND(totals.taxTotal)}</span>
                  </div>
                )}
                {totals.shippingFee > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Phí giao / lắp ráp:</span>
                    <span className="font-mono-num">{formatVND(totals.shippingFee)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-300 pt-2 text-sm font-bold text-slate-900">
                  <span>Tổng cộng:</span>
                  <span className="font-mono-num">{formatVND(totals.grandTotal)}</span>
                </div>
                {isOrder && (
                  <>
                    <div className="flex justify-between text-slate-700">
                      <span>Khách đã trả:</span>
                      <span className="font-mono-num">{formatVND(totals.paidAmount)}</span>
                    </div>
                    {totals.changeAmount > 0 && (
                      <div className="flex justify-between text-slate-600">
                        <span>Tiền thừa trả khách:</span>
                        <span className="font-mono-num">{formatVND(totals.changeAmount)}</span>
                      </div>
                    )}
                    {totals.debtAmount > 0 && (
                      <div className="flex justify-between font-semibold text-red-700">
                        <span>Còn nợ lại:</span>
                        <span className="font-mono-num">{formatVND(totals.debtAmount)}</span>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            <div className="mt-8 grid grid-cols-2 gap-4 text-center text-xs">
              <div>
                <div className="font-semibold">Khách hàng</div>
                <div className="mt-10 text-[11px] text-slate-400">(Ký, ghi rõ họ tên)</div>
              </div>
              <div>
                <div className="font-semibold">Người lập phiếu</div>
                <div className="mt-10 text-[11px] text-slate-400">(Ký, ghi rõ họ tên)</div>
              </div>
            </div>

            {settings.invoiceFooter && (
              <p className="mt-6 border-t border-dashed border-slate-300 pt-3 text-center text-[11px] text-slate-500">
                {settings.invoiceFooter}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
