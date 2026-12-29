import {
  DuesProgram,
  ResidentPayment,
  RtZone,
  StatusFilter,
  formatRupiah,
} from '../data/wargaData';

interface SummaryStripProps {
  program: DuesProgram;
  payments: ResidentPayment[];
  activeRtFilter: 'semua' | RtZone;
  activeStatusFilter: StatusFilter;
  onSelectRt: (rt: 'semua' | RtZone) => void;
  onSelectStatus: (status: StatusFilter) => void;
}

export function SummaryStrip({
  program,
  payments,
  activeRtFilter,
  activeStatusFilter,
  onSelectRt,
  onSelectStatus,
}: SummaryStripProps) {
  const totalRumah = payments.length;
  const totalTarget = totalRumah * program.targetPerRumah;
  const totalTerkumpul = payments.reduce((sum, w) => sum + w.totalIuran, 0);
  const persenTerkumpul =
    totalTarget > 0 ? Math.min(100, Math.round((totalTerkumpul / totalTarget) * 1000) / 10) : 0;

  const jumlahLunas = payments.filter((w) => w.statusBayar === 'lunas').length;
  const jumlahSebagian = payments.filter((w) => w.statusBayar === 'sebagian').length;
  const jumlahBelum = payments.filter((w) => w.statusBayar === 'belum').length;

  const pctLunas = totalRumah > 0 ? (jumlahLunas / totalRumah) * 100 : 0;
  const pctSebagian = totalRumah > 0 ? (jumlahSebagian / totalRumah) * 100 : 0;
  const pctBelum = totalRumah > 0 ? (jumlahBelum / totalRumah) * 100 : 0;

  const rataRata = totalRumah > 0 ? Math.round(totalTerkumpul / totalRumah) : 0;
  const wargaAktifPartisipasi = payments.filter((w) => w.partisipasi.length > 0).length;
  const persenPartisipasi =
    totalRumah > 0 ? Math.round((wargaAktifPartisipasi / totalRumah) * 100) : 0;

  let totalQrisMushola = 0;
  let countQrisMushola = 0;
  let totalMukholis = 0;
  let countMukholis = 0;
  let totalTunai = 0;
  let countTunai = 0;

  for (const w of payments) {
    if (w.totalIuran <= 0) continue;
    const note = [w.catatan || '', ...(w.partisipasi || [])].join(' ').toLowerCase();
    const hasQris = note.includes('qris');
    const isMushola = note.includes('mushola') || note.includes('musholla');
    if (hasQris && isMushola) {
      totalQrisMushola += w.totalIuran;
      countQrisMushola += 1;
    } else if (hasQris || note.includes('mukholis')) {
      totalMukholis += w.totalIuran;
      countMukholis += 1;
    } else if (note.includes('tunai') || note.includes('cash')) {
      totalTunai += w.totalIuran;
      countTunai += 1;
    }
  }

  const rtStats = (
    [
      { rt: 'RT.09' as RtZone, wilayah: 'Utara · Blok A1–D, F–J' },
      { rt: 'RT.10' as RtZone, wilayah: 'Selatan · Blok E, I (genap), K–W' },
    ] as const
  ).map((item) => {
    const members = payments.filter((w) => w.rt === item.rt);
    const terkumpul = members.reduce((sum, w) => sum + w.totalIuran, 0);
    const target = members.length * program.targetPerRumah;
    const persen = target > 0 ? Math.min(100, Math.round((terkumpul / target) * 100)) : 0;
    const lunas = members.filter((w) => w.statusBayar === 'lunas').length;
    const aktif = members.filter((w) => w.partisipasi.length > 0).length;
    return {
      ...item,
      count: members.length,
      terkumpul,
      target,
      persen,
      lunas,
      aktif,
    };
  });

  const scrollToLedger = () => {
    const el = document.getElementById('daftar-warga');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // SVG Donut ring geometry
  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - persenTerkumpul / 100);

  return (
    <section
      id="ringkasan"
      aria-label={`Ringkasan ${program.nama}`}
      className="scroll-mt-6 min-w-0 w-full space-y-5"
    >
      {/* Main Executive Overview Surface */}
      <div className="mabu-surface rounded-2xl overflow-hidden w-full min-w-0">
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#E8EEEA]">
          {/* Left Focal Anchor: Collection Ring + Exact Totals */}
          <div className="lg:col-span-5 min-w-0 p-5 sm:p-7 flex items-center gap-4 sm:gap-6">
            <div className="relative w-24 h-24 sm:w-28 sm:h-28 shrink-0">
              <svg
                viewBox="0 0 100 100"
                className="w-full h-full -rotate-90"
                aria-hidden="true"
              >
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke="#E8EFEA"
                  strokeWidth="8.5"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke="#15803D"
                  strokeWidth="8.5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-[stroke-dashoffset] duration-500 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#111A15]">
                  {Math.round(persenTerkumpul)}%
                </span>
                <span className="text-[10px] font-medium text-[#5A6B60]">Tercapai</span>
              </div>
            </div>

            <div className="min-w-0 space-y-1.5">
              <p className="text-xs font-medium text-[#4D5E53]">Total Dana Terkumpul</p>
              <p className="text-xl sm:text-3xl font-bold tracking-tight font-mono tabular-nums text-[#111A15] break-words">
                {formatRupiah(totalTerkumpul)}
              </p>
            </div>
          </div>

          {/* Right Metrics & Interactive Status Breakdown */}
          <div className="lg:col-span-7 min-w-0 p-5 sm:p-7 flex flex-col justify-between gap-6">
            {/* 3 crisp numeric columns */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              <div className="space-y-1">
                <p className="text-xs font-medium text-[#5A6B60]">Warga Lunas</p>
                <p className="text-xl font-bold font-mono tabular-nums text-[#111A15]">
                  {jumlahLunas}
                  <span className="text-sm font-normal text-[#68796E]"> / {totalRumah}</span>
                </p>
                <p className="text-xs text-[#5A6B60] tabular-nums">
                  {totalRumah > 0 ? Math.round(pctLunas) : 0}% rumah lunas
                </p>
              </div>

              <div className="space-y-1">
                <p className="text-xs font-medium text-[#5A6B60]">Target per Rumah</p>
                <p className="text-xl font-bold font-mono tabular-nums text-[#111A15]">
                  {formatRupiah(program.targetPerRumah)}
                </p>
                <p className="text-xs text-[#5A6B60] tabular-nums">
                  Rata-rata {formatRupiah(rataRata)}
                </p>
              </div>

              <div className="space-y-1">
                <p className="text-xs font-medium text-[#5A6B60]">Partisipasi Warga</p>
                <p className="text-xl font-bold font-mono tabular-nums text-[#111A15]">
                  {wargaAktifPartisipasi}
                  <span className="text-sm font-normal text-[#68796E]"> / {totalRumah}</span>
                </p>
                <p className="text-xs text-[#15803D] font-medium tabular-nums">
                  {persenPartisipasi}% aktif membantu
                </p>
              </div>
            </div>

            {/* Interactive Stacked Payment Proportion Bar */}
            <div className="space-y-2.5 pt-4 border-t border-[#EEF2EF]">
              <div className="flex h-2.5 w-full rounded-full overflow-hidden bg-[#EEF2EF] gap-0.5">
                {pctLunas > 0 && (
                  <button
                    type="button"
                    aria-label={`Saring ${jumlahLunas} warga lunas`}
                    onClick={() => {
                      onSelectStatus(activeStatusFilter === 'lunas' ? 'semua' : 'lunas');
                      scrollToLedger();
                    }}
                    className="h-full bg-[#15803D] hover:opacity-85 transition-opacity"
                    style={{ width: `${pctLunas}%` }}
                  />
                )}
                {pctSebagian > 0 && (
                  <button
                    type="button"
                    aria-label={`Saring ${jumlahSebagian} warga bayar sebagian`}
                    onClick={() => {
                      onSelectStatus(activeStatusFilter === 'sebagian' ? 'semua' : 'sebagian');
                      scrollToLedger();
                    }}
                    className="h-full bg-[#D97706] hover:opacity-85 transition-opacity"
                    style={{ width: `${pctSebagian}%` }}
                  />
                )}
                {pctBelum > 0 && (
                  <button
                    type="button"
                    aria-label={`Saring ${jumlahBelum} warga belum bayar`}
                    onClick={() => {
                      onSelectStatus(activeStatusFilter === 'belum' ? 'semua' : 'belum');
                      scrollToLedger();
                    }}
                    className="h-full bg-[#DC2626] hover:opacity-85 transition-opacity"
                    style={{ width: `${pctBelum}%` }}
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A6B60] tabular-nums">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectStatus(activeStatusFilter === 'lunas' ? 'semua' : 'lunas');
                      scrollToLedger();
                    }}
                    className={`hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534] rounded ${
                      activeStatusFilter === 'lunas'
                        ? 'font-semibold text-[#15803D] underline'
                        : 'font-medium text-[#15803D]'
                    }`}
                  >
                    {jumlahLunas} Lunas
                  </button>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectStatus(activeStatusFilter === 'sebagian' ? 'semua' : 'sebagian');
                      scrollToLedger();
                    }}
                    className={`hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534] rounded ${
                      activeStatusFilter === 'sebagian'
                        ? 'font-semibold text-[#B45309] underline'
                        : 'font-medium text-[#B45309]'
                    }`}
                  >
                    {jumlahSebagian} Sebagian
                  </button>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectStatus(activeStatusFilter === 'belum' ? 'semua' : 'belum');
                      scrollToLedger();
                    }}
                    className={`hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534] rounded ${
                      activeStatusFilter === 'belum'
                        ? 'font-semibold text-[#B91C1C] underline'
                        : 'font-medium text-[#B91C1C]'
                    }`}
                  >
                    {jumlahBelum} Belum Bayar
                  </button>
                </div>
                <span className="text-[11px] text-[#78897E]">Klik status untuk menyaring daftar</span>
              </div>
            </div>
          </div>
        </div>

        {/* Rincian Total Transfer QRIS & Tunai */}
        <div className="border-t border-[#E8EEEA] bg-[#F8FAF8]/80 grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#E8EEEA]">
          <div className="px-5 py-4 sm:px-6 flex items-center justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#166534]">TF QRIS Mushola</p>
              <p className="text-[11px] text-[#5A6B60] tabular-nums">
                {countQrisMushola} warga transfer
              </p>
            </div>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#111A15] whitespace-nowrap">
              {formatRupiah(totalQrisMushola)}
            </p>
          </div>

          <div className="px-5 py-4 sm:px-6 flex items-center justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#4D5E53]">M.Mukholis</p>
              <p className="text-[11px] text-[#5A6B60] tabular-nums">
                {countMukholis} warga transfer
              </p>
            </div>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#111A15] whitespace-nowrap">
              {formatRupiah(totalMukholis)}
            </p>
          </div>

          <div className="px-5 py-4 sm:px-6 flex items-center justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#8A5A10]">Tunai</p>
              <p className="text-[11px] text-[#5A6B60] tabular-nums">
                {countTunai} warga tunai
              </p>
            </div>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#111A15] whitespace-nowrap">
              {formatRupiah(totalTunai)}
            </p>
          </div>
        </div>
      </div>

      {/* RT. 09 vs RT. 10 Comparison Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {rtStats.map((stat) => {
          const isSelected = activeRtFilter === stat.rt;
          return (
            <button
              key={stat.rt}
              type="button"
              onClick={() => {
                onSelectRt(isSelected ? 'semua' : stat.rt);
                scrollToLedger();
              }}
              className={`min-w-0 w-full text-left p-5 sm:p-6 rounded-2xl border transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534] ${
                isSelected
                  ? 'bg-[#EEF6F0] border-[#166534] shadow-xs'
                  : 'mabu-surface hover:border-[#A8BBAE]'
              }`}
            >
              <div className="flex items-start justify-between gap-3 sm:gap-4 min-w-0">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <h2 className="text-base font-bold text-[#111A15]">{stat.rt}</h2>
                    <span className="text-xs text-[#5A6B60]">{stat.wilayah}</span>
                  </div>
                  <p className="text-xs text-[#5A6B60] tabular-nums">
                    {stat.lunas} dari {stat.count} rumah lunas · {stat.aktif} rumah berpartisipasi
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-lg font-bold font-mono tabular-nums text-[#111A15]">
                    {formatRupiah(stat.terkumpul)}
                  </p>
                  <p className="text-xs font-mono tabular-nums text-[#15803D] font-semibold">
                    {stat.persen}% tercapai
                  </p>
                </div>
              </div>
              <div className="mt-4 h-2 w-full bg-[#E8EFEA] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#15803D] rounded-full transition-all duration-300"
                  style={{ width: `${stat.persen}%` }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
