import React from 'react';
import {
  FileSpreadsheet,
  Cpu,
  ShieldCheck,
  Smartphone,
  Calculator,
  CheckCircle2,
  Download,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { MobileAppModal } from './MobileAppModal';

interface SignedOutLandingProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
}

export const SignedOutLanding: React.FC<SignedOutLandingProps> = ({
  onSignIn,
  isSigningIn,
  notice,
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [showMobileModal, setShowMobileModal] = React.useState(false);

  return (
    <div className="min-h-screen w-full bg-white text-slate-900">
      <div className="grid min-h-screen lg:grid-cols-12">
        {/* Left column: Authentication panel */}
        <div className="flex flex-col justify-between px-6 py-8 sm:px-12 lg:col-span-5 lg:px-14 lg:py-10">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <img
                src="/assets/aistudio/logo_7d230f22.png"
                alt="Smart BH POS"
                className="h-12 w-12 rounded-xl border border-slate-100 bg-white object-contain p-0.5 shadow-xs"
              />
              <div className="leading-tight">
                <div className="font-display text-lg font-extrabold tracking-tight whitespace-nowrap">
                  <span className="text-[#168bc7]">Smart</span>{' '}
                  <span className="text-[#ea6a1a]">BH POS</span>
                </div>
                <div className="text-xs font-medium text-slate-500">Smart Bàu Hàm</div>
              </div>
            </div>
            {!isInstalled && (
              <button
                type="button"
                onClick={isInstallable ? install : () => setShowMobileModal(true)}
                className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
              >
                {isInstallable ? <Download className="h-4 w-4 text-[#168bc7]" /> : <Smartphone className="h-4 w-4 text-[#168bc7]" />}
                Cài app
              </button>
            )}
          </div>
          <MobileAppModal open={showMobileModal} onClose={() => setShowMobileModal(false)} />

          <div className="mx-auto w-full max-w-md py-10">
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl [text-wrap:balance]">
              Quản lý bán hàng chuyên sâu cho PC &amp; Laptop
            </h1>
            <p className="mt-4 text-[15px] leading-relaxed text-slate-600">
              Đăng nhập tài khoản Google để kết nối trực tiếp với{' '}
              <strong className="font-semibold text-slate-900">Google Drive</strong> và{' '}
              <strong className="font-semibold text-slate-900">Google Sheets</strong>. Hỗ trợ phân
              quyền nhân viên, bán hàng POS, AI Build PC và đồng bộ thời gian thực giữa Windows,
              Android và iPhone.
            </p>

            <div className="mt-8 space-y-3">
              <button
                type="button"
                onClick={onSignIn}
                disabled={isSigningIn}
                className="gsi-material-button"
              >
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      style={{ display: 'block' }}
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                      <path fill="none" d="M0 0h48v48H0z" />
                    </svg>
                  </div>
                  <span className="gsi-material-button-contents">
                    {isSigningIn ? 'Đang kết nối Google...' : 'Sign in with Google'}
                  </span>
                </div>
              </button>

              {notice && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-800">
                  {notice}
                </div>
              )}
            </div>

            <div className="mt-8 border-t border-slate-200 pt-6">
              <div className="grid grid-cols-1 gap-3.5 text-sm text-slate-600 sm:grid-cols-2">
                <div className="flex items-start gap-2.5">
                  <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-[#168bc7]" />
                  <span>Tự tạo &amp; nhận diện Google Sheets khi đổi máy</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-[#ea6a1a]" />
                  <span>AI Build PC kiểm tra Socket, RAM, Case &amp; PSU</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <Calculator className="mt-0.5 h-4 w-4 shrink-0 text-[#168bc7]" />
                  <span>Tính chuẩn số nguyên VNĐ &amp; giá vốn bình quân</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#ea6a1a]" />
                  <span>Phân quyền nhân viên &amp; bảo hành Serial/IMEI</span>
                </div>
                <div className="flex items-start gap-2.5 sm:col-span-2">
                  <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#168bc7]" />
                  <span>Cài trực tiếp ra màn hình Windows, Android &amp; iPhone</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            <span>Dữ liệu thuộc toàn quyền sở hữu trên Google Drive của bạn</span>
          </div>
        </div>

        {/* Right column: Full-height showroom architectural photography */}
        <div className="relative hidden overflow-hidden bg-slate-900 lg:col-span-7 lg:block">
          <img
            src="/src/assets/images/hero_pc_showroom.jpg"
            alt="Showroom PC và Laptop hiện đại"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent" />
          <div className="absolute bottom-10 left-10 right-10 max-w-xl text-white">
            <p className="text-xs font-medium tracking-wide text-slate-300">
              Bán lẻ POS · Nhập hàng · Báo giá · Bảo hành Serial · Sổ quỹ
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold leading-snug tracking-tight [text-wrap:balance]">
              Đồng bộ thời gian thực giữa quầy thu ngân máy tính và ứng dụng Android qua bảng tính
              Google Sheets của riêng bạn.
            </h2>
          </div>
        </div>
      </div>
    </div>
  );
};
