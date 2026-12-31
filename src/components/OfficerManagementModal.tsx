import { FormEvent, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  Lock,
  Pencil,
  Plus,
  Receipt,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../firebase';
import {
  DuesProgram,
  OfficerRecord,
  OfficerRole,
  ProgramExpense,
  PublicSettings,
  ResidentPayment,
  formatRupiah,
} from '../data/wargaData';
import { ExpenseInput, ProgramInput } from '../hooks/useMabuParkData';

export type OfficerModalTab = 'belanja' | 'program' | 'pengurus';

interface OfficerManagementModalProps {
  open: boolean;
  initialTab?: OfficerModalTab;
  initialOpenNewProgram?: boolean;
  isAdmin: boolean;
  isAdmin1: boolean;
  settings: PublicSettings | null;
  activeProgram: DuesProgram;
  payments: ResidentPayment[];
  expenses: ProgramExpense[];
  allPrograms: DuesProgram[];
  draftPrograms: DuesProgram[];
  officers: OfficerRecord[];
  activeResidentCount: number;
  onClose: () => void;
  onSaveExpense: (
    programId: string,
    existingId: string | null,
    input: ExpenseInput,
  ) => Promise<void>;
  onDeleteExpense: (programId: string, expenseId: string) => Promise<void>;
  onCreateProgram: (
    input: ProgramInput,
    setAsActive: boolean,
    copyResidents: boolean,
    asDraft?: boolean,
  ) => Promise<string | undefined | void>;
  onUpdateProgram: (programId: string, input: ProgramInput) => Promise<void>;
  onSetActiveProgram: (programId: string) => Promise<void>;
  onSelectTrialProgram: (draftId: string) => void;
  onApproveDraftProgram: (
    draftId: string,
    options: { setAsActive: boolean; keepTestPayments: boolean; keepTestExpenses: boolean },
  ) => Promise<void>;
  onMoveProgramToDraft: (programId: string) => Promise<void>;
  onDeleteProgram: (programId: string) => Promise<void>;
  onUpdatePublicNames: (adminName: string, bendaharaName: string) => Promise<void>;
  onAddOfficer: (
    email: string,
    nama: string,
    role: OfficerRole,
    jabatan: string,
  ) => Promise<void>;
  onUpdateOfficer: (
    officerId: string,
    nama: string,
    role: OfficerRole,
    jabatan: string,
  ) => Promise<void>;
  onDeleteOfficer: (officerId: string) => Promise<void>;
}

const PROGRAM_PRESETS: Array<{ label: string; data: ProgramInput }> = [
  {
    label: '17-an',
    data: {
      nama: 'Iuran 17-an (HUT RI)',
      labelSingkat: 'Iuran 17-an',
      periode: 'Agustus 2026',
      deskripsi: '',
      targetPerRumah: 150000,
      daftarPeran: ['Panitia Lomba', 'Dekorasi', 'Konsumsi', 'Dokumentasi', 'Kebersihan'],
    },
  },
  {
    label: 'Maulidan',
    data: {
      nama: 'Iuran Maulidan (Maulid Nabi)',
      labelSingkat: 'Iuran Maulidan',
      periode: 'September 2026',
      deskripsi:
        'Iuran peringatan Maulid Nabi Muhammad SAW di Masjid Mabu Park untuk pengajian, konsumsi, dan santunan.',
      targetPerRumah: 100000,
      daftarPeran: ['Pengajian & Acara', 'Konsumsi', 'Perlengkapan', 'Santunan', 'Kebersihan'],
    },
  },
  {
    label: 'Rajaban',
    data: {
      nama: 'Iuran Rajaban (Isra Mi’raj)',
      labelSingkat: 'Iuran Rajaban',
      periode: 'Januari 2027',
      deskripsi:
        'Iuran peringatan Isra Mi’raj warga Mabu Park untuk penceramah, konsumsi, dan perlengkapan acara.',
      targetPerRumah: 100000,
      daftarPeran: ['Acara & Penceramah', 'Tenda & Sound', 'Konsumsi', 'Kebersihan'],
    },
  },
  {
    label: 'Bukber',
    data: {
      nama: 'Iuran Bukber Warga (Ramadan)',
      labelSingkat: 'Iuran Bukber',
      periode: 'Maret 2027',
      deskripsi:
        'Iuran buka puasa bersama seluruh warga RT. 09 & RT. 10 untuk takjil, makanan utama, dan perlengkapan.',
      targetPerRumah: 120000,
      daftarPeran: ['Takjil', 'Makanan Utama', 'Perlengkapan', 'Kebersihan'],
    },
  },
];

export function OfficerManagementModal({
  open,
  initialTab = 'program',
  initialOpenNewProgram = false,
  isAdmin,
  isAdmin1,
  settings,
  activeProgram,
  payments,
  expenses,
  allPrograms,
  draftPrograms,
  officers,
  activeResidentCount,
  onClose,
  onSaveExpense,
  onDeleteExpense,
  onCreateProgram,
  onUpdateProgram,
  onSetActiveProgram,
  onSelectTrialProgram,
  onApproveDraftProgram,
  onMoveProgramToDraft,
  onDeleteProgram,
  onUpdatePublicNames,
  onAddOfficer,
  onUpdateOfficer,
  onDeleteOfficer,
}: OfficerManagementModalProps) {
  const [tab, setTab] = useState<OfficerModalTab>(initialTab);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Expense form state
  const [editingExpense, setEditingExpense] = useState<ProgramExpense | null>(null);
  const [expNama, setExpNama] = useState('');
  const [expNominal, setExpNominal] = useState(0);
  const [expTanggal, setExpTanggal] = useState('');
  const [expKeterangan, setExpKeterangan] = useState('');
  const [confirmDeleteExpId, setConfirmDeleteExpId] = useState<string | null>(null);

  // Program form state
  const [showProgramForm, setShowProgramForm] = useState(false);
  const [isActiveProgMinimized, setIsActiveProgMinimized] = useState(false);
  const [editingProgram, setEditingProgram] = useState<DuesProgram | null>(null);
  const [progNama, setProgNama] = useState('');
  const [progLabel, setProgLabel] = useState('');
  const [progPeriode, setProgPeriode] = useState('');
  const [progTarget, setProgTarget] = useState(100000);
  const [progDeskripsi, setProgDeskripsi] = useState('');
  const [progPeranText, setProgPeranText] = useState('');
  const [asDraft, setAsDraft] = useState(true);
  const [setAsActive, setSetAsActive] = useState(false);
  const [copyResidents, setCopyResidents] = useState(true);
  const [confirmDeleteProgId, setConfirmDeleteProgId] = useState<string | null>(null);
  const [pendingApproveDraft, setPendingApproveDraft] = useState<DuesProgram | null>(null);
  const [accKeepPayments, setAccKeepPayments] = useState(false);
  const [accKeepExpenses, setAccKeepExpenses] = useState(false);
  const [accSetAsActive, setAccSetAsActive] = useState(false);
  const [pendingSwitchActive, setPendingSwitchActive] = useState<DuesProgram | null>(null);

  // Public names state
  const [pubAdminName, setPubAdminName] = useState('');
  const [pubBendaharaName, setPubBendaharaName] = useState('');

  // Officer form state (Admin only)
  const [editingOfficer, setEditingOfficer] = useState<OfficerRecord | null>(null);
  const [offEmail, setOffEmail] = useState('');
  const [offNama, setOffNama] = useState('');
  const [offRole, setOffRole] = useState<OfficerRole>('bendahara');
  const [offJabatan, setOffJabatan] = useState('Bendahara');
  const [confirmDeleteOffId, setConfirmDeleteOffId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setFeedback(null);
    setErrorMsg(null);
    setEditingExpense(null);
    setExpNama('');
    setExpNominal(0);
    setExpTanggal('');
    setExpKeterangan('');
    setConfirmDeleteExpId(null);
    if (initialTab === 'program' && initialOpenNewProgram) {
      setEditingProgram(null);
      setProgNama('');
      setProgLabel('');
      setProgPeriode('');
      setProgTarget(100000);
      setProgDeskripsi('');
      setProgPeranText('Konsumsi, Perlengkapan, Kebersihan');
      setAsDraft(true);
      setSetAsActive(false);
      setCopyResidents(activeResidentCount > 0);
      setShowProgramForm(true);
    } else {
      setShowProgramForm(false);
      setEditingProgram(null);
    }
    setConfirmDeleteProgId(null);
    setPendingApproveDraft(null);
    setPendingSwitchActive(null);
    setConfirmDeleteOffId(null);
    setPubAdminName(settings?.adminName || 'Ketua RT');
    setPubBendaharaName(settings?.bendaharaName || 'Bendahara Mabu Park');
  }, [open, initialTab, initialOpenNewProgram, activeResidentCount, settings]);

  if (!open) return null;

  const totalTerkumpul = payments.reduce((sum, p) => sum + p.totalIuran, 0);
  const totalBelanja = expenses.reduce((sum, item) => sum + item.nominal, 0);
  const sisaSaldo = totalTerkumpul - totalBelanja;

  const resetExpenseForm = () => {
    setEditingExpense(null);
    setExpNama('');
    setExpNominal(0);
    setExpTanggal('');
    setExpKeterangan('');
  };

  const handleExpenseSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!expNama.trim()) {
      setErrorMsg('Nama barang atau keperluan belanja wajib diisi.');
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await onSaveExpense(activeProgram.id, editingExpense ? editingExpense.id : null, {
        namaItem: expNama.trim(),
        nominal: Number.isFinite(expNominal) ? Math.max(0, expNominal) : 0,
        tanggal: expTanggal.trim(),
        keterangan: expKeterangan.trim(),
      });
      setFeedback(
        editingExpense
          ? `Catatan belanja "${expNama.trim()}" berhasil diperbarui.`
          : `Catatan belanja "${expNama.trim()}" berhasil ditambahkan.`,
      );
      resetExpenseForm();
    } catch {
      setErrorMsg('Gagal menyimpan catatan belanja. Silakan coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteExpenseConfirm = async (item: ProgramExpense) => {
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await onDeleteExpense(activeProgram.id, item.id);
      setConfirmDeleteExpId(null);
      if (editingExpense?.id === item.id) {
        resetExpenseForm();
      }
      setFeedback(`Catatan belanja "${item.namaItem}" berhasil dihapus.`);
    } catch {
      setErrorMsg('Gagal menghapus catatan belanja.');
    } finally {
      setBusy(false);
    }
  };

  const openNewProgramForm = () => {
    setEditingProgram(null);
    setProgNama('');
    setProgLabel('');
    setProgPeriode('');
    setProgTarget(100000);
    setProgDeskripsi('');
    setProgPeranText('Konsumsi, Perlengkapan, Kebersihan');
    setAsDraft(true);
    setSetAsActive(false);
    setCopyResidents(activeResidentCount > 0);
    setShowProgramForm(true);
    setErrorMsg(null);
  };

  const openEditProgramForm = (prog: DuesProgram) => {
    setEditingProgram(prog);
    setProgNama(prog.nama);
    setProgLabel(prog.labelSingkat);
    setProgPeriode(prog.periode);
    setProgTarget(prog.targetPerRumah);
    setProgDeskripsi(prog.deskripsi);
    setProgPeranText(prog.daftarPeran.join(', '));
    setShowProgramForm(true);
    setErrorMsg(null);
  };

  const applyPreset = (preset: ProgramInput) => {
    setProgNama(preset.nama);
    setProgLabel(preset.labelSingkat);
    setProgPeriode(preset.periode);
    setProgTarget(preset.targetPerRumah);
    setProgDeskripsi(preset.deskripsi);
    setProgPeranText(preset.daftarPeran.join(', '));
  };

  const handleProgramSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!progNama.trim() || !progLabel.trim() || !progPeriode.trim()) {
      setErrorMsg('Nama program, label singkat, dan periode wajib diisi.');
      return;
    }

    const daftarPeran = progPeranText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 10);

    const payload: ProgramInput = {
      nama: progNama.trim(),
      labelSingkat: progLabel.trim(),
      periode: progPeriode.trim(),
      deskripsi: progDeskripsi.trim(),
      targetPerRumah: Number.isFinite(progTarget) ? Math.max(0, progTarget) : 0,
      daftarPeran,
    };

    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      if (editingProgram) {
        await onUpdateProgram(editingProgram.id, payload);
        setFeedback(`Program "${payload.labelSingkat}" berhasil diperbarui.`);
      } else {
        const shouldActivateNow = !asDraft && setAsActive;
        await onCreateProgram(payload, shouldActivateNow, copyResidents, asDraft);
        setFeedback(
          asDraft
            ? `Program uji coba "${payload.labelSingkat}" tersimpan secara privat (belum ACC). Warga & Bendahara tidak dapat melihatnya.`
            : shouldActivateNow
              ? `Program "${payload.labelSingkat}" berhasil di-ACC dan sekarang tampil sebagai program berjalan.`
              : `Program "${payload.labelSingkat}" berhasil di-ACC dan ditambahkan ke daftar program.`,
        );
      }
      setShowProgramForm(false);
      setEditingProgram(null);
    } catch {
      setErrorMsg('Gagal menyimpan program. Silakan periksa data dan coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmSwitchActive = async () => {
    if (!pendingSwitchActive) return;
    const prog = pendingSwitchActive;
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await onSetActiveProgram(prog.id);
      setPendingSwitchActive(null);
      setFeedback(`"${prog.nama}" sekarang aktif dan tampil di papan publik warga.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengganti program aktif.');
    } finally {
      setBusy(false);
    }
  };

  const openApproveDialog = (draft: DuesProgram) => {
    setAccKeepPayments(false);
    setAccKeepExpenses(false);
    setAccSetAsActive(false);
    setErrorMsg(null);
    setPendingApproveDraft(draft);
  };

  const handleConfirmApproveDraft = async () => {
    if (!pendingApproveDraft) return;
    const draft = pendingApproveDraft;
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await onApproveDraftProgram(draft.id, {
        setAsActive: accSetAsActive,
        keepTestPayments: accKeepPayments,
        keepTestExpenses: accKeepExpenses,
      });
      setPendingApproveDraft(null);
      setFeedback(
        accSetAsActive
          ? `Program "${draft.labelSingkat}" resmi di-ACC dan sekarang menjadi program berjalan.`
          : `Program "${draft.labelSingkat}" resmi di-ACC. Program yang sedang berjalan tetap tidak berubah.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyetujui (ACC) program uji coba.');
    } finally {
      setBusy(false);
    }
  };

  const handleMoveToDraft = async (prog: DuesProgram) => {
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await onMoveProgramToDraft(prog.id);
      setFeedback(
        `Program "${prog.labelSingkat}" ditarik kembali ke Uji Coba (privat, hanya terlihat oleh Ketua RT).`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menarik program ke mode uji coba.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteProgramConfirm = async (prog: DuesProgram) => {
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await onDeleteProgram(prog.id);
      setConfirmDeleteProgId(null);
      setFeedback(`Program "${prog.labelSingkat}" berhasil dihapus.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghapus program iuran.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSavePublicNames = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await onUpdatePublicNames(pubAdminName, pubBendaharaName);
      setFeedback('Nama pengurus yang tampil di papan publik berhasil diperbarui.');
    } catch {
      setErrorMsg('Gagal memperbarui nama pengurus publik.');
    } finally {
      setBusy(false);
    }
  };

  const resetOfficerForm = () => {
    setEditingOfficer(null);
    setOffEmail('');
    setOffNama('');
    setOffRole('bendahara');
    setOffJabatan('Bendahara');
  };

  const handleOfficerSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!offNama.trim() || (!editingOfficer && !offEmail.trim().includes('@'))) {
      setErrorMsg('Masukkan email Google yang valid dan nama pengurus.');
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      if (editingOfficer) {
        await onUpdateOfficer(editingOfficer.id, offNama, offRole, offJabatan || 'Pengurus');
        setFeedback(`Data pengurus "${offNama.trim()}" berhasil diperbarui.`);
      } else {
        await onAddOfficer(offEmail, offNama, offRole, offJabatan || 'Pengurus');
        setFeedback(`Akun "${offNama.trim()}" (${offEmail.trim()}) sekarang bisa merubah data.`);
      }
      resetOfficerForm();
    } catch {
      setErrorMsg('Gagal menyimpan akun pengurus.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteOfficerConfirm = async (off: OfficerRecord) => {
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await onDeleteOfficer(off.id);
      setConfirmDeleteOffId(null);
      setFeedback(`Akses pengurus "${off.nama}" berhasil dicabut.`);
    } catch {
      setErrorMsg('Gagal menghapus akun pengurus.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141C17]/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="officer-panel-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-white border border-[#DCE3DD] rounded-xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-[#E6ECE7] flex items-center justify-between gap-4">
          <div>
            <h2 id="officer-panel-title" className="text-base font-semibold text-[#141C17]">
              Panel Kelola Pengurus Mabu Park
            </h2>
            <p className="text-xs text-[#5A6B60] mt-0.5">
              {isAdmin1
                ? 'Masuk sebagai Ketua RT · Akses penuh program iuran, pembayaran, belanja, dan pembuatan akun login pengurus.'
                : isAdmin
                  ? 'Masuk sebagai Ketua RT · Dapat mengelola program iuran, belanja, dan pembayaran warga.'
                  : 'Masuk sebagai Bendahara · Akses khusus input iuran masuk warga.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel pengurus"
            className="p-2 -mr-2 text-[#5A6B60] hover:text-[#141C17] hover:bg-[#F3F6F4] rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 pt-3 border-b border-[#E6ECE7] flex items-center gap-6 bg-[#FAFBF9] overflow-x-auto">
          <button
            type="button"
            onClick={() => {
              setTab('belanja');
              setFeedback(null);
              setErrorMsg(null);
            }}
            className={`pb-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
              tab === 'belanja'
                ? 'border-[#166534] text-[#166534]'
                : 'border-transparent text-[#5A6B60] hover:text-[#141C17]'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Belanja ({expenses.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('program');
              setFeedback(null);
              setErrorMsg(null);
            }}
            className={`pb-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
              tab === 'program'
                ? 'border-[#166534] text-[#166534]'
                : 'border-transparent text-[#5A6B60] hover:text-[#141C17]'
            }`}
          >
            <span>Program Iuran ({allPrograms.length + draftPrograms.length})</span>
            {draftPrograms.length > 0 && (
              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#92400E]">
                · {draftPrograms.length} uji coba
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('pengurus');
              setFeedback(null);
              setErrorMsg(null);
            }}
            className={`pb-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
              tab === 'pengurus'
                ? 'border-[#166534] text-[#166534]'
                : 'border-transparent text-[#5A6B60] hover:text-[#141C17]'
            }`}
          >
            <Users className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Ketua RT &amp; Bendahara</span>
          </button>
        </div>

        {/* Modal Content */}
        <div className="overflow-y-auto p-6 space-y-5">
          {feedback && (
            <div className="p-3 rounded-lg bg-[#EFF6F1] border border-[#BBD9C4] text-xs font-medium text-[#15803D]">
              {feedback}
            </div>
          )}
          {errorMsg && (
            <div className="p-3 rounded-lg bg-[#FDF2F2] border border-[#EBCACA] text-xs font-medium text-[#B91C1C]">
              {errorMsg}
            </div>
          )}

          {tab === 'belanja' ? (
            <div className="space-y-5">
              {/* Ringkasan Saldo Program Aktif */}
              <div className="p-4 rounded-xl bg-[#F6FAF7] border border-[#DCE8DF] space-y-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-[#166534]">
                    Belanja Program Berjalan · {activeProgram.periode}
                  </p>
                  <h3 className="text-sm font-bold text-[#141C17] truncate">
                    {activeProgram.nama}
                  </h3>
                </div>
                <dl className="grid grid-cols-3 gap-3 pt-2 border-t border-[#E2ECE5]">
                  <div className="min-w-0">
                    <dt className="text-[11px] text-[#5A6B60]">Dana Masuk</dt>
                    <dd className="text-xs sm:text-sm font-bold font-mono tabular-nums text-[#15803D] truncate">
                      {formatRupiah(totalTerkumpul)}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[11px] text-[#5A6B60]">Total Belanja</dt>
                    <dd className="text-xs sm:text-sm font-bold font-mono tabular-nums text-[#141C17] truncate">
                      {formatRupiah(totalBelanja)}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[11px] text-[#5A6B60]">Sisa Saldo</dt>
                    <dd
                      className={`text-xs sm:text-sm font-bold font-mono tabular-nums truncate ${
                        sisaSaldo < 0 ? 'text-[#B91C1C]' : 'text-[#15803D]'
                      }`}
                    >
                      {formatRupiah(sisaSaldo)}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Form Tambah / Edit Belanja */}
              <form
                onSubmit={handleExpenseSubmit}
                className="p-4 border border-[#DCE3DD] rounded-xl space-y-3 bg-white"
              >
                <h4 className="text-xs font-semibold text-[#141C17]">
                  {editingExpense
                    ? `Edit Catatan Belanja: ${editingExpense.namaItem}`
                    : 'Tambah Keterangan Belanja / Pengeluaran'}
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="exp-nama" className="block text-xs font-medium text-[#394A40]">
                      Nama Barang / Keperluan
                    </label>
                    <input
                      id="exp-nama"
                      type="text"
                      maxLength={120}
                      required
                      value={expNama}
                      onChange={(e) => setExpNama(e.target.value)}
                      placeholder="mis. Cat tembok 2 kaleng, semen, konsumsi kerja bakti"
                      className="w-full h-9 px-3 text-xs bg-white border border-[#CED8D0] rounded-lg focus:border-[#166534] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="exp-nominal"
                      className="block text-xs font-medium text-[#394A40]"
                    >
                      Nominal Belanja (Rp)
                    </label>
                    <input
                      id="exp-nominal"
                      type="number"
                      min={0}
                      max={100000000}
                      step={1000}
                      required
                      value={expNominal}
                      onChange={(e) =>
                        setExpNominal(Number.parseInt(e.target.value || '0', 10) || 0)
                      }
                      className="w-full h-9 px-3 text-xs font-mono tabular-nums bg-white border border-[#CED8D0] rounded-lg focus:border-[#166534] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="exp-tanggal"
                      className="block text-xs font-medium text-[#394A40]"
                    >
                      Tanggal Belanja (Opsional)
                    </label>
                    <input
                      id="exp-tanggal"
                      type="text"
                      maxLength={40}
                      value={expTanggal}
                      onChange={(e) => setExpTanggal(e.target.value)}
                      placeholder="mis. 23 Des 2026"
                      className="w-full h-9 px-3 text-xs bg-white border border-[#CED8D0] rounded-lg focus:border-[#166534] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="exp-ket"
                      className="block text-xs font-medium text-[#394A40]"
                    >
                      Keterangan / Rincian (Opsional)
                    </label>
                    <input
                      id="exp-ket"
                      type="text"
                      maxLength={200}
                      value={expKeterangan}
                      onChange={(e) => setExpKeterangan(e.target.value)}
                      placeholder="mis. Toko Bangunan Jaya · Nota #12"
                      className="w-full h-9 px-3 text-xs bg-white border border-[#CED8D0] rounded-lg focus:border-[#166534] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  {editingExpense && (
                    <button
                      type="button"
                      onClick={resetExpenseForm}
                      className="px-3 py-1.5 text-xs font-medium text-[#4D5E53] hover:text-[#141C17]"
                    >
                      Batal Edit
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 rounded-lg"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{editingExpense ? 'Simpan Perubahan' : 'Tambah Belanja'}</span>
                  </button>
                </div>
              </form>

              {/* Daftar Belanja Tercatat */}
              {expenses.length === 0 ? (
                <div className="p-6 text-center border border-dashed border-[#CED8D0] rounded-xl text-xs text-[#5A6B60]">
                  Belum ada rincian belanja tercatat untuk {activeProgram.labelSingkat}.
                </div>
              ) : (
                <div className="divide-y divide-[#E6ECE7] border border-[#DCE3DD] rounded-xl overflow-hidden">
                  {expenses.map((item) => {
                    const isConfirmDel = confirmDeleteExpId === item.id;
                    return (
                      <div
                        key={item.id}
                        className="p-3.5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-xs font-semibold text-[#141C17] break-words">
                            {item.namaItem}
                          </p>
                          {(item.keterangan || item.tanggal) && (
                            <p className="text-xs text-[#5A6B60] break-words">
                              {[item.tanggal, item.keterangan].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                          <span className="text-xs font-bold font-mono tabular-nums text-[#141C17] mr-1">
                            {formatRupiah(item.nominal)}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingExpense(item);
                              setExpNama(item.namaItem);
                              setExpNominal(item.nominal);
                              setExpTanggal(item.tanggal || '');
                              setExpKeterangan(item.keterangan || '');
                            }}
                            className="p-1.5 text-[#4D5E53] hover:text-[#141C17] hover:bg-[#EFF3F0] rounded"
                            aria-label={`Edit ${item.namaItem}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {isConfirmDel ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleDeleteExpenseConfirm(item)}
                                className="px-2 py-1 text-xs font-semibold text-white bg-[#B91C1C] rounded"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteExpId(null)}
                                className="px-1.5 py-1 text-xs text-[#4D5E53]"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteExpId(item.id)}
                              className="p-1.5 text-[#B91C1C] hover:bg-[#FDF2F2] rounded"
                              aria-label={`Hapus ${item.namaItem}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : tab === 'program' ? (
            <div className="space-y-5">
              {!showProgramForm ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-[#5A6B60] max-w-md leading-relaxed">
                      Program baru otomatis masuk ke <strong>Uji Coba privat</strong> (belum ACC) — warga &amp; Bendahara tidak dapat melihatnya, dan <strong>program berjalan tidak berubah</strong> tanpa persetujuan Ketua RT.
                    </p>
                    <button
                      type="button"
                      onClick={openNewProgramForm}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Buat Program Iuran Baru</span>
                    </button>
                  </div>

                  {/* Program Uji Coba — Belum ACC (Privat, Hanya Ketua RT) */}
                  {draftPrograms.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-[#92400E] shrink-0" aria-hidden="true" />
                        <p className="text-xs font-bold text-[#92400E]">
                          Program Uji Coba — Belum ACC ({draftPrograms.length})
                        </p>
                        <span className="text-[11px] text-[#785118]">
                          · Hanya terlihat oleh Ketua RT
                        </span>
                      </div>
                      <div className="divide-y divide-[#F0DFB8] border border-[#E6CA8C] rounded-xl overflow-hidden bg-[#FFFDF7]">
                        {draftPrograms.map((prog) => {
                          const isConfirmingDel = confirmDeleteProgId === prog.id;
                          return (
                            <div
                              key={prog.id}
                              className="p-4 flex flex-col gap-3"
                            >
                              <div className="space-y-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#92400E]">
                                    <FlaskConical className="w-3 h-3" aria-hidden="true" />
                                    Belum ACC · Privat
                                  </span>
                                  <span className="text-xs text-[#785118]">· {prog.periode}</span>
                                </div>
                                <h3 className="text-sm font-semibold text-[#141C17]">
                                  {prog.nama}
                                </h3>
                                <p className="text-xs text-[#6B5A3A] tabular-nums">
                                  Target {formatRupiah(prog.targetPerRumah)} / rumah
                                  {prog.deskripsi ? ` · ${prog.deskripsi}` : ''}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => onSelectTrialProgram(prog.id)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#92400E] bg-[#FEF3C7] border border-[#E5C170] hover:bg-[#FDE68A] rounded-md transition-colors whitespace-nowrap"
                                >
                                  <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Uji Coba</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => openApproveDialog(prog)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-md transition-colors whitespace-nowrap"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>ACC &amp; Terbitkan</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => openEditProgramForm(prog)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#394A40] border border-[#CED8D0] bg-white hover:bg-[#F3F6F4] rounded-md transition-colors"
                                >
                                  <Pencil className="w-3 h-3" aria-hidden="true" />
                                  <span>Edit</span>
                                </button>

                                {isConfirmingDel ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleDeleteProgramConfirm(prog)}
                                      className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-md"
                                    >
                                      Ya, Hapus
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteProgId(null)}
                                      className="px-2 py-1.5 text-xs text-[#4D5E53] hover:text-[#141C17]"
                                    >
                                      Batal
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => setConfirmDeleteProgId(prog.id)}
                                    title="Hapus program uji coba"
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#B91C1C] border border-[#EBCACA] bg-white hover:bg-[#FDF2F2] rounded-md transition-colors"
                                  >
                                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                                    <span>Hapus</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {allPrograms.length === 0 ? (
                    <div className="p-8 text-center border border-dashed border-[#CED8D0] rounded-xl text-sm text-[#5A6B60]">
                      Belum ada program iuran tersimpan. Klik tombol di atas untuk membuat program pertama.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {/* Program Sedang Berjalan (Dapat di-Minimize) */}
                      {allPrograms
                        .filter((prog) => settings?.activeProgramId === prog.id)
                        .map((prog) => (
                          <div
                            key={prog.id}
                            className="border border-[#C6DACA] rounded-xl overflow-hidden bg-[#F4FAF6]"
                          >
                            <div className="px-4 py-3 flex items-center justify-between gap-3">
                              <button
                                type="button"
                                onClick={() => setIsActiveProgMinimized((prev) => !prev)}
                                className="flex-1 min-w-0 text-left"
                              >
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  <span className="text-xs font-semibold text-[#15803D] inline-flex items-center gap-1">
                                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                    Sedang Berjalan (Sudah ACC)
                                  </span>
                                  <span className="text-xs text-[#5A6B60]">· {prog.periode}</span>
                                </div>
                                <h3 className="text-sm font-semibold text-[#141C17] mt-0.5 truncate">
                                  {prog.nama}
                                </h3>
                              </button>
                              <button
                                type="button"
                                onClick={() => setIsActiveProgMinimized((prev) => !prev)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#166534] bg-white border border-[#C6DACA] hover:bg-[#EAF5EE] rounded-md transition-colors whitespace-nowrap shrink-0"
                              >
                                {isActiveProgMinimized ? (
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

                            {!isActiveProgMinimized && (
                              <div className="px-4 py-3 bg-white border-t border-[#E1ECE4] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="space-y-0.5 min-w-0">
                                  <p className="text-xs text-[#5A6B60] tabular-nums">
                                    Target {formatRupiah(prog.targetPerRumah)} / rumah
                                  </p>
                                  {prog.deskripsi && (
                                    <p className="text-xs text-[#394A40] line-clamp-2">
                                      {prog.deskripsi}
                                    </p>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => openEditProgramForm(prog)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#394A40] border border-[#CED8D0] bg-white hover:bg-[#F3F6F4] rounded-md transition-colors self-start sm:self-center shrink-0"
                                >
                                  <Pencil className="w-3 h-3" aria-hidden="true" />
                                  <span>Edit</span>
                                </button>
                              </div>
                            )}
                          </div>
                        ))}

                      {/* Program Iuran Lainnya (Sudah ACC) */}
                      {allPrograms.filter((prog) => settings?.activeProgramId !== prog.id).length > 0 && (
                        <div className="space-y-2">
                          <p className="text-xs font-semibold text-[#4D5E53]">
                            Program Sudah ACC Lainnya ({allPrograms.filter((prog) => settings?.activeProgramId !== prog.id).length})
                          </p>
                          <div className="divide-y divide-[#E6ECE7] border border-[#DCE3DD] rounded-xl overflow-hidden">
                            {allPrograms
                              .filter((prog) => settings?.activeProgramId !== prog.id)
                              .map((prog) => {
                                const isConfirmingDel = confirmDeleteProgId === prog.id;

                                return (
                                  <div
                                    key={prog.id}
                                    className="p-4 bg-white flex flex-col gap-3"
                                  >
                                    <div className="space-y-1 min-w-0">
                                      <h3 className="text-sm font-semibold text-[#141C17]">
                                        {prog.nama}
                                      </h3>
                                      <p className="text-xs text-[#5A6B60] tabular-nums">
                                        {prog.periode} · Target {formatRupiah(prog.targetPerRumah)} / rumah
                                      </p>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => setPendingSwitchActive(prog)}
                                        className="px-3 py-1.5 text-xs font-medium text-[#166534] bg-[#EFF6F1] hover:bg-[#E1EFE5] rounded-md transition-colors whitespace-nowrap"
                                      >
                                        Tampilkan ke Publik
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => void handleMoveToDraft(prog)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#92400E] border border-[#E6CA8C] bg-[#FFFDF7] hover:bg-[#FEF3C7] rounded-md transition-colors whitespace-nowrap"
                                      >
                                        <RotateCcw className="w-3 h-3" aria-hidden="true" />
                                        <span>Tarik ke Uji Coba</span>
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => openEditProgramForm(prog)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#394A40] border border-[#CED8D0] bg-white hover:bg-[#F3F6F4] rounded-md transition-colors"
                                      >
                                        <Pencil className="w-3 h-3" aria-hidden="true" />
                                        <span>Edit</span>
                                      </button>

                                      {isConfirmingDel ? (
                                        <div className="inline-flex items-center gap-1.5">
                                          <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => handleDeleteProgramConfirm(prog)}
                                            className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-md"
                                          >
                                            Ya, Hapus
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteProgId(null)}
                                            className="px-2 py-1.5 text-xs text-[#4D5E53] hover:text-[#141C17]"
                                          >
                                            Batal
                                          </button>
                                        </div>
                                      ) : (
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => setConfirmDeleteProgId(prog.id)}
                                          title="Hapus program"
                                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#B91C1C] border border-[#EBCACA] bg-white hover:bg-[#FDF2F2] rounded-md transition-colors"
                                        >
                                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                                          <span>Hapus</span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                /* Create / Edit Program Form */
                <form onSubmit={handleProgramSubmit} className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#141C17]">
                      {editingProgram ? `Edit Program: ${editingProgram.labelSingkat}` : 'Buat Program Iuran Baru'}
                    </h3>
                    {!editingProgram && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs text-[#5A6B60] mr-1">Template cepat:</span>
                        {PROGRAM_PRESETS.map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => applyPreset(preset.data)}
                            className="px-2.5 py-1 text-xs font-medium text-[#166534] bg-[#EFF6F1] hover:bg-[#E1EFE5] rounded-md transition-colors"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label htmlFor="prog-nama" className="block text-xs font-medium text-[#394A40]">
                        Nama Lengkap Program
                      </label>
                      <input
                        id="prog-nama"
                        type="text"
                        maxLength={100}
                        required
                        value={progNama}
                        onChange={(e) => setProgNama(e.target.value)}
                        placeholder="mis. Iuran 17-an (HUT RI)"
                        className="w-full h-10 px-3 text-sm bg-white border border-[#CED8D0] rounded-lg focus:border-[#166534] focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="prog-label" className="block text-xs font-medium text-[#394A40]">
                        Label Singkat
                      </label>
                      <input
                        id="prog-label"
                        type="text"
                        maxLength={40}
                        required
                        value={progLabel}
                        onChange={(e) => setProgLabel(e.target.value)}
                        placeholder="mis. Iuran 17-an"
                        className="w-full h-10 px-3 text-sm bg-white border border-[#CED8D0] rounded-lg focus:border-[#166534] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label htmlFor="prog-periode" className="block text-xs font-medium text-[#394A40]">
                        Periode / Bulan
                      </label>
                      <input
                        id="prog-periode"
                        type="text"
                        maxLength={50}
                        required
                        value={progPeriode}
                        onChange={(e) => setProgPeriode(e.target.value)}
                        placeholder="mis. Agustus 2026"
                        className="w-full h-10 px-3 text-sm bg-white border border-[#CED8D0] rounded-lg focus:border-[#166534] focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="prog-target" className="block text-xs font-medium text-[#394A40]">
                        Target Iuran per Rumah (Rp)
                      </label>
                      <input
                        id="prog-target"
                        type="number"
                        min={0}
                        max={100000000}
                        step={5000}
                        required
                        value={progTarget}
                        onChange={(e) => setProgTarget(Number.parseInt(e.target.value || '0', 10) || 0)}
                        className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-[#CED8D0] rounded-lg focus:border-[#166534] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="prog-deskripsi" className="block text-xs font-medium text-[#394A40]">
                      Deskripsi Singkat Program
                    </label>
                    <textarea
                      id="prog-deskripsi"
                      rows={2}
                      maxLength={400}
                      value={progDeskripsi}
                      onChange={(e) => setProgDeskripsi(e.target.value)}
                      placeholder="Penjelasan penggunaan dana iuran untuk transparansi warga..."
                      className="w-full px-3 py-2 text-sm bg-white border border-[#CED8D0] rounded-lg focus:border-[#166534] focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="prog-peran" className="block text-xs font-medium text-[#394A40]">
                      Daftar Peran Partisipasi (pisahkan dengan koma, maks 10)
                    </label>
                    <input
                      id="prog-peran"
                      type="text"
                      value={progPeranText}
                      onChange={(e) => setProgPeranText(e.target.value)}
                      placeholder="Panitia Lomba, Dekorasi, Konsumsi, Kebersihan"
                      className="w-full h-10 px-3 text-sm bg-white border border-[#CED8D0] rounded-lg focus:border-[#166534] focus:outline-none"
                    />
                  </div>

                  {!editingProgram && (
                    <div className="space-y-3 pt-1">
                      <fieldset className="p-3.5 rounded-xl border border-[#DCE3DD] bg-[#FAFBF9] space-y-2.5">
                        <legend className="text-xs font-semibold text-[#141C17] px-1">
                          Status Publikasi &amp; Persetujuan Ketua RT
                        </legend>
                        <label className="flex items-start gap-2.5 text-xs text-[#2A3830] cursor-pointer">
                          <input
                            type="radio"
                            name="program-mode"
                            checked={asDraft}
                            onChange={() => {
                              setAsDraft(true);
                              setSetAsActive(false);
                            }}
                            className="mt-0.5 accent-[#92400E]"
                          />
                          <span>
                            <strong className="text-[#92400E]">Simpan sebagai Uji Coba — Belum ACC (Direkomendasikan)</strong>
                            <br />
                            <span className="text-[11px] text-[#5A6B60]">
                              Hanya terlihat oleh Ketua RT untuk uji coba kapan saja. Warga &amp; Bendahara tidak dapat melihat, dan program yang sedang berjalan tetap utuh.
                            </span>
                          </span>
                        </label>
                        <label className="flex items-start gap-2.5 text-xs text-[#2A3830] cursor-pointer">
                          <input
                            type="radio"
                            name="program-mode"
                            checked={!asDraft}
                            onChange={() => setAsDraft(false)}
                            className="mt-0.5 accent-[#166534]"
                          />
                          <span>
                            <strong className="text-[#166534]">Langsung ACC &amp; Terbitkan ke Daftar Program Warga</strong>
                            <br />
                            <span className="text-[11px] text-[#5A6B60]">
                              Program langsung dapat dilihat warga &amp; Bendahara di menu Daftar Program.
                            </span>
                          </span>
                        </label>
                        {!asDraft && (
                          <label className="ml-6 flex items-start gap-2 text-xs text-[#2A3830] cursor-pointer pt-1 border-t border-[#E6ECE7]">
                            <input
                              type="checkbox"
                              checked={setAsActive}
                              onChange={(e) => setSetAsActive(e.target.checked)}
                              className="mt-0.5 accent-[#166534]"
                            />
                            <span>
                              Sekaligus jadikan sebagai <strong>Program Sedang Berjalan</strong> (mengganti tampilan utama papan publik)
                            </span>
                          </label>
                        )}
                      </fieldset>

                      {activeResidentCount > 0 && (
                        <label className="flex items-center gap-2.5 text-xs text-[#2A3830] cursor-pointer px-1">
                          <input
                            type="checkbox"
                            checked={copyResidents}
                            onChange={(e) => setCopyResidents(e.target.checked)}
                            className="accent-[#166534]"
                          />
                          <span>
                            Salin daftar {activeResidentCount} blok warga dari tampilan saat ini (status awal: Belum Bayar)
                          </span>
                        </label>
                      )}
                    </div>
                  )}

                  <div className="pt-3 border-t border-[#E6ECE7] flex items-center justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShowProgramForm(false);
                        setEditingProgram(null);
                      }}
                      className="px-4 py-2 text-xs font-medium text-[#394A40] bg-white border border-[#CED8D0] hover:bg-[#F3F6F4] rounded-lg"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className={`px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 rounded-lg ${
                        !editingProgram && asDraft
                          ? 'bg-[#B45309] hover:bg-[#92400E]'
                          : 'bg-[#166534] hover:bg-[#14532D]'
                      }`}
                    >
                      {busy
                        ? 'Menyimpan...'
                        : editingProgram
                          ? 'Simpan Perubahan'
                          : asDraft
                            ? 'Simpan Uji Coba (Privat)'
                            : 'ACC & Terbitkan'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            /* Tab 2: Admin Aplikasi & Bendahara */
            <div className="space-y-6">
              {/* Public Display Names */}
              <form
                onSubmit={handleSavePublicNames}
                className="p-4 border border-[#DCE3DD] rounded-xl bg-[#FAFBF9] space-y-4"
              >
                <div>
                  <h3 className="text-sm font-semibold text-[#141C17]">
                    Nama Penanggung Jawab (Tampil di Papan Publik)
                  </h3>
                    <p className="text-xs text-[#5A6B60] mt-0.5">
                      Menampilkan nama resmi Ketua RT dan Bendahara agar warga mengetahui siapa yang bertugas memperbarui data.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label htmlFor="pub-admin" className="block text-xs font-medium text-[#394A40]">
                        Nama Ketua RT
                      </label>
                      <input
                        id="pub-admin"
                        type="text"
                        maxLength={80}
                        disabled={!isAdmin}
                        value={pubAdminName}
                        onChange={(e) => setPubAdminName(e.target.value)}
                        className="w-full h-10 px-3 text-sm bg-white disabled:bg-[#EFF3F0] disabled:text-[#68796E] border border-[#CED8D0] rounded-lg focus:border-[#166534] focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="pub-bendahara" className="block text-xs font-medium text-[#394A40]">
                        Nama Bendahara
                      </label>
                      <input
                        id="pub-bendahara"
                        type="text"
                        maxLength={80}
                        value={pubBendaharaName}
                        onChange={(e) => setPubBendaharaName(e.target.value)}
                        className="w-full h-10 px-3 text-sm bg-white border border-[#CED8D0] rounded-lg focus:border-[#166534] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={busy || !settings}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 rounded-lg"
                    >
                      Simpan Nama Pengurus
                    </button>
                  </div>
                </form>

                {/* Authorized Accounts Registry (Ketua RT Only) */}
                {isAdmin1 ? (
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-sm font-semibold text-[#141C17]">
                        Akun Login Pengurus (Hanya Dapat Dibuat oleh Ketua RT)
                      </h3>
                      <p className="text-xs text-[#5A6B60] mt-0.5">
                        Tambahkan alamat email Google Ketua RT atau Bendahara agar mereka dapat masuk melalui Menu Login dan mengedit data.
                      </p>
                    </div>

                    {/* Add / Edit Officer Form */}
                    <form
                      onSubmit={handleOfficerSubmit}
                      className="p-4 border border-[#DCE3DD] rounded-xl space-y-3"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label htmlFor="off-email" className="block text-xs font-medium text-[#394A40]">
                            Email Google Pengurus
                          </label>
                          <input
                            id="off-email"
                            type="email"
                            maxLength={120}
                            required
                            disabled={Boolean(editingOfficer)}
                            value={offEmail}
                            onChange={(e) => setOffEmail(e.target.value)}
                            placeholder="bendahara@gmail.com"
                            className="w-full h-9 px-3 text-xs bg-white disabled:bg-[#EFF3F0] border border-[#CED8D0] rounded-lg focus:border-[#166534] focus:outline-none"
                          />
                        </div>
                        <div className="space-y-1">
                          <label htmlFor="off-nama" className="block text-xs font-medium text-[#394A40]">
                            Nama Lengkap
                          </label>
                          <input
                            id="off-nama"
                            type="text"
                            maxLength={80}
                            required
                            value={offNama}
                            onChange={(e) => setOffNama(e.target.value)}
                            placeholder="mis. Ibu Sari (Bendahara RT. 09)"
                            className="w-full h-9 px-3 text-xs bg-white border border-[#CED8D0] rounded-lg focus:border-[#166534] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label htmlFor="off-role" className="block text-xs font-medium text-[#394A40]">
                            Hak Akses
                          </label>
                          <select
                            id="off-role"
                            value={offRole}
                            onChange={(e) => {
                              const val = e.target.value as OfficerRole;
                              setOffRole(val);
                              setOffJabatan(val === 'admin' ? 'Ketua RT' : 'Bendahara');
                            }}
                            className="w-full h-9 px-3 text-xs bg-white border border-[#CED8D0] rounded-lg focus:border-[#166534] focus:outline-none"
                          >
                            <option value="bendahara">Bendahara (Hanya Input Iuran Masuk)</option>
                            <option value="admin">Ketua RT (Kelola Program, Belanja &amp; Iuran)</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label htmlFor="off-jabatan" className="block text-xs font-medium text-[#394A40]">
                            Jabatan
                          </label>
                          <input
                            id="off-jabatan"
                            type="text"
                            maxLength={60}
                            required
                            value={offJabatan}
                            onChange={(e) => setOffJabatan(e.target.value)}
                            placeholder="mis. Bendahara RT. 09"
                            className="w-full h-9 px-3 text-xs bg-white border border-[#CED8D0] rounded-lg focus:border-[#166534] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        {editingOfficer && (
                          <button
                            type="button"
                            onClick={resetOfficerForm}
                            className="px-3 py-1.5 text-xs font-medium text-[#4D5E53] hover:text-[#141C17]"
                          >
                            Batal Edit
                          </button>
                        )}
                        <button
                          type="submit"
                          disabled={busy}
                          className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 rounded-lg"
                        >
                          {editingOfficer ? 'Simpan Perubahan' : 'Tambah Pengurus'}
                        </button>
                      </div>
                    </form>

                    {/* Officer List */}
                    <div className="divide-y divide-[#E6ECE7] border border-[#DCE3DD] rounded-xl overflow-hidden">
                      {/* Bootstrapped Primary Ketua RT */}
                      <div className="p-3.5 bg-[#F4FAF6] flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#141C17] flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5 text-[#166534] shrink-0" aria-hidden="true" />
                            <span>{settings?.adminName || 'Ketua RT'} · Ketua RT (Utama)</span>
                          </p>
                          <p className="text-xs font-mono text-[#5A6B60] truncate">
                            {BOOTSTRAPPED_ADMIN_EMAIL}
                          </p>
                        </div>
                        <span className="text-xs font-medium text-[#15803D] whitespace-nowrap">
                          Ketua RT
                        </span>
                      </div>

                      {officers.map((off) => {
                        const isConfirmDel = confirmDeleteOffId === off.id;
                        return (
                          <div
                            key={off.id}
                            className="p-3.5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#141C17]">
                                {off.nama}{' '}
                                <span className="font-normal text-[#5A6B60]">· {off.jabatan}</span>
                              </p>
                              <p className="text-xs font-mono text-[#5A6B60] truncate">{off.email}</p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-xs font-medium text-[#166534]">
                                {off.role === 'admin' ? 'Ketua RT' : 'Bendahara'}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingOfficer(off);
                                  setOffEmail(off.email);
                                  setOffNama(off.nama);
                                  setOffRole(off.role);
                                  setOffJabatan(off.jabatan);
                                }}
                                className="p-1.5 text-[#4D5E53] hover:text-[#141C17] hover:bg-[#EFF3F0] rounded"
                                aria-label={`Edit ${off.nama}`}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              {isConfirmDel ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleDeleteOfficerConfirm(off)}
                                    className="px-2 py-1 text-xs font-semibold text-white bg-[#B91C1C] rounded"
                                  >
                                    Hapus
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteOffId(null)}
                                    className="px-1.5 py-1 text-xs text-[#4D5E53]"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteOffId(off.id)}
                                  className="p-1.5 text-[#B91C1C] hover:bg-[#FDF2F2] rounded"
                                  aria-label={`Hapus ${off.nama}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl border border-[#DCE3DD] bg-white text-xs text-[#5A6B60]">
                    Pembuatan, perubahan, atau penghapusan akun login pengurus hanya dapat dilakukan oleh{' '}
                    <strong className="text-[#141C17]">Ketua RT</strong>.
                  </div>
                )}
            </div>
          )}
        </div>
      </div>

      {/* Confirmation Dialog: ACC & Terbitkan Draft Program */}
      {pendingApproveDraft && (
        <div
          className="fixed inset-0 z-[60] bg-[#141C17]/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="acc-draft-modal-title"
          onClick={() => !busy && setPendingApproveDraft(null)}
        >
          <div
            className="w-full max-w-md bg-white border border-[#DCE3DD] rounded-2xl p-6 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 id="acc-draft-modal-title" className="text-base font-bold text-[#141C17]">
                ACC &amp; Terbitkan Program?
              </h3>
              <p className="text-xs text-[#5A6B60] leading-relaxed">
                Program <strong className="text-[#141C17]">{pendingApproveDraft.nama}</strong> ({pendingApproveDraft.periode}) akan resmi disetujui Ketua RT dan dapat dilihat oleh warga &amp; Bendahara.
              </p>
            </div>

            <div className="space-y-2.5 p-3.5 rounded-xl bg-[#FAFBF9] border border-[#E6ECE7]">
              <label className="flex items-start gap-2.5 text-xs text-[#2A3830] cursor-pointer">
                <input
                  type="checkbox"
                  checked={accKeepPayments}
                  onChange={(e) => setAccKeepPayments(e.target.checked)}
                  className="mt-0.5 accent-[#166534]"
                />
                <span>
                  Pertahankan data pembayaran hasil uji coba (kosongkan centang untuk mulai bersih dari nol)
                </span>
              </label>
              <label className="flex items-start gap-2.5 text-xs text-[#2A3830] cursor-pointer">
                <input
                  type="checkbox"
                  checked={accKeepExpenses}
                  onChange={(e) => setAccKeepExpenses(e.target.checked)}
                  className="mt-0.5 accent-[#166534]"
                />
                <span>
                  Pertahankan catatan belanja hasil uji coba
                </span>
              </label>
              <label className="flex items-start gap-2.5 text-xs text-[#2A3830] cursor-pointer pt-2 border-t border-[#E6ECE7]">
                <input
                  type="checkbox"
                  checked={accSetAsActive}
                  onChange={(e) => setAccSetAsActive(e.target.checked)}
                  className="mt-0.5 accent-[#166534]"
                />
                <span>
                  Sekaligus jadikan <strong>Program Sedang Berjalan</strong> (mengganti yang tampil utama ke publik)
                </span>
              </label>
              {!accSetAsActive && (
                <p className="text-[11px] text-[#15803D] pl-6">
                  Aman: program yang sedang berjalan saat ini tetap tidak berubah.
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setPendingApproveDraft(null)}
                className="px-4 py-2 text-xs font-medium text-[#394A40] bg-white border border-[#CED8D0] hover:bg-[#F3F6F4] rounded-lg"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmApproveDraft()}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 rounded-lg"
              >
                {busy ? 'Memproses...' : 'Ya, ACC & Terbitkan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog: Switch Official Active Running Program */}
      {pendingSwitchActive && (
        <div
          className="fixed inset-0 z-[60] bg-[#141C17]/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="switch-active-modal-title"
          onClick={() => !busy && setPendingSwitchActive(null)}
        >
          <div
            className="w-full max-w-md bg-white border border-[#DCE3DD] rounded-2xl p-6 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <h3 id="switch-active-modal-title" className="text-base font-bold text-[#141C17]">
                Ganti Program Sedang Berjalan?
              </h3>
              <p className="text-xs text-[#5A6B60] leading-relaxed">
                Atas permintaan Ketua RT, tampilan utama papan publik warga akan berpindah ke{' '}
                <strong className="text-[#141C17]">{pendingSwitchActive.nama}</strong> ({pendingSwitchActive.periode}). Data program sebelumnya tetap tersimpan aman.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setPendingSwitchActive(null)}
                className="px-4 py-2 text-xs font-medium text-[#394A40] bg-white border border-[#CED8D0] hover:bg-[#F3F6F4] rounded-lg"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmSwitchActive()}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 rounded-lg"
              >
                {busy ? 'Mengaktifkan...' : 'Ya, Ganti Program Aktif'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
