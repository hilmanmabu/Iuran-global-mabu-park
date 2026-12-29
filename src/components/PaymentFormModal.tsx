import { FormEvent, useEffect, useRef, useState } from 'react';
import { Check, Pencil, X } from 'lucide-react';
import {
  DuesProgram,
  IURAN_PRESETS,
  KETERANGAN_OPTIONS,
  MABU_PARK_BLOCKS,
  PLACEHOLDER_NAMA_SENTINEL,
  ResidentPayment,
  RtZone,
  StatusBayar,
  formatDisplayBlok,
  formatRupiah,
  getDefaultRtForBlok,
  isForbiddenHouseNumber,
  isPlaceholderNama,
} from '../data/wargaData';
import { PaymentInput } from '../hooks/useMabuParkData';

interface PaymentFormModalProps {
  open: boolean;
  program: DuesProgram;
  editingPayment: ResidentPayment | null;
  onClose: () => void;
  onSubmit: (existingId: string | null, input: PaymentInput) => Promise<void>;
}

export function PaymentFormModal({
  open,
  program,
  editingPayment,
  onClose,
  onSubmit,
}: PaymentFormModalProps) {
  const [blokChoice, setBlokChoice] = useState('B1');
  const [nomorRumah, setNomorRumah] = useState('');
  const [rt, setRt] = useState<RtZone>('RT.09');
  const [nama, setNama] = useState('');
  const [totalIuran, setTotalIuran] = useState<number>(program.targetPerRumah);
  const [sumbanganBarang, setSumbanganBarang] = useState('');
  const [catatan, setCatatan] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmStep, setConfirmStep] = useState(false);
  const nominalInputRef = useRef<HTMLInputElement>(null);
  const catatanInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConfirmStep(false);
    if (editingPayment) {
      const matchingCatalog = MABU_PARK_BLOCKS.find(
        (b) => b.code.replace('-S', '') === editingPayment.blokGroup && b.rt === editingPayment.rt,
      );
      setBlokChoice(matchingCatalog ? matchingCatalog.code : editingPayment.blokGroup);
      setNomorRumah(editingPayment.nomorRumah);
      setRt(editingPayment.rt);
      setNama(isPlaceholderNama(editingPayment.nama) ? '' : editingPayment.nama);
      setTotalIuran(editingPayment.totalIuran);
      setSumbanganBarang(editingPayment.sumbanganBarang || '');
      setCatatan(editingPayment.catatan || '');
    } else {
      setBlokChoice('B1');
      setNomorRumah('');
      setRt('RT.09');
      setNama('');
      setTotalIuran(program.targetPerRumah);
      setSumbanganBarang('');
      setCatatan('');
    }
  }, [open, editingPayment, program.targetPerRumah]);

  if (!open) return null;

  const handleBlokChange = (code: string) => {
    setBlokChoice(code);
    setRt(getDefaultRtForBlok(code, nomorRumah));
  };

  const selectedBlockInfo = MABU_PARK_BLOCKS.find((b) => b.code === blokChoice);

  const sanitizedNominal = Number.isFinite(totalIuran) ? Math.max(0, totalIuran) : 0;
  const cleanBarang = sumbanganBarang.trim();
  const cleanNama = nama.trim() || PLACEHOLDER_NAMA_SENTINEL;
  const shouldClearKeterangan = sanitizedNominal <= 0 && isPlaceholderNama(cleanNama);
  const effectiveCatatan = shouldClearKeterangan ? '' : catatan.trim();
  const derivedStatus: StatusBayar =
    (sanitizedNominal >= program.targetPerRumah && program.targetPerRumah > 0) ||
    (sanitizedNominal === 0 && cleanBarang.length > 0)
      ? 'lunas'
      : sanitizedNominal > 0 || cleanBarang.length > 0
        ? 'sebagian'
        : 'belum';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!nomorRumah.trim()) {
      setError('Nomor rumah wajib diisi.');
      return;
    }
    if (isForbiddenHouseNumber(nomorRumah)) {
      setError('Sesuai denah Perumahan Mabu Park, pada tiap blok tidak ada nomor 13.');
      return;
    }
    setError(null);
    setConfirmStep(true);
  };

  const handleConfirmSave = async () => {
    const targetExistingId =
      editingPayment && !editingPayment.isPlaceholder ? editingPayment.id : null;

    setSaving(true);
    setError(null);
    try {
      await onSubmit(targetExistingId, {
        blokGroup: blokChoice.replace('-S', ''),
        nomorRumah: nomorRumah.trim(),
        rt,
        nama: cleanNama,
        statusBayar: derivedStatus,
        totalIuran: sanitizedNominal,
        sumbanganBarang: cleanBarang,
        partisipasi: shouldClearKeterangan ? [] : (editingPayment?.partisipasi ?? []),
        catatan: effectiveCatatan,
      });
      setConfirmStep(false);
      onClose();
    } catch {
      setError('Gagal menyimpan data warga. Pastikan akun Anda memiliki akses Ketua RT atau Bendahara.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141C17]/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white border border-[#DCE3DD] rounded-xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E6ECE7] flex items-center justify-between gap-4">
          <div>
            <h2 id="payment-modal-title" className="text-base font-semibold text-[#141C17]">
              {editingPayment
                ? `Edit Pembayaran · Blok ${formatDisplayBlok(editingPayment)}`
                : 'Tambah Data Warga'}
            </h2>
            <p className="text-xs text-[#5A6B60] mt-0.5">
              {program.nama} · Target {formatRupiah(program.targetPerRumah)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form"
            className="p-2 -mr-2 text-[#5A6B60] hover:text-[#141C17] hover:bg-[#F3F6F4] rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-[#FDF2F2] border border-[#EBCACA] text-xs text-[#B91C1C]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="pay-blok" className="block text-xs font-medium text-[#394A40]">
                Blok Perumahan
              </label>
              <select
                id="pay-blok"
                value={blokChoice}
                onChange={(e) => handleBlokChange(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-[#CED8D0] rounded-lg focus:border-[#166534] focus:outline-none"
              >
                <optgroup label="Wilayah RT. 09 (Utara)">
                  {MABU_PARK_BLOCKS.filter((b) => b.rt === 'RT.09').map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Wilayah RT. 10 (Selatan)">
                  {MABU_PARK_BLOCKS.filter((b) => b.rt === 'RT.10').map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.label}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pay-nomor" className="block text-xs font-medium text-[#394A40]">
                Nomor Rumah
              </label>
              <input
                id="pay-nomor"
                type="text"
                maxLength={10}
                value={nomorRumah}
                onChange={(e) => setNomorRumah(e.target.value)}
                placeholder="mis. 1, 11a, A1"
                required
                className="w-full h-10 px-3 text-sm font-mono bg-white border border-[#CED8D0] rounded-lg focus:border-[#166534] focus:outline-none"
              />
              {selectedBlockInfo && (
                <p className="text-[11px] text-[#5A6B60]">{selectedBlockInfo.nomorRingkas}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pay-rt" className="block text-xs font-medium text-[#394A40]">
                Wilayah RT
              </label>
              <select
                id="pay-rt"
                value={rt}
                onChange={(e) => setRt(e.target.value as RtZone)}
                className="w-full h-10 px-3 text-sm bg-white border border-[#CED8D0] rounded-lg focus:border-[#166534] focus:outline-none"
              >
                <option value="RT.09">RT. 09</option>
                <option value="RT.10">RT. 10</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pay-nama" className="block text-xs font-medium text-[#394A40]">
              Nama Warga / Kepala Keluarga
            </label>
            <input
              id="pay-nama"
              type="text"
              maxLength={80}
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              placeholder="Nama lengkap warga"
              className="w-full h-10 px-3 text-sm bg-white border border-[#CED8D0] rounded-lg focus:border-[#166534] focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="pay-nominal" className="block text-xs font-medium text-[#394A40]">
              Nominal Uang (Rp)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="group" aria-label="Pilihan nominal iuran">
              {IURAN_PRESETS.map((amount) => {
                const isSelected = totalIuran === amount;
                return (
                  <button
                    key={amount}
                    type="button"
                    onClick={() => setTotalIuran(amount)}
                    aria-pressed={isSelected}
                    className={`flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-mono tabular-nums rounded-lg border transition-colors ${
                      isSelected
                        ? 'bg-[#EEF6F0] border-[#166534] text-[#166534] font-semibold'
                        : 'bg-[#FAFBF9] border-[#D7E0DA] text-[#394A40] hover:border-[#9EB3A5] hover:bg-white'
                    }`}
                  >
                    {isSelected && <Check className="w-3 h-3 shrink-0" aria-hidden="true" />}
                    <span>{amount.toLocaleString('id-ID')}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  nominalInputRef.current?.focus();
                  nominalInputRef.current?.select();
                }}
                className="col-span-2 sm:col-span-4 flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border border-dashed border-[#C5D1C9] bg-white text-[#394A40] hover:border-[#166534] hover:text-[#166534] transition-colors"
              >
                <Pencil className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>Tulis manual</span>
              </button>
            </div>
            <input
              ref={nominalInputRef}
              id="pay-nominal"
              type="number"
              min={0}
              max={100000000}
              step={5000}
              value={totalIuran}
              onChange={(e) => {
                const val = Number.parseInt(e.target.value || '0', 10);
                setTotalIuran(Number.isNaN(val) ? 0 : val);
              }}
              className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-[#CED8D0] rounded-lg focus:border-[#166534] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pay-barang" className="block text-xs font-medium text-[#394A40]">
              Sumbangan Barang (Opsional)
            </label>
            <input
              id="pay-barang"
              type="text"
              maxLength={160}
              value={sumbanganBarang}
              onChange={(e) => setSumbanganBarang(e.target.value)}
              placeholder="mis. 2 dus air mineral, snack lomba, tenda"
              className="w-full h-10 px-3 text-sm bg-white border border-[#CED8D0] rounded-lg focus:border-[#166534] focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="pay-catatan" className="block text-xs font-medium text-[#394A40]">
              Keterangan (Opsional)
            </label>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Pilihan metode pembayaran">
              {KETERANGAN_OPTIONS.map((option) => {
                const isSelected = catatan.trim().toLowerCase() === option.toLowerCase();
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setCatatan(isSelected ? '' : option)}
                    aria-pressed={isSelected}
                    className={`flex items-center gap-2 px-3 py-2 text-left text-xs rounded-lg border transition-colors ${
                      isSelected
                        ? 'bg-[#EEF6F0] border-[#166534] text-[#166534] font-semibold'
                        : 'bg-[#FAFBF9] border-[#D7E0DA] text-[#394A40] hover:border-[#9EB3A5] hover:bg-white'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded border inline-flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-[#166534] border-[#166534] text-white'
                          : 'bg-white border-[#C5D1C9]'
                      }`}
                      aria-hidden="true"
                    >
                      {isSelected && <Check className="w-3 h-3" />}
                    </span>
                    <span className="leading-snug">{option}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  catatanInputRef.current?.focus();
                  catatanInputRef.current?.select();
                }}
                className="col-span-2 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-dashed border-[#C5D1C9] bg-white text-[#394A40] hover:border-[#166534] hover:text-[#166534] transition-colors"
              >
                <Pencil className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>Tulis manual</span>
              </button>
            </div>
            <input
              ref={catatanInputRef}
              id="pay-catatan"
              type="text"
              maxLength={200}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Tulis keterangan manual..."
              className="w-full h-10 px-3 text-sm bg-white border border-[#CED8D0] rounded-lg focus:border-[#166534] focus:outline-none"
            />
          </div>

          <div className="pt-3 border-t border-[#E6ECE7] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#394A40] bg-white border border-[#CED8D0] hover:bg-[#F3F6F4] rounded-lg transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 rounded-lg transition-colors"
            >
              {saving ? 'Menyimpan...' : editingPayment ? 'Simpan Perubahan' : 'Simpan Warga'}
            </button>
          </div>
        </form>
      </div>

      {confirmStep && (
        <div
          className="fixed inset-0 z-[60] bg-[#111A15]/45 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-confirm-iuran-title"
          onClick={(e) => {
            e.stopPropagation();
            if (!saving) setConfirmStep(false);
          }}
        >
          <div
            className="w-full max-w-sm bg-white border border-[#DFE6E1] rounded-2xl shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#E8EEEA]">
              <h3 id="modal-confirm-iuran-title" className="text-base font-bold text-[#111A15]">
                Konfirmasi Iuran Warga
              </h3>
              <p className="text-xs text-[#5A6B60] mt-0.5">
                Pastikan nominal dan data sudah sesuai sebelum disimpan.
              </p>
            </div>

            <div className="p-5 space-y-3 text-xs">
              {error && (
                <div className="p-2.5 rounded-lg bg-[#FDF2F2] border border-[#EBCACA] text-[#B91C1C]">
                  {error}
                </div>
              )}

              <div className="p-3.5 rounded-xl bg-[#FAFBF9] border border-[#E6ECE7] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#5A6B60]">Blok / RT</span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-[#FBF5E4] border border-[#E0CFA4] font-mono font-bold text-[#5C3D0A]">
                      {`${blokChoice.replace('-S', '')}${nomorRumah.trim()}`}
                    </span>
                    <span className="text-[#5A6B60] font-medium">{rt}</span>
                  </span>
                </div>

                {nama.trim() && (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[#5A6B60] shrink-0">Nama Warga</span>
                    <span className="font-semibold text-[#111A15] text-right truncate">
                      {nama.trim()}
                    </span>
                  </div>
                )}

                <div className="pt-2 border-t border-[#E8EEEA] flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#111A15]">Nominal Iuran</span>
                  <span className="text-base font-mono font-bold tabular-nums text-[#166534]">
                    {formatRupiah(sanitizedNominal)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#5A6B60]">Status</span>
                  <span
                    className={`px-2 py-0.5 rounded-md border font-semibold ${
                      derivedStatus === 'lunas'
                        ? 'bg-[#EEF6F0] text-[#15803D] border-[#C6DACA]'
                        : derivedStatus === 'sebagian'
                          ? 'bg-[#FFF8EB] text-[#B45309] border-[#EDD5A6]'
                          : 'bg-[#FDF2F2] text-[#B91C1C] border-[#EBCACA]'
                    }`}
                  >
                    {derivedStatus === 'lunas'
                      ? 'Lunas'
                      : derivedStatus === 'sebagian'
                        ? 'Sebagian'
                        : 'Belum Bayar'}
                  </span>
                </div>

                {cleanBarang && (
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-[#5A6B60] shrink-0">Barang</span>
                    <span className="font-medium text-[#166534] text-right">{cleanBarang}</span>
                  </div>
                )}

                {effectiveCatatan && (
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-[#5A6B60] shrink-0">Keterangan</span>
                    <span className="text-[#394A40] text-right">{effectiveCatatan}</span>
                  </div>
                )}
              </div>

              {editingPayment?.statusBayar === 'belum' && derivedStatus !== 'belum' && (
                <p className="text-[11px] leading-relaxed text-[#4D5E53] bg-[#F4F9F5] border border-[#D4E6D9] rounded-lg px-3 py-2">
                  Belum tersimpan. Setelah klik <strong>OK</strong>, data warga ini akan berpindah
                  ke daftar <strong>Sudah Bayar</strong>.
                </p>
              )}
            </div>

            <div className="px-5 py-3.5 bg-[#FAFBF9] border-t border-[#E8EEEA] flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmStep(false)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#394A40] bg-white border border-[#CED8D0] hover:bg-[#F3F6F4] hover:border-[#9EB3A5] disabled:opacity-50 rounded-xl transition-colors"
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleConfirmSave()}
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 rounded-xl transition-colors"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{saving ? 'Menyimpan...' : 'OK'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
