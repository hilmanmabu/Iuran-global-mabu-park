import { useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  MessageCircle,
  Minus,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import {
  DuesProgram,
  ResidentPayment,
  STATUS_LABELS,
  buildWhatsappPaymentConfirmationMessage,
  buildWhatsappPaymentConfirmationUrl,
  formatDisplayBlok,
  formatRupiah,
  getPersenBayar,
  isPlaceholderNama,
} from '../data/wargaData';

interface ResidentDetailDrawerProps {
  program: DuesProgram;
  warga: ResidentPayment | null;
  allPayments: ResidentPayment[];
  onClose: () => void;
  onSelectWarga: (warga: ResidentPayment) => void;
  canEdit: boolean;
  canDelete: boolean;
  onEditWarga: (warga: ResidentPayment) => void;
  onDeleteWarga: (warga: ResidentPayment) => void;
}

export function ResidentDetailDrawer({
  program,
  warga,
  allPayments,
  onClose,
  onSelectWarga,
  canEdit,
  canDelete,
  onEditWarga,
  onDeleteWarga,
}: ResidentDetailDrawerProps) {
  const [copiedWa, setCopiedWa] = useState(false);

  useEffect(() => {
    setCopiedWa(false);
  }, [warga?.id, program.id]);

  useEffect(() => {
    if (!warga) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [warga, onClose]);

  if (!warga) return null;

  const currentIndex = allPayments.findIndex((item) => item.id === warga.id);
  const prevWarga = currentIndex > 0 ? allPayments[currentIndex - 1] : null;
  const nextWarga =
    currentIndex >= 0 && currentIndex < allPayments.length - 1
      ? allPayments[currentIndex + 1]
      : null;

  const persen = getPersenBayar(warga.totalIuran, program.targetPerRumah);
  const sisaIuran = Math.max(0, program.targetPerRumah - warga.totalIuran);
  const hasContribution = warga.totalIuran > 0 || Boolean(warga.sumbanganBarang?.trim());
  const waConfirmMessage = hasContribution
    ? buildWhatsappPaymentConfirmationMessage(program, warga)
    : '';
  const waConfirmUrl = hasContribution
    ? buildWhatsappPaymentConfirmationUrl(program, warga)
    : '';

  const handleCopyWa = async () => {
    if (!waConfirmMessage) return;
    try {
      await navigator.clipboard.writeText(waConfirmMessage);
      setCopiedWa(true);
      window.setTimeout(() => setCopiedWa(false), 2000);
    } catch {
      setCopiedWa(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#141C17]/35 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-warga-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white h-full border-l border-[#DCE3DD] flex flex-col justify-between overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          {/* Drawer Header */}
          <div className="p-6 border-b border-[#E6ECE7] flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-mono font-medium text-[#166534]">
                Blok {formatDisplayBlok(warga)} · {warga.rt} · {program.labelSingkat}
              </p>
              <h2
                id="drawer-warga-title"
                className="mt-1 text-xl font-semibold tracking-tight text-[#141C17]"
              >
                {isPlaceholderNama(warga.nama)
                  ? `Blok ${formatDisplayBlok(warga)}`
                  : warga.nama}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup rincian warga"
              className="p-2 -mr-2 text-[#5A6B60] hover:text-[#141C17] hover:bg-[#F3F6F4] rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Officer Actions Bar */}
          {canEdit && (
            <div className="px-6 py-3 bg-[#F6FAF7] border-b border-[#E6ECE7] flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-[#4D5E53]">Aksi Pengurus</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onEditWarga(warga)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#166534] bg-white border border-[#C6D8CB] hover:bg-[#EFF6F1] rounded-md transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Edit</span>
                </button>
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => onDeleteWarga(warga)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#B91C1C] bg-white border border-[#EBCACA] hover:bg-[#FDF2F2] rounded-md transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Hapus</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Payment Summary */}
          <div className="p-6 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#141C17]">{program.nama}</h3>
                <p className="text-xs text-[#5A6B60]">{program.periode}</p>
              </div>
              {warga.statusBayar === 'lunas' ? (
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#15803D] shrink-0">
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>{STATUS_LABELS.lunas}</span>
                </span>
              ) : warga.statusBayar === 'sebagian' ? (
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#B45309] shrink-0">
                  <Clock className="w-4 h-4" aria-hidden="true" />
                  <span>{STATUS_LABELS.sebagian}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#B91C1C] shrink-0">
                  <Minus className="w-4 h-4" aria-hidden="true" />
                  <span>{STATUS_LABELS.belum}</span>
                </span>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-semibold font-mono tabular-nums text-[#141C17]">
                  {formatRupiah(warga.totalIuran)}
                </span>
                <span className="text-sm font-mono tabular-nums font-medium text-[#166534]">
                  {persen}%
                </span>
              </div>
              <div className="h-2 w-full bg-[#E6ECE7] rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    warga.statusBayar === 'lunas'
                      ? 'bg-[#15803D]'
                      : warga.statusBayar === 'sebagian'
                        ? 'bg-[#D97706]'
                        : 'bg-[#DC2626]'
                  }`}
                  style={{ width: `${persen}%` }}
                />
              </div>
            </div>

            <dl className="divide-y divide-[#EEF2EF] text-sm">
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-[#5A6B60]">Target per Rumah</dt>
                <dd className="font-mono tabular-nums text-[#141C17]">
                  {formatRupiah(program.targetPerRumah)}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-[#5A6B60]">Sisa Iuran</dt>
                <dd
                  className={`font-mono tabular-nums font-medium ${
                    sisaIuran === 0 ? 'text-[#15803D]' : 'text-[#141C17]'
                  }`}
                >
                  {formatRupiah(sisaIuran)}
                </dd>
              </div>
              {warga.sumbanganBarang && (
                <div className="py-2.5 flex items-start justify-between gap-4">
                  <dt className="text-[#5A6B60] shrink-0">Sumbangan Barang</dt>
                  <dd className="text-right font-medium text-[#166534]">{warga.sumbanganBarang}</dd>
                </div>
              )}
              {warga.catatan && !(warga.totalIuran <= 0 && isPlaceholderNama(warga.nama)) && (
                <div className="py-2.5 flex items-start justify-between gap-4">
                  <dt className="text-[#5A6B60] shrink-0">Keterangan</dt>
                  <dd className="text-right text-[#141C17]">{warga.catatan}</dd>
                </div>
              )}
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-[#5A6B60]">Terakhir dicatat oleh</dt>
                <dd className="text-xs font-medium text-[#2A3830]">
                  {warga.updatedByName || 'Pengurus'}
                </dd>
              </div>
            </dl>

            {/* Balasan Konfirmasi WhatsApp (Khusus Pengurus untuk Warga yang Sudah Membayar / Berpartisipasi) */}
            {canEdit && hasContribution && (
              <div className="pt-4 border-t border-[#E6ECE7] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#141C17]">
                    Balasan Konfirmasi WhatsApp
                  </p>
                  <span className="text-[11px] text-[#5A6B60]">Sesuai program</span>
                </div>
                <div className="p-3 rounded-xl bg-[#F6FAF7] border border-[#D4E6D9] text-[11px] leading-relaxed text-[#24342B] whitespace-pre-line max-h-48 overflow-y-auto">
                  {waConfirmMessage}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyWa()}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                      copiedWa
                        ? 'bg-[#EEF6F0] border-[#166534] text-[#166534]'
                        : 'bg-white border-[#CED8D0] text-[#394A40] hover:bg-[#F3F6F4]'
                    }`}
                  >
                    {copiedWa ? (
                      <>
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Salin Pesan</span>
                      </>
                    )}
                  </button>
                  <a
                    href={waConfirmUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#15803D] hover:bg-[#166534] text-white transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Kirim ke WA</span>
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Drawer Footer Navigation */}
        <div className="p-4 px-6 border-t border-[#E6ECE7] bg-[#F9FBF9] flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={!prevWarga}
            onClick={() => prevWarga && onSelectWarga(prevWarga)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#2A3830] hover:bg-[#E9EFEA] disabled:opacity-40 disabled:pointer-events-none rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534]"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            <span>{prevWarga ? `Blok ${formatDisplayBlok(prevWarga)}` : 'Awal'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-[#141C17] border border-[#CFD9D1] bg-white hover:bg-[#F3F6F4] rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534]"
          >
            Tutup
          </button>

          <button
            type="button"
            disabled={!nextWarga}
            onClick={() => nextWarga && onSelectWarga(nextWarga)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#2A3830] hover:bg-[#E9EFEA] disabled:opacity-40 disabled:pointer-events-none rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534]"
          >
            <span>{nextWarga ? `Blok ${formatDisplayBlok(nextWarga)}` : 'Akhir'}</span>
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
