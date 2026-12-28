import React, { useMemo, useState } from 'react';
import {
  Cpu,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ShoppingCart,
  FileText,
  Trash2,
  RefreshCw,
  Zap,
} from 'lucide-react';
import { OrderLineItem, Product, Quotation } from '../../types';
import { verifyBuildCompatibility } from '../../utils/compatibilityEngine';
import { formatVND, generateNextCode, toSafeInt } from '../../utils/moneyMath';
import { ProductThumb } from '../ProductThumb';

interface AiBuildResult {
  buildName: string;
  summary: string;
  estimatedWattage: number;
  recommendedPsuWatts: number;
  parts: Array<{
    role: string;
    productId: string;
    quantity: number;
    reason: string;
  }>;
  compatibilityNotes: string[];
  warnings: string[];
  upgradeSuggestions: string[];
}

interface AiBuilderViewProps {
  products: Product[];
  quotations: Quotation[];
  onPushToPos: (items: OrderLineItem[], note: string) => void;
  onSaveQuotation: (quotation: Quotation) => Promise<void>;
  onLoadSampleCatalog: () => Promise<void>;
}

const PRESET_PROMPTS = [
  'Hãy build cho tôi bộ PC văn phòng tối thiểu tiết kiệm nhất, bền bỉ, xuất hình trực tiếp không cần VGA rời.',
  'Build bộ PC Gaming tầm trung chơi mượt Valorant, FC Online, CS2 và GTA V.',
  'Build bộ PC làm đồ họa Photoshop, Premiere và dựng 3D ổn định.',
  'Build bộ PC AM5 DDR5 dễ nâng cấp sau này.',
];

