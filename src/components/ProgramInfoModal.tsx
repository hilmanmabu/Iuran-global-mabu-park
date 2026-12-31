import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  FolderKanban,
  Lock,
  Package,
  Pencil,
  Plus,
  Receipt,
  Settings2,
  X,
} from 'lucide-react';
import {
  DuesProgram,
  MABU_PARK_LOGO,
  ProgramExpense,
  ResidentPayment,
  formatDisplayBlok,
  formatRupiah,
} from '../data/wargaData';
import { renderUnbrokenText } from '../utils/formatText';

interface ProgramInfoModalProps {
  open: boolean;
  program: DuesProgram;
  allPrograms: DuesProgram[];
  draftPrograms?: DuesProgram[];
  officialActiveProgramId: string;
  isViewingOfficialActive: boolean;
  isViewingDraft?: boolean;
  payments: ResidentPayment[];
  expenses: ProgramExpense[];
  canEdit?: boolean;
  onSelectProgram: (programId: string | null, isDraft?: boolean) => void;
  onActivateProgram?: (programId: string) => Promise<void>;
  onApproveDraft?: (draft: DuesProgram) => void;
  onCreateNewProgram?: () => void;
  onManagePrograms?: () => void;
  onManageExpenses?: () => void;
  onClose: () => void;
}

