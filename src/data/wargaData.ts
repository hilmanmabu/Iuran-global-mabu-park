import { Timestamp } from 'firebase/firestore';

export type StatusBayar = 'lunas' | 'sebagian' | 'belum';
export type StatusFilter = 'semua' | 'sudah' | 'belum' | 'lunas' | 'sebagian';
export type RtZone = 'RT.09' | 'RT.10';
export type OfficerRole = 'admin' | 'bendahara';

export const VIRTUAL_PAYMENT_PREFIX = '__slot__';
export const PLACEHOLDER_NAMA_SENTINEL = '-';
export const DELETED_SLOT_SENTINEL = '__DELETED_SLOT__';

export function isDeletedSlotPayment(payment: Pick<ResidentPayment, 'nama'>): boolean {
  return (payment.nama || '').trim() === DELETED_SLOT_SENTINEL;
}

export function makeDeletedSlotDocId(rt: RtZone, blokGroup: string, nomorRumah: string): string {
  const cleanRt = rt.replace(/[^A-Z0-9]/gi, '').toUpperCase();
  const cleanGroup = blokGroup.replace('-S', '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const cleanNum = nomorRumah.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return `del_${cleanRt}_${cleanGroup}_${cleanNum}`.slice(0, 80);
}

export const IURAN_PRESETS = [50000, 100000, 125000, 150000] as const;

export const KETERANGAN_OPTIONS = [
  'TF QRIS Mushola',
  'TF QRIS M.Mukholis',
  'Tunai',
] as const;

export const MABU_PARK_LOGO = '/assets/aistudio/image_aa01bd5b.png';
export const MABU_PARK_DENAH = '/assets/aistudio/denah_8e2e0fe1.png';
export const MABU_PARK_QRIS = '/assets/aistudio/image_8940fd2e.png';
export const MABU_PARK_QRIS_MUKHOLIS =
  '/assets/aistudio/WhatsApp_Image_2026-12-26_at_17.52.22_da4175ef.jpeg';
export const MABU_PARK_MUSHOLA_PREVIEW = '/assets/aistudio/image_018421e6.png';
export const MABU_PARK_PROPOSAL_PDF =
  '/assets/aistudio/Proposal_Perluasan_Mushola_Al_Ikhlas_Mabu_Park_e4c11b2a.pdf';
export const MABU_PARK_PROPOSAL_SHORT_PATH = '/proposalperluasanmusholla';

export function getProposalPdfUrl(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    const { origin, hostname } = window.location;
    if (hostname && !hostname.includes('localhost') && !hostname.endsWith('.run.app')) {
      return `${origin}${MABU_PARK_PROPOSAL_SHORT_PATH}`;
    }
  }
  return `https://iuranmabu.site${MABU_PARK_PROPOSAL_SHORT_PATH}`;
}

export const STATUS_LABELS: Record<StatusBayar, string> = {
  lunas: 'Lunas',
  sebagian: 'Sebagian',
  belum: 'Belum Bayar',
};

export function isPlaceholderNama(nama: string | undefined | null): boolean {
  const clean = (nama || '').trim();
  return clean === '' || clean === PLACEHOLDER_NAMA_SENTINEL;
}

export function isSudahBayar(warga: Pick<ResidentPayment, 'statusBayar' | 'totalIuran' | 'sumbanganBarang'>): boolean {
  return (
    warga.statusBayar === 'lunas' ||
    warga.statusBayar === 'sebagian' ||
    warga.totalIuran > 0 ||
    Boolean(warga.sumbanganBarang?.trim())
  );
}

export interface BlokCatalogItem {
  code: string;
  label: string;
  rt: RtZone;
  jenis: 'Hunian' | 'Komersil' | 'Hunian & Komersil';
  estimasiUnit: number;
  nomorRingkas: string;
  unitNumbers: string[];
}

function seqNo13(start: number, end: number): string[] {
  const result: string[] = [];
  for (let n = start; n <= end; n += 1) {
    if (n !== 13) result.push(String(n));
  }
  return result;
}

function seqWith11a(start: number, end: number): string[] {
  const result: string[] = [];
  for (let n = start; n <= end; n += 1) {
    if (n === 13) continue;
    result.push(String(n));
    if (n === 11) result.push('11a');
  }
  return result;
}

function oddWith11a(start: number, end: number): string[] {
  const result: string[] = [];
  for (let n = start; n <= end; n += 2) {
    if (n === 13) continue;
    result.push(String(n));
    if (n === 11) result.push('11a');
  }
  return result;
}

function evenNo13(start: number, end: number): string[] {
  const result: string[] = [];
  for (let n = start; n <= end; n += 2) {
    if (n !== 13) result.push(String(n));
  }
  return result;
}

export function isForbiddenHouseNumber(nomorRumah: string): boolean {
  return nomorRumah.trim().toUpperCase() === '13';
}

export function normalizeHouseNumber(nomorRumah: string): string {
  const trimmed = nomorRumah.trim();
  if (/^\d+[a-z]$/i.test(trimmed)) {
    return trimmed.replace(/^(\d+)([a-z])$/i, (_, d: string, l: string) => `${d}${l.toLowerCase()}`);
  }
  if (/^[a-z]\d+$/i.test(trimmed)) {
    return trimmed.replace(/^([a-z])(\d+)$/i, (_, l: string, d: string) => `${l.toUpperCase()}${d}`);
  }
  return trimmed.toUpperCase();
}

function makeBlock(
  code: string,
  label: string,
  rt: RtZone,
  jenis: BlokCatalogItem['jenis'],
  nomorRingkas: string,
  unitNumbers: string[],
): BlokCatalogItem {
  const filtered = unitNumbers.filter((n) => !isForbiddenHouseNumber(n));
  return {
    code,
    label,
    rt,
    jenis,
    estimasiUnit: filtered.length,
    nomorRingkas,
    unitNumbers: filtered,
  };
}

