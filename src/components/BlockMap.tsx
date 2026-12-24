import { useState } from 'react';
import { Maximize2, X } from 'lucide-react';
import {
  DuesProgram,
  MABU_PARK_BLOCKS,
  MABU_PARK_DENAH,
  ResidentPayment,
  RtZone,
} from '../data/wargaData';

interface BlockMapProps {
  program: DuesProgram;
  payments: ResidentPayment[];
  activeBlokGroup: string;
  onSelectBlokGroup: (blokGroup: string, rt: RtZone) => void;
}

export function BlockMap({
  program,
  payments,
  activeBlokGroup,
  onSelectBlokGroup,
}: BlockMapProps) {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [zoneView, setZoneView] = useState<'semua' | RtZone>('semua');

  const blocksRt09 = MABU_PARK_BLOCKS.filter((b) => b.rt === 'RT.09');
  const blocksRt10 = MABU_PARK_BLOCKS.filter((b) => b.rt === 'RT.10');

  const handleSelectBlock = (rawCode: string, rt: RtZone) => {
    const cleanCode = rawCode.replace('-S', '');
    onSelectBlokGroup(activeBlokGroup === cleanCode ? 'semua' : cleanCode, rt);
    const el = document.getElementById('daftar-warga');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const renderBlockGrid = (
    title: string,
    subtitle: string,
    blocks: typeof MABU_PARK_BLOCKS,
  ) => (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-bold text-[#111A15]">{title}</h3>
        <span className="text-xs text-[#5A6B60]">{subtitle}</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 gap-2.5">
        {blocks.map((item) => {
          const cleanCode = item.code.replace('-S', '');
          const members = payments.filter(
            (p) => p.blokGroup === cleanCode && p.rt === item.rt,
          );
          const lunasCount = members.filter((m) => m.statusBayar === 'lunas').length;
          const totalCount = members.length;
          const ratio = totalCount > 0 ? Math.round((lunasCount / totalCount) * 100) : 0;
          const isSelected = activeBlokGroup === cleanCode;

          const surfaceClass = isSelected
            ? 'bg-[#EEF6F0] border-[#166534] ring-1 ring-[#166534]'
            : totalCount > 0 && lunasCount === totalCount
              ? 'bg-[#F4FAF6] border-[#BBD9C4] hover:border-[#15803D]'
              : totalCount > 0
                ? 'bg-[#FDFBF5] border-[#E4D5B2] hover:border-[#B45309]'
                : 'bg-[#FAFBF9] border-[#E3E9E4] hover:border-[#A8BBAE]';

          return (
            <button
              key={`${item.rt}-${item.code}`}
              type="button"
              onClick={() => handleSelectBlock(item.code, item.rt)}
              className={`min-w-0 w-full p-3 rounded-xl border text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534] ${surfaceClass}`}
            >
              <div className="flex items-baseline justify-between gap-1 min-w-0">
                <span className="text-xs font-bold font-mono text-[#111A15]">
                  Blok {cleanCode}
                </span>
                <span className="text-[10px] text-[#68796E] truncate">
                  {item.jenis === 'Komersil'
                    ? `Komersil · ${item.estimasiUnit}`
                    : `${item.estimasiUnit} kav`}
                </span>
              </div>
              <p className="mt-0.5 text-[10px] text-[#5A6B60] truncate" title={item.nomorRingkas}>
                {item.nomorRingkas}
              </p>

              <div className="mt-2 space-y-1.5">
                <p className="text-[11px] font-mono tabular-nums text-[#394A40]">
                  {totalCount > 0 ? (
                    <>
                      <span className="font-semibold text-[#15803D]">{lunasCount}</span>
                      <span> / {totalCount} lunas</span>
                    </>
                  ) : (
                    <span className="text-[#87968C]">Belum terdata</span>
                  )}
                </p>
                <div className="h-1 w-full bg-[#E6ECE7] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      totalCount === 0
                        ? 'bg-transparent'
                        : ratio === 100
                          ? 'bg-[#15803D]'
                          : 'bg-[#D97706]'
                    }`}
                    style={{ width: `${ratio}%` }}
                  />
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <section
      id="peta-blok"
      aria-labelledby="peta-blok-heading"
      className="scroll-mt-6 min-w-0 w-full space-y-4"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h2 id="peta-blok-heading" className="text-xl font-bold tracking-tight text-[#111A15]">
            Denah &amp; Daftar Blok Perumahan Mabu Park
          </h2>
          <p className="mt-1 text-sm text-[#5A6B60]">
            Jl. Maulana Hasanudin, Desa Aweh, Kec. Kalanganyar, Lebak — 42312. Pilih blok untuk menyaring daftar warga {program.labelSingkat}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
          {/* Segmented RT Zone Switcher */}
          <div
            role="group"
            aria-label="Pilih wilayah blok"
            className="inline-flex items-center p-1 bg-[#E7EEE9] rounded-xl"
          >
            {(
              [
                { value: 'semua', label: 'Semua' },
                { value: 'RT.09', label: 'RT. 09' },
                { value: 'RT.10', label: 'RT. 10' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setZoneView(opt.value)}
                aria-pressed={zoneView === opt.value}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap ${
                  zoneView === opt.value
                    ? 'bg-white text-[#111A15] shadow-xs'
                    : 'text-[#4D5E53] hover:text-[#111A15]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#111A15] bg-white border border-[#CED8D0] hover:border-[#9EB3A5] rounded-xl transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534]"
          >
            <Maximize2 className="w-3.5 h-3.5 text-[#166534]" aria-hidden="true" />
            <span>Perbesar Denah</span>
          </button>
        </div>
      </div>

      {/* Site Plan Image + Official RT.09 / RT.10 Block Directory */}
      <div className="mabu-surface rounded-2xl overflow-hidden w-full min-w-0">
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#E8EEEA]">
          {/* Official Denah Image */}
          <div className="lg:col-span-5 min-w-0 p-4 sm:p-6 flex flex-col justify-between gap-4 bg-[#FAFBF9]">
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              className="group relative w-full rounded-xl overflow-hidden border border-[#DCE3DD] bg-[#EFF3F0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534]"
            >
              <img
                src={MABU_PARK_DENAH}
                alt="Denah Perumahan Mabu Park RT. 09 dan RT. 10, Jl. Maulana Hasanudin Desa Aweh, Kalanganyar Lebak"
                referrerPolicy="no-referrer"
                className="w-full h-auto object-contain block group-hover:scale-[1.015] transition-transform duration-200"
              />
              <span className="sr-only">Klik untuk memperbesar denah perumahan Mabu Park</span>
            </button>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-[#5A6B60]">
              <span>Garis merah: batas RT. 09 &amp; RT. 10</span>
              <span className="text-[#6B4F9E] font-medium">Ungu: Komersil</span>
              <span className="w-full text-[11px] text-[#4D5E53] font-medium">
                Catatan denah: Pada setiap blok tidak ada nomor 13.
              </span>
            </div>
          </div>

          {/* Interactive Official Block List */}
          <div className="lg:col-span-7 min-w-0 p-4 sm:p-6 space-y-6">
            {(zoneView === 'semua' || zoneView === 'RT.09') &&
              renderBlockGrid(
                'Wilayah RT. 09 (Utara)',
                `${blocksRt09.length} blok · Area Masjid, Hunian & Komersil`,
                blocksRt09,
              )}

            {zoneView === 'semua' && (
              <div className="border-t border-dashed border-[#D6B4B4]" />
            )}

            {(zoneView === 'semua' || zoneView === 'RT.10') &&
              renderBlockGrid(
                'Wilayah RT. 10 (Selatan)',
                `${blocksRt10.length} blok · Selatan Garis Merah Batas RT`,
                blocksRt10,
              )}
          </div>
        </div>
      </div>

      {/* Fullscreen Denah Lightbox */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#111A15]/80 backdrop-blur-xs p-4 sm:p-8 flex items-center justify-center"
          role="dialog"
          aria-modal="true"
          aria-label="Denah Perumahan Mabu Park ukuran penuh"
          onClick={() => setLightboxOpen(false)}
        >
          <div
            className="relative max-w-4xl max-h-full w-full bg-white rounded-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#E6ECE7] flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-[#111A15]">
                  Denah Perumahan Mabu Park (RT. 09 – 10)
                </h3>
                <p className="text-xs text-[#5A6B60]">
                  Jl. Maulana Hasanudin Perum, Mabu Park Desa Aweh, Kec. Kalanganyar Lebak - 42312
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label="Tutup denah"
                className="p-2 text-[#5A6B60] hover:text-[#111A15] hover:bg-[#F3F6F4] rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-auto p-4 bg-[#F6F8F6] flex justify-center">
              <img
                src={MABU_PARK_DENAH}
                alt="Denah Perumahan Mabu Park RT. 09 dan RT. 10"
                referrerPolicy="no-referrer"
                className="max-h-[80vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