export const AiBuilderView: React.FC<AiBuilderViewProps> = ({
  products,
  quotations,
  onPushToPos,
  onSaveQuotation,
  onLoadSampleCatalog,
}) => {
  const [prompt, setPrompt] = useState(PRESET_PROMPTS[0]);
  const [budgetMax, setBudgetMax] = useState<string>('');
  const [preference, setPreference] = useState<'cheapest' | 'balanced' | 'performance'>('cheapest');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<AiBuildResult | null>(null);
  const [selectedLines, setSelectedLines] = useState<
    Array<{ role: string; productId: string; quantity: number; reason: string }>
  >([]);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const inStockProducts = useMemo(
    () => products.filter((p) => p.status === 'active' && p.stock > 0),
    [products]
  );

  const handleGenerateBuild = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setErrorMsg(null);
    setSavedNotice(null);
    if (!prompt.trim()) return;

    if (inStockProducts.length === 0) {
      setErrorMsg('Kho hàng hiện chưa có sản phẩm nào còn tồn kho (> 0) để AI lựa chọn.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/ai/build-pc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          budgetMax: budgetMax ? toSafeInt(budgetMax) : null,
          preference,
          inventory: inStockProducts.map((p) => ({
            id: p.id,
            sku: p.sku,
            name: p.name,
            category: p.category,
            brand: p.brand,
            stock: p.stock,
            sellPrice: p.sellPrice,
            costPrice: p.costPrice,
            warrantyMonths: p.warrantyMonths,
            specs: p.specs,
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Không thể kết nối AI Build PC.');
      }

      const validParts = (data.parts || []).filter((part: { productId: string; quantity: number }) =>
        inStockProducts.some((p) => p.id === part.productId)
      );

      setResult(data as AiBuildResult);
      setSelectedLines(validParts);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi không xác định khi gọi AI.');
    } finally {
      setLoading(false);
    }
  };

  // Resolve products & run deterministic compatibility verifier
  const resolvedParts = useMemo(() => {
    return selectedLines
      .map((line) => {
        const product = products.find((p) => p.id === line.productId);
        if (!product) return null;
        return { ...line, product };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [selectedLines, products]);

  const compatibility = useMemo(
    () => verifyBuildCompatibility(resolvedParts.map((r) => ({ product: r.product, quantity: r.quantity }))),
    [resolvedParts]
  );

  const financials = useMemo(() => {
    let sellTotal = 0;
    let costTotal = 0;
    for (const r of resolvedParts) {
      sellTotal += r.product.sellPrice * r.quantity;
      costTotal += r.product.costPrice * r.quantity;
    }
    const profit = sellTotal - costTotal;
    const margin = sellTotal > 0 ? Math.round((profit * 1000) / sellTotal) / 10 : 0;
    return { sellTotal, costTotal, profit, margin };
  }, [resolvedParts]);

  const toOrderLines = (): OrderLineItem[] =>
    resolvedParts.map((r) => ({
      productId: r.product.id,
      sku: r.product.sku,
      name: r.product.name,
      category: r.product.category,
      unit: r.product.unit,
      quantity: r.quantity,
      unitPrice: r.product.sellPrice,
      costPriceSnapshot: r.product.costPrice,
      discountType: 'vnd',
      discountValue: 0,
      vatRate: r.product.vatRate || 0,
      warrantyMonths: r.product.warrantyMonths,
      serials: [],
    }));

  const handleSaveAsQuotation = async () => {
    if (resolvedParts.length === 0) return;
    const now = new Date();
    const valid = new Date(now);
    valid.setDate(valid.getDate() + 7);
    const quote: Quotation = {
      id: `bg-${Date.now()}`,
      code: generateNextCode(
        'BG',
        quotations.map((q) => q.code)
      ),
      title: result?.buildName || 'Cấu hình PC đề xuất bởi AI',
      createdAt: now.toISOString(),
      validUntil: valid.toISOString(),
      customerId: '',
      customerName: 'Khách lẻ',
      customerPhone: '',
      items: toOrderLines(),
      orderDiscountType: 'vnd',
      orderDiscountValue: 0,
      shippingFee: 0,
      grandTotal: financials.sellTotal,
      costTotal: financials.costTotal,
      grossProfit: financials.profit,
      estimatedWattage: compatibility.estimatedWattage,
      aiPrompt: prompt,
      status: 'draft',
      notes: result?.summary || '',
    };
    await onSaveQuotation(quote);
    setSavedNotice(`Đã lưu báo giá ${quote.code} trực tiếp lên Google Sheets.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            AI Build PC kiểm tra tương thích
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Phân tích trực tiếp {inStockProducts.length} linh kiện còn hàng trong kho Google Sheets — tự kiểm tra Socket, RAM DDR4/5, kích cỡ Case, iGPU và công suất nguồn.
          </p>
        </div>
      </div>

      {/* Prompt Hero Card */}
      <div className="grid grid-cols-1 overflow-hidden rounded-xl border border-slate-200 bg-white lg:grid-cols-12">
        <form onSubmit={handleGenerateBuild} className="space-y-4 p-6 lg:col-span-8">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-900">
              Mô tả bộ PC khách hàng đang cần
            </label>
            <textarea
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ví dụ: Hãy build cho tôi bộ PC văn phòng tối thiểu tiết kiệm nhất chạy Word, Excel, kế toán mượt..."
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {PRESET_PROMPTS.map((preset, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setPrompt(preset)}
                  className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-200"
                >
                  {preset.slice(0, 38)}...
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Ngân sách tối đa (VNĐ, tùy chọn)
              </label>
              <input
                type="number"
                min={0}
                step={500000}
                value={budgetMax}
                onChange={(e) => setBudgetMax(e.target.value)}
                placeholder="VD: 12000000"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono-num text-xs focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">Chiến lược lựa chọn</label>
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
                {(
                  [
                    ['cheapest', 'Tiết kiệm nhất'],
                    ['balanced', 'Cân bằng P/P'],
                    ['performance', 'Hiệu năng cao'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setPreference(k)}
                    className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                      preference === k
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

          {inStockProducts.length === 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
              <span>Kho hàng chưa có linh kiện tồn &gt; 0 để AI suy luận.</span>
              <button
                type="button"
                onClick={onLoadSampleCatalog}
                className="font-semibold underline"
              >
                Nạp bộ 20 linh kiện mẫu để thử ngay
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={loading || inStockProducts.length === 0}
              className="flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:bg-slate-400"
            >
              {loading ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  Đang phân tích tồn kho &amp; xung đột...
                </>
              ) : (
                <>
                  <Cpu className="h-4 w-4" />
                  Đề xuất cấu hình từ kho
                </>
              )}
            </button>
          </div>
        </form>

        <div className="relative hidden overflow-hidden bg-slate-100 lg:col-span-4 lg:block">
          <img
            src="/src/assets/images/ai_pc_builder_bench.jpg"
            alt="Linh kiện PC sắp xếp trên bàn kỹ thuật"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent" />
          <div className="absolute bottom-4 left-4 right-4 text-xs text-white">
            <div className="font-semibold">2 lớp kiểm tra tương thích</div>
            <div className="mt-0.5 text-slate-200">
              Suy luận bởi AI + Xác thực chéo bằng bộ luật phần cứng (Socket, DDR, Form Factor, iGPU, Wattage).
            </div>
          </div>
        </div>
      </div>

      {/* Results Area */}
      {result && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Selected Parts List */}
          <div className="space-y-4 lg:col-span-8">
            <div className="rounded-xl border border-slate-200 bg-white">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">{result.buildName}</h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{result.summary}</p>
                </div>
                <div className="flex items-center gap-1.5 font-mono-num text-xs font-semibold text-slate-700 shrink-0">
                  <Zap className="h-3.5 w-3.5 text-amber-600" />
                  ~{compatibility.estimatedWattage}W (Khuyên PSU ≥ {compatibility.recommendedPsuWatts}W)
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {resolvedParts.map((part, idx) => (
                  <div key={`${part.productId}-${idx}`} className="flex items-start gap-3.5 p-4">
                    <ProductThumb
                      src={part.product.imageUrl}
                      alt={part.product.name}
                      category={part.product.category}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-bold text-blue-700">{part.role}</span>
                        <span className="text-slate-300">·</span>
                        <span className="text-xs font-semibold text-slate-900">{part.product.name}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">{part.reason}</p>
                      <div className="mt-1.5 text-[11px] text-slate-500">
                        Kho còn: <strong className="font-mono-num">{part.product.stock}</strong> · BH{' '}
                        {part.product.warrantyMonths}T · Giá vốn:{' '}
                        <span className="font-mono-num">{formatVND(part.product.costPrice)}</span>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-2 shrink-0">
                      <div className="font-mono-num text-sm font-bold text-slate-900">
                        {formatVND(part.product.sellPrice * part.quantity)}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={1}
                          max={part.product.stock}
                          value={part.quantity}
                          onChange={(e) => {
                            const nextQty = Math.max(
                              1,
                              Math.min(part.product.stock, Number(e.target.value) || 1)
                            );
                            setSelectedLines((prev) =>
                              prev.map((l, i) => (i === idx ? { ...l, quantity: nextQty } : l))
                            );
                          }}
                          className="w-12 rounded-md border border-slate-200 px-1.5 py-1 text-center font-mono-num text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => setSelectedLines((prev) => prev.filter((_, i) => i !== idx))}
                          className="rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="Bỏ linh kiện"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {result.warnings && result.warnings.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                <div className="font-semibold">Lưu ý từ kho hàng hiện tại:</div>
                <ul className="mt-1.5 space-y-1">
                  {result.warnings.map((w, i) => (
                    <li key={i}>• {w}</li>
                  ))}
                </ul>
              </div>
            )}

            {result.upgradeSuggestions && result.upgradeSuggestions.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-700">
                <div className="font-semibold text-slate-900">Gợi ý tư vấn bán kèm &amp; nâng cấp:</div>
                <ul className="mt-1.5 space-y-1">
                  {result.upgradeSuggestions.map((u, i) => (
                    <li key={i}>• {u}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Right Summary & Compatibility Matrix */}
          <div className="space-y-4 lg:col-span-4">
            {/* Compatibility Verifier */}
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">Kiểm tra xung đột</h3>
                <span
                  className={`text-xs font-bold ${
                    compatibility.isCompatible ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {compatibility.isCompatible
                    ? 'Tương thích tốt'
                    : `${compatibility.errorCount} xung đột`}
                </span>
              </div>

              <div className="mt-3.5 space-y-2.5">
                {compatibility.checks.map((check, i) => (
                  <div key={i} className="flex items-start gap-2 text-xs">
                    {check.status === 'ok' ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    ) : check.status === 'warning' ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    )}
                    <div>
                      <div className="font-semibold text-slate-800">{check.pair}</div>
                      <div className="text-slate-600">{check.message}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Pricing & Action card */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Tổng hợp báo giá &amp; lợi nhuận</h3>
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Tổng giá bán lẻ:</span>
                  <span className="font-mono-num text-base font-bold text-blue-700">
                    {formatVND(financials.sellTotal)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Tổng giá vốn:</span>
                  <span className="font-mono-num">{formatVND(financials.costTotal)}</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Lãi gộp dự kiến ({financials.margin}%):</span>
                  <span className="font-mono-num font-bold">{formatVND(financials.profit)}</span>
                </div>
              </div>

              {savedNotice && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                  {savedNotice}
                </div>
              )}

              <div className="space-y-2 pt-2">
                <button
                  type="button"
                  onClick={() => onPushToPos(toOrderLines(), `AI Build: ${result.buildName}`)}
                  disabled={resolvedParts.length === 0}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:bg-slate-400"
                >
                  <ShoppingCart className="h-4 w-4" />
                  Đẩy vào Bán hàng (POS)
                </button>
                <button
                  type="button"
                  onClick={handleSaveAsQuotation}
                  disabled={resolvedParts.length === 0}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <FileText className="h-4 w-4" />
                  Lưu thành Báo giá
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
