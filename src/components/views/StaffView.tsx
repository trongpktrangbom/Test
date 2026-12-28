import React, { useState } from 'react';
import {
  Plus,
  Edit3,
  Trash2,
  Shield,
  Copy,
  Check,
  ExternalLink,
  X,
  KeyRound,
  UserCheck,
  CheckCircle2,
  QrCode,
} from 'lucide-react';
import {
  DEFAULT_ROLE_PERMISSIONS,
  ROLE_LABELS,
  StaffMember,
  StaffPermissions,
  StaffRole,
} from '../../types';
import { ConfirmModal } from '../ConfirmModal';
import { QrCodeBox } from '../QrCodeBox';
import { getPublicAppOrigin } from '../../utils/appUrl';

interface StaffViewProps {
  staff: StaffMember[];
  ownerEmail: string;
  spreadsheetId: string | null;
  sheetUrl: string | null;
  onSaveStaff: (member: StaffMember) => Promise<void>;
  onDeleteStaff: (id: string) => Promise<void>;
  onSwitchToStaff: (member: StaffMember | null) => void;
}

const PERMISSION_GROUPS: Array<{
  title: string;
  items: Array<{ key: keyof StaffPermissions; label: string; hint: string }>;
}> = [
  {
    title: 'Hàng hóa & Kho',
    items: [
      { key: 'canViewProducts', label: 'Xem hàng hóa & tồn kho', hint: 'Tìm kiếm sản phẩm, xem ảnh và thông số' },
      { key: 'canViewCostPrice', label: 'Xem giá vốn & lợi nhuận', hint: 'Tắt mục này để nhân viên không thấy giá nhập/lãi' },
      { key: 'canEditProducts', label: 'Thêm / Sửa / Xóa hàng hóa', hint: 'Cập nhật giá bán, hình ảnh, thông số kỹ thuật' },
      { key: 'canCreatePurchase', label: 'Nhập hàng từ nhà cung cấp', hint: 'Lập phiếu nhập kho và cộng số lượng' },
    ],
  },
  {
    title: 'Bán hàng & AI Build PC',
    items: [
      { key: 'canSellPos', label: 'Bán hàng POS', hint: 'Lập hóa đơn, thu tiền và in bill tại quầy' },
      { key: 'canUseAiBuilder', label: 'Dùng AI Build PC', hint: 'Để AI gợi ý cấu hình tương thích từ kho' },
      { key: 'canManageQuotations', label: 'Báo giá PC / Laptop', hint: 'Tạo, xem, in và xóa báo giá khách hàng' },
    ],
  },
  {
    title: 'Hóa đơn & Bảo hành',
    items: [
      { key: 'canViewOrders', label: 'Xem lịch sử hóa đơn', hint: 'Tra cứu và in lại hóa đơn cũ' },
      { key: 'canCancelOrders', label: 'Hủy hóa đơn hoàn kho', hint: 'Chỉ nên bật cho Quản lý hoặc Chủ cửa hàng' },
      { key: 'canManageWarranty', label: 'Bảo hành & Serial / IMEI', hint: 'Tra cứu hạn bảo hành và tiếp nhận RMA' },
    ],
  },
  {
    title: 'Tài chính & Hệ thống',
    items: [
      { key: 'canManagePartners', label: 'Khách hàng, NCC & Công nợ', hint: 'Thêm đối tác, thu/trả nợ' },
      { key: 'canManageCashbook', label: 'Sổ quỹ Thu / Chi', hint: 'Xem và lập phiếu thu chi cửa hàng' },
      { key: 'canViewReports', label: 'Báo cáo doanh thu & biểu đồ', hint: 'Xem tổng quan doanh số, biểu đồ lợi nhuận' },
      { key: 'canManageSettings', label: 'Cài đặt & Phân quyền', hint: 'Toàn quyền thêm/xóa nhân viên và đổi cài đặt' },
    ],
  },
];

const emptyMember = (): StaffMember => ({
  id: `nv-${Date.now()}`,
  name: '',
  email: '',
  phone: '',
  role: 'sales',
  pin: '1234',
  permissions: { ...DEFAULT_ROLE_PERMISSIONS.sales },
  active: true,
  notes: '',
  createdAt: new Date().toISOString(),
});

