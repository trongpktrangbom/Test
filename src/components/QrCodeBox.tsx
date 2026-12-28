import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Copy, Check, QrCode } from 'lucide-react';

interface QrCodeBoxProps {
  url: string;
  label?: string;
  sublabel?: string;
  size?: number;
  downloadName?: string;
}

export const QrCodeBox: React.FC<QrCodeBoxProps> = ({
  url,
  label = 'Quét mã QR bằng điện thoại',
  sublabel,
  size = 180,
  downloadName = 'smart-bh-pos-qr.png',
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!url) {
      setDataUrl('');
      return;
    }
    QRCode.toDataURL(url, {
      width: 512,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
      errorCorrectionLevel: 'M',
    })
      .then((res) => {
        if (!cancelled) setDataUrl(res);
      })
      .catch(() => {
        if (!cancelled) setDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  const handleCopy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownload = () => {
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = downloadName;
    a.click();
  };

  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center sm:flex-row sm:text-left">
      <div
        className="flex shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white p-2 shadow-xs"
        style={{ width: size + 16, height: size + 16 }}
      >
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={label}
            className="h-full w-full rounded-lg object-contain"
          />
        ) : (
          <QrCode className="h-12 w-12 text-slate-300" />
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-2.5">
        <div>
          <div className="text-sm font-bold text-slate-900">{label}</div>
          {sublabel && (
            <p className="mt-1 text-xs leading-relaxed text-slate-600">{sublabel}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
          <button
            type="button"
            onClick={handleCopy}
            className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#168bc7] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1279b0] whitespace-nowrap"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Đã sao chép' : 'Sao chép link'}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={!dataUrl}
            className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            Tải ảnh QR
          </button>
        </div>

        <div className="truncate rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono-num text-[11px] text-slate-500">
          {url}
        </div>
      </div>
    </div>
  );
};
