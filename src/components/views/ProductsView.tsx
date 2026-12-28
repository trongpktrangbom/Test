import React, { useMemo, useRef, useState } from 'react';
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  Camera,
  Upload,
  Download,
  X,
  Image as ImageIcon,
} from 'lucide-react';
import {
  PRODUCT_CATEGORIES,
  Product,
  ProductCategory,
} from '../../types';
import { formatVND, toSafeInt } from '../../utils/moneyMath';
import { compressImageToDataUrl } from '../../utils/imageHelper';
import { downloadCSV } from '../../services/googleSheets';
import { ProductThumb } from '../ProductThumb';
import { ConfirmModal } from '../ConfirmModal';

interface ProductsViewProps {
  products: Product[];
  canEditProducts?: boolean;
  canViewCostPrice?: boolean;
  onSaveProduct: (product: Product) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onLoadSampleCatalog: () => Promise<void>;
}

const emptyProduct = (): Product => ({
  id: `sp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  sku: '',
  barcode: '',
  name: '',
  category: 'CPU',
  brand: '',
  unit: 'Cái',
  costPrice: 0,
  sellPrice: 0,
  wholesalePrice: 0,
  vatRate: 0,
  stock: 0,
  minStock: 2,
  warrantyMonths: 36,
  imageUrl: '',
  specs: {
    socket: '',
    chipset: '',
    ramType: '',
    ramSlots: undefined,
    ramSticks: undefined,
    ramGb: undefined,
    formFactor: '',
    tdpWatts: undefined,
    psuWatts: undefined,
    hasIGPU: undefined,
    storageInterface: '',
    summary: '',
  },
  serials: [],
  status: 'active',
  notes: '',
  updatedAt: new Date().toISOString(),
});

export const ProductsView: React.FC<ProductsViewProps> = ({
  products,
  canEditProducts = true,
  canViewCostPrice = true,
  onSaveProduct,
  onDeleteProduct,
  onLoadSampleCatalog,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [stockFilter, setStockFilter] = useState<'all' | 'in' | 'low' | 'out'>('all');
  const [editing, setEditing] = useState<Product | null>(null);
  const [serialText, setSerialText] = useState('');
  const [saving, setSaving] = useState(false);
  const [imgError, setImgError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
      if (stockFilter === 'in' && p.stock <= 0) return false;
      if (stockFilter === 'low' && (p.stock <= 0 || p.stock > p.minStock)) return false;
      if (stockFilter === 'out' && p.stock > 0) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.serials.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [products, search, categoryFilter, stockFilter]);

  const openCreate = () => {
    const next = emptyProduct();
    next.sku = `SP${String(products.length + 1).padStart(4, '0')}`;
    next.barcode = next.sku;
    setSerialText('');
    setImgError(null);
    setEditing(next);
  };

  const openEdit = (p: Product) => {
    setSerialText((p.serials || []).join('\n'));
    setImgError(null);
    setEditing({
      ...p,
      specs: { ...(p.specs || {}) },
      serials: [...(p.serials || [])],
    });
  };

  const handleImagePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editing) return;
    setImgError(null);
    try {
      const compressed = await compressImageToDataUrl(file);
      if (!compressed) {
        setImgError('Ảnh quá lớn không thể nén gọn để lưu Google Sheets. Vui lòng chọn ảnh khác.');
        return;
      }
      setEditing({ ...editing, imageUrl: compressed });
    } catch (err) {
      setImgError(err instanceof Error ? err.message : 'Không xử lý được ảnh.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.name.trim()) return;
    setSaving(true);
    try {
      const serials = serialText
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      await onSaveProduct({
        ...editing,
        sku: editing.sku.trim() || `SP${Date.now().toString().slice(-5)}`,
        barcode: editing.barcode.trim() || editing.sku.trim(),
        name: editing.name.trim(),
        costPrice: toSafeInt(editing.costPrice),
        sellPrice: toSafeInt(editing.sellPrice),
        wholesalePrice: toSafeInt(editing.wholesalePrice),
        stock: Math.max(0, Math.round(Number(editing.stock) || 0)),
        minStock: Math.max(0, Math.round(Number(editing.minStock) || 0)),
        warrantyMonths: Math.max(0, Math.round(Number(editing.warrantyMonths) || 0)),
        serials,
        updatedAt: new Date().toISOString(),
      });
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  const handleExportCSV = () => {
    const headers = canViewCostPrice
      ? ['SKU', 'Tên sản phẩm', 'Nhóm hàng', 'Hãng', 'Giá vốn', 'Giá bán lẻ', 'Tồn kho', 'Bảo hành (tháng)', 'Socket', 'Chuẩn RAM', 'Form Factor']
      : ['SKU', 'Tên sản phẩm', 'Nhóm hàng', 'Hãng', 'Giá bán lẻ', 'Tồn kho', 'Bảo hành (tháng)', 'Socket', 'Chuẩn RAM', 'Form Factor'];
    downloadCSV(
      `hang-hoa-pc-${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      filtered.map((p) => {
        const base = [p.sku, p.name, p.category, p.brand];
        if (canViewCostPrice) base.push(String(p.costPrice));
        return [
          ...base,
          p.sellPrice,
          p.stock,
          p.warrantyMonths,
          p.specs?.socket || '',
          p.specs?.ramType || '',
          p.specs?.formFactor || '',
        ];
      })
    );
  };

  const needsSocketField = editing && ['CPU', 'Mainboard', 'Tản nhiệt'].includes(editing.category);
  const needsRamField = editing && ['CPU', 'Mainboard', 'RAM'].includes(editing.category);
  const needsFormFactor = editing && ['Mainboard', 'Case'].includes(editing.category);
  const needsTdp = editing && ['CPU', 'VGA'].includes(editing.category);

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Hàng hóa &amp; Tồn kho PC
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Quản lý ảnh sản phẩm, giá vốn bình quân, số Serial/IMEI và thông số kỹ thuật cho AI Build PC.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {products.length > 0 && (
            <button
              type="button"
              onClick={handleExportCSV}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              Xuất CSV
            </button>
          )}
          {canEditProducts && (
            <button
              type="button"
              onClick={openCreate}
              className="flex items-center gap-1.5 rounded-xl bg-[#168bc7] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1279b0] whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Thêm hàng hóa
            </button>
          )}
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tên, SKU, mã vạch, hãng hoặc số Serial..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-[#168bc7] focus:bg-white focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none"
          >
            <option value="ALL">Tất cả nhóm hàng ({products.length})</option>
            {PRODUCT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c} ({products.filter((p) => p.category === c).length})
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                ['all', 'Tất cả'],
                ['in', 'Còn hàng'],
                ['low', 'Sắp hết'],
                ['out', 'Hết hàng'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setStockFilter(k)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                  stockFilter === k
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <ImageIcon className="mb-3 h-10 w-10 text-slate-300" />
            <p className="text-sm font-medium text-slate-900">
              {products.length === 0 ? 'Chưa có sản phẩm nào trong kho' : 'Không tìm thấy sản phẩm phù hợp'}
            </p>
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              Thêm linh kiện PC / Laptop kèm hình ảnh chụp trực tiếp và thông số kỹ thuật để bán hàng và cho phép AI Build PC tự động suy luận.
            </p>
            {products.length === 0 && canEditProducts && (
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={onLoadSampleCatalog}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Nạp bộ 20 linh kiện mẫu
                </button>
                <button
                  type="button"
                  onClick={openCreate}
                  className="rounded-xl bg-[#168bc7] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1279b0]"
                >
                  Thêm sản phẩm ngay
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-600">
                  <th className="py-3.5 pl-4 pr-3 font-semibold">Sản phẩm</th>
                  <th className="py-3.5 pr-3 font-semibold">Thông số tương thích</th>
                  {canViewCostPrice && (
                    <th className="py-3.5 pr-3 text-right font-semibold">Giá vốn</th>
                  )}
                  <th className="py-3.5 pr-3 text-right font-semibold">Giá bán lẻ</th>
                  <th className="py-3.5 pr-3 text-right font-semibold">Tồn kho</th>
                  <th className="py-3.5 pr-3 text-center font-semibold">BH</th>
                  {canEditProducts && (
                    <th className="py-3.5 pr-4 text-right font-semibold">Thao tác</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => {
                  const specLine = [
                    p.specs?.socket,
                    p.specs?.ramType,
                    p.specs?.formFactor,
                    p.specs?.psuWatts ? `${p.specs.psuWatts}W` : '',
                    p.specs?.tdpWatts ? `TDP ${p.specs.tdpWatts}W` : '',
                    p.specs?.hasIGPU === true ? 'Có iGPU' : p.specs?.hasIGPU === false ? 'Không iGPU' : '',
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <tr key={p.id} className="hover:bg-slate-50/80">
                      <td className="py-3.5 pl-4 pr-3">
                        <div className="flex items-center gap-3">
                          <ProductThumb src={p.imageUrl} alt={p.name} category={p.category} />
                          <div className="min-w-0 max-w-xs">
                            <div className="truncate font-semibold text-slate-900">{p.name}</div>
                            <div className="text-xs text-slate-500">
                              {p.sku} · {p.category}
                              {p.brand ? ` · ${p.brand}` : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 pr-3 text-xs text-slate-600">
                        <div>{specLine || p.specs?.summary || '—'}</div>
                        {p.serials.length > 0 && (
                          <div className="font-mono-num text-xs text-slate-400">
                            {p.serials.length} S/N sẵn kho
                          </div>
                        )}
                      </td>
                      {canViewCostPrice && (
                        <td className="py-3.5 pr-3 text-right font-mono-num text-slate-600">
                          {formatVND(p.costPrice)}
                        </td>
                      )}
                      <td className="py-3.5 pr-3 text-right font-mono-num font-bold text-[#ea6a1a]">
                        {formatVND(p.sellPrice)}
                      </td>
                      <td className="py-3.5 pr-3 text-right">
                        <span
                          className={`font-mono-num font-bold ${
                            p.stock === 0
                              ? 'text-red-600'
                              : p.stock <= p.minStock
                                ? 'text-amber-700'
                                : 'text-slate-900'
                          }`}
                        >
                          {p.stock}
                        </span>
                      </td>
                      <td className="py-3.5 pr-3 text-center font-mono-num text-slate-600">
                        {p.warrantyMonths > 0 ? `${p.warrantyMonths}T` : '—'}
                      </td>
                      {canEditProducts && (
                        <td className="py-3.5 pr-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(p)}
                              className="rounded-lg p-2 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                              title="Sửa sản phẩm"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(p)}
                              className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600"
                              title="Xóa sản phẩm"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSubmit}
            className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-base font-semibold text-slate-900">
                {products.some((p) => p.id === editing.id) ? 'Cập nhật hàng hóa' : 'Thêm hàng hóa PC / Laptop mới'}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-5">
              {/* Image Capture / Upload */}
              <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center">
                <ProductThumb src={editing.imageUrl} alt={editing.name || 'Ảnh SP'} category={editing.category} size="lg" />
                <div className="flex-1 space-y-2">
                  <div className="text-xs font-semibold text-slate-900">
                    Hình ảnh sản phẩm (tự nén gọn để lưu trực tiếp vào Google Sheets)
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Chụp ảnh
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Tải ảnh lên
                    </button>
                    {editing.imageUrl && (
                      <button
                        type="button"
                        onClick={() => setEditing({ ...editing, imageUrl: '' })}
                        className="text-xs font-medium text-red-600 hover:underline"
                      >
                        Xóa ảnh
                      </button>
                    )}
                    <input
                      ref={cameraInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleImagePicked}
                      className="hidden"
                    />
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleImagePicked}
                      className="hidden"
                    />
                  </div>
                  {imgError && <p className="text-xs text-red-600">{imgError}</p>}
                </div>
              </div>

              {/* Basic fields */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Tên sản phẩm / Linh kiện *
                  </label>
                  <input
                    type="text"
                    required
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                    placeholder="VD: CPU Intel Core i3-12100 (LGA1700, có iGPU)"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Mã SKU</label>
                  <input
                    type="text"
                    value={editing.sku}
                    onChange={(e) => setEditing({ ...editing, sku: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono-num text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Mã vạch (Barcode)</label>
                  <input
                    type="text"
                    value={editing.barcode}
                    onChange={(e) => setEditing({ ...editing, barcode: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono-num text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Nhóm hàng</label>
                  <select
                    value={editing.category}
                    onChange={(e) => setEditing({ ...editing, category: e.target.value as ProductCategory })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  >
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Hãng sản xuất</label>
                  <input
                    type="text"
                    value={editing.brand}
                    onChange={(e) => setEditing({ ...editing, brand: e.target.value })}
                    placeholder="Intel, AMD, ASUS, Gigabyte, Corsair..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>

                {canViewCostPrice && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Giá vốn / Nhập (VNĐ)</label>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={editing.costPrice}
                      onChange={(e) => setEditing({ ...editing, costPrice: toSafeInt(e.target.value) })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono-num text-sm focus:border-[#168bc7] focus:outline-none"
                    />
                  </div>
                )}
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Giá bán lẻ (VNĐ)</label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={editing.sellPrice}
                    onChange={(e) => setEditing({ ...editing, sellPrice: toSafeInt(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono-num text-sm font-semibold focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Tồn kho hiện tại</label>
                  <input
                    type="number"
                    min={0}
                    value={editing.stock}
                    onChange={(e) => setEditing({ ...editing, stock: Number(e.target.value) || 0 })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono-num text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Tồn tối thiểu</label>
                    <input
                      type="number"
                      min={0}
                      value={editing.minStock}
                      onChange={(e) => setEditing({ ...editing, minStock: Number(e.target.value) || 0 })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono-num text-sm focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Bảo hành (tháng)</label>
                    <input
                      type="number"
                      min={0}
                      value={editing.warrantyMonths}
                      onChange={(e) => setEditing({ ...editing, warrantyMonths: Number(e.target.value) || 0 })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono-num text-sm focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Compatibility Specs */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="mb-3 text-xs font-semibold text-slate-900">
                  Thông số kỹ thuật tương thích (giúp AI Build PC kiểm tra không xung đột)
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {needsSocketField && (
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600">Socket</label>
                      <input
                        type="text"
                        value={editing.specs.socket || ''}
                        onChange={(e) =>
                          setEditing({ ...editing, specs: { ...editing.specs, socket: e.target.value } })
                        }
                        placeholder="LGA1700, AM4, AM5..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  )}
                  {needsRamField && (
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600">Chuẩn RAM</label>
                      <select
                        value={editing.specs.ramType || ''}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            specs: { ...editing.specs, ramType: e.target.value as 'DDR4' | 'DDR5' | '' },
                          })
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="">Tự nhận diện</option>
                        <option value="DDR4">DDR4</option>
                        <option value="DDR5">DDR5</option>
                        <option value="DDR3">DDR3</option>
                      </select>
                    </div>
                  )}
                  {editing.category === 'Mainboard' && (
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600">Số khe RAM</label>
                      <input
                        type="number"
                        min={1}
                        max={8}
                        value={editing.specs.ramSlots ?? ''}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            specs: { ...editing.specs, ramSlots: e.target.value ? Number(e.target.value) : undefined },
                          })
                        }
                        placeholder="2 hoặc 4"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-num text-xs"
                      />
                    </div>
                  )}
                  {editing.category === 'RAM' && (
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600">Số thanh / hộp</label>
                      <input
                        type="number"
                        min={1}
                        max={4}
                        value={editing.specs.ramSticks ?? 1}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            specs: { ...editing.specs, ramSticks: Number(e.target.value) || 1 },
                          })
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-num text-xs"
                      />
                    </div>
                  )}
                  {needsFormFactor && (
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600">Kích cỡ (Form Factor)</label>
                      <select
                        value={editing.specs.formFactor || ''}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            specs: {
                              ...editing.specs,
                              formFactor: e.target.value as 'ATX' | 'mATX' | 'ITX' | 'E-ATX' | '',
                            },
                          })
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="">Chọn chuẩn</option>
                        <option value="ITX">ITX</option>
                        <option value="mATX">mATX</option>
                        <option value="ATX">ATX</option>
                        <option value="E-ATX">E-ATX</option>
                      </select>
                    </div>
                  )}
                  {needsTdp && (
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600">TDP tiêu thụ (W)</label>
                      <input
                        type="number"
                        min={0}
                        value={editing.specs.tdpWatts ?? ''}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            specs: { ...editing.specs, tdpWatts: e.target.value ? Number(e.target.value) : undefined },
                          })
                        }
                        placeholder="VD: 65, 115"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-num text-xs"
                      />
                    </div>
                  )}
                  {editing.category === 'PSU' && (
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600">Công suất thực (W)</label>
                      <input
                        type="number"
                        min={0}
                        value={editing.specs.psuWatts ?? ''}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            specs: { ...editing.specs, psuWatts: e.target.value ? Number(e.target.value) : undefined },
                          })
                        }
                        placeholder="VD: 450, 650, 750"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-num text-xs"
                      />
                    </div>
                  )}
                  {editing.category === 'CPU' && (
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600">Đồ họa tích hợp (iGPU)</label>
                      <select
                        value={editing.specs.hasIGPU === true ? 'yes' : editing.specs.hasIGPU === false ? 'no' : ''}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            specs: {
                              ...editing.specs,
                              hasIGPU: e.target.value === 'yes' ? true : e.target.value === 'no' ? false : undefined,
                            },
                          })
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="">Tự nhận diện</option>
                        <option value="yes">Có iGPU (không cần VGA rời)</option>
                        <option value="no">Không iGPU (bắt buộc VGA)</option>
                      </select>
                    </div>
                  )}
                  <div className="col-span-2 sm:col-span-3">
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">Tóm tắt cấu hình</label>
                    <input
                      type="text"
                      value={editing.specs.summary || ''}
                      onChange={(e) =>
                        setEditing({ ...editing, specs: { ...editing.specs, summary: e.target.value } })
                      }
                      placeholder="VD: 6C/12T, 16MB Cache hoặc 14 inch OLED, 16GB RAM, 512GB SSD"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Serial tracking */}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Danh sách số Serial / IMEI đang có trong kho (mỗi dòng 1 mã)
                </label>
                <textarea
                  rows={3}
                  value={serialText}
                  onChange={(e) => setSerialText(e.target.value)}
                  placeholder="SN-0001&#10;SN-0002"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono-num text-xs focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 px-5 py-3.5">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:bg-slate-400"
              >
                {saving ? 'Đang lưu Google Sheets...' : 'Lưu sản phẩm'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Explicit delete confirmation modal */}
      <ConfirmModal
        open={!!deleteTarget}
        title="Xóa sản phẩm khỏi Google Sheets?"
        description={
          deleteTarget
            ? `Bạn có chắc chắn muốn xóa vĩnh viễn "${deleteTarget.name}" (${deleteTarget.sku}) khỏi kho hàng trên Google Sheets? Hành động này không thể hoàn tác.`
            : ''
        }
        confirmLabel="Xóa sản phẩm"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await onDeleteProduct(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