export const StaffView: React.FC<StaffViewProps> = ({
  staff,
  ownerEmail,
  spreadsheetId,
  sheetUrl,
  onSaveStaff,
  onDeleteStaff,
  onSwitchToStaff,
}) => {
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StaffMember | null>(null);
  const [onboardMember, setOnboardMember] = useState<StaffMember | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [saving, setSaving] = useState(false);

  const staffShareUrl =
    typeof window !== 'undefined' && spreadsheetId
      ? `${getPublicAppOrigin()}/?sheet=${spreadsheetId}`
      : '';

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyAndOpen = async (email: string, targetUrl: string) => {
    await copyText(email);
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 2500);
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
  };

  const countEnabled = (perms: StaffPermissions) =>
    Object.values(perms).filter(Boolean).length;

  const handleRoleChange = (role: StaffRole) => {
    if (!editing) return;
    setEditing({
      ...editing,
      role,
      permissions:
        role === 'custom'
          ? { ...editing.permissions }
          : { ...DEFAULT_ROLE_PERMISSIONS[role] },
    });
  };

  const handleTogglePerm = (key: keyof StaffPermissions) => {
    if (!editing) return;
    setEditing({
      ...editing,
      role: 'custom',
      permissions: {
        ...editing.permissions,
        [key]: !editing.permissions[key],
      },
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name.trim()) return;
    setSaving(true);
    try {
      const normalizedEmail = editing.email.trim().toLowerCase();
      const saved: StaffMember = {
        ...editing,
        name: editing.name.trim(),
        email: normalizedEmail,
        phone: editing.phone.trim(),
        pin: editing.pin.replace(/\D/g, '').slice(0, 6),
      };
      const isNewEmail =
        !!normalizedEmail &&
        !staff.some((s) => s.id === saved.id && s.email.toLowerCase() === normalizedEmail);
      await onSaveStaff(saved);
      setEditing(null);
      if (isNewEmail) {
        await copyText(normalizedEmail);
        setCopiedEmail(true);
        setTimeout(() => setCopiedEmail(false), 3000);
        setOnboardMember(saved);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Nhân viên &amp; Phân quyền
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Phân quyền xem hàng hóa, ẩn giá vốn, nhập hàng, chỉnh sửa, bán hàng POS và báo cáo cho từng nhân viên.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditing(emptyMember())}
          className="flex min-h-[42px] items-center gap-2 rounded-xl bg-[#ea6a1a] px-4 py-2 text-sm font-semibold text-white hover:bg-[#d1580d] whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Thêm nhân viên
        </button>
      </div>

      {/* Share guide card with QR code */}
      <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#168bc7] text-white">
            <Shield className="h-5 w-5" />
          </div>
          <div className="space-y-1 text-sm text-slate-700">
            <div className="font-bold text-slate-900">
              Cấp quyền &amp; mã QR đăng nhập nhanh cho nhân viên
            </div>
            <p className="leading-relaxed">
              Do chính sách bảo mật của Google, phần mềm không thể tự động thêm Gmail vào mục <strong>Test users</strong> qua API. Tuy nhiên bạn chỉ cần bấm <strong>Xuất bản ứng dụng (Publish app)</strong> 1 lần duy nhất tại{' '}
              <a
                href="https://console.cloud.google.com/auth/audience?project=gen-lang-client-0309858172"
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-[#168bc7] underline hover:text-[#0f6fa1]"
              >
                Google Cloud → Đối tượng
              </a>{' '}
              là <strong>mọi Gmail &amp; mọi điện thoại</strong> đều đăng nhập được ngay mà không cần thêm từng người nữa!
            </p>
          </div>
        </div>

        {staffShareUrl && (
          <QrCodeBox
            url={staffShareUrl}
            label="Mã QR đăng nhập dành riêng cho nhân viên"
            sublabel="Nhân viên dùng Camera / Zalo quét mã này trên điện thoại rồi đăng nhập Google là hệ thống tự khóa đúng quyền đã phân."
            size={140}
            downloadName="qr-nhan-vien-smart-bh-pos.png"
          />
        )}

        <div className="flex flex-wrap gap-2">
          <a
            href="https://console.cloud.google.com/auth/audience?project=gen-lang-client-0309858172"
            target="_blank"
            rel="noreferrer"
            className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-sky-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#1171a4] hover:bg-sky-100 whitespace-nowrap"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Mở Test users / Publish app
          </a>
          {sheetUrl && (
            <a
              href={sheetUrl}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Chia sẻ Google Sheet
            </a>
          )}
        </div>
      </div>

      {/* Owner row info */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-900 text-sm font-bold text-white">
            AD
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900">Tài khoản Chủ cửa hàng (Toàn quyền)</div>
            <div className="text-xs text-slate-500">{ownerEmail || 'Tài khoản Google chính'}</div>
          </div>
        </div>
        <span className="text-xs font-semibold text-emerald-700">14/14 quyền</span>
      </div>

      {/* Staff table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {staff.length === 0 ? (
          <div className="py-14 text-center text-sm text-slate-500">
            Chưa có nhân viên nào. Bấm <strong>&ldquo;Thêm nhân viên&rdquo;</strong> để cấp quyền xem, nhập, chỉnh sửa hoặc bán hàng.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="py-3.5 pl-5 pr-3 font-semibold">Nhân viên</th>
                  <th className="py-3.5 pr-3 font-semibold">Vai trò</th>
                  <th className="py-3.5 pr-3 font-semibold">Quyền hạn</th>
                  <th className="py-3.5 pr-3 font-semibold">Trạng thái</th>
                  <th className="py-3.5 pr-5 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {staff.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="py-3.5 pl-5 pr-3">
                      <div className="font-semibold text-slate-900">{m.name}</div>
                      <div className="text-xs text-slate-500">
                        {m.email || 'Chưa gắn Gmail'}
                        {m.phone ? ` · ${m.phone}` : ''}
                        {m.pin ? ' · Có PIN' : ''}
                      </div>
                    </td>
                    <td className="py-3.5 pr-3 font-medium text-slate-800">
                      {ROLE_LABELS[m.role]}
                    </td>
                    <td className="py-3.5 pr-3 text-xs text-slate-600">
                      <div className="font-semibold text-slate-900">
                        {countEnabled(m.permissions)}/14 quyền được bật
                      </div>
                      <div className="mt-0.5 truncate max-w-xs">
                        {[
                          m.permissions.canViewProducts && 'Xem hàng',
                          m.permissions.canEditProducts && 'Sửa hàng',
                          m.permissions.canCreatePurchase && 'Nhập hàng',
                          m.permissions.canSellPos && 'Bán POS',
                          m.permissions.canViewCostPrice && 'Xem vốn',
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'Chưa cấp quyền nào'}
                      </div>
                    </td>
                    <td className="py-3.5 pr-3">
                      <span
                        className={`text-xs font-semibold ${
                          m.active ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {m.active ? 'Đang hoạt động' : 'Tạm khóa'}
                      </span>
                    </td>
                    <td className="py-3.5 pr-5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {m.active && m.email && (
                          <button
                            type="button"
                            onClick={() => {
                              copyText(m.email);
                              setCopiedEmail(true);
                              setTimeout(() => setCopiedEmail(false), 2000);
                              setOnboardMember(m);
                            }}
                            className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                            title="Mở mã QR & hướng dẫn cấp quyền Gmail"
                          >
                            <QrCode className="h-3.5 w-3.5 text-[#168bc7]" />
                            QR
                          </button>
                        )}
                        {m.active && (
                          <button
                            type="button"
                            onClick={() => onSwitchToStaff(m)}
                            className="flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100 whitespace-nowrap"
                            title="Chuyển sang giao diện của nhân viên này"
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            Vào ca
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditing({ ...m, permissions: { ...m.permissions } })}
                          className="rounded-lg p-2 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                          title="Chỉnh sửa quyền"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(m)}
                          className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600"
                          title="Xóa nhân viên"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Staff Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSubmit}
            className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-bold text-slate-900">
                {staff.some((s) => s.id === editing.id) ? 'Chỉnh sửa nhân viên & quyền' : 'Thêm nhân viên mới'}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-6 space-y-5 text-sm">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Họ tên nhân viên *
                  </label>
                  <input
                    type="text"
                    required
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                    placeholder="VD: Nguyễn Văn A"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 focus:border-[#168bc7] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Gmail đăng nhập (để tự nhận quyền)
                  </label>
                  <input
                    type="email"
                    value={editing.email}
                    onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                    placeholder="nhanvien@gmail.com"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 focus:border-[#168bc7] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Số điện thoại</label>
                  <input
                    type="tel"
                    value={editing.phone}
                    onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 focus:border-[#168bc7] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700">
                    <KeyRound className="h-3.5 w-3.5" />
                    Mã PIN đổi ca nhanh (4-6 số)
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    value={editing.pin}
                    onChange={(e) => setEditing({ ...editing, pin: e.target.value.replace(/\D/g, '') })}
                    placeholder="1234"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono-num focus:border-[#168bc7] focus:outline-none"
                  />
                </div>
              </div>

              {/* Role Preset */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Chọn nhanh mẫu vai trò
                </label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(['sales', 'warehouse', 'manager', 'custom'] as StaffRole[]).map((role) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => handleRoleChange(role)}
                      className={`min-h-[40px] rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                        editing.role === role
                          ? 'border-[#168bc7] bg-sky-50 text-[#0f6fa1]'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {ROLE_LABELS[role]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Granular Permission Matrix */}
              <div className="space-y-4">
                {PERMISSION_GROUPS.map((group) => (
                  <div key={group.title} className="rounded-xl border border-slate-200 p-4">
                    <div className="mb-2.5 text-xs font-bold text-slate-900">{group.title}</div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {group.items.map((item) => (
                        <label
                          key={item.key}
                          className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-100 bg-slate-50/60 p-2.5 hover:bg-slate-100"
                        >
                          <input
                            type="checkbox"
                            checked={editing.permissions[item.key]}
                            onChange={() => handleTogglePerm(item.key)}
                            className="mt-0.5 h-4 w-4 rounded accent-[#168bc7]"
                          />
                          <div>
                            <div className="text-xs font-semibold text-slate-900">{item.label}</div>
                            <div className="text-[11px] text-slate-500">{item.hint}</div>
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <label className="flex items-center gap-2 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={editing.active}
                  onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                  className="h-4 w-4 rounded accent-[#168bc7]"
                />
                Tài khoản đang hoạt động
              </label>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 px-6 py-4">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[40px] rounded-lg bg-[#168bc7] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0f6fa1] disabled:bg-slate-400"
              >
                {saving ? 'Đang lưu...' : 'Lưu phân quyền'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={!!deleteTarget}
        title="Xóa nhân viên?"
        description={`Xóa nhân viên "${deleteTarget?.name}" khỏi danh sách phân quyền trên Google Sheets?`}
        confirmLabel="Xóa"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await onDeleteStaff(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />

      {/* Instant post-save onboarding modal with QR code & Gmail auto-copy */}
      {onboardMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Đã lưu nhân viên {onboardMember.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Đã tự động copy Gmail: <strong className="text-slate-800">{onboardMember.email}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOnboardMember(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-4 text-sm text-slate-700">
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-900">
                <strong>2 bước nhanh để Gmail này đăng nhập được (Google không cho app tự thêm qua API):</strong>
                <div className="mt-2 flex flex-wrap gap-2">
                  {sheetUrl && (
                    <button
                      type="button"
                      onClick={() => handleCopyAndOpen(onboardMember.email, sheetUrl)}
                      className="flex items-center gap-1.5 rounded-lg bg-[#168bc7] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1279b0]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      1. Copy Gmail &amp; Chia sẻ Sheet
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyAndOpen(
                        onboardMember.email,
                        'https://console.cloud.google.com/auth/audience?project=gen-lang-client-0309858172'
                      )
                    }
                    className="flex items-center gap-1.5 rounded-lg bg-[#ea6a1a] px-3 py-2 text-xs font-semibold text-white hover:bg-[#d45d13]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    2. Copy Gmail &amp; Mở Test users
                  </button>
                </div>
                <p className="mt-2 text-[11px] text-amber-800">
                  Mẹo: Ở bước 2, bạn bấm <strong>Publish app (Xuất bản ứng dụng)</strong> 1 lần là từ sau mọi Gmail mới đều không cần làm bước 2 nữa!
                </p>
              </div>

              {copiedEmail && (
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                  <Check className="h-4 w-4" />
                  Đã sao chép {onboardMember.email} — chỉ cần dán (Ctrl+V).
                </div>
              )}

              {staffShareUrl && (
                <QrCodeBox
                  url={staffShareUrl}
                  label={`Mã QR đăng nhập cho ${onboardMember.name}`}
                  sublabel="Gửi ảnh QR này qua Zalo để nhân viên quét mở app trên điện thoại."
                  size={150}
                  downloadName={`qr-${onboardMember.name.toLowerCase().replace(/\s+/g, '-')}.png`}
                />
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setOnboardMember(null)}
                  className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  Xong
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
