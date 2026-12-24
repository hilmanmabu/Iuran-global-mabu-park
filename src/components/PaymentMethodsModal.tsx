import { FormEvent, useEffect, useState } from 'react';
import {
  Banknote,
  Building2,
  Check,
  Copy,
  Download,
  Maximize2,
  Pencil,
  Plus,
  QrCode,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import {
  MABU_PARK_LOGO,
  MABU_PARK_QRIS,
  PaymentMethodRecord,
  PaymentMethodType,
} from '../data/wargaData';
import { PaymentMethodInput } from '../hooks/useMabuParkData';
import { renderUnbrokenText } from '../utils/formatText';

interface PaymentMethodsModalProps {
  open: boolean;
  programName: string;
  paymentMethods: PaymentMethodRecord[];
  canManage: boolean; // Ketua RT (isAdmin)
  onSaveMethod: (existingId: string | null, input: PaymentMethodInput) => Promise<void>;
  onDeleteMethod: (methodId: string) => Promise<void>;
  onClose: () => void;
}

const BANK_PRESETS = ['BRI', 'BCA', 'Mandiri', 'BSI', 'BNI', 'Bank Banten'] as const;
const EWALLET_PRESETS = ['DANA', 'GoPay', 'OVO', 'ShopeePay', 'SeaBank'] as const;

const TYPE_LABELS: Record<PaymentMethodType, string> = {
  bank: 'Rekening Bank',
  ewallet: 'Dompet Digital',
  qris: 'QRIS Lainnya',
};

export function PaymentMethodsModal({
  open,
  programName,
  paymentMethods,
  canManage,
  onSaveMethod,
  onDeleteMethod,
  onClose,
}: PaymentMethodsModalProps) {
  const [qrisZoomOpen, setQrisZoomOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Ketua RT form state
  const [showForm, setShowForm] = useState(false);
  const [editingMethod, setEditingMethod] = useState<PaymentMethodRecord | null>(null);
  const [jenis, setJenis] = useState<PaymentMethodType>('bank');
  const [provider, setProvider] = useState('');
  const [nomorAkun, setNomorAkun] = useState('');
  const [atasNama, setAtasNama] = useState('');
  const [catatan, setCatatan] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setShowForm(false);
    setEditingMethod(null);
    setFeedback(null);
    setErrorMsg(null);
    setConfirmDeleteId(null);
    setQrisZoomOpen(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (qrisZoomOpen) setQrisZoomOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, qrisZoomOpen, onClose]);

  if (!open) return null;

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text.replace(/\s+/g, ''));
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 2000);
    } catch {
      setCopiedId(null);
    }
  };

  const openAddForm = () => {
    setEditingMethod(null);
    setJenis('bank');
    setProvider('');
    setNomorAkun('');
    setAtasNama('');
    setCatatan('');
    setErrorMsg(null);
    setFeedback(null);
    setShowForm(true);
  };

  const openEditForm = (method: PaymentMethodRecord) => {
    setEditingMethod(method);
    setJenis(method.jenis);
    setProvider(method.provider);
    setNomorAkun(method.nomorAkun);
    setAtasNama(method.atasNama);
    setCatatan(method.catatan || '');
    setErrorMsg(null);
    setFeedback(null);
    setShowForm(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!provider.trim() || !nomorAkun.trim() || !atasNama.trim()) {
      setErrorMsg('Nama bank/dompet digital, nomor rekening/HP, dan atas nama wajib diisi.');
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await onSaveMethod(editingMethod ? editingMethod.id : null, {
        jenis,
        provider: provider.trim(),
        nomorAkun: nomorAkun.trim(),
        atasNama: atasNama.trim(),
        catatan: catatan.trim(),
      });
      setFeedback(
        editingMethod
          ? `Rekening "${provider.trim()}" berhasil diperbarui.`
          : `Rekening / dompet digital "${provider.trim()}" berhasil ditambahkan.`,
      );
      setShowForm(false);
      setEditingMethod(null);
    } catch {
      setErrorMsg('Gagal menyimpan metode pembayaran. Pastikan Anda masuk sebagai Ketua RT.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteConfirm = async (method: PaymentMethodRecord) => {
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await onDeleteMethod(method.id);
      setConfirmDeleteId(null);
      setFeedback(`"${method.provider}" berhasil dihapus dari daftar pembayaran.`);
    } catch {
      setErrorMsg('Gagal menghapus metode pembayaran.');
    } finally {
      setBusy(false);
    }
  };

  const presets = jenis === 'bank' ? BANK_PRESETS : jenis === 'ewallet' ? EWALLET_PRESETS : [];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#111A15]/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-methods-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-white border border-[#DFE6E1] rounded-t-2xl sm:rounded-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#E8EEEA] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={MABU_PARK_LOGO}
              alt="Logo Mabu Park"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-contain shrink-0"
            />
            <div className="min-w-0">
              <h2 id="payment-methods-title" className="text-base font-bold text-[#111A15] truncate">
                Pembayaran Iuran Warga
              </h2>
              <p className="text-xs text-[#5A6B60] truncate">{programName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup menu pembayaran"
            className="p-2 -mr-2 text-[#5A6B60] hover:text-[#111A15] hover:bg-[#F3F6F4] rounded-lg shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5 sm:p-6 space-y-5">
          {feedback && (
            <div className="p-3 rounded-xl bg-[#EEF6F0] border border-[#C6DACA] text-xs font-medium text-[#15803D]">
              {feedback}
            </div>
          )}
          {errorMsg && (
            <div className="p-3 rounded-xl bg-[#FDF2F2] border border-[#EBCACA] text-xs font-medium text-[#B91C1C]">
              {errorMsg}
            </div>
          )}

          {/* 1. QRIS Resmi Mushola Al-Ikhlas Perum Mabu Park */}
          <section
            aria-label="QRIS Mushola Al-Ikhlas Perum Mabu Park"
            className="rounded-xl border border-[#CBE0D2] bg-[#F7FBF8] overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-[#E1ECE4] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <QrCode className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-sm font-bold text-[#111A15]">
                    {renderUnbrokenText('QRIS Mushola Al-Ikhlas')}
                  </h3>
                  <p className="text-[11px] text-[#5A6B60]">
                    Scan dari semua aplikasi bank &amp; dompet digital
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setQrisZoomOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#166534] bg-white border border-[#C6DACA] hover:bg-[#EAF5EE] rounded-lg transition-colors whitespace-nowrap"
                >
                  <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Perbesar</span>
                </button>
                <a
                  href={MABU_PARK_QRIS}
                  download="QRIS-Mushola-Al-Ikhlas-Mabu-Park.png"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Unduh</span>
                </a>
              </div>
            </div>

            <div className="p-4 flex justify-center bg-white">
              <button
                type="button"
                onClick={() => setQrisZoomOpen(true)}
                className="group relative w-full max-w-[260px] rounded-xl overflow-hidden border border-[#DFE6E1] shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534]"
              >
                <img
                  src={MABU_PARK_QRIS}
                  alt="QRIS Mushola Al-Ikhlas Perumahan Mabu Park"
                  referrerPolicy="no-referrer"
                  className="w-full h-auto block object-contain group-hover:scale-[1.01] transition-transform duration-200"
                />
                <span className="sr-only">Klik untuk memperbesar QRIS Mushola Al-Ikhlas</span>
              </button>
            </div>
          </section>

          {/* 2. Rekening Bank & Dompet Digital Lainnya (Dikelola Ketua RT) */}
          <section aria-label="Rekening Bank dan Dompet Digital" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Building2 className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-bold text-[#111A15]">
                  Rekening Bank &amp; Dompet Digital
                </h3>
              </div>

              {canManage && !showForm && (
                <button
                  type="button"
                  onClick={openAddForm}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Tambah Rekening / Dompet</span>
                </button>
              )}
            </div>

            {/* Form Tambah / Edit Rekening (Khusus Ketua RT) */}
            {canManage && showForm && (
              <form
                onSubmit={handleSubmit}
                className="p-4 rounded-xl border border-[#C6DACA] bg-[#F7FBF8] space-y-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-[#111A15]">
                    {editingMethod
                      ? `Edit ${editingMethod.provider}`
                      : 'Tambah Rekening / Dompet Digital'}
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      setShowForm(false);
                      setEditingMethod(null);
                    }}
                    className="text-xs font-medium text-[#4D5E53] hover:text-[#111A15]"
                  >
                    Batal
                  </button>
                </div>

                {/* Pilihan Jenis */}
                <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Jenis akun pembayaran">
                  {(
                    [
                      { value: 'bank', label: 'Rekening Bank' },
                      { value: 'ewallet', label: 'Dompet Digital' },
                      { value: 'qris', label: 'QRIS Lain' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setJenis(opt.value)}
                      className={`py-2 px-2 text-xs font-semibold rounded-lg border transition-colors ${
                        jenis === opt.value
                          ? 'bg-[#166534] border-[#166534] text-white'
                          : 'bg-white border-[#CED8D0] text-[#394A40] hover:border-[#9EB3A5]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* Preset cepat nama bank / e-wallet */}
                {presets.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {presets.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setProvider(p)}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors ${
                          provider === p
                            ? 'bg-[#EEF6F0] border-[#166534] text-[#166534] font-semibold'
                            : 'bg-white border-[#D7E0DA] text-[#394A40] hover:border-[#9EB3A5]'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="pm-provider" className="block text-xs font-medium text-[#394A40]">
                      {jenis === 'bank'
                        ? 'Nama Bank'
                        : jenis === 'ewallet'
                          ? 'Nama Dompet Digital'
                          : 'Nama QRIS / Layanan'}
                    </label>
                    <input
                      id="pm-provider"
                      type="text"
                      maxLength={60}
                      required
                      value={provider}
                      onChange={(e) => setProvider(e.target.value)}
                      placeholder={jenis === 'bank' ? 'mis. BRI / BCA / BSI' : 'mis. DANA / GoPay'}
                      className="w-full h-9 px-3 text-xs bg-white border border-[#CED8D0] rounded-lg focus:border-[#166534] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="pm-nomor" className="block text-xs font-medium text-[#394A40]">
                      {jenis === 'ewallet' ? 'Nomor HP / Akun' : 'Nomor Rekening / ID'}
                    </label>
                    <input
                      id="pm-nomor"
                      type="text"
                      maxLength={60}
                      required
                      value={nomorAkun}
                      onChange={(e) => setNomorAkun(e.target.value)}
                      placeholder={jenis === 'ewallet' ? 'mis. 0812-xxxx-xxxx' : 'mis. 1234 5678 90'}
                      className="w-full h-9 px-3 text-xs font-mono bg-white border border-[#CED8D0] rounded-lg focus:border-[#166534] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label htmlFor="pm-atas-nama" className="block text-xs font-medium text-[#394A40]">
                    Atas Nama
                  </label>
                  <input
                    id="pm-atas-nama"
                    type="text"
                    maxLength={80}
                    required
                    value={atasNama}
                    onChange={(e) => setAtasNama(e.target.value)}
                    placeholder="mis. Bendahara RT. 09 / Mushola Al-Ikhlas"
                    className="w-full h-9 px-3 text-xs bg-white border border-[#CED8D0] rounded-lg focus:border-[#166534] focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="pm-catatan" className="block text-xs font-medium text-[#394A40]">
                    Keterangan (Opsional)
                  </label>
                  <input
                    id="pm-catatan"
                    type="text"
                    maxLength={160}
                    value={catatan}
                    onChange={(e) => setCatatan(e.target.value)}
                    placeholder="mis. Sertakan nomor blok saat transfer"
                    className="w-full h-9 px-3 text-xs bg-white border border-[#CED8D0] rounded-lg focus:border-[#166534] focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 rounded-lg transition-colors"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {busy
                        ? 'Menyimpan...'
                        : editingMethod
                          ? 'Simpan Perubahan'
                          : 'Simpan Rekening'}
                    </span>
                  </button>
                </div>
              </form>
            )}

            {/* Daftar Rekening & Dompet Digital */}
            {paymentMethods.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-[#D3DDD6] bg-[#FAFBF9] text-center space-y-1">
                <p className="text-xs font-medium text-[#394A40]">
                  Belum ada rekening bank atau dompet digital tambahan.
                </p>
                <p className="text-[11px] text-[#68796E]">
                  {canManage
                    ? 'Ketua RT dapat menambahkan rekening bank atau dompet digital lain lewat tombol di atas.'
                    : 'Warga dapat membayar melalui QRIS Mushola Al-Ikhlas di atas atau tunai ke Bendahara.'}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {paymentMethods.map((method) => {
                  const isCopied = copiedId === method.id;
                  const isConfirmDel = confirmDeleteId === method.id;

                  return (
                    <div
                      key={method.id}
                      className="p-3.5 rounded-xl border border-[#DFE6E1] bg-white space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-8 h-8 rounded-lg bg-[#EFF6F1] text-[#166534] inline-flex items-center justify-center shrink-0">
                            {method.jenis === 'ewallet' ? (
                              <Smartphone className="w-4 h-4" aria-hidden="true" />
                            ) : method.jenis === 'qris' ? (
                              <QrCode className="w-4 h-4" aria-hidden="true" />
                            ) : (
                              <Building2 className="w-4 h-4" aria-hidden="true" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-bold text-[#111A15] truncate">
                              {method.provider}
                            </p>
                            <p className="text-[11px] text-[#5A6B60]">{TYPE_LABELS[method.jenis]}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopy(method.id, method.nomorAkun)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                              isCopied
                                ? 'bg-[#15803D] text-white'
                                : 'bg-[#EFF6F1] text-[#166534] hover:bg-[#E1EFE5]'
                            }`}
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3 h-3" aria-hidden="true" />
                                <span>Tersalin</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" aria-hidden="true" />
                                <span>Salin</span>
                              </>
                            )}
                          </button>

                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditForm(method)}
                                aria-label={`Edit ${method.provider}`}
                                className="p-1.5 text-[#4D5E53] hover:text-[#111A15] hover:bg-[#F3F6F4] rounded-lg"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              {isConfirmDel ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleDeleteConfirm(method)}
                                    className="px-2 py-1 text-[11px] font-semibold text-white bg-[#B91C1C] rounded-md"
                                  >
                                    Hapus
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-1.5 py-1 text-[11px] text-[#4D5E53]"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(method.id)}
                                  aria-label={`Hapus ${method.provider}`}
                                  className="p-1.5 text-[#B91C1C] hover:bg-[#FDF2F2] rounded-lg"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      <div className="pl-10 space-y-0.5">
                        <p className="text-sm sm:text-base font-bold font-mono tabular-nums tracking-wide text-[#111A15] break-all">
                          {method.nomorAkun}
                        </p>
                        <p className="text-xs text-[#394A40]">a.n. {method.atasNama}</p>
                        {method.catatan && (
                          <p className="text-[11px] text-[#5A6B60] leading-snug">
                            {method.catatan}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 3. Catatan Pembayaran Tunai */}
          <div className="p-3.5 rounded-xl bg-[#FAFBF9] border border-[#E6ECE7] flex items-start gap-2.5 text-xs text-[#4D5E53]">
            <Banknote className="w-4 h-4 text-[#166534] shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">
              Pembayaran <strong>Tunai</strong> dapat diserahkan langsung kepada{' '}
              <strong>Bendahara</strong> atau <strong>Ketua RT</strong>. Setelah transfer via QRIS,
              bank, atau dompet digital, mohon konfirmasi beserta nomor blok rumah.
            </p>
          </div>
        </div>
      </div>

      {/* Fullscreen QRIS Lightbox */}
      {qrisZoomOpen && (
        <div
          className="fixed inset-0 z-[60] bg-[#111A15]/85 backdrop-blur-xs p-4 flex items-center justify-center"
          onClick={(e) => {
            e.stopPropagation();
            setQrisZoomOpen(false);
          }}
        >
          <div
            className="relative max-w-md w-full bg-white rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[#E6ECE7] flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#111A15]">
                QRIS Mushola Al-Ikhlas Perum Mabu Park
              </span>
              <div className="flex items-center gap-1.5">
                <a
                  href={MABU_PARK_QRIS}
                  download="QRIS-Mushola-Al-Ikhlas-Mabu-Park.png"
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Unduh</span>
                </a>
                <button
                  type="button"
                  onClick={() => setQrisZoomOpen(false)}
                  aria-label="Tutup tampilan penuh QRIS"
                  className="p-1.5 text-[#5A6B60] hover:text-[#111A15] hover:bg-[#F3F6F4] rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-3 bg-[#F6F8F6] flex justify-center">
              <img
                src={MABU_PARK_QRIS}
                alt="QRIS Mushola Al-Ikhlas Perumahan Mabu Park ukuran penuh"
                referrerPolicy="no-referrer"
                className="max-h-[78vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