// Daftar blok resmi berdasarkan Denah Perumahan Mabu Park (RT. 09 - 10, Kalanganyar, Lebak)
// Catatan resmi denah: pada tiap blok tidak ada nomor 13 (pengganti menggunakan 11a), revisi Blok F: 1–11, 11a, 12, 14–17.
export const MABU_PARK_BLOCKS: BlokCatalogItem[] = [
  // RT. 09 (Utara — di atas Garis Merah Batas RT)
  makeBlock('A1', 'Blok A1', 'RT.09', 'Komersil', 'No. 1–4', seqNo13(1, 4)),
  makeBlock('A2', 'Blok A2', 'RT.09', 'Komersil', 'No. 1–11, 11a, 12', seqWith11a(1, 12)),
  makeBlock('B1', 'Blok B1', 'RT.09', 'Hunian', 'No. 1–9', seqNo13(1, 9)),
  makeBlock('B2', 'Blok B2', 'RT.09', 'Hunian', 'No. 1–11, 11a, 12, 14–16', seqWith11a(1, 16)),
  makeBlock('B3', 'Blok B3', 'RT.09', 'Hunian', 'No. 1–11, 11a, 12, 14–16, A1–A2', [
    ...seqWith11a(1, 16),
    'A1',
    'A2',
  ]),
  makeBlock('B4', 'Blok B4', 'RT.09', 'Hunian', 'No. 1–12', seqNo13(1, 12)),
  makeBlock('B5', 'Blok B5', 'RT.09', 'Komersil', 'No. 1–4', seqNo13(1, 4)),
  makeBlock('B6', 'Blok B6', 'RT.09', 'Hunian', 'No. 1–3', seqNo13(1, 3)),
  makeBlock('B7', 'Blok B7', 'RT.09', 'Hunian', 'No. 1–2', seqNo13(1, 2)),
  makeBlock('C1', 'Blok C1', 'RT.09', 'Komersil', 'No. 5–12', seqNo13(5, 12)),
  makeBlock('C2', 'Blok C2', 'RT.09', 'Komersil', 'No. 1–4', seqNo13(1, 4)),
  makeBlock('C3', 'Blok C3', 'RT.09', 'Komersil', 'No. 11a, 14–18', [
    '11a',
    '14',
    '15',
    '16',
    '17',
    '18',
  ]),
  makeBlock('D', 'Blok D', 'RT.09', 'Komersil', 'No. 1–7', seqNo13(1, 7)),
  makeBlock('F', 'Blok F', 'RT.09', 'Hunian', 'No. 1–11, 11a, 12, 14–17', seqWith11a(1, 17)),
  makeBlock('G', 'Blok G', 'RT.09', 'Hunian', 'No. 1–11, 11a, 12, 14–30', seqWith11a(1, 30)),
  makeBlock('H', 'Blok H', 'RT.09', 'Hunian', 'No. 1–11, 11a, 12, 14–30', seqWith11a(1, 30)),
  makeBlock('I', 'Blok I (Utara)', 'RT.09', 'Hunian', 'Ganjil 1–11, 11a, 15–31', oddWith11a(1, 31)),
  makeBlock('J', 'Blok J', 'RT.09', 'Hunian', 'No. 1–6', seqNo13(1, 6)),

  // RT. 10 (Selatan — di bawah Garis Merah Batas RT)
  makeBlock(
    'E',
    'Blok E',
    'RT.10',
    'Hunian & Komersil',
    'No. 1–2, 4–11, 11a, 12, 14–17',
    ['1', '2', ...seqWith11a(4, 17)],
  ),
  makeBlock('I-S', 'Blok I (Selatan)', 'RT.10', 'Hunian', 'Genap 2–32', evenNo13(2, 32)),
  makeBlock('K', 'Blok K', 'RT.10', 'Hunian', 'No. 1–10', seqNo13(1, 10)),
  makeBlock('L', 'Blok L', 'RT.10', 'Hunian', 'No. 1–10', seqNo13(1, 10)),
  makeBlock('M', 'Blok M', 'RT.10', 'Hunian', 'No. 1–11, 11a, 12, 14–17', seqWith11a(1, 17)),
  makeBlock('N', 'Blok N', 'RT.10', 'Hunian', 'No. 1–9', seqNo13(1, 9)),
  makeBlock('O', 'Blok O', 'RT.10', 'Hunian', 'No. 1–11, 11a, 12, 14–15', seqWith11a(1, 15)),
  makeBlock('P', 'Blok P', 'RT.10', 'Hunian', 'No. 1–11', seqNo13(1, 11)),
  makeBlock('Q', 'Blok Q', 'RT.10', 'Hunian', 'No. 1–11', seqNo13(1, 11)),
  makeBlock('R', 'Blok R', 'RT.10', 'Hunian', 'No. 1–11', seqNo13(1, 11)),
  makeBlock('S', 'Blok S', 'RT.10', 'Hunian', 'No. 1–11, 11a, 12, 14', seqWith11a(1, 14)),
  makeBlock('T', 'Blok T', 'RT.10', 'Hunian', 'No. 1–9', seqNo13(1, 9)),
  makeBlock('U', 'Blok U', 'RT.10', 'Hunian', 'No. 1–11, 11a, 12', seqWith11a(1, 12)),
  makeBlock('V1', 'Blok V1', 'RT.10', 'Hunian', 'No. 1–9', seqNo13(1, 9)),
  makeBlock('V2', 'Blok V2', 'RT.10', 'Hunian', 'No. 1–10', seqNo13(1, 10)),
  makeBlock('V3', 'Blok V3', 'RT.10', 'Hunian', 'No. 1–10', seqNo13(1, 10)),
  makeBlock('W', 'Blok W', 'RT.10', 'Hunian', 'No. 1–4', seqNo13(1, 4)),
];

export const UNIQUE_BLOCK_CODES: string[] = Array.from(
  new Set(MABU_PARK_BLOCKS.map((b) => b.code.replace('-S', ''))),
).sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));

export function getDefaultRtForBlok(blokCode: string, nomorRumah?: string): RtZone {
  if (blokCode === 'I-S') return 'RT.10';
  if (blokCode === 'I' && nomorRumah) {
    const cleanNum = nomorRumah.trim();
    if (/^\d+$/.test(cleanNum) && Number.parseInt(cleanNum, 10) % 2 === 0) {
      return 'RT.10';
    }
    return 'RT.09';
  }
  const exact = MABU_PARK_BLOCKS.find((b) => b.code === blokCode);
  return exact ? exact.rt : 'RT.09';
}

