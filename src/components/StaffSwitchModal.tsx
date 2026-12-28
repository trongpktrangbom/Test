import React, { useState } from 'react';
import { Shield, Crown, UserCheck, KeyRound, X, AlertCircle } from 'lucide-react';
import { ROLE_LABELS, StaffMember } from '../types';

interface StaffSwitchModalProps {
  open: boolean;
  staff: StaffMember[];
  activeStaff: StaffMember | null;
  ownerName: string;
  onSelect: (member: StaffMember | null) => void;
  onClose: () => void;
}

export const StaffSwitchModal: React.FC<StaffSwitchModalProps> = ({
  open,
  staff,
  activeStaff,
  ownerName,
  onSelect,
  onClose,
}) => {
  const [pendingMember, setPendingMember] = useState<StaffMember | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const activeList = staff.filter((s) => s.active);

  const handleChooseMember = (member: StaffMember) => {
    setError(null);
    if (member.pin && member.pin.trim().length > 0) {
      setPendingMember(member);
      setPinInput('');
    } else {
      onSelect(member);
      onClose();
    }
  };

  const handleVerifyPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingMember) return;
    if (pinInput.trim() === pendingMember.pin.trim()) {
      onSelect(pendingMember);
      setPendingMember(null);
      setPinInput('');
      setError(null);
      onClose();
    } else {
      setError('Mã PIN chưa đúng. Vui lòng thử lại.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#168bc7]/10 text-[#168bc7]">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Đổi ca / Chọn nhân viên</h3>
              <p className="text-xs text-slate-500">Áp dụng đúng quyền hạn trên máy tính quầy</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setPendingMember(null);
              setPinInput('');
              setError(null);
              onClose();
            }}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          {pendingMember ? (
            <form onSubmit={handleVerifyPin} className="space-y-4">
              <div className="rounded-xl bg-slate-50 p-3.5 text-sm">
                <div className="font-semibold text-slate-900">{pendingMember.name}</div>
                <div className="text-xs text-slate-500">{ROLE_LABELS[pendingMember.role]}</div>
              </div>
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-slate-700">
                  <KeyRound className="h-4 w-4 text-[#ea6a1a]" />
                  Nhập mã PIN của nhân viên
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  autoFocus
                  maxLength={6}
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value.replace(/\D/g, ''));
                    setError(null);
                  }}
                  placeholder="••••"
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 text-center font-mono-num text-xl font-bold tracking-[0.4em] focus:border-[#168bc7] focus:outline-none"
                />
                {error && (
                  <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-red-600">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {error}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPendingMember(null);
                    setError(null);
                  }}
                  className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Quay lại
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-[#168bc7] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1279b0]"
                >
                  Vào ca
                </button>
              </div>
            </form>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  onSelect(null);
                  onClose();
                }}
                className={`flex w-full items-center justify-between rounded-xl border p-3.5 text-left transition-colors ${
                  activeStaff === null
                    ? 'border-[#168bc7] bg-[#168bc7]/5'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ea6a1a]/15 text-[#ea6a1a]">
                    <Crown className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-900">{ownerName}</div>
                    <div className="text-xs text-slate-500">Chủ cửa hàng · Toàn quyền</div>
                  </div>
                </div>
                {activeStaff === null && (
                  <span className="text-xs font-semibold text-[#168bc7]">Đang dùng</span>
                )}
              </button>

              {activeList.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                  Chưa có nhân viên đang hoạt động. Thêm nhân viên trong mục <strong>Nhân viên</strong>.
                </div>
              ) : (
                <div className="max-h-64 space-y-2 overflow-y-auto pr-0.5">
                  {activeList.map((m) => {
                    const selected = activeStaff?.id === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleChooseMember(m)}
                        className={`flex w-full items-center justify-between rounded-xl border p-3.5 text-left transition-colors ${
                          selected
                            ? 'border-[#168bc7] bg-[#168bc7]/5'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                            <UserCheck className="h-5 w-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-slate-900">
                              {m.name}
                            </div>
                            <div className="truncate text-xs text-slate-500">
                              {ROLE_LABELS[m.role]}
                              {m.pin ? ' · Có mã PIN' : ''}
                            </div>
                          </div>
                        </div>
                        {selected ? (
                          <span className="shrink-0 text-xs font-semibold text-[#168bc7]">
                            Đang dùng
                          </span>
                        ) : m.pin ? (
                          <KeyRound className="h-4 w-4 shrink-0 text-slate-400" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
