import React, { useState } from 'react';
import {
  Smartphone,
  Monitor,
  X,
  Download,
  ExternalLink,
  RefreshCw,
  Camera,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { getPublicAppOrigin, isPrivateDevOrigin } from '../utils/appUrl';
import { QrCodeBox } from './QrCodeBox';

interface MobileAppModalProps {
  open: boolean;
  onClose: () => void;
}

type PlatformTab = 'windows' | 'android' | 'iphone';

export const MobileAppModal: React.FC<MobileAppModalProps> = ({ open, onClose }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [customUrl, setCustomUrl] = useState<string>(() => getPublicAppOrigin());
  const [showEditUrl, setShowEditUrl] = useState(false);
  const [activePlatform, setActivePlatform] = useState<PlatformTab>(() => {
    if (isIOS) return 'iphone';
    if (typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent)) return 'android';
    return 'windows';
  });

  if (!open) return null;

  const appUrl = (customUrl || getPublicAppOrigin()).trim().replace(/\/+$/, '');
  const onPrivateDev = isPrivateDevOrigin();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/logo_7d230f22.png"
              alt="Smart BH POS"
              className="h-10 w-10 rounded-xl border border-slate-200 bg-white object-contain p-0.5"
            />
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Cài đặt Smart BH POS lên thiết bị
              </h3>
              <p className="text-xs text-slate-500">
                Quét mã QR để mở ngay trên điện thoại Windows, Android &amp; iPhone
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Đóng"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-4 text-sm text-slate-700">
          {/* Direct 1-tap install when browser supports */}
          {isInstalled ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 font-semibold text-emerald-800">
              Thiết bị này đã cài đặt Smart BH POS thành ứng dụng riêng.
            </div>
          ) : isInstallable ? (
            <button
              type="button"
              onClick={install}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#ea6a1a] px-4 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-[#d45d13]"
            >
              <Download className="h-5 w-5" />
              Cài đặt ngay lên thiết bị này
            </button>
          ) : null}

          {/* Warning if opened via private ais-dev- URL */}
          {onPrivateDev && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <strong>Lưu ý quan trọng để điện thoại khác không bị lỗi 403:</strong> Link xem
                trước <code className="font-mono-num">ais-dev-</code> chỉ mở được trên máy chủ sở
                hữu. Mã QR bên dưới đã tự chuyển sang link chia sẻ{' '}
                <code className="font-mono-num">ais-pre-</code> — bạn chỉ cần bấm{' '}
                <strong>Publish / Share</strong> ứng dụng một lần là mọi điện thoại &amp; tài khoản
                lạ đều mở được ngay.
              </div>
            </div>
          )}

          {/* Scannable QR Code */}
          <div className="space-y-2">
            <QrCodeBox
              url={appUrl}
              label="Quét mã QR bằng Camera điện thoại"
              sublabel="Android mở bằng Chrome · iPhone mở bằng Safari để cài ra màn hình chính."
              size={156}
              downloadName="qr-smart-bh-pos.png"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowEditUrl((v) => !v)}
                className="text-xs font-medium text-slate-500 hover:text-[#168bc7] underline"
              >
                {showEditUrl ? 'Ẩn chỉnh sửa link' : 'Dùng tên miền / link đã Publish khác?'}
              </button>
            </div>
            {showEditUrl && (
              <input
                type="url"
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num text-xs focus:border-[#168bc7] focus:outline-none"
              />
            )}
          </div>

          {/* 3-Platform Tabs */}
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
            {(
              [
                ['windows', 'Windows', Monitor],
                ['android', 'Android', Smartphone],
                ['iphone', 'iPhone', Smartphone],
              ] as const
            ).map(([key, label, Icon]) => {
              const active = activePlatform === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActivePlatform(key)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-[#168bc7] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              );
            })}
          </div>

          {/* Platform Instructions */}
          {activePlatform === 'windows' && (
            <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
              <div className="font-bold text-slate-900">
                Cài ra màn hình Desktop Windows (Chrome hoặc Edge)
              </div>
              <ol className="list-decimal space-y-2 pl-5 text-slate-700 leading-relaxed">
                <li>
                  Bấm nút <strong>&ldquo;Mở tab riêng để cài&rdquo;</strong> bên dưới.
                </li>
                <li>
                  Trên <strong>Google Chrome</strong>: bấm biểu tượng <strong>cài đặt</strong> ở góc phải thanh địa chỉ — hoặc Menu <strong>⋮ → Lưu và chia sẻ → Cài đặt trang này thành ứng dụng</strong>.
                </li>
                <li>
                  Trên <strong>Microsoft Edge</strong>: bấm Menu <strong>⋯ → Ứng dụng → Cài đặt trang web này thành ứng dụng</strong>.
                </li>
                <li>
                  Bấm <strong>Cài đặt (Install)</strong> để ghim icon <strong>Smart BH POS</strong> ra Desktop.
                </li>
              </ol>
            </div>
          )}

          {activePlatform === 'android' && (
            <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
              <div className="font-bold text-slate-900">
                Cài ứng dụng lên điện thoại Android (Google Chrome)
              </div>
              <ol className="list-decimal space-y-2 pl-5 text-slate-700 leading-relaxed">
                <li>Mở Camera / Zalo quét <strong>mã QR</strong> ở trên rồi mở bằng <strong>Google Chrome</strong>.</li>
                <li>Nhấn biểu tượng menu <strong>⋮</strong> (3 dấu chấm) ở góc trên phải.</li>
                <li>Chọn <strong>&ldquo;Cài đặt ứng dụng&rdquo;</strong> hoặc <strong>&ldquo;Thêm vào màn hình chính&rdquo;</strong>.</li>
                <li>Nhấn <strong>Cài đặt</strong> — biểu tượng <strong>Smart BH POS</strong> sẽ nằm ngoài màn hình chính.</li>
              </ol>
            </div>
          )}

          {activePlatform === 'iphone' && (
            <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
              <div className="font-bold text-slate-900">
                Cài ứng dụng lên iPhone / iPad (Safari)
              </div>
              <ol className="list-decimal space-y-2 pl-5 text-slate-700 leading-relaxed">
                <li>Quét <strong>mã QR</strong> ở trên và mở bằng trình duyệt <strong>Safari</strong> (không mở trong Zalo/Messenger).</li>
                <li>Nhấn nút <strong>Chia sẻ</strong> (ô vuông có mũi tên hướng lên ở dưới cùng).</li>
                <li>Cuộn xuống chọn <strong>&ldquo;Thêm vào MH chính&rdquo;</strong> → nhấn <strong>Thêm</strong>.</li>
              </ol>
            </div>
          )}

          {/* Sync Highlights */}
          <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3.5 sm:grid-cols-3 text-xs text-slate-600">
            <div className="flex items-start gap-2">
              <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-[#168bc7]" />
              <span>Đồng bộ Google Sheets tự động giữa máy tính &amp; điện thoại.</span>
            </div>
            <div className="flex items-start gap-2">
              <Camera className="mt-0.5 h-4 w-4 shrink-0 text-[#ea6a1a]" />
              <span>Dùng camera sau chụp ảnh linh kiện trực tiếp.</span>
            </div>
            <div className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#168bc7]" />
              <span>Đăng nhập đúng quyền đã phân trên mục Nhân viên.</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <a
              href={appUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <ExternalLink className="h-4 w-4" />
              Mở tab riêng để cài
            </a>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