export function formatBlokCode(blokGroup: string, nomorRumah: string): string {
  const cleanGroup = blokGroup.replace('-S', '').trim().toUpperCase();
  const cleanNum = normalizeHouseNumber(nomorRumah);
  return `${cleanGroup} no ${cleanNum}`;
}

export function formatDisplayBlok(
  warga: Pick<ResidentPayment, 'blokGroup' | 'nomorRumah' | 'blok'>,
): string {
  if (warga.blokGroup && warga.nomorRumah) {
    return formatBlokCode(warga.blokGroup, warga.nomorRumah);
  }
  const parsed = parseBlokInput(warga.blok || '');
  if (parsed) {
    return formatBlokCode(parsed.blokGroup, parsed.nomorRumah);
  }
  return warga.blok || '';
}

export function deriveStatusBayar(
  totalIuran: number,
  sumbanganBarang: string,
  targetPerRumah: number,
): StatusBayar {
  const cleanBarang = sumbanganBarang.trim();
  if (
    (totalIuran >= targetPerRumah && targetPerRumah > 0) ||
    (totalIuran === 0 && cleanBarang.length > 0)
  ) {
    return 'lunas';
  }
  if (totalIuran > 0 || cleanBarang.length > 0) {
    return 'sebagian';
  }
  return 'belum';
}

const KNOWN_BLOCK_PREFIXES = Array.from(
  new Set(MABU_PARK_BLOCKS.map((b) => b.code.replace('-S', '').toUpperCase())),
).sort((a, b) => b.length - a.length);

export function parseBlokInput(
  raw: string,
): { blokGroup: string; nomorRumah: string; rt: RtZone } | null {
  const stripped = raw
    .trim()
    .toUpperCase()
    .replace(/^BLOK\s+/i, '')
    .replace(/\bNO\.?\s*/gi, ' ')
    .replace(/\bNOMOR\s*/gi, ' ')
    .trim();
  if (!stripped) return null;

  // Format with separators: "B1.1", "b1 1", "b1/1", "B1-1", "B1 no 1", "F 11a", "B3 A1"
  const sepParts = stripped.split(/[\s./\-]+/).filter(Boolean);
  if (sepParts.length >= 2) {
    const blokGroup = sepParts[0].replace(/[^A-Z0-9]/g, '').slice(0, 10);
    const nomorRumah = normalizeHouseNumber(
      sepParts.slice(1).join('-').replace(/[^A-Z0-9-]/g, '').slice(0, 10),
    );
    if (blokGroup && nomorRumah) {
      return { blokGroup, nomorRumah, rt: getDefaultRtForBlok(blokGroup, nomorRumah) };
    }
  }

  // Compact format without separator: "B112", "F11a", "B3A1", "O3", "V14"
  const compact = stripped.replace(/[^A-Z0-9]/g, '');
  for (const prefix of KNOWN_BLOCK_PREFIXES) {
    if (compact.startsWith(prefix) && compact.length > prefix.length) {
      const nomorRumah = normalizeHouseNumber(compact.slice(prefix.length).slice(0, 10));
      if (nomorRumah) {
        return { blokGroup: prefix, nomorRumah, rt: getDefaultRtForBlok(prefix, nomorRumah) };
      }
    }
  }

  // Generic letters + digits fallback: "X12"
  const generic = compact.match(/^([A-Z]+)(\d+[A-Z]?)$/);
  if (generic) {
    const blokGroup = generic[1].slice(0, 10);
    const nomorRumah = normalizeHouseNumber(generic[2].slice(0, 10));
    return { blokGroup, nomorRumah, rt: getDefaultRtForBlok(blokGroup, nomorRumah) };
  }

  return null;
}

export interface PublicSettings {
  activeProgramId: string;
  adminName: string;
  bendaharaName: string;
  updatedBy: string;
  updatedByName: string;
  updatedAt?: Timestamp | null;
}

