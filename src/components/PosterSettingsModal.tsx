import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Check, Image as ImageIcon, RotateCcw, X } from 'lucide-react';
import {
  DEFAULT_POSTER_LABEL,
  DuesProgram,
  MABU_PARK_LOGO,
  POSTER_THEME_OPTIONS,
  PosterThemeChoice,
  ProgramThemeKey,
  getProgramTheme,
  isValidPosterBgUrl,
} from '../data/wargaData';
import { ProgramPosterInput } from '../hooks/useMabuParkData';
import { renderUnbrokenText } from '../utils/formatText';

const MONTH_OPTIONS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

const YEAR_OPTIONS = ['2025', '2026', '2027', '2028', '2029', '2030'] as const;

interface PosterSettingsModalProps {
  open: boolean;
  program: DuesProgram;
  themeBackdrops: Record<ProgramThemeKey, string>;
  onClose: () => void;
  onSave: (programId: string, input: ProgramPosterInput) => Promise<void>;
}

export function PosterSettingsModal({
  open,
  program,
  themeBackdrops,
  onClose,
  onSave,
}: PosterSettingsModalProps) {
  const [posterLabel, setPosterLabel] = useState(DEFAULT_POSTER_LABEL);
  const [periode, setPeriode] = useState('');
  const [nama, setNama] = useState('');
  const [posterTheme, setPosterTheme] = useState<PosterThemeChoice>('auto');
  const [posterBgUrl, setPosterBgUrl] = useState('');
  const [customImgError, setCustomImgError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPosterLabel(program.posterLabel?.trim() || DEFAULT_POSTER_LABEL);
    setPeriode(program.periode || '');
    setNama(program.nama || '');
    setPosterTheme(program.posterTheme || 'auto');
    setPosterBgUrl(program.posterBgUrl || '');
    setCustomImgError(false);
    setError(null);
  }, [open, program]);

  useEffect(() => {
    setCustomImgError(false);
  }, [posterBgUrl]);

  const previewTheme = useMemo(
    () => getProgramTheme({ nama, posterTheme }),
    [nama, posterTheme],
  );

  const selectedQuickMonth = useMemo(() => {
    const lower = periode.toLowerCase();
    return MONTH_OPTIONS.find((m) => lower.includes(m.toLowerCase())) || '';
  }, [periode]);

  const selectedQuickYear = useMemo(() => {
    return YEAR_OPTIONS.find((y) => periode.includes(y)) || '';
  }, [periode]);

  if (!open) return null;

  const trimmedCustomUrl = posterBgUrl.trim();
  const customUrlValid = isValidPosterBgUrl(trimmedCustomUrl);
  const activePreviewBg =
    trimmedCustomUrl && customUrlValid && !customImgError
      ? trimmedCustomUrl
      : themeBackdrops[previewTheme.key];

  const handleQuickPeriodChange = (nextMonth: string, nextYear: string) => {
    if (!nextMonth && !nextYear) return;
    const m = nextMonth || selectedQuickMonth || MONTH_OPTIONS[new Date().getMonth()];
    const y = nextYear || selectedQuickYear || String(new Date().getFullYear());
    setPeriode(`${m} ${y}`);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanNama = nama.trim();
    const cleanPeriode = periode.trim();
    const cleanLabel = posterLabel.trim() || DEFAULT_POSTER_LABEL;
    const cleanBgUrl = posterBgUrl.trim();

    if (cleanNama.length < 2) {
      setError('Judul program minimal 2 karakter.');
      return;
    }
    if (cleanPeriode.length < 2) {
      setError('Bulan & tahun minimal 2 karakter.');
      return;
    }
    if (!isValidPosterBgUrl(cleanBgUrl)) {
      setError('URL gambar background harus diawali https://, http://, atau /assets/.');
      return;
    }

    setSaving(true);
    try {
      await onSave(program.id, {
        nama: cleanNama,
        posterLabel: cleanLabel,
        periode: cleanPeriode,
        posterTheme,
        posterBgUrl: cleanBgUrl,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan poster.');
    } finally {
      setSaving(false);
    }
  };

  const autoKey = getProgramTheme({ nama, posterTheme: 'auto' }).key;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#111A15]/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="poster-settings-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white border border-[#DCE5DE] rounded-2xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E6ECE7] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 id="poster-settings-title" className="text-base font-bold text-[#111A15]">
              Atur Teks &amp; Background Poster
            </h2>
            <p className="text-xs text-[#5A6B60] mt-0.5">
              Ubah teks atas, bulan &amp; tahun, judul, atau latar poster kapan saja.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan poster"
            className="p-2 rounded-xl text-[#5A6B60] hover:text-[#111A15] hover:bg-[#F2F6F3] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Form */}
        <form onSubmit={(e) => void handleSubmit(e)} className="overflow-y-auto flex-1">
          <div className="p-5 space-y-5">
            {/* Live Preview */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5A6B60]">
                Pratinjau Langsung
              </p>
              <div
                data-poster-theme={previewTheme.key}
                className="mabu-poster-card w-full min-h-[170px] flex items-center justify-center"
              >
                <img
                  src={activePreviewBg}
                  alt="Pratinjau background poster"
                  referrerPolicy="no-referrer"
                  onError={() => {
                    if (trimmedCustomUrl) setCustomImgError(true);
                  }}
                  className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-center"
                />
                <div aria-hidden="true" className="mabu-poster-overlay pointer-events-none absolute inset-0" />
                <div
                  aria-hidden="true"
                  className="mabu-poster-inner-frame pointer-events-none absolute inset-2 rounded-[1rem]"
                />
                <div className="relative z-10 px-4 py-6 flex flex-col items-center text-center gap-2.5">
                  <img
                    src={MABU_PARK_LOGO}
                    alt=""
                    className="mabu-poster-logo-3d w-12 h-12 rounded-full object-contain bg-white/95 p-0.5 ring-2 ring-white"
                  />
                  <div className="mabu-poster-eyebrow-3d inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 px-3 py-0.5 rounded-full text-[11px] font-bold tracking-wide">
                    <span>{posterLabel.trim() || DEFAULT_POSTER_LABEL}</span>
                    {periode.trim() && (
                      <>
                        <span aria-hidden="true" className="opacity-70">&middot;</span>
                        <span>{periode.trim()}</span>
                      </>
                    )}
                  </div>
                  <p className="mabu-poster-title-3d text-lg sm:text-2xl font-extrabold leading-tight max-w-lg text-balance">
                    {renderUnbrokenText(nama.trim() || 'Judul Program')}
                  </p>
                </div>
              </div>
              {trimmedCustomUrl && customImgError && (
                <p className="text-[11px] text-[#B45309]">
                  Gambar dari URL tersebut gagal dimuat, pratinjau memakai tema latar bawaan.
                </p>
              )}
            </div>

            {/* Eyebrow Text (same row with Month & Year) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="poster-label-input" className="text-xs font-semibold text-[#111A15]">
                    Teks Atas Poster
                  </label>
                  {posterLabel.trim() !== DEFAULT_POSTER_LABEL && (
                    <button
                      type="button"
                      onClick={() => setPosterLabel(DEFAULT_POSTER_LABEL)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#166534] hover:underline"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Default
                    </button>
                  )}
                </div>
                <input
                  id="poster-label-input"
                  type="text"
                  maxLength={80}
                  value={posterLabel}
                  onChange={(e) => setPosterLabel(e.target.value)}
                  placeholder={DEFAULT_POSTER_LABEL}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#CED8D0] focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15 rounded-xl outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="poster-period-input" className="text-xs font-semibold text-[#111A15]">
                  Bulan &amp; Tahun (Satu Kolom)
                </label>
                <input
                  id="poster-period-input"
                  type="text"
                  required
                  maxLength={50}
                  value={periode}
                  onChange={(e) => setPeriode(e.target.value)}
                  placeholder="Contoh: Desember 2026"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#CED8D0] focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15 rounded-xl outline-none"
                />
                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <select
                    aria-label="Pilih bulan cepat"
                    value={selectedQuickMonth}
                    onChange={(e) => handleQuickPeriodChange(e.target.value, selectedQuickYear)}
                    className="px-2.5 py-1.5 text-xs bg-[#F6F9F7] border border-[#DCE5DE] rounded-lg text-[#394A40] focus:border-[#166534] outline-none"
                  >
                    <option value="">Pilih Bulan…</option>
                    {MONTH_OPTIONS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Pilih tahun cepat"
                    value={selectedQuickYear}
                    onChange={(e) => handleQuickPeriodChange(selectedQuickMonth, e.target.value)}
                    className="px-2.5 py-1.5 text-xs bg-[#F6F9F7] border border-[#DCE5DE] rounded-lg text-[#394A40] focus:border-[#166534] outline-none"
                  >
                    <option value="">Pilih Tahun…</option>
                    {YEAR_OPTIONS.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Program Title */}
            <div className="space-y-1.5">
              <label htmlFor="poster-title-input" className="text-xs font-semibold text-[#111A15]">
                Judul Program
              </label>
              <input
                id="poster-title-input"
                type="text"
                required
                maxLength={100}
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                placeholder="Nama program iuran warga"
                className="w-full px-3 py-2 text-sm bg-white border border-[#CED8D0] focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15 rounded-xl outline-none"
              />
            </div>

            {/* Preset Background & 3D Theme Picker */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#111A15]">
                Pilih Background &amp; Tema 3D
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {POSTER_THEME_OPTIONS.map((opt) => {
                  const isSelected = posterTheme === opt.key;
                  const thumbSrc =
                    opt.key === 'auto' ? themeBackdrops[autoKey] : themeBackdrops[opt.key];
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => {
                        setPosterTheme(opt.key);
                        setPosterBgUrl('');
                      }}
                      className={`group relative rounded-xl overflow-hidden border-2 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534] ${
                        isSelected && !trimmedCustomUrl
                          ? 'border-[#166534] ring-2 ring-[#166534]/20'
                          : 'border-[#DCE5DE] hover:border-[#9EB5A5]'
                      }`}
                    >
                      <div className="relative h-16 w-full overflow-hidden bg-[#111A15]">
                        <img
                          src={thumbSrc}
                          alt={opt.label}
                          className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                        {isSelected && !trimmedCustomUrl && (
                          <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#15803D] text-white flex items-center justify-center shadow">
                            <Check className="w-3 h-3" strokeWidth={3} />
                          </span>
                        )}
                      </div>
                      <div className="px-2.5 py-2 bg-white">
                        <p className="text-xs font-bold text-[#111A15] leading-tight">{opt.label}</p>
                        <p className="text-[10px] text-[#5A6B60] leading-tight mt-0.5 truncate">
                          {opt.shortDesc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Custom Background URL */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="poster-bg-url-input"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111A15]"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-[#166534]" />
                  <span>URL Gambar Background Kustom (Opsional)</span>
                </label>
                {posterBgUrl && (
                  <button
                    type="button"
                    onClick={() => setPosterBgUrl('')}
                    className="text-[11px] font-medium text-[#B91C1C] hover:underline"
                  >
                    Hapus URL
                  </button>
                )}
              </div>
              <input
                id="poster-bg-url-input"
                type="text"
                maxLength={2000}
                value={posterBgUrl}
                onChange={(e) => setPosterBgUrl(e.target.value)}
                placeholder="https://contoh.com/foto-latar.jpg atau /assets/..."
                className={`w-full px-3 py-2 text-xs font-mono bg-white border rounded-xl outline-none focus:ring-2 ${
                  trimmedCustomUrl && !customUrlValid
                    ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-[#DC2626]/15'
                    : 'border-[#CED8D0] focus:border-[#166534] focus:ring-[#166534]/15'
                }`}
              />
              <p className="text-[11px] text-[#5A6B60]">
                Kosongkan untuk memakai background tema pilihan di atas. Mendukung tautan{' '}
                <code className="text-[10px] bg-[#F2F6F3] px-1 py-0.5 rounded">https://</code>.
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-[#FDF2F2] border border-[#EBCACA] text-xs font-medium text-[#B91C1C]">
                {error}
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="px-5 py-3.5 border-t border-[#E6ECE7] bg-[#F8FAF8] flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 text-xs font-medium text-[#394A40] bg-white border border-[#CED8D0] hover:bg-[#F2F6F3] rounded-xl transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 rounded-xl transition-colors"
            >
              {saving ? 'Menyimpan…' : 'Simpan Poster'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
