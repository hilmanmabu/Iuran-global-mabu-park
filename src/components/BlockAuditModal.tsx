import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import {
  BlockUnitSlot,
  ResidentPayment,
  formatBlokCode,
  formatDisplayBlok,
  formatRupiah,
  getDuplicateBlokKeys,
  getNormalizedBlokKey,
  isPlaceholderNama,
} from '../data/wargaData';

interface BlockAuditModalProps {
  open: boolean;
  payments: ResidentPayment[];
  deletedSlots: BlockUnitSlot[];
  onClose: () => void;
  onDeletePayment: (payment: ResidentPayment) => void;
  onRestoreSlot: (slot: BlockUnitSlot) => Promise<void>;
  onRestoreAllSlots: (slots: BlockUnitSlot[]) => Promise<void>;
  onAddNewBlock: () => void;
}

export function BlockAuditModal({
  open,
  payments,
  deletedSlots,
  onClose,
  onDeletePayment,
  onRestoreSlot,
  onRestoreAllSlots,
  onAddNewBlock,
}: BlockAuditModalProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setError(null);
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const duplicateGroups = useMemo(() => {
    const dupKeys = getDuplicateBlokKeys(payments);
    const map = new Map<string, ResidentPayment[]>();
    for (const p of payments) {
      const k = getNormalizedBlokKey(p);
      if (!dupKeys.has(k)) continue;
      const list = map.get(k);
      if (list) list.push(p);
      else map.set(k, [p]);
    }
    return Array.from(map.entries()).map(([key, items]) => ({
      key,
      label: formatDisplayBlok(items[0]),
      items,
    }));
  }, [payments]);

  if (!open) return null;

  const totalDuplicateRows = duplicateGroups.reduce((sum, g) => sum + g.items.length, 0);

  const handleRestoreOne = async (slot: BlockUnitSlot) => {
    setBusyKey(slot.key);
    setError(null);
    try {
      await onRestoreSlot(slot);
    } catch {
      setError('Gagal menambahkan kembali blok. Coba lagi.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRestoreAll = async () => {
    setBusyKey('__all__');
    setError(null);
    try {
      await onRestoreAllSlots(deletedSlots);
    } catch {
      setError('Gagal memulihkan semua blok. Coba lagi.');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#111A15]/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="block-audit-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl bg-white border border-[#DFE6E1] rounded-t-2xl sm:rounded-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E8EEEA] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 id="block-audit-title" className="text-base font-bold text-[#111A15]">
              Kelola Blok Ganda &amp; Blok Belum Ada
            </h2>
            <p className="text-xs text-[#5A6B60] mt-0.5">
              Khusus Ketua RT — hapus permanen blok ganda atau tambahkan kembali blok yang terhapus.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup kelola blok"
            className="p-2 -mr-2 text-[#5A6B60] hover:text-[#111A15] hover:bg-[#F3F6F4] rounded-lg shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5 space-y-6">
          {error && (
            <div className="p-3 rounded-xl bg-[#FDF2F2] border border-[#EBCACA] text-xs font-medium text-[#B91C1C]">
              {error}
            </div>
          )}

          {/* 1. Blok Ganda */}
          <section aria-label="Daftar blok ganda" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle
                  className={`w-4 h-4 shrink-0 ${
                    duplicateGroups.length > 0 ? 'text-[#B45309]' : 'text-[#15803D]'
                  }`}
                  aria-hidden="true"
                />
                <h3 className="text-sm font-bold text-[#111A15]">
                  Blok Ganda ({duplicateGroups.length} blok · {totalDuplicateRows} data)
                </h3>
              </div>
            </div>

            {duplicateGroups.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#F6FAF7] border border-[#DCE8DF] text-xs text-[#394A40]">
                Tidak ada blok ganda saat ini. Setiap nomor blok pada daftar sudah unik.
              </div>
            ) : (
              <div className="space-y-3">
                {duplicateGroups.map((group) => (
                  <div
                    key={group.key}
                    className="rounded-xl border border-[#E8D7B4] bg-[#FFFBF2] overflow-hidden"
                  >
                    <div className="px-3.5 py-2 border-b border-[#EEDFB9] flex items-center justify-between gap-2">
                      <span className="text-xs font-bold font-mono text-[#7C5313]">
                        Blok {group.label} ({group.items.length} salinan)
                      </span>
                      <span className="text-[11px] text-[#8C6422]">
                        Pilih salinan yang ingin dihapus permanen
                      </span>
                    </div>
                    <div className="divide-y divide-[#EFE3C8]">
                      {group.items.map((item) => {
                        const namaLabel = isPlaceholderNama(item.nama) ? '(Tanpa nama)' : item.nama;
                        return (
                          <div
                            key={item.id}
                            className="px-3.5 py-3 bg-white flex flex-wrap items-center justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span className="text-xs font-bold font-mono text-[#111A15]">
                                  {formatDisplayBlok(item)}
                                </span>
                                <span className="text-[11px] font-medium text-[#5A6B60]">
                                  {item.rt}
                                </span>
                                <span className="text-xs font-semibold text-[#111A15]">
                                  {namaLabel}
                                </span>
                              </div>
                              <p className="text-xs text-[#4D5E53] font-mono tabular-nums">
                                {formatRupiah(item.totalIuran)}
                                {item.sumbanganBarang?.trim()
                                  ? ` · ${item.sumbanganBarang.trim()}`
                                  : ''}
                                {item.catatan?.trim() ? ` · ${item.catatan.trim()}` : ''}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onDeletePayment(item)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#B91C1C] bg-[#FDF2F2] border border-[#EBCACA] hover:bg-[#FAE2E2] rounded-lg transition-colors whitespace-nowrap shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Hapus Permanen</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 2. Blok Terhapus / Belum Ada dari Denah */}
          <section aria-label="Daftar blok terhapus atau belum ada" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-bold text-[#111A15]">
                  Blok Terhapus / Belum Ada ({deletedSlots.length})
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {deletedSlots.length > 1 && (
                  <button
                    type="button"
                    disabled={Boolean(busyKey)}
                    onClick={() => void handleRestoreAll()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#166534] bg-[#EFF6F1] border border-[#C6DACA] hover:bg-[#E1EFE5] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{busyKey === '__all__' ? 'Memulihkan...' : 'Pulihkan Semua'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onAddNewBlock();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Tambah Blok Baru</span>
                </button>
              </div>
            </div>

            {deletedSlots.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#F6FAF7] border border-[#DCE8DF] text-xs text-[#394A40]">
                Semua blok sesuai denah resmi Mabu Park sudah tersedia. Gunakan tombol{' '}
                <strong>Tambah Blok Baru</strong> jika ada blok tambahan di luar denah.
              </div>
            ) : (
              <div className="divide-y divide-[#EAEFEA] border border-[#DFE6E1] rounded-xl overflow-hidden">
                {deletedSlots.map((slot) => (
                  <div
                    key={slot.key}
                    className="px-3.5 py-2.5 bg-white flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold font-mono text-[#111A15]">
                        Blok {formatBlokCode(slot.blokGroup, slot.nomorRumah)}
                      </p>
                      <p className="text-[11px] text-[#5A6B60]">{slot.rt}</p>
                    </div>
                    <button
                      type="button"
                      disabled={Boolean(busyKey)}
                      onClick={() => void handleRestoreOne(slot)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#166534] bg-[#EFF6F1] hover:bg-[#E1EFE5] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{busyKey === slot.key ? 'Menambahkan...' : 'Tambahkan'}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
