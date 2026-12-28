import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from 'recharts';
import {
  Plus,
  Download,
  ExternalLink,
  RefreshCw,
  FileSpreadsheet,
  Smartphone,
  CheckCircle2,
  Link2,
} from 'lucide-react';
import {
  CashbookEntry,
  Customer,
  StoreDatabase,
  StoreSettings,
  Supplier,
} from '../../types';
import {
  formatCompactVND,
  formatDateVN,
  formatVND,
  generateNextCode,
  toSafeInt,
} from '../../utils/moneyMath';
import { downloadCSV } from '../../services/googleSheets';
import { usePWAInstall } from '../../hooks/usePWAInstall';

/* ========================== PARTNERS VIEW (KHÁCH HÀNG & NCC) ========================== */

interface PartnersViewProps {
  customers: Customer[];
  suppliers: Supplier[];
  onSaveCustomer: (c: Customer) => Promise<void>;
  onSaveSupplier: (s: Supplier) => Promise<void>;
  onCollectCustomerDebt: (customerId: string, amount: number, method: 'cash' | 'transfer') => Promise<void>;
  onPaySupplierDebt: (supplierId: string, amount: number, method: 'cash' | 'transfer') => Promise<void>;
}

export const PartnersView: React.FC<PartnersViewProps> = ({
  customers,
  suppliers,
  onSaveCustomer,
  onSaveSupplier,
  onCollectCustomerDebt,
  onPaySupplierDebt,
}) => {
  const [tab, setTab] = useState<'customers' | 'suppliers'>('customers');
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [debtModal, setDebtModal] = useState<{ id: string; name: string; max: number; type: 'customer' | 'supplier' } | null>(null);
  const [debtPayAmount, setDebtPayAmount] = useState(0);
  const [debtMethod, setDebtMethod] = useState<'cash' | 'transfer'>('transfer');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const now = new Date().toISOString();
    if (tab === 'customers') {
      await onSaveCustomer({
        id: `kh-${Date.now()}`,
        code: generateNextCode('KH', customers.map((c) => c.code)),
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
        type: 'retail',
        taxCode: '',
        totalSpent: 0,
        debt: 0,
        points: 0,
        notes: '',
        createdAt: now,
      });
    } else {
      await onSaveSupplier({
        id: `ncc-${Date.now()}`,
        code: generateNextCode('NCC', suppliers.map((s) => s.code)),
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
        taxCode: '',
        totalPurchased: 0,
        debt: 0,
        notes: '',
        createdAt: now,
      });
    }
    setName('');
    setPhone('');
    setEmail('');
    setAddress('');
    setShowAdd(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Khách hàng &amp; Nhà cung cấp
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Theo dõi lịch sử mua/nhập hàng và thu trả công nợ liên kết thẳng Sổ quỹ.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg bg-slate-200/70 p-1">
            <button
              type="button"
              onClick={() => setTab('customers')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                tab === 'customers' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Khách hàng ({customers.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('suppliers')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                tab === 'suppliers' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Nhà cung cấp ({suppliers.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Thêm {tab === 'customers' ? 'khách hàng' : 'NCC'}
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {tab === 'customers' ? (
          customers.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">Chưa có khách hàng nào.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-left text-slate-600">
                  <tr>
                    <th className="py-3 pl-4 pr-3 font-semibold">Mã KH</th>
                    <th className="py-3 pr-3 font-semibold">Tên khách hàng</th>
                    <th className="py-3 pr-3 font-semibold">Liên hệ</th>
                    <th className="py-3 pr-3 text-right font-semibold">Tổng chi tiêu</th>
                    <th className="py-3 pr-3 text-right font-semibold">Còn nợ</th>
                    <th className="py-3 pr-4 text-right font-semibold">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {customers.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="py-3 pl-4 pr-3 font-mono-num font-semibold text-slate-900">{c.code}</td>
                      <td className="py-3 pr-3 font-medium text-slate-900">{c.name}</td>
                      <td className="py-3 pr-3 text-slate-600">{c.phone || c.email || '—'}</td>
                      <td className="py-3 pr-3 text-right font-mono-num">{formatVND(c.totalSpent)}</td>
                      <td className="py-3 pr-3 text-right font-mono-num font-bold text-red-700">
                        {c.debt > 0 ? formatVND(c.debt) : '—'}
                      </td>
                      <td className="py-3 pr-4 text-right">
                        {c.debt > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setDebtModal({ id: c.id, name: c.name, max: c.debt, type: 'customer' });
                              setDebtPayAmount(c.debt);
                            }}
                            className="font-semibold text-blue-600 hover:underline"
                          >
                            Thu nợ
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : suppliers.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">Chưa có nhà cung cấp nào.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="py-3 pl-4 pr-3 font-semibold">Mã NCC</th>
                  <th className="py-3 pr-3 font-semibold">Nhà cung cấp</th>
                  <th className="py-3 pr-3 font-semibold">Liên hệ</th>
                  <th className="py-3 pr-3 text-right font-semibold">Tổng nhập hàng</th>
                  <th className="py-3 pr-3 text-right font-semibold">Nợ phải trả</th>
                  <th className="py-3 pr-4 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {suppliers.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="py-3 pl-4 pr-3 font-mono-num font-semibold text-slate-900">{s.code}</td>
                    <td className="py-3 pr-3 font-medium text-slate-900">{s.name}</td>
                    <td className="py-3 pr-3 text-slate-600">{s.phone || s.email || '—'}</td>
                    <td className="py-3 pr-3 text-right font-mono-num">{formatVND(s.totalPurchased)}</td>
                    <td className="py-3 pr-3 text-right font-mono-num font-bold text-red-700">
                      {s.debt > 0 ? formatVND(s.debt) : '—'}
                    </td>
                    <td className="py-3 pr-4 text-right">
                      {s.debt > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setDebtModal({ id: s.id, name: s.name, max: s.debt, type: 'supplier' });
                            setDebtPayAmount(s.debt);
                          }}
                          className="font-semibold text-blue-600 hover:underline"
                        >
                          Trả nợ
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form onSubmit={handleAdd} className="w-full max-w-md space-y-3 rounded-xl bg-white p-5 shadow-xl text-xs">
            <h3 className="text-sm font-semibold text-slate-900">
              Thêm {tab === 'customers' ? 'khách hàng' : 'nhà cung cấp'}
            </h3>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Tên *"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Số điện thoại"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Địa chỉ"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAdd(false)} className="rounded-lg border border-slate-200 px-4 py-2">
                Hủy
              </button>
              <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white">
                Lưu
              </button>
            </div>
          </form>
        </div>
      )}

      {debtModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const amt = Math.min(debtModal.max, toSafeInt(debtPayAmount));
              if (amt <= 0) return;
              if (debtModal.type === 'customer') {
                await onCollectCustomerDebt(debtModal.id, amt, debtMethod);
              } else {
                await onPaySupplierDebt(debtModal.id, amt, debtMethod);
              }
              setDebtModal(null);
            }}
            className="w-full max-w-sm space-y-3 rounded-xl bg-white p-5 shadow-xl text-xs"
          >
            <h3 className="text-sm font-semibold text-slate-900">
              {debtModal.type === 'customer' ? 'Thu nợ khách hàng' : 'Trả nợ nhà cung cấp'}
            </h3>
            <p className="text-slate-600">
              {debtModal.name} · Dư nợ hiện tại: <strong className="font-mono-num">{formatVND(debtModal.max)}</strong>
            </p>
            <input
              type="number"
              min={1}
              max={debtModal.max}
              value={debtPayAmount}
              onChange={(e) => setDebtPayAmount(toSafeInt(e.target.value))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono-num font-semibold"
            />
            <select
              value={debtMethod}
              onChange={(e) => setDebtMethod(e.target.value as 'cash' | 'transfer')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="transfer">Chuyển khoản</option>
              <option value="cash">Tiền mặt</option>
            </select>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setDebtModal(null)} className="rounded-lg border border-slate-200 px-4 py-2">
                Hủy
              </button>
              <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white">
                Xác nhận
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

/* ========================== CASHBOOK VIEW (SỔ QUỸ THU CHI) ========================== */

interface CashbookViewProps {
  entries: CashbookEntry[];
  onAddEntry: (entry: CashbookEntry) => Promise<void>;
}

export const CashbookView: React.FC<CashbookViewProps> = ({ entries, onAddEntry }) => {
  const [showAdd, setShowAdd] = useState(false);
  const [type, setType] = useState<'receipt' | 'payment'>('payment');
  const [category, setCategory] = useState('Chi phí vận hành');
  const [amount, setAmount] = useState(0);
  const [method, setMethod] = useState<'cash' | 'transfer'>('cash');
  const [partyName, setPartyName] = useState('');
  const [notes, setNotes] = useState('');

  const summary = useMemo(() => {
    let totalReceipt = 0;
    let totalPayment = 0;
    let cashBalance = 0;
    let bankBalance = 0;
    for (const e of entries) {
      if (e.type === 'receipt') {
        totalReceipt += e.amount;
        if (e.paymentMethod === 'cash') cashBalance += e.amount;
        else bankBalance += e.amount;
      } else {
        totalPayment += e.amount;
        if (e.paymentMethod === 'cash') cashBalance -= e.amount;
        else bankBalance -= e.amount;
      }
    }
    return { totalReceipt, totalPayment, net: totalReceipt - totalPayment, cashBalance, bankBalance };
  }, [entries]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (toSafeInt(amount) <= 0) return;
    await onAddEntry({
      id: `sq-${Date.now()}`,
      code: generateNextCode(
        type === 'receipt' ? 'PT' : 'PC',
        entries.map((x) => x.code)
      ),
      type,
      category,
      amount: toSafeInt(amount),
      paymentMethod: method,
      relatedCode: '',
      partyName: partyName.trim() || 'Khác',
      notes: notes.trim(),
      createdAt: new Date().toISOString(),
    });
    setAmount(0);
    setPartyName('');
    setNotes('');
    setShowAdd(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Sổ quỹ Thu &amp; Chi
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Theo dõi chính xác dòng tiền mặt và tài khoản ngân hàng của cửa hàng.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Lập phiếu Thu / Chi
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Tổng thu</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-emerald-700">
            {formatVND(summary.totalReceipt)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Tổng chi</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-red-700">
            {formatVND(summary.totalPayment)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Tồn tiền mặt</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-slate-900">
            {formatVND(summary.cashBalance)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Tồn ngân hàng (CK/Thẻ)</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-slate-900">
            {formatVND(summary.bankBalance)}
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {entries.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">Chưa có giao dịch sổ quỹ nào.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="py-3 pl-4 pr-3 font-semibold">Mã phiếu</th>
                  <th className="py-3 pr-3 font-semibold">Thời gian</th>
                  <th className="py-3 pr-3 font-semibold">Loại / Hạng mục</th>
                  <th className="py-3 pr-3 font-semibold">Đối tượng</th>
                  <th className="py-3 pr-3 font-semibold">Hình thức</th>
                  <th className="py-3 pr-4 text-right font-semibold">Số tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entries.map((cb) => (
                  <tr key={cb.id} className="hover:bg-slate-50">
                    <td className="py-3 pl-4 pr-3 font-mono-num font-semibold text-slate-900">{cb.code}</td>
                    <td className="py-3 pr-3 text-slate-600">{formatDateVN(cb.createdAt, true)}</td>
                    <td className="py-3 pr-3">
                      <span className={cb.type === 'receipt' ? 'font-medium text-emerald-700' : 'font-medium text-red-700'}>
                        {cb.type === 'receipt' ? 'Thu' : 'Chi'}
                      </span>{' '}
                      · {cb.category}
                    </td>
                    <td className="py-3 pr-3 text-slate-700">{cb.partyName}</td>
                    <td className="py-3 pr-3 text-slate-600">
                      {cb.paymentMethod === 'cash' ? 'Tiền mặt' : 'Chuyển khoản'}
                    </td>
                    <td
                      className={`py-3 pr-4 text-right font-mono-num font-bold ${
                        cb.type === 'receipt' ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {cb.type === 'receipt' ? '+' : '-'}
                      {formatVND(cb.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form onSubmit={handleCreate} className="w-full max-w-md space-y-3 rounded-xl bg-white p-5 shadow-xl text-xs">
            <h3 className="text-sm font-semibold text-slate-900">Lập phiếu Thu / Chi</h3>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setType('receipt')}
                className={`rounded-md py-1.5 font-semibold ${type === 'receipt' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'}`}
              >
                Phiếu Thu
              </button>
              <button
                type="button"
                onClick={() => setType('payment')}
                className={`rounded-md py-1.5 font-semibold ${type === 'payment' ? 'bg-white text-red-700 shadow-xs' : 'text-slate-600'}`}
              >
                Phiếu Chi
              </button>
            </div>
            <input
              type="text"
              required
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Hạng mục (Thuê mặt bằng, Lương, Điện nước...)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="number"
              required
              min={1}
              step={1000}
              value={amount || ''}
              onChange={(e) => setAmount(toSafeInt(e.target.value))}
              placeholder="Số tiền (VNĐ)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono-num font-semibold"
            />
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as 'cash' | 'transfer')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="cash">Tiền mặt</option>
              <option value="transfer">Chuyển khoản ngân hàng</option>
            </select>
            <input
              type="text"
              value={partyName}
              onChange={(e) => setPartyName(e.target.value)}
              placeholder="Người nộp / Người nhận"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ghi chú"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAdd(false)} className="rounded-lg border border-slate-200 px-4 py-2">
                Hủy
              </button>
              <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white">
                Lưu phiếu
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

/* ========================== REPORTS VIEW (BÁO CÁO & BIỂU ĐỒ) ========================== */

const PIE_COLORS = ['#0f172a', '#2563eb', '#16a34a', '#d97706', '#64748b'];

export const ReportsView: React.FC<{ db: StoreDatabase }> = ({ db }) => {
  const analytics = useMemo(() => {
    const activeOrders = db.orders.filter((o) => o.status === 'completed');
    let totalRevenue = 0;
    let totalCost = 0;
    let totalProfit = 0;
    let totalTax = 0;
    let cashSum = 0;
    let transferSum = 0;
    let cardSum = 0;
    let debtSum = 0;

    const monthlyMap = new Map<string, { month: string; revenue: number; cost: number; profit: number }>();
    const prodMap = new Map<string, { name: string; sku: string; qty: number; revenue: number }>();

    for (const o of activeOrders) {
      totalRevenue += o.grandTotal;
      totalCost += o.costTotal;
      totalProfit += o.grossProfit;
      totalTax += o.taxTotal;
      cashSum += o.paidCash;
      transferSum += o.paidTransfer;
      cardSum += o.paidCard;
      debtSum += o.debtAmount;

      const m = o.createdAt.slice(0, 7);
      const currM = monthlyMap.get(m) || { month: m, revenue: 0, cost: 0, profit: 0 };
      currM.revenue += o.grandTotal;
      currM.cost += o.costTotal;
      currM.profit += o.grossProfit;
      monthlyMap.set(m, currM);

      for (const it of o.items) {
        const prev = prodMap.get(it.productId) || { name: it.name, sku: it.sku, qty: 0, revenue: 0 };
        prev.qty += it.quantity;
        prev.revenue += it.unitPrice * it.quantity;
        prodMap.set(it.productId, prev);
      }
    }

    const paymentMix = [
      { name: 'Tiền mặt', value: cashSum },
      { name: 'Chuyển khoản', value: transferSum },
      { name: 'Quẹt thẻ', value: cardSum },
      { name: 'Công nợ', value: debtSum },
    ].filter((x) => x.value > 0);

    return {
      orderCount: activeOrders.length,
      totalRevenue,
      totalCost,
      totalProfit,
      totalTax,
      margin: totalRevenue > 0 ? Math.round((totalProfit * 1000) / totalRevenue) / 10 : 0,
      monthlySeries: Array.from(monthlyMap.values()).sort((a, b) => a.month.localeCompare(b.month)),
      paymentMix,
      topProducts: Array.from(prodMap.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 10),
    };
  }, [db]);

  const handleExportReport = () => {
    downloadCSV(
      `bao-cao-doanh-thu-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Tháng', 'Doanh thu (VNĐ)', 'Giá vốn (VNĐ)', 'Lợi nhuận gộp (VNĐ)'],
      analytics.monthlySeries.map((m) => [m.month, m.revenue, m.cost, m.profit])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Báo cáo doanh thu &amp; Lợi nhuận
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Trực quan hóa hiệu quả bán hàng PC &amp; Laptop và xuất báo cáo CSV / Excel.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportReport}
          className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
        >
          <Download className="h-3.5 w-3.5" />
          Xuất báo cáo CSV
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs text-slate-500">Tổng doanh thu ({analytics.orderCount} đơn)</div>
          <div className="mt-1 font-mono-num text-2xl font-bold text-slate-900">
            {formatVND(analytics.totalRevenue)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs text-slate-500">Tổng giá vốn hàng bán</div>
          <div className="mt-1 font-mono-num text-2xl font-bold text-slate-700">
            {formatVND(analytics.totalCost)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs text-slate-500">Lợi nhuận gộp</div>
          <div className="mt-1 font-mono-num text-2xl font-bold text-emerald-700">
            {formatVND(analytics.totalProfit)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs text-slate-500">Biên lợi nhuận gộp</div>
          <div className="mt-1 font-mono-num text-2xl font-bold text-blue-700">
            {analytics.margin}%
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-8">
          <h2 className="text-sm font-semibold text-slate-900">Doanh thu · Giá vốn · Lợi nhuận theo tháng</h2>
          {analytics.monthlySeries.length === 0 ? (
            <div className="py-16 text-center text-xs text-slate-500">Chưa có dữ liệu đơn hàng.</div>
          ) : (
            <div className="mt-4 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.monthlySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tickFormatter={(v) => formatCompactVND(v)} tick={{ fontSize: 11, fill: '#64748b' }} width={58} />
                  <Tooltip formatter={(v: unknown) => formatVND(Number(v) || 0)} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="revenue" name="Doanh thu" fill="#0f172a" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="cost" name="Giá vốn" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="profit" name="Lãi gộp" fill="#16a34a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4">
          <h2 className="text-sm font-semibold text-slate-900">Tỷ trọng phương thức thanh toán</h2>
          {analytics.paymentMix.length === 0 ? (
            <div className="py-16 text-center text-xs text-slate-500">Chưa có dữ liệu thanh toán.</div>
          ) : (
            <div className="mt-4 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analytics.paymentMix}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="48%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={2}
                  >
                    {analytics.paymentMix.map((_entry, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: unknown) => formatVND(Number(v) || 0)} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5 text-sm font-semibold text-slate-900">
          Top sản phẩm bán chạy
        </div>
        {analytics.topProducts.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">Chưa có dữ liệu.</div>
        ) : (
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="py-2.5 pl-5 pr-3 font-semibold">SKU</th>
                <th className="py-2.5 pr-3 font-semibold">Tên sản phẩm</th>
                <th className="py-2.5 pr-3 text-right font-semibold">SL bán</th>
                <th className="py-2.5 pr-5 text-right font-semibold">Doanh số</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {analytics.topProducts.map((tp) => (
                <tr key={tp.sku}>
                  <td className="py-2.5 pl-5 pr-3 font-mono-num text-slate-500">{tp.sku}</td>
                  <td className="py-2.5 pr-3 font-medium text-slate-900">{tp.name}</td>
                  <td className="py-2.5 pr-3 text-right font-mono-num font-semibold">{tp.qty}</td>
                  <td className="py-2.5 pr-5 text-right font-mono-num font-bold text-slate-900">
                    {formatVND(tp.revenue)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

/* ========================== SETTINGS VIEW (CÀI ĐẶT & GOOGLE SHEETS) ========================== */

interface SettingsViewProps {
  settings: StoreSettings;
  spreadsheetId: string | null;
  spreadsheetName: string | null;
  sheetUrl: string | null;
  syncing: boolean;
  onSaveSettings: (s: StoreSettings) => Promise<void>;
  onSyncNow: () => Promise<void>;
  onLinkExistingSheet: (idOrUrl: string) => Promise<void>;
  onCreateNewSheet: () => Promise<void>;
  onLoadSampleCatalog: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  spreadsheetId,
  spreadsheetName,
  sheetUrl,
  syncing,
  onSaveSettings,
  onSyncNow,
  onLinkExistingSheet,
  onCreateNewSheet,
  onLoadSampleCatalog,
}) => {
  const [form, setForm] = useState<StoreSettings>({ ...settings });
  const [linkInput, setLinkInput] = useState('');
  const [savedOk, setSavedOk] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSettings(form);
    setSavedOk(true);
    setTimeout(() => setSavedOk(false), 3000);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Cài đặt &amp; Đồng bộ Google Sheets
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Quản lý file cơ sở dữ liệu Google Sheets, thông tin hóa đơn và cài đặt phần mềm trên máy tính / Android.
        </p>
      </div>

      {/* Google Sheets connection card */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900">
                {spreadsheetName || 'Chưa kết nối bảng tính'}
              </div>
              <div className="font-mono-num text-xs text-slate-500">
                ID: {spreadsheetId || '—'}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onSyncNow}
              disabled={syncing}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              Đồng bộ ngay
            </button>
            {sheetUrl && (
              <a
                href={sheetUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Mở trực tiếp Google Sheet
              </a>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-12">
          <input
            type="text"
            value={linkInput}
            onChange={(e) => setLinkInput(e.target.value)}
            placeholder="Dán link hoặc ID Google Sheet có sẵn để liên kết..."
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs sm:col-span-7"
          />
          <button
            type="button"
            onClick={async () => {
              if (!linkInput.trim()) return;
              await onLinkExistingSheet(linkInput.trim());
              setLinkInput('');
            }}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 sm:col-span-3"
          >
            <Link2 className="h-3.5 w-3.5" />
            Liên kết Sheet
          </button>
          <button
            type="button"
            onClick={onCreateNewSheet}
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 sm:col-span-2"
          >
            Tạo file mới
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
          <span>Cần dữ liệu thử nghiệm nhanh cho ngành PC &amp; Laptop?</span>
          <button
            type="button"
            onClick={onLoadSampleCatalog}
            className="font-semibold text-blue-600 hover:underline"
          >
            Nạp thêm bộ 20 linh kiện mẫu
          </button>
        </div>
      </div>

      {/* Desktop / Android install card */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-700 shrink-0">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Cài đặt thành phần mềm Máy tính &amp; Ứng dụng Android
              </h2>
              <p className="mt-1 max-w-xl text-xs leading-relaxed text-slate-600">
                Ứng dụng hoạt động độc lập như phần mềm desktop (Windows / macOS) và app Android trên điện thoại. Mở ở cả hai nơi cùng tài khoản Google sẽ tự động nhận diện chung 1 file Google Sheets.
              </p>
              {isIOS && !isInstalled && (
                <p className="mt-1.5 text-xs font-medium text-blue-700">
                  Trên iPhone/iPad: Nhấn nút Chia sẻ (Share) ở Safari → Chọn &ldquo;Thêm vào MH chính&rdquo;.
                </p>
              )}
            </div>
          </div>
          {isInstalled ? (
            <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              Đã cài đặt thành ứng dụng
            </span>
          ) : isInstallable ? (
            <button
              type="button"
              onClick={install}
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
            >
              Cài đặt ứng dụng ngay
            </button>
          ) : (
            <span className="text-xs text-slate-500">
              Mở menu trình duyệt Chrome/Edge → &ldquo;Cài đặt ứng dụng&rdquo;
            </span>
          )}
        </div>
      </div>

      {/* Store & Invoice Settings */}
      <form onSubmit={handleSave} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900">Thông tin cửa hàng &amp; Hóa đơn in</h2>
        <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
          <div>
            <label className="mb-1 block font-medium text-slate-700">Tên cửa hàng</label>
            <input
              type="text"
              value={form.storeName}
              onChange={(e) => setForm({ ...form, storeName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">Số điện thoại hotline</label>
            <input
              type="text"
              value={form.storePhone}
              onChange={(e) => setForm({ ...form, storePhone: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block font-medium text-slate-700">Địa chỉ showroom</label>
            <input
              type="text"
              value={form.storeAddress}
              onChange={(e) => setForm({ ...form, storeAddress: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">Mã số thuế</label>
            <input
              type="text"
              value={form.storeTaxCode}
              onChange={(e) => setForm({ ...form, storeTaxCode: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono-num"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">Tự động đồng bộ từ Sheet (đa thiết bị)</label>
            <select
              value={form.autoSyncSeconds}
              onChange={(e) => setForm({ ...form, autoSyncSeconds: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value={0}>Thủ công (chỉ khi bấm nút)</option>
              <option value={30}>Mỗi 30 giây</option>
              <option value={60}>Mỗi 60 giây</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">Ngân hàng (in trên hóa đơn)</label>
            <input
              type="text"
              value={form.bankName}
              onChange={(e) => setForm({ ...form, bankName: e.target.value })}
              placeholder="VD: Vietcombank, MB Bank..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">Số tài khoản</label>
            <input
              type="text"
              value={form.bankAccount}
              onChange={(e) => setForm({ ...form, bankAccount: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono-num"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block font-medium text-slate-700">Chủ tài khoản</label>
            <input
              type="text"
              value={form.bankHolder}
              onChange={(e) => setForm({ ...form, bankHolder: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block font-medium text-slate-700">Lời chân hóa đơn</label>
            <input
              type="text"
              value={form.invoiceFooter}
              onChange={(e) => setForm({ ...form, invoiceFooter: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
        </div>
        <div className="flex items-center justify-between pt-2">
          <span className="text-xs font-medium text-emerald-700">
            {savedOk ? 'Đã lưu cấu hình lên Google Sheets.' : ''}
          </span>
          <button
            type="submit"
            className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Lưu cài đặt
          </button>
        </div>
      </form>
    </div>
  );
};
