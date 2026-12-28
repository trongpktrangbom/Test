import React, { useMemo } from 'react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  ArrowRight,
  AlertTriangle,
  Package,
  Plus,
  ShoppingCart,
  Cpu,
  ExternalLink,
} from 'lucide-react';
import { NavTab, StoreDatabase } from '../../types';
import { formatCompactVND, formatDateVN, formatVND } from '../../utils/moneyMath';

interface DashboardViewProps {
  db: StoreDatabase;
  sheetUrl: string | null;
  canViewCostPrice?: boolean;
  onNavigate: (tab: NavTab) => void;
  onLoadSampleCatalog: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  db,
  sheetUrl,
  canViewCostPrice = true,
  onNavigate,
  onLoadSampleCatalog,
}) => {
  const stats = useMemo(() => {
    const activeOrders = db.orders.filter((o) => o.status === 'completed');
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const monthStr = now.toISOString().slice(0, 7);

    let todayRevenue = 0;
    let todayProfit = 0;
    let todayOrders = 0;
    let monthRevenue = 0;
    let monthProfit = 0;
    let receivableDebt = 0;

    for (const o of activeOrders) {
      const day = o.createdAt.slice(0, 10);
      const mon = o.createdAt.slice(0, 7);
      if (day === todayStr) {
        todayRevenue += o.grandTotal;
        todayProfit += o.grossProfit;
        todayOrders += 1;
      }
      if (mon === monthStr) {
        monthRevenue += o.grandTotal;
        monthProfit += o.grossProfit;
      }
    }

    for (const c of db.customers) {
      receivableDebt += Math.max(0, c.debt || 0);
    }

    let inventoryValue = 0;
    let totalUnits = 0;
    const lowStockProducts = db.products.filter((p) => p.status === 'active' && p.stock <= p.minStock);
    for (const p of db.products) {
      if (p.stock > 0) {
        inventoryValue += p.stock * p.costPrice;
        totalUnits += p.stock;
      }
    }

    // 14-day revenue & profit trend
    const dailyMap = new Map<string, { label: string; revenue: number; profit: number }>();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = `${d.getDate()}/${d.getMonth() + 1}`;
      dailyMap.set(key, { label, revenue: 0, profit: 0 });
    }
    for (const o of activeOrders) {
      const key = o.createdAt.slice(0, 10);
      const entry = dailyMap.get(key);
      if (entry) {
        entry.revenue += o.grandTotal;
        entry.profit += o.grossProfit;
      }
    }

    // Revenue by category
    const catMap = new Map<string, number>();
    for (const o of activeOrders) {
      for (const item of o.items) {
        const net = Math.max(0, item.unitPrice * item.quantity);
        catMap.set(item.category, (catMap.get(item.category) || 0) + net);
      }
    }
    const categoryData = Array.from(catMap.entries())
      .map(([name, revenue]) => ({ name, revenue }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);

    return {
      todayRevenue,
      todayProfit,
      todayOrders,
      monthRevenue,
      monthProfit,
      receivableDebt,
      inventoryValue,
      totalUnits,
      lowStockProducts,
      dailySeries: Array.from(dailyMap.values()),
      categoryData,
      recentOrders: activeOrders.slice(0, 6),
    };
  }, [db]);

  const isEmpty = db.products.length === 0 && db.orders.length === 0;

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Tổng quan kinh doanh
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Số liệu thời gian thực tính trực tiếp từ Google Sheets của bạn.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {sheetUrl && (
            <a
              href={sheetUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Mở Google Sheet
            </a>
          )}
          <button
            type="button"
            onClick={() => onNavigate('ai-builder')}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
          >
            <Cpu className="h-3.5 w-3.5" />
            AI Build PC
          </button>
          <button
            type="button"
            onClick={() => onNavigate('pos')}
            className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            Bán hàng POS
          </button>
        </div>
      </div>

      {/* Onboarding empty state when Google Sheet is brand new */}
      {isEmpty && (
        <div className="flex flex-col justify-between gap-5 rounded-xl border border-slate-200 bg-white p-6 lg:flex-row lg:items-center">
          <div className="max-w-xl">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Bảng tính Google Sheets của bạn đã sẵn sàng
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Kho hàng hiện đang trống. Bạn có thể tự thêm sản phẩm PC/Laptop thật kèm ảnh chụp và
              thông số kỹ thuật, hoặc nạp nhanh bộ 20 linh kiện PC mẫu để thử tính năng bán hàng và
              AI Build PC kiểm tra xung đột ngay.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onLoadSampleCatalog}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              Nạp bộ 20 linh kiện mẫu
            </button>
            <button
              type="button"
              onClick={() => onNavigate('products')}
              className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Thêm sản phẩm đầu tiên
            </button>
          </div>
        </div>
      )}

      {/* 4-column KPI strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Doanh thu hôm nay</div>
          <div className="mt-2 font-mono-num text-2xl font-bold text-slate-900">
            {formatVND(stats.todayRevenue)}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {stats.todayOrders} đơn hàng
            {canViewCostPrice && (
              <>
                {' '}· Lãi gộp:{' '}
                <span className="font-mono-num font-medium text-emerald-700">
                  {formatVND(stats.todayProfit)}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Doanh thu tháng này</div>
          <div className="mt-2 font-mono-num text-2xl font-bold text-slate-900">
            {formatVND(stats.monthRevenue)}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {canViewCostPrice ? (
              <>
                Lợi nhuận gộp:{' '}
                <span className="font-mono-num font-medium text-emerald-700">
                  {formatVND(stats.monthProfit)}
                </span>
              </>
            ) : (
              'Tổng doanh số đã hoàn thành trong tháng'
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">
            {canViewCostPrice ? 'Giá trị tồn kho (theo giá vốn)' : 'Tổng tồn kho hiện tại'}
          </div>
          <div className="mt-2 font-mono-num text-2xl font-bold text-slate-900">
            {canViewCostPrice ? formatVND(stats.inventoryValue) : `${stats.totalUnits} SP`}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {db.products.length} mã hàng · {stats.totalUnits} sản phẩm trong kho
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Công nợ khách hàng</div>
          <div className="mt-2 font-mono-num text-2xl font-bold text-slate-900">
            {formatVND(stats.receivableDebt)}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {db.customers.filter((c) => c.debt > 0).length} khách đang còn dư nợ
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-8">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {canViewCostPrice
                  ? 'Biểu đồ doanh thu & lợi nhuận 14 ngày gần nhất'
                  : 'Biểu đồ doanh thu 14 ngày gần nhất'}
              </h2>
              <p className="text-xs text-slate-500">Đơn vị: VNĐ (số liệu thực tế từ đơn đã chốt)</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap"
            >
              Báo cáo chi tiết <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats.dailySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0f172a" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#0f172a" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="profGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#16a34a" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#16a34a" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => formatCompactVND(v)}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    formatVND(Number(value) || 0),
                    name === 'revenue' ? 'Doanh thu' : 'Lợi nhuận gộp',
                  ]}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#0f172a"
                  strokeWidth={2}
                  fill="url(#revGrad)"
                />
                {canViewCostPrice && (
                  <Area
                    type="monotone"
                    dataKey="profit"
                    stroke="#16a34a"
                    strokeWidth={2}
                    fill="url(#profGrad)"
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4">
          <h2 className="text-sm font-semibold text-slate-900">Doanh thu theo nhóm linh kiện</h2>
          <p className="text-xs text-slate-500">Top nhóm hàng đóng góp doanh số cao nhất</p>
          {stats.categoryData.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center text-center text-xs text-slate-500">
              <Package className="mb-2 h-8 w-8 text-slate-300" />
              Chưa có dữ liệu bán hàng để vẽ biểu đồ.
            </div>
          ) : (
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.categoryData} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                  <XAxis
                    type="number"
                    tickFormatter={(v) => formatCompactVND(v)}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={76}
                    tick={{ fontSize: 11, fill: '#334155' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(val: unknown) => [formatVND(Number(val) || 0), 'Doanh thu']}
                    contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                  />
                  <Bar dataKey="revenue" fill="#2563eb" radius={[0, 4, 4, 0]} barSize={20} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Recent Orders & Low Stock Alerts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">Hóa đơn gần đây</h2>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap"
            >
              Xem tất cả
            </button>
          </div>
          {stats.recentOrders.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-slate-500">
              Chưa có hóa đơn bán hàng nào.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-slate-500">
                    <th className="py-2.5 pl-5 pr-3 font-medium">Mã HĐ</th>
                    <th className="py-2.5 pr-3 font-medium">Khách hàng</th>
                    <th className="py-2.5 pr-3 font-medium">Thời gian</th>
                    <th className="py-2.5 pr-3 text-right font-medium">Tổng tiền</th>
                    {canViewCostPrice && (
                      <th className="py-2.5 pr-5 text-right font-medium">Lãi gộp</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stats.recentOrders.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pl-5 pr-3 font-mono-num font-semibold text-slate-900">
                        {o.code}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-700">{o.customerName}</td>
                      <td className="py-2.5 pr-3 text-slate-500">{formatDateVN(o.createdAt, true)}</td>
                      <td className="py-2.5 pr-3 text-right font-mono-num font-semibold text-slate-900">
                        {formatVND(o.grandTotal)}
                      </td>
                      {canViewCostPrice && (
                        <td className="py-2.5 pr-5 text-right font-mono-num font-medium text-emerald-700">
                          {formatVND(o.grossProfit)}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Cảnh báo tồn kho thấp ({stats.lowStockProducts.length})
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('purchases')}
              className="text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap"
            >
              Nhập thêm hàng
            </button>
          </div>
          {stats.lowStockProducts.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-slate-500">
              {db.products.length === 0
                ? 'Chưa có hàng hóa trong kho.'
                : 'Tất cả sản phẩm đều đạt mức tồn kho an toàn.'}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {stats.lowStockProducts.slice(0, 6).map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-xs">
                  <div className="min-w-0">
                    <div className="truncate font-medium text-slate-900">{p.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {p.sku} · {p.category} · Định mức {p.minStock}
                    </div>
                  </div>
                  <span
                    className={`font-mono-num font-bold shrink-0 ${
                      p.stock === 0 ? 'text-red-600' : 'text-amber-700'
                    }`}
                  >
                    Còn {p.stock}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