export function ProgramInfoModal({
  open,
  program,
  allPrograms,
  draftPrograms = [],
  officialActiveProgramId,
  isViewingOfficialActive,
  isViewingDraft = false,
  payments,
  expenses,
  canEdit = false,
  onSelectProgram,
  onActivateProgram,
  onApproveDraft,
  onCreateNewProgram,
  onManagePrograms,
  onManageExpenses,
  onClose,
}: ProgramInfoModalProps) {
  const [isOngoingMinimized, setIsOngoingMinimized] = useState(false);
  const [activatingId, setActivatingId] = useState<string | null>(null);
  const [pendingActivateProgram, setPendingActivateProgram] = useState<DuesProgram | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const totalTerkumpul = payments.reduce((sum, p) => sum + p.totalIuran, 0);
  const totalTarget = payments.length * program.targetPerRumah;
  const persen =
    totalTarget > 0 ? Math.min(100, Math.round((totalTerkumpul / totalTarget) * 100)) : 0;
  const totalBelanja = expenses.reduce((sum, item) => sum + item.nominal, 0);
  const sisaSaldo = totalTerkumpul - totalBelanja;

  const barangPayments = payments.filter(
    (p) => Boolean(p.sumbanganBarang && p.sumbanganBarang.trim().length > 0),
  );

  // Order programs with the official active program first
  const orderedPrograms = [...allPrograms].sort((a, b) => {
    if (a.id === officialActiveProgramId) return -1;
    if (b.id === officialActiveProgramId) return 1;
    return 0;
  });

  const handleConfirmActivate = async () => {
    if (!onActivateProgram || !pendingActivateProgram) return;
    const progId = pendingActivateProgram.id;
    setActivatingId(progId);
    try {
      await onActivateProgram(progId);
      setPendingActivateProgram(null);
    } finally {
      setActivatingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#111A15]/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="program-info-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-white border border-[#DFE6E1] rounded-t-2xl sm:rounded-2xl overflow-hidden max-h-[88vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#E8EEEA] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={MABU_PARK_LOGO}
              alt="Logo Mabu Park"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-contain shrink-0"
            />
            <div className="min-w-0">
              <h2 id="program-info-title" className="text-base font-bold text-[#111A15] truncate">
                Program Iuran Mabu Park
              </h2>
              <p className="text-xs text-[#5A6B60] truncate">
                Warga Perumahan Mabu Park RT. 09 – 10
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup menu program"
            className="p-2 -mr-2 text-[#5A6B60] hover:text-[#111A15] hover:bg-[#F3F6F4] rounded-lg shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* 1. Collapsible Ongoing Program Card (Dapat di-Minimize) */}
          <section
            aria-label="Program Sedang Berjalan"
            className={`rounded-xl border overflow-hidden bg-white ${
              isViewingDraft ? 'border-[#E6CA8C]' : 'border-[#CBE0D2]'
            }`}
          >
            <div
              className={`px-4 py-3.5 flex items-start justify-between gap-3 ${
                isViewingDraft ? 'bg-[#FFFDF7]' : 'bg-[#F4FAF6]'
              }`}
            >
              <button
                type="button"
                onClick={() => setIsOngoingMinimized((prev) => !prev)}
                aria-expanded={!isOngoingMinimized}
                className="flex-1 min-w-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534] rounded-lg"
              >
                <div
                  className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold ${
                    isViewingDraft ? 'text-[#92400E]' : 'text-[#15803D]'
                  }`}
                >
                  {isViewingDraft ? (
                    <FlaskConical className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#15803D]" aria-hidden="true" />
                  )}
                  <span>
                    {isViewingDraft
                      ? 'Uji Coba Ketua RT (Belum ACC · Privat)'
                      : isViewingOfficialActive
                        ? 'Program Sedang Berjalan'
                        : 'Program Sedang Dibuka'}
                  </span>
                  {program.periode && (
                    <span className="font-normal text-[#4D5E53]">· {program.periode}</span>
                  )}
                </div>
                <h3 className="mt-1 text-base font-bold text-[#111A15] leading-snug">
                  {renderUnbrokenText(program.nama)}
                </h3>

                {/* Compact 1-row summary when minimized */}
                {isOngoingMinimized && (
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-[#394A40]">
                    <span>
                      Terkumpul:{' '}
                      <strong className="text-[#15803D]">{formatRupiah(totalTerkumpul)}</strong>{' '}
                      ({persen}%)
                    </span>
                    <span className="text-[#9AB0A2]">|</span>
                    <span>
                      Saldo:{' '}
                      <strong className={sisaSaldo < 0 ? 'text-[#B91C1C]' : 'text-[#111A15]'}>
                        {formatRupiah(sisaSaldo)}
                      </strong>
                    </span>
                  </div>
                )}
              </button>

              <button
                type="button"
                onClick={() => setIsOngoingMinimized((prev) => !prev)}
                aria-expanded={!isOngoingMinimized}
                aria-label={isOngoingMinimized ? 'Tampilkan detail program berjalan' : 'Minimize program berjalan'}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#166534] bg-white border border-[#C6DACA] hover:bg-[#EAF5EE] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {isOngoingMinimized ? (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Tampilkan</span>
                  </>
                ) : (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Minimize</span>
                  </>
                )}
              </button>
            </div>

            {!isOngoingMinimized && (
              <div className="p-4 space-y-5 border-t border-[#E2ECE5]">
                {program.deskripsi.trim() && (
                  <p className="text-sm text-[#394A40] leading-relaxed">{program.deskripsi}</p>
                )}

                {/* Ringkasan Dana & Belanja */}
                <dl className="grid grid-cols-2 gap-4 p-3.5 rounded-xl bg-[#F6FAF7] border border-[#E2ECE5]">
                  <div>
                    <dt className="text-xs text-[#5A6B60]">Target per Rumah</dt>
                    <dd className="mt-1 text-sm sm:text-base font-bold font-mono tabular-nums text-[#111A15]">
                      {formatRupiah(program.targetPerRumah)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#5A6B60]">Dana Terkumpul ({persen}%)</dt>
                    <dd className="mt-1 text-sm sm:text-base font-bold font-mono tabular-nums text-[#15803D]">
                      {formatRupiah(totalTerkumpul)}
                    </dd>
                  </div>
                  <div className="pt-3 border-t border-[#E2ECE5]">
                    <dt className="text-xs text-[#5A6B60]">Total Belanja</dt>
                    <dd className="mt-1 text-sm sm:text-base font-bold font-mono tabular-nums text-[#111A15]">
                      {formatRupiah(totalBelanja)}
                    </dd>
                  </div>
                  <div className="pt-3 border-t border-[#E2ECE5]">
                    <dt className="text-xs text-[#5A6B60]">Sisa Saldo</dt>
                    <dd
                      className={`mt-1 text-sm sm:text-base font-bold font-mono tabular-nums ${
                        sisaSaldo < 0 ? 'text-[#B91C1C]' : 'text-[#15803D]'
                      }`}
                    >
                      {formatRupiah(sisaSaldo)}
                    </dd>
                  </div>
                </dl>

                {/* Keterangan Belanja Barang & Pengeluaran Program */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Receipt className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
                      <h4 className="text-xs sm:text-sm font-bold text-[#111A15] truncate">
                        Keterangan Belanja &amp; Pengeluaran
                      </h4>
                    </div>
                    {canEdit && onManageExpenses ? (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onManageExpenses();
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#166534] bg-[#EFF6F1] hover:bg-[#E1EFE5] rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        <Pencil className="w-3 h-3" aria-hidden="true" />
                        <span>Kelola Belanja</span>
                      </button>
                    ) : (
                      <span className="text-xs text-[#5A6B60] whitespace-nowrap shrink-0">
                        {expenses.length} item
                      </span>
                    )}
                  </div>

                  {expenses.length === 0 ? (
                    <div className="p-4 rounded-xl border border-dashed border-[#D3DDD6] bg-[#FAFBF9] text-center space-y-1">
                      <p className="text-xs font-medium text-[#394A40]">
                        Belum ada catatan belanja untuk {program.labelSingkat}.
                      </p>
                      <p className="text-[11px] text-[#68796E]">
                        Rincian pembelian barang dan pengeluaran program akan tampil di sini secara transparan.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#EEF2EF] border border-[#E6ECE7] rounded-xl overflow-hidden">
                      {expenses.map((item) => (
                        <div
                          key={item.id}
                          className="px-3.5 py-2.5 bg-white flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-xs sm:text-sm font-semibold text-[#111A15] break-words">
                              {item.namaItem}
                            </p>
                            {item.keterangan && (
                              <p className="text-xs text-[#4D5E53] leading-snug break-words">
                                {item.keterangan}
                              </p>
                            )}
                            {item.tanggal && (
                              <p className="text-[11px] text-[#68796E]">{item.tanggal}</p>
                            )}
                          </div>
                          <span className="text-xs sm:text-sm font-semibold font-mono tabular-nums text-[#111A15] whitespace-nowrap shrink-0">
                            {formatRupiah(item.nominal)}
                          </span>
                        </div>
                      ))}
                      <div className="px-3.5 py-2.5 bg-[#F6FAF7] flex items-center justify-between gap-3">
                        <span className="text-xs font-semibold text-[#394A40]">
                          Total Pengeluaran ({expenses.length} item)
                        </span>
                        <span className="text-xs sm:text-sm font-bold font-mono tabular-nums text-[#111A15] whitespace-nowrap">
                          {formatRupiah(totalBelanja)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Sumbangan Barang dari Warga */}
                {barangPayments.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Package className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
                        <h4 className="text-xs sm:text-sm font-bold text-[#111A15] truncate">
                          Sumbangan Barang Warga
                        </h4>
                      </div>
                      <span className="text-xs text-[#5A6B60] whitespace-nowrap shrink-0">
                        {barangPayments.length} rumah
                      </span>
                    </div>
                    <div className="divide-y divide-[#EEF2EF] border border-[#E6ECE7] rounded-xl overflow-hidden">
                      {barangPayments.map((warga) => (
                        <div
                          key={warga.id}
                          className="px-3.5 py-2.5 bg-white flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#111A15] break-words">
                              {warga.sumbanganBarang}
                            </p>
                            <p className="text-[11px] text-[#5A6B60] truncate">
                              Blok {formatDisplayBlok(warga)}
                              {warga.nama && warga.nama !== '-' ? ` · ${warga.nama}` : ''}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 1b. Program Uji Coba — Belum ACC (Privat, Hanya Ketua RT) */}
          {canEdit && draftPrograms.length > 0 && (
            <section aria-label="Program Uji Coba Ketua RT" className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Lock className="w-4 h-4 text-[#92400E] shrink-0" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-[#92400E] truncate">
                    Uji Coba Belum ACC ({draftPrograms.length})
                  </h3>
                </div>
                <span className="text-[11px] text-[#785118]">Hanya Ketua RT</span>
              </div>
              <div className="divide-y divide-[#F0DFB8] border border-[#E6CA8C] rounded-xl overflow-hidden bg-[#FFFDF7]">
                {draftPrograms.map((draft) => {
                  const isCurrentDraft = isViewingDraft && draft.id === program.id;
                  return (
                    <div
                      key={draft.id}
                      className={`px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                        isCurrentDraft ? 'bg-[#FEF3C7]/60' : ''
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs sm:text-sm font-semibold text-[#111A15] break-words">
                          {draft.nama}
                        </p>
                        <p className="text-[11px] text-[#6B5A3A] tabular-nums">
                          {draft.periode} · Target {formatRupiah(draft.targetPerRumah)} / rumah
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {!isCurrentDraft && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectProgram(draft.id, true);
                              onClose();
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#92400E] bg-[#FEF3C7] border border-[#E5C170] hover:bg-[#FDE68A] rounded-lg transition-colors whitespace-nowrap"
                          >
                            <FlaskConical className="w-3 h-3" aria-hidden="true" />
                            <span>Uji Coba</span>
                          </button>
                        )}
                        {onApproveDraft && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onApproveDraft(draft);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg transition-colors whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                            <span>ACC</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 2. Daftar Semua Program Iuran Mabu Park (Saat ini & Kedepannya) */}
          <section aria-label="Daftar Program Iuran Mabu Park" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FolderKanban className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-bold text-[#111A15]">
                  Daftar Program Iuran ({orderedPrograms.length})
                </h3>
              </div>

              {canEdit && (
                <div className="flex items-center gap-1.5">
                  {onCreateNewProgram && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onCreateNewProgram();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Program Baru</span>
                    </button>
                  )}
                  {onManagePrograms && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onManagePrograms();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#394A40] bg-[#F3F6F4] hover:bg-[#E7EEE9] rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Kelola</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="divide-y divide-[#EAEFEA] border border-[#DFE6E1] rounded-xl overflow-hidden">
              {orderedPrograms.map((prog) => {
                const isOfficialActive = prog.id === officialActiveProgramId;
                const isCurrentlyViewed = prog.id === program.id;
                const isActivating = activatingId === prog.id;

                return (
                  <div
                    key={prog.id}
                    className={`px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                      isCurrentlyViewed ? 'bg-[#F6FAF7]' : 'bg-white'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <p className="text-xs sm:text-sm font-semibold text-[#111A15] break-words">
                          {prog.nama}
                        </p>
                        {isOfficialActive && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#15803D]">
                            <Check className="w-3 h-3" aria-hidden="true" />
                            Aktif
                          </span>
                        )}
                        {isCurrentlyViewed && !isOfficialActive && (
                          <span className="text-[11px] font-semibold text-[#4D5E53]">
                            · Sedang Dibuka
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#5A6B60] tabular-nums">
                        {prog.periode} · Target {formatRupiah(prog.targetPerRumah)} / rumah
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {!isCurrentlyViewed && (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectProgram(isOfficialActive ? null : prog.id, false);
                            onClose();
                          }}
                          className="px-2.5 py-1.5 text-xs font-semibold text-[#166534] bg-[#EFF6F1] hover:bg-[#E1EFE5] rounded-lg transition-colors whitespace-nowrap"
                        >
                          Buka
                        </button>
                      )}
                      {canEdit && !isOfficialActive && onActivateProgram && (
                        <button
                          type="button"
                          disabled={Boolean(activatingId)}
                          onClick={() => setPendingActivateProgram(prog)}
                          className="px-2.5 py-1.5 text-xs font-medium text-[#394A40] border border-[#CED8D0] bg-white hover:bg-[#F3F6F4] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                        >
                          {isActivating ? 'Mengaktifkan...' : 'Jadikan Aktif'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {orderedPrograms.length <= 1 && (
              <p className="text-[11px] text-[#5A6B60] leading-relaxed">
                Program iuran warga Mabu Park lainnya di masa mendatang (seperti Iuran 17-an, Maulidan, Bukber, atau Kas RT) akan tampil di daftar ini setelah disetujui Ketua RT.
              </p>
            )}
          </section>
        </div>
      </div>

      {/* Confirmation Dialog before switching the running program */}
      {pendingActivateProgram && (
        <div
          className="fixed inset-0 z-[60] bg-[#111A15]/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-switch-prog-title"
          onClick={() => !activatingId && setPendingActivateProgram(null)}
        >
          <div
            className="w-full max-w-sm bg-white border border-[#DFE6E1] rounded-2xl p-5 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <h3 id="confirm-switch-prog-title" className="text-base font-bold text-[#111A15]">
                Ganti Program Sedang Berjalan?
              </h3>
              <p className="text-xs text-[#5A6B60] leading-relaxed">
                Papan publik warga akan berpindah ke{' '}
                <strong className="text-[#111A15]">{pendingActivateProgram.nama}</strong> ({pendingActivateProgram.periode}). Program sebelumnya tetap tersimpan aman.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={Boolean(activatingId)}
                onClick={() => setPendingActivateProgram(null)}
                className="px-3.5 py-2 text-xs font-medium text-[#394A40] bg-white border border-[#CED8D0] hover:bg-[#F3F6F4] rounded-lg"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={Boolean(activatingId)}
                onClick={() => void handleConfirmActivate()}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 rounded-lg"
              >
                {activatingId ? 'Mengaktifkan...' : 'Ya, Jadikan Aktif'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