export interface OfficerRecord {
  id: string;
  email: string;
  nama: string;
  role: OfficerRole;
  jabatan: string;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface DuesProgram {
  id: string;
  nama: string;
  labelSingkat: string;
  periode: string;
  deskripsi: string;
  targetPerRumah: number;
  daftarPeran: string[];
  posterLabel?: string;
  posterTheme?: PosterThemeChoice;
  posterBgUrl?: string;
  isDraft?: boolean;
  createdBy: string;
  updatedBy: string;
  updatedByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ResidentPayment {
  id: string;
  blokGroup: string;
  nomorRumah: string;
  blok: string;
  rt: RtZone;
  nama: string;
  statusBayar: StatusBayar;
  totalIuran: number;
  sumbanganBarang?: string;
  partisipasi: string[];
  catatan: string;
  updatedBy: string;
  updatedByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  isPlaceholder?: boolean;
}

export interface ProgramExpense {
  id: string;
  namaItem: string;
  nominal: number;
  keterangan: string;
  tanggal: string;
  updatedBy: string;
  updatedByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type PaymentMethodType = 'bank' | 'ewallet' | 'qris';

export interface PaymentMethodRecord {
  id: string;
  jenis: PaymentMethodType;
  provider: string;
  nomorAkun: string;
  atasNama: string;
  catatan: string;
  updatedBy: string;
  updatedByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

// Contoh data awal untuk tombol inisialisasi Admin (<= 10 dokumen total sesuai efisiensi kuota)
export const INITIAL_SEED_PROGRAM = {
  id: 'iuran-17an-2026',
  nama: 'Iuran 17-an (HUT RI)',
  labelSingkat: 'Iuran 17-an',
  periode: 'Agustus 2026',
  deskripsi: '',
  targetPerRumah: 150000,
  daftarPeran: ['Panitia Lomba', 'Dekorasi', 'Konsumsi', 'Dokumentasi', 'Kebersihan'],
};

export const INITIAL_SEED_PAYMENTS: Array<{
  id: string;
  blokGroup: string;
  nomorRumah: string;
  rt: RtZone;
  nama: string;
  statusBayar: StatusBayar;
  totalIuran: number;
  sumbanganBarang: string;
  partisipasi: string[];
  catatan: string;
}> = [
  {
    id: 'B1_1',
    blokGroup: 'B1',
    nomorRumah: '1',
    rt: 'RT.09',
    nama: 'Budi Santoso',
    statusBayar: 'lunas',
    totalIuran: 150000,
    sumbanganBarang: '',
    partisipasi: ['Panitia Lomba', 'Dekorasi'],
    catatan: 'Tunai ke Bendahara',
  },
  {
    id: 'B2_3',
    blokGroup: 'B2',
    nomorRumah: '3',
    rt: 'RT.09',
    nama: 'Sari Wulandari',
    statusBayar: 'sebagian',
    totalIuran: 75000,
    sumbanganBarang: '2 dus air mineral',
    partisipasi: ['Konsumsi'],
    catatan: 'Cicilan tahap 1',
  },
  {
    id: 'F_5',
    blokGroup: 'F',
    nomorRumah: '5',
    rt: 'RT.09',
    nama: 'Andi Wijaya',
    statusBayar: 'belum',
    totalIuran: 0,
    sumbanganBarang: '',
    partisipasi: [],
    catatan: '',
  },
  {
    id: 'G_10',
    blokGroup: 'G',
    nomorRumah: '10',
    rt: 'RT.09',
    nama: 'Dewi Lestari',
    statusBayar: 'lunas',
    totalIuran: 150000,
    sumbanganBarang: '',
    partisipasi: ['Konsumsi', 'Dekorasi'],
    catatan: 'Transfer QRIS',
  },
  {
    id: 'O_3',
    blokGroup: 'O',
    nomorRumah: '3',
    rt: 'RT.10',
    nama: 'Hendra Pratama',
    statusBayar: 'lunas',
    totalIuran: 150000,
    sumbanganBarang: '',
    partisipasi: ['Panitia Lomba', 'Dokumentasi'],
    catatan: 'Tunai',
  },
  {
    id: 'P_8',
    blokGroup: 'P',
    nomorRumah: '8',
    rt: 'RT.10',
    nama: 'Rina Kusuma',
    statusBayar: 'sebagian',
    totalIuran: 100000,
    sumbanganBarang: '',
    partisipasi: ['Konsumsi'],
    catatan: 'Transfer tahap 1',
  },
  {
    id: 'V1_4',
    blokGroup: 'V1',
    nomorRumah: '4',
    rt: 'RT.10',
    nama: 'Fajar Nugroho',
    statusBayar: 'lunas',
    totalIuran: 150000,
    sumbanganBarang: '',
    partisipasi: ['Dekorasi', 'Kebersihan'],
    catatan: 'Tunai',
  },
  {
    id: 'W_2',
    blokGroup: 'W',
    nomorRumah: '2',
    rt: 'RT.10',
    nama: 'Taufik Hidayat',
    statusBayar: 'lunas',
    totalIuran: 0,
    sumbanganBarang: '3 dus snack & air mineral',
    partisipasi: ['Kebersihan'],
    catatan: 'Kontribusi barang',
  },
];

export const DEFAULT_PUBLIC_SETTINGS: PublicSettings = {
  activeProgramId: INITIAL_SEED_PROGRAM.id,
  adminName: 'Hilman',
  bendaharaName: 'Bendahara Mabu Park',
  updatedBy: 'default',
  updatedByName: 'Pengurus Mabu Park',
  updatedAt: null,
};

export const DEFAULT_ACTIVE_PROGRAM: DuesProgram = {
  ...INITIAL_SEED_PROGRAM,
  createdBy: 'default',
  updatedBy: 'default',
  updatedByName: 'Pengurus Mabu Park',
  createdAt: null,
  updatedAt: null,
};

export const DEFAULT_PAYMENTS: ResidentPayment[] = INITIAL_SEED_PAYMENTS.map((sample) => ({
  id: sample.id,
  blokGroup: sample.blokGroup,
  nomorRumah: sample.nomorRumah,
  blok: formatBlokCode(sample.blokGroup, sample.nomorRumah),
  rt: sample.rt,
  nama: sample.nama,
  statusBayar: sample.statusBayar,
  totalIuran: sample.totalIuran,
  sumbanganBarang: sample.sumbanganBarang,
  partisipasi: sample.partisipasi,
  catatan: sample.catatan,
  updatedBy: 'default',
  updatedByName: 'Pengurus Mabu Park',
  createdAt: null,
  updatedAt: null,
}));

export const DEFAULT_EXPENSES: ProgramExpense[] = [
  {
    id: 'belanja_bendera_dekorasi',
    namaItem: 'Bendera, Umbul-umbul & Perlengkapan Dekorasi',
    nominal: 225000,
    keterangan: 'Untuk area gerbang dan jalan utama RT. 09 – 10',
    tanggal: '10 Ags 2026',
    updatedBy: 'default',
    updatedByName: 'Pengurus Mabu Park',
    createdAt: null,
    updatedAt: null,
  },
  {
    id: 'belanja_hadiah_lomba',
    namaItem: 'Hadiah & Perlengkapan Lomba Warga',
    nominal: 300000,
    keterangan: 'Lomba anak-anak dan ibu-ibu',
    tanggal: '14 Ags 2026',
    updatedBy: 'default',
    updatedByName: 'Pengurus Mabu Park',
    createdAt: null,
    updatedAt: null,
  },
];

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatWhatsappBlockLabel(
  warga: Pick<ResidentPayment, 'blokGroup' | 'nomorRumah'>,
): string {
  const group = warga.blokGroup.replace('-S', '').trim().toUpperCase();
  const num = warga.nomorRumah.trim();
  const compact = /\d$/.test(group) ? `${group}.${num}` : `${group}${num}`;
  return `Blok ${compact}`;
}

export function formatWhatsappNominal(amount: number): string {
  const rounded = Math.max(0, Math.round(Number.isFinite(amount) ? amount : 0));
  return `Rp. ${rounded.toLocaleString('id-ID')}`;
}

export type ProgramThemeKey = 'mushola' | 'religious' | 'event' | 'environment' | 'general';
export type PosterThemeChoice = 'auto' | ProgramThemeKey;

export const DEFAULT_POSTER_LABEL = 'Warga Perumahan Mabu Park';

export const POSTER_THEME_OPTIONS: ReadonlyArray<{
  key: PosterThemeChoice;
  label: string;
  shortDesc: string;
}> = [
  { key: 'auto', label: 'Otomatis', shortDesc: 'Ikuti judul program' },
  { key: 'mushola', label: 'Mushola', shortDesc: 'Foto Mushola Al-Ikhlas' },
  { key: 'religious', label: 'Keagamaan', shortDesc: 'Nuansa hijau & emas' },
  { key: 'event', label: '17-an / Acara', shortDesc: 'Merah putih meriah' },
  { key: 'environment', label: 'Lingkungan', shortDesc: 'Taman & langit biru' },
  { key: 'general', label: 'Umum', shortDesc: 'Cat air Mabu Park' },
];

export const POSTER_THEME_META: Record<ProgramThemeKey, { label: string; eyebrowColor: string }> = {
  mushola: { label: 'Sarana Ibadah & Mushola', eyebrowColor: '#15803D' },
  religious: { label: 'Kegiatan Keagamaan', eyebrowColor: '#0F766E' },
  event: { label: 'Acara & Perayaan Warga', eyebrowColor: '#B91C1C' },
  environment: { label: 'Lingkungan & Fasilitas', eyebrowColor: '#1D4ED8' },
  general: { label: 'Program Warga', eyebrowColor: '#15803D' },
};

export const MAX_POSTER_BG_DATA_URL_LEN = 240000;

export function isValidPosterBgUrl(raw: string): boolean {
  const clean = raw.trim();
  if (!clean) return true;
  if (clean.length <= 2000 && /^(https?:\/\/|\/assets\/).+/.test(clean)) {
    return true;
  }
  return (
    clean.length <= MAX_POSTER_BG_DATA_URL_LEN &&
    /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(clean)
  );
}

export interface ProgramTheme {
  key: ProgramThemeKey;
  label: string;
  eyebrowColor: string;
  isMusholaProgram: boolean;
  showProposalPdf: boolean;
  showMusholaPreview: boolean;
  waClosingSummary: (programName: string) => string;
  waClosingConfirmation: (programName: string) => string;
}

function getAutoProgramTheme(program: Pick<DuesProgram, 'nama'>): ProgramTheme {
  const lower = (program.nama || '').trim().toLowerCase();

  if (/(mushol+a|masjid|kanopi)/i.test(lower)) {
    return {
      key: 'mushola',
      label: POSTER_THEME_META.mushola.label,
      eyebrowColor: POSTER_THEME_META.mushola.eyebrowColor,
      isMusholaProgram: true,
      showProposalPdf: true,
      showMusholaPreview: true,
      waClosingSummary: () =>
        `Terima kasih atas dukungan dan partisipasi seluruh warga Perumahan Mabu Park RT. 09 – 10. Semoga menjadi amal jariyah yang berkah dan bermanfaat bagi kita semua. Aamiin.`,
      waClosingConfirmation: (programName) =>
        `Jazakumullahu khairan katsiran atas partisipasi dan keikhlasannya dalam mendukung *${programName}*. Semoga menjadi amal jariyah yang berkah, dilipatgandakan pahalanya, serta dimudahkan rezekinya. Aamiin.`,
    };
  }

  if (/(ramadh?an|bukber|buka\s*bersama|qurban|idul|lebaran|infaq|wakaf|sedekah|pengajian|maulid|isra|zakat)/i.test(lower)) {
    return {
      key: 'religious',
      label: POSTER_THEME_META.religious.label,
      eyebrowColor: POSTER_THEME_META.religious.eyebrowColor,
      isMusholaProgram: false,
      showProposalPdf: false,
      showMusholaPreview: false,
      waClosingSummary: (programName) =>
        `Terima kasih atas dukungan dan partisipasi seluruh warga Perumahan Mabu Park RT. 09 – 10 dalam *${programName}*. Semoga menjadi amal kebaikan yang berkah dan bermanfaat bagi kita semua. Aamiin.`,
      waClosingConfirmation: (programName) =>
        `Jazakumullahu khairan katsiran atas partisipasi dan keikhlasannya dalam mendukung *${programName}*. Semoga menjadi amal kebaikan yang berkah, dilipatgandakan pahalanya, serta dimudahkan rezekinya. Aamiin.`,
    };
  }

  if (/(hut|17|kemerdekaan|agustus|lomba|karnaval|festival|acara|halal)/i.test(lower)) {
    return {
      key: 'event',
      label: POSTER_THEME_META.event.label,
      eyebrowColor: POSTER_THEME_META.event.eyebrowColor,
      isMusholaProgram: false,
      showProposalPdf: false,
      showMusholaPreview: false,
      waClosingSummary: (programName) =>
        `Terima kasih atas dukungan dan partisipasi seluruh warga Perumahan Mabu Park RT. 09 – 10 dalam memeriahkan *${programName}*. Semoga kegiatan berjalan lancar dan semakin mempererat kebersamaan warga.`,
      waClosingConfirmation: (programName) =>
        `Terima kasih atas dukungan dan partisipasinya dalam memeriahkan *${programName}* Perumahan Mabu Park RT. 09 – 10. Semoga kegiatan berjalan lancar dan semakin mempererat kebersamaan warga.`,
    };
  }

  if (/(kebersihan|keamanan|fogging|jalan|taman|saluran|got|pju|lampu|portal|cctv|kerja\s*bakti)/i.test(lower)) {
    return {
      key: 'environment',
      label: POSTER_THEME_META.environment.label,
      eyebrowColor: POSTER_THEME_META.environment.eyebrowColor,
      isMusholaProgram: false,
      showProposalPdf: false,
      showMusholaPreview: false,
      waClosingSummary: (programName) =>
        `Terima kasih atas kepedulian dan dukungan seluruh warga Perumahan Mabu Park RT. 09 – 10 demi kelancaran *${programName}*. Semoga lingkungan kita semakin nyaman, aman, dan berkah.`,
      waClosingConfirmation: (programName) =>
        `Terima kasih atas kepedulian dan dukungan Bapak/Ibu demi kelancaran *${programName}* di lingkungan Perumahan Mabu Park RT. 09 – 10. Semoga lingkungan kita semakin nyaman, aman, dan berkah.`,
    };
  }

  return {
    key: 'general',
    label: POSTER_THEME_META.general.label,
    eyebrowColor: POSTER_THEME_META.general.eyebrowColor,
    isMusholaProgram: false,
    showProposalPdf: false,
    showMusholaPreview: false,
    waClosingSummary: (programName) =>
      `Terima kasih atas dukungan dan partisipasi seluruh warga Perumahan Mabu Park RT. 09 – 10 dalam *${programName}*. Semoga membawa manfaat dan kebaikan bagi kita semua.`,
    waClosingConfirmation: (programName) =>
      `Terima kasih atas dukungan dan partisipasi Bapak/Ibu dalam *${programName}* Perumahan Mabu Park RT. 09 – 10. Semoga membawa manfaat dan kebaikan bagi kita semua.`,
  };
}

export function getProgramTheme(program: Pick<DuesProgram, 'nama' | 'posterTheme'>): ProgramTheme {
  const autoTheme = getAutoProgramTheme(program);
  const override = program.posterTheme;
  if (override && override !== 'auto' && POSTER_THEME_META[override]) {
    return {
      ...autoTheme,
      key: override,
      label: POSTER_THEME_META[override].label,
      eyebrowColor: POSTER_THEME_META[override].eyebrowColor,
    };
  }
  return autoTheme;
}

export function buildWhatsappIuranSummaryMessage(
  program: Pick<DuesProgram, 'nama'>,
  allItems: ResidentPayment[],
): string {
  const paidMoney = allItems.filter((w) => w.totalIuran > 0).sort(compareBlok);
  const barangOnlyCount = allItems.filter(
    (w) => w.totalIuran === 0 && Boolean(w.sumbanganBarang?.trim()),
  ).length;
  const totalTerkumpul = paidMoney.reduce((sum, w) => sum + w.totalIuran, 0);

  const itemLines = paidMoney.map((w, index) => {
    const namaPart = isPlaceholderNama(w.nama) ? '' : ` (${w.nama.trim()})`;
    return `${index + 1}. ${formatWhatsappBlockLabel(w)}${namaPart} ${formatWhatsappNominal(w.totalIuran)}`;
  });

  const programName = program.nama.trim() || 'Iuran Warga Perumahan Mabu Park';
  const theme = getProgramTheme(program);

  const sections = [
    `Assalamu'alaikum Wr. Wb.`,
    `Berikut informasi terkini *${programName}*:`,
    '',
    itemLines.length > 0 ? itemLines.join('\n') : 'Belum ada data iuran masuk.',
    '',
    `Total partisipasi: *${paidMoney.length} warga*${
      barangOnlyCount > 0 ? ` (+ ${barangOnlyCount} warga partisipasi barang)` : ''
    }`,
    `Total uang terkumpul: *${formatWhatsappNominal(totalTerkumpul)}*`,
    '',
    `Cek transparansi, info pembayaran/Belanja lengkap atau sudah transfer tapi belum ada pada catatan yang dikirim pengurus di grup, bisa akses link berikut:`,
    `https://iuranmabu.site`,
    ...(theme.showProposalPdf
      ? [
          '',
          `Proposal Perluasan & Kanopi Mushola Al-Ikhlas (PDF):`,
          getProposalPdfUrl(),
        ]
      : []),
    '',
    theme.waClosingSummary(programName),
    `Wassalamu'alaikum Wr. Wb.`,
  ];

  return sections.join('\n');
}

export function buildWhatsappIuranSummaryUrl(
  program: Pick<DuesProgram, 'nama'>,
  allItems: ResidentPayment[],
): string {
  return `https://wa.me/?text=${encodeURIComponent(
    buildWhatsappIuranSummaryMessage(program, allItems),
  )}`;
}

export function buildWhatsappPaymentConfirmationMessage(
  program: Pick<DuesProgram, 'nama' | 'targetPerRumah'>,
  warga: Pick<
    ResidentPayment,
    'blokGroup' | 'nomorRumah' | 'rt' | 'nama' | 'totalIuran' | 'sumbanganBarang' | 'catatan' | 'partisipasi' | 'statusBayar'
  >,
): string {
  const programName = program.nama.trim() || 'Iuran Warga Perumahan Mabu Park';
  const theme = getProgramTheme(program);

  const hasRealNama = !isPlaceholderNama(warga.nama);
  const blockLabel = `${formatWhatsappBlockLabel(warga)} (${warga.rt})`;
  const barangText = warga.sumbanganBarang?.trim() || '';
  const ketItems = [
    ...(warga.partisipasi || []).map((p) => p.trim()).filter(Boolean),
    ...(warga.catatan?.trim() ? [warga.catatan.trim()] : []),
  ];
  const ketText = ketItems.join(' · ');

  const derivedStatus = deriveStatusBayar(
    warga.totalIuran,
    barangText,
    program.targetPerRumah,
  );
  const statusLabel =
    derivedStatus === 'lunas'
      ? 'Lunas'
      : derivedStatus === 'sebagian'
        ? 'Sebagian'
        : 'Belum Bayar';

  const greetingName = hasRealNama ? ` Bapak/Ibu *${warga.nama.trim()}*` : '';
  const detailLines: string[] = [];
  if (hasRealNama) {
    detailLines.push(`• Nama : *${warga.nama.trim()}*`);
  }
  detailLines.push(`• Blok : *${blockLabel}*`);
  if (warga.totalIuran > 0) {
    detailLines.push(`• Nominal : *${formatWhatsappNominal(warga.totalIuran)}*`);
  }
  if (barangText) {
    detailLines.push(`• Barang : ${barangText}`);
  }
  if (ketText && (warga.totalIuran > 0 || hasRealNama)) {
    detailLines.push(`• Metode/Ket. : ${ketText}`);
  }
  detailLines.push(`• Status : *${statusLabel}*`);

  const sections = [
    `Assalamu'alaikum Wr. Wb.`,
    `Terima kasih${greetingName}, konfirmasi pembayaran *${programName}* telah kami terima dan tercatat dengan rincian sebagai berikut:`,
    '',
    detailLines.join('\n'),
    '',
    theme.waClosingConfirmation(programName),
    '',
    `Cek transparansi & catatan lengkap:`,
    `https://iuranmabu.site`,
    '',
    `Wassalamu'alaikum Wr. Wb.`,
  ];

  return sections.join('\n');
}

export function buildWhatsappPaymentConfirmationUrl(
  program: Pick<DuesProgram, 'nama' | 'targetPerRumah'>,
  warga: Pick<
    ResidentPayment,
    'blokGroup' | 'nomorRumah' | 'rt' | 'nama' | 'totalIuran' | 'sumbanganBarang' | 'catatan' | 'partisipasi' | 'statusBayar'
  >,
): string {
  return `https://wa.me/?text=${encodeURIComponent(
    buildWhatsappPaymentConfirmationMessage(program, warga),
  )}`;
}

export function getPersenBayar(totalIuran: number, targetPerRumah: number): number {
  if (targetPerRumah <= 0) return 0;
  return Math.min(100, Math.round((totalIuran / targetPerRumah) * 100));
}

function parseNomorOrder(raw: string): { isNumeric: boolean; num: number; suffix: string } {
  const clean = raw.trim().toLowerCase();
  const match = clean.match(/^(\d+)([a-z]*)$/);
  if (match) {
    return { isNumeric: true, num: Number.parseInt(match[1], 10), suffix: match[2] || '' };
  }
  return { isNumeric: false, num: Number.MAX_SAFE_INTEGER, suffix: clean };
}

export function compareBlok(a: ResidentPayment, b: ResidentPayment): number {
  const groupCmp = a.blokGroup.localeCompare(b.blokGroup, 'id', { numeric: true });
  if (groupCmp !== 0) return groupCmp;
  const na = parseNomorOrder(a.nomorRumah);
  const nb = parseNomorOrder(b.nomorRumah);
  if (na.isNumeric !== nb.isNumeric) return na.isNumeric ? -1 : 1;
  if (na.num !== nb.num) return na.num - nb.num;
  const suffixCmp = na.suffix.localeCompare(nb.suffix, 'id', { numeric: true });
  if (suffixCmp !== 0) return suffixCmp;
  return a.rt.localeCompare(b.rt, 'id');
}

// Bangun katalog lengkap seluruh unit rumah di semua blok Mabu Park sesuai denah (tanpa no. 13)
export interface BlockUnitSlot {
  key: string;
  blokKey: string;
  blokGroup: string;
  nomorRumah: string;
  rt: RtZone;
}

const ALL_MABU_PARK_SLOTS: BlockUnitSlot[] = (() => {
  const slots: BlockUnitSlot[] = [];

  for (const block of MABU_PARK_BLOCKS) {
    const cleanGroup = block.code.replace('-S', '').trim().toUpperCase();
    for (const rawNum of block.unitNumbers) {
      const nomorRumah = rawNum.trim();
      if (!nomorRumah || isForbiddenHouseNumber(nomorRumah)) continue;
      const upperNum = nomorRumah.toUpperCase();
      slots.push({
        key: `${block.rt}__${cleanGroup}__${upperNum}`,
        blokKey: `${cleanGroup}__${upperNum}`,
        blokGroup: cleanGroup,
        nomorRumah,
        rt: block.rt,
      });
    }
  }
  return slots;
})();

const SLOT_COUNT_BY_BLOK_KEY = (() => {
  const counts = new Map<string, number>();
  for (const slot of ALL_MABU_PARK_SLOTS) {
    counts.set(slot.blokKey, (counts.get(slot.blokKey) ?? 0) + 1);
  }
  return counts;
})();

export function findDefaultBlockSlot(
  rt: RtZone,
  blokGroup: string,
  nomorRumah: string,
): BlockUnitSlot | null {
  const cleanGroup = blokGroup.replace('-S', '').trim().toUpperCase();
  const cleanNum = nomorRumah.trim().toUpperCase();
  const rtKey = `${rt}__${cleanGroup}__${cleanNum}`;
  const exact = ALL_MABU_PARK_SLOTS.find((s) => s.key === rtKey);
  if (exact) return exact;
  const bKey = `${cleanGroup}__${cleanNum}`;
  if (SLOT_COUNT_BY_BLOK_KEY.get(bKey) === 1) {
    return ALL_MABU_PARK_SLOTS.find((s) => s.blokKey === bKey) ?? null;
  }
  return null;
}

export function mergePaymentsWithAllBlocks(persistedPayments: ResidentPayment[]): ResidentPayment[] {
  const deletedRtKeys = new Set<string>();
  const deletedBlokKeys = new Set<string>();
  const activePayments: ResidentPayment[] = [];

  for (const payment of persistedPayments) {
    const cleanGroup = payment.blokGroup.replace('-S', '').trim().toUpperCase();
    const cleanNum = payment.nomorRumah.trim().toUpperCase();
    if (isDeletedSlotPayment(payment)) {
      deletedRtKeys.add(`${payment.rt}__${cleanGroup}__${cleanNum}`);
      deletedBlokKeys.add(`${cleanGroup}__${cleanNum}`);
    } else {
      activePayments.push(payment);
    }
  }

  const byRtSlotKey = new Map<string, ResidentPayment[]>();
  const byBlokKey = new Map<string, ResidentPayment[]>();

  for (const payment of activePayments) {
    const cleanGroup = payment.blokGroup.replace('-S', '').trim().toUpperCase();
    const cleanNum = payment.nomorRumah.trim().toUpperCase();
    const rtKey = `${payment.rt}__${cleanGroup}__${cleanNum}`;
    const bKey = `${cleanGroup}__${cleanNum}`;

    const rtList = byRtSlotKey.get(rtKey);
    if (rtList) rtList.push(payment);
    else byRtSlotKey.set(rtKey, [payment]);

    const bList = byBlokKey.get(bKey);
    if (bList) bList.push(payment);
    else byBlokKey.set(bKey, [payment]);
  }

  const merged: ResidentPayment[] = [];
  const consumedIds = new Set<string>();

  for (const slot of ALL_MABU_PARK_SLOTS) {
    const exactMatches = byRtSlotKey.get(slot.key);
    const fallbackMatches =
      (!exactMatches || exactMatches.length === 0) && SLOT_COUNT_BY_BLOK_KEY.get(slot.blokKey) === 1
        ? byBlokKey.get(slot.blokKey)
        : undefined;
    const matches = (exactMatches && exactMatches.length > 0 ? exactMatches : fallbackMatches)?.filter(
      (m) => !consumedIds.has(m.id),
    );

    if (matches && matches.length > 0) {
      for (const match of matches) {
        merged.push(match);
        consumedIds.add(match.id);
      }
    } else {
      const isDeleted =
        deletedRtKeys.has(slot.key) ||
        (SLOT_COUNT_BY_BLOK_KEY.get(slot.blokKey) === 1 && deletedBlokKeys.has(slot.blokKey));
      if (!isDeleted) {
        merged.push({
          id: `${VIRTUAL_PAYMENT_PREFIX}${slot.rt}_${slot.blokGroup}_${slot.nomorRumah}`,
          blokGroup: slot.blokGroup,
          nomorRumah: slot.nomorRumah,
          blok: formatBlokCode(slot.blokGroup, slot.nomorRumah),
          rt: slot.rt,
          nama: '',
          statusBayar: 'belum',
          totalIuran: 0,
          sumbanganBarang: '',
          partisipasi: [],
          catatan: '',
          updatedBy: '',
          updatedByName: '',
          createdAt: null,
          updatedAt: null,
          isPlaceholder: true,
        });
      }
    }
  }

  // Sertakan data warga tersimpan lain yang nomor rumahnya di luar rentang standar
  for (const payment of activePayments) {
    if (!consumedIds.has(payment.id)) {
      merged.push(payment);
    }
  }

  return merged.sort(compareBlok);
}

export function getNormalizedBlokKey(
  item: Pick<ResidentPayment, 'blokGroup' | 'nomorRumah'>,
): string {
  const cleanGroup = item.blokGroup.replace('-S', '').trim().toUpperCase();
  const cleanNum = normalizeHouseNumber(item.nomorRumah).toUpperCase();
  return `${cleanGroup}__${cleanNum}`;
}

export function getDuplicateBlokKeys(payments: ResidentPayment[]): Set<string> {
  const counts = new Map<string, number>();
  for (const p of payments) {
    if (isDeletedSlotPayment(p)) continue;
    const key = getNormalizedBlokKey(p);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const duplicates = new Set<string>();
  for (const [key, count] of counts.entries()) {
    if (count > 1) duplicates.add(key);
  }
  return duplicates;
}

export function getDeletedDefaultBlockSlots(persistedPayments: ResidentPayment[]): BlockUnitSlot[] {
  const deletedRtKeys = new Set<string>();
  const deletedBlokKeys = new Set<string>();
  const activeRtKeys = new Set<string>();
  const activeBlokKeys = new Set<string>();

  for (const payment of persistedPayments) {
    const cleanGroup = payment.blokGroup.replace('-S', '').trim().toUpperCase();
    const cleanNum = normalizeHouseNumber(payment.nomorRumah).toUpperCase();
    const rtKey = `${payment.rt}__${cleanGroup}__${cleanNum}`;
    const bKey = `${cleanGroup}__${cleanNum}`;
    if (isDeletedSlotPayment(payment)) {
      deletedRtKeys.add(rtKey);
      deletedBlokKeys.add(bKey);
    } else {
      activeRtKeys.add(rtKey);
      activeBlokKeys.add(bKey);
    }
  }

  return ALL_MABU_PARK_SLOTS.filter((slot) => {
    const isSingleSlot = SLOT_COUNT_BY_BLOK_KEY.get(slot.blokKey) === 1;
    const hasActive =
      activeRtKeys.has(slot.key) || (isSingleSlot && activeBlokKeys.has(slot.blokKey));
    if (hasActive) return false;
    return (
      deletedRtKeys.has(slot.key) || (isSingleSlot && deletedBlokKeys.has(slot.blokKey))
    );
  });
}

export function slugifyProgramId(label: string): string {
  const base = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const suffix = Date.now().toString(36).slice(-4);
  return `${base || 'program'}-${suffix}`;
}

export function makePaymentDocId(blokGroup: string, nomorRumah: string): string {
  const cleanGroup = blokGroup.replace('-S', '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const cleanNum = nomorRumah.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const suffix = Date.now().toString(36).slice(-3);
  return `${cleanGroup}_${cleanNum}_${suffix}`.slice(0, 80);
}

export function makeExpenseDocId(namaItem: string): string {
  const base = namaItem
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 50);
  const suffix = Date.now().toString(36).slice(-5);
  return `exp_${base || 'item'}_${suffix}`.slice(0, 80);
}

export function makePaymentMethodDocId(provider: string): string {
  const base = provider
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  const suffix = Date.now().toString(36).slice(-5);
  return `pm_${base || 'akun'}_${suffix}`.slice(0, 80);
}

export function exportProgramToCsv(program: DuesProgram, rows: ResidentPayment[]): void {
  const headers = [
    'Program',
    'Periode',
    'RT',
    'Blok',
    'Nomor Rumah',
    'Nama Warga',
    'Status Bayar',
    'Jumlah Iuran (Rp)',
    'Sumbangan Barang',
    'Target per Rumah (Rp)',
    'Persentase',
    'Keterangan',
    'Diperbarui Oleh',
  ];

  const csvLines = [
    headers.join(','),
    ...rows.map((w) => {
      const keterangan = [...w.partisipasi, w.catatan].filter(Boolean).join('; ');
      const cells = [
        `"${program.nama.replace(/"/g, '""')}"`,
        `"${program.periode.replace(/"/g, '""')}"`,
        w.rt,
        w.blokGroup,
        `"${w.nomorRumah}"`,
        `"${w.nama.replace(/"/g, '""')}"`,
        STATUS_LABELS[w.statusBayar],
        String(w.totalIuran),
        `"${(w.sumbanganBarang || '').replace(/"/g, '""')}"`,
        String(program.targetPerRumah),
        `${getPersenBayar(w.totalIuran, program.targetPerRumah)}%`,
        `"${keterangan.replace(/"/g, '""')}"`,
        `"${(w.updatedByName || '').replace(/"/g, '""')}"`,
      ];
      return cells.join(',');
    }),
  ];

  const blob = new Blob(['\uFEFF' + csvLines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `mabu-park-${program.id}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
