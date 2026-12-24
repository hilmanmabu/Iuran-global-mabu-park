import { useEffect, useState } from 'react';
import { Eye, LogIn, ShieldCheck, X } from 'lucide-react';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../firebase';

interface LoginModalProps {
  open: boolean;
  signingIn: boolean;
  authError: string | null;
  onClose: () => void;
  onSignInOfficer: () => Promise<void>;
  onSignInAdmin1: () => Promise<void>;
}

const ADMIN1_TAP_TARGET = 7;

export function LoginModal({
  open,
  signingIn,
  authError,
  onClose,
  onSignInOfficer,
  onSignInAdmin1,
}: LoginModalProps) {
  const [eyeTapCount, setEyeTapCount] = useState(0);

  useEffect(() => {
    if (!open) {
      setEyeTapCount(0);
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const isAdmin1Unlocked = eyeTapCount >= ADMIN1_TAP_TARGET;

  const handleEyeTap = () => {
    setEyeTapCount((prev) => prev + 1);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#111A15]/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-white border border-[#DFE6E1] rounded-t-2xl sm:rounded-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with tappable Eye icon (7x tap unlocks Admin 1 login) */}
        <div className="px-6 py-5 border-b border-[#E8EEEA] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleEyeTap}
              aria-label="Ikon mata"
              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 transition-colors select-none active:scale-95 ${
                isAdmin1Unlocked
                  ? 'bg-[#EEF6F0] border-[#166534] text-[#166534]'
                  : 'bg-[#F6FAF7] border-[#DCE6DF] text-[#4D5E53] hover:text-[#166534]'
              }`}
            >
              <Eye className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <h2 id="login-modal-title" className="text-base font-bold text-[#111A15]">
                Menu Login Pengurus
              </h2>
              <p className="text-xs text-[#5A6B60]">Perumahan Mabu Park RT. 09 – 10</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup menu login"
            className="p-2 -mr-2 text-[#5A6B60] hover:text-[#111A15] hover:bg-[#F3F6F4] rounded-lg shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {authError && (
            <div className="p-3.5 rounded-xl bg-[#FDF2F2] border border-[#EBCACA] text-xs font-medium text-[#B91C1C]">
              {authError}
            </div>
          )}

          {/* Notice for Citizens */}
          <div className="p-3.5 rounded-xl bg-[#F6FAF7] border border-[#E2ECE5] text-xs text-[#394A40] leading-relaxed">
            Warga umum tidak perlu login dan hanya dapat melihat data secara transparan. Menu login
            ini khusus untuk <strong>Ketua RT &amp; Bendahara</strong> yang akunnya telah ditambahkan
            oleh <strong>Ketua RT. 10</strong>. Akun Google yang tidak terdaftar akan ditolak otomatis.
          </div>

          {/* Standard Officer Login */}
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void onSignInOfficer()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 rounded-xl transition-colors"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>{signingIn ? 'Menghubungkan...' : 'Login Pengurus dengan Google'}</span>
            </button>
            <p className="text-[11px] text-center text-[#68796E]">
              Hanya email Google yang telah didaftarkan oleh Ketua RT. 10 yang dapat masuk.
            </p>
          </div>

          {/* Hidden Ketua RT Login — Unlocked only after tapping the Eye icon 7x */}
          {isAdmin1Unlocked && (
            <div className="pt-4 border-t border-[#E8EEEA] space-y-3">
              <div className="p-3.5 rounded-xl bg-[#EEF6F0] border border-[#BBD9C4] space-y-2.5">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
                  <span className="text-xs font-bold text-[#14532D]">Login Ketua RT</span>
                </div>
                <p className="text-xs font-mono text-[#2A3830] bg-white/80 border border-[#D4E4D8] rounded-lg px-3 py-2 break-all">
                  {BOOTSTRAPPED_ADMIN_EMAIL}
                </p>
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => void onSignInAdmin1()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-60 rounded-lg transition-colors"
                >
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {signingIn ? 'Memverifikasi Ketua RT...' : 'Masuk sebagai Ketua RT'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
