import {
  KeyboardEvent,
  PointerEvent as ReactPointerEvent,
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Copy,
  FileText,
  LayoutGrid,
  MessageCircle,
  MoveHorizontal,
  Pencil,
  Plus,
  Search,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import {
  DuesProgram,
  IURAN_PRESETS,
  KETERANGAN_OPTIONS,
  MABU_PARK_PROPOSAL_PDF,
  PLACEHOLDER_NAMA_SENTINEL,
  ResidentPayment,
  RtZone,
  StatusFilter,
  UNIQUE_BLOCK_CODES,
  buildWhatsappIuranSummaryUrl,
  buildWhatsappPaymentConfirmationMessage,
  buildWhatsappPaymentConfirmationUrl,
  deriveStatusBayar,
  formatBlokCode,
  formatDisplayBlok,
  formatRupiah,
  getNormalizedBlokKey,
  getProgramTheme,
  isForbiddenHouseNumber,
  isPlaceholderNama,
  parseBlokInput,
} from '../data/wargaData';
import { InlinePaymentPatch, PaymentInput } from '../hooks/useMabuParkData';
import { renderUnbrokenText } from '../utils/formatText';

interface QuickPickerRequest {
  kind: 'iuran' | 'keterangan';
  anchorRect: DOMRect;
  currentValue: number | string;
  onSelectPreset: (value: number | string) => void;
  onSelectManual: () => void;
}

interface PendingIuranConfirm {
  warga: ResidentPayment;
  previousAmount: number;
  nextAmount: number;
  barang: string;
  keterangan: string;
  onReopenEdit: (draftAmount: number) => void;
  onCommit: () => Promise<void>;
}

export type SortField = 'blok' | 'nama' | 'totalIuran' | 'sumbanganBarang' | 'partisipasi';
export type SortDirection = 'asc' | 'desc';
export type ViewMode = 'tabel' | 'kartu';

type ColumnKey = 'no' | 'blok' | 'nama' | 'iuran' | 'barang' | 'keterangan' | 'aksi';
type ColumnWidths = Record<ColumnKey, number>;

const COL_WIDTHS_STORAGE_KEY = 'mabu_park_ledger_col_widths_v1';

const COLUMN_BOUNDS: Record<ColumnKey, { min: number; max: number; default: number }> = {
  no: { min: 42, max: 96, default: 52 },
  blok: { min: 86, max: 240, default: 120 },
  nama: { min: 92, max: 420, default: 175 },
  iuran: { min: 108, max: 240, default: 148 },
  barang: { min: 96, max: 360, default: 160 },
  keterangan: { min: 108, max: 420, default: 210 },
  aksi: { min: 76, max: 160, default: 92 },
};

const DEFAULT_COLUMN_WIDTHS: ColumnWidths = {
  no: COLUMN_BOUNDS.no.default,
  blok: COLUMN_BOUNDS.blok.default,
  nama: COLUMN_BOUNDS.nama.default,
  iuran: COLUMN_BOUNDS.iuran.default,
  barang: COLUMN_BOUNDS.barang.default,
  keterangan: COLUMN_BOUNDS.keterangan.default,
  aksi: COLUMN_BOUNDS.aksi.default,
};

function clampColumnWidth(key: ColumnKey, value: number): number {
  const { min, max } = COLUMN_BOUNDS[key];
  return Math.round(Math.max(min, Math.min(max, value)));
}

function loadSavedColumnWidths(): ColumnWidths | null {
  try {
    const raw = window.localStorage.getItem(COL_WIDTHS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Record<ColumnKey, unknown>>;
    if (!parsed || typeof parsed !== 'object') return null;
    const next: ColumnWidths = { ...DEFAULT_COLUMN_WIDTHS };
    let validCount = 0;
    (Object.keys(COLUMN_BOUNDS) as ColumnKey[]).forEach((key) => {
      const val = parsed[key];
      if (typeof val === 'number' && Number.isFinite(val)) {
        next[key] = clampColumnWidth(key, val);
        validCount += 1;
      }
    });
    return validCount > 0 ? next : null;
  } catch {
    return null;
  }
}

function saveColumnWidths(widths: ColumnWidths): void {
  try {
    window.localStorage.setItem(COL_WIDTHS_STORAGE_KEY, JSON.stringify(widths));
  } catch {
    // Abaikan jika penyimpanan lokal penuh atau diblokir
  }
}

let measureCanvasCtx: CanvasRenderingContext2D | null = null;
function getMeasureCtx(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!measureCanvasCtx) {
    const canvas = document.createElement('canvas');
    measureCanvasCtx = canvas.getContext('2d');
  }
  return measureCanvasCtx;
}

function measureTextPx(text: string, font: string): number {
  const ctx = getMeasureCtx();
  if (!ctx) return text.length * 8;
  ctx.font = font;
  return ctx.measureText(text).width;
}

function measureColumnAutoWidth(
  key: ColumnKey,
  rows: ResidentPayment[],
  subtotalIuran: number,
  canEdit: boolean,
): number {
  const headerFont = '600 12px "Plus Jakarta Sans", system-ui, sans-serif';
  const bodyFont = '500 14px "Plus Jakarta Sans", system-ui, sans-serif';
  const monoFont = '600 14px "JetBrains Mono", ui-monospace, monospace';
  const extraPad = canEdit ? 36 : 24;

  let maxWidth = COLUMN_BOUNDS[key].min;

  if (key === 'no') {
    const headerW = measureTextPx('No', headerFont) + 28;
    const longestNum = String(Math.max(1, rows.length));
    const cellW = measureTextPx(longestNum, monoFont) + 28;
    maxWidth = Math.max(headerW, cellW);
  } else if (key === 'blok') {
    maxWidth = measureTextPx('Blok', headerFont) + 52;
    for (const w of rows) {
      const textW = measureTextPx(formatDisplayBlok(w), monoFont) + extraPad + 16;
      if (textW > maxWidth) maxWidth = textW;
    }
  } else if (key === 'nama') {
    maxWidth = measureTextPx('Nama Warga', headerFont) + 46;
    for (const w of rows) {
      if (isPlaceholderNama(w.nama)) continue;
      const textW = measureTextPx(w.nama, bodyFont) + extraPad;
      if (textW > maxWidth) maxWidth = textW;
    }
  } else if (key === 'iuran') {
    maxWidth = measureTextPx('Iuran', headerFont) + 74;
    const footerW = measureTextPx(formatRupiah(subtotalIuran), monoFont) + 28;
    if (footerW > maxWidth) maxWidth = footerW;
    for (const w of rows) {
      if (w.totalIuran <= 0) continue;
      const textW = measureTextPx(formatRupiah(w.totalIuran), monoFont) + extraPad;
      if (textW > maxWidth) maxWidth = textW;
    }
  } else if (key === 'barang') {
    maxWidth = Math.max(
      measureTextPx('Barang', headerFont) + 46,
      canEdit ? measureTextPx('+ Barang', bodyFont) + 34 : 0,
    );
    for (const w of rows) {
      const text = w.sumbanganBarang?.trim() || '';
      if (!text) continue;
      const textW = measureTextPx(text, bodyFont) + extraPad;
      if (textW > maxWidth) maxWidth = textW;
    }
  } else if (key === 'keterangan') {
    maxWidth = measureTextPx('Keterangan', headerFont) + 48;
    for (const w of rows) {
      const text = getKeteranganString(w);
      if (!text) continue;
      const textW = measureTextPx(text, bodyFont) + extraPad;
      if (textW > maxWidth) maxWidth = textW;
    }
  } else if (key === 'aksi') {
    maxWidth = canEdit ? 92 : 76;
  }

  return clampColumnWidth(key, Math.ceil(maxWidth));
}

function computeAutoFitWidths(
  rows: ResidentPayment[],
  subtotalIuran: number,
  canEdit: boolean,
): ColumnWidths {
  return {
    no: measureColumnAutoWidth('no', rows, subtotalIuran, canEdit),
    blok: measureColumnAutoWidth('blok', rows, subtotalIuran, canEdit),
    nama: measureColumnAutoWidth('nama', rows, subtotalIuran, canEdit),
    iuran: measureColumnAutoWidth('iuran', rows, subtotalIuran, canEdit),
    barang: measureColumnAutoWidth('barang', rows, subtotalIuran, canEdit),
    keterangan: measureColumnAutoWidth('keterangan', rows, subtotalIuran, canEdit),
    aksi: measureColumnAutoWidth('aksi', rows, subtotalIuran, canEdit),
  };
}

interface ResidentLedgerProps {
  program: DuesProgram;
  rows: ResidentPayment[];
  allPayments: ResidentPayment[];
  totalCount: number;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  rtFilter: 'semua' | RtZone;
  onRtFilterChange: (value: 'semua' | RtZone) => void;
  blokGroupFilter: string;
  onBlokGroupFilterChange: (value: string) => void;
  statusFilter: StatusFilter;
  onStatusFilterChange: (value: StatusFilter) => void;
  groupCounts: {
    semua: number;
    sudah: number;
    belum: number;
  };
  sortField: SortField;
  sortDirection: SortDirection;
  onSortChange: (field: SortField) => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  onResetFilters: () => void;
  hasActiveFilters: boolean;
  selectedPaymentId: string | null;
  onSelectPayment: (payment: ResidentPayment) => void;
  canEdit: boolean;
  canDelete: boolean;
  duplicateBlokKeys: Set<string>;
  onOpenBlockAudit: () => void;
  onAddPayment: () => void;
  onEditPayment: (payment: ResidentPayment) => void;
  onInlineUpdatePayment: (payment: ResidentPayment, patch: InlinePaymentPatch) => Promise<void>;
  onInlineCreatePayment: (input: PaymentInput) => Promise<void>;
  onDeletePayment: (payment: ResidentPayment) => void;
}

function getKeteranganItems(warga: ResidentPayment): string[] {
  if (warga.totalIuran <= 0 && isPlaceholderNama(warga.nama)) {
    return [];
  }
  const items = [...warga.partisipasi];
  if (warga.catatan && warga.catatan.trim() !== '') {
    items.push(warga.catatan.trim());
  }
  return items;
}

function getKeteranganString(warga: ResidentPayment): string {
  return getKeteranganItems(warga).join(' · ');
}

function SortIcon({
  field,
  activeField,
  direction,
}: {
  field: SortField;
  activeField: SortField;
  direction: SortDirection;
}) {
  if (field !== activeField) {
    return <ArrowUpDown className="w-3.5 h-3.5 text-[#8A998F] shrink-0" aria-hidden="true" />;
  }
  return direction === 'asc' ? (
    <ArrowUp className="w-3.5 h-3.5 text-[#166534] shrink-0" aria-hidden="true" />
  ) : (
    <ArrowDown className="w-3.5 h-3.5 text-[#166534] shrink-0" aria-hidden="true" />
  );
}

function getInitials(name: string, fallbackBlok: string): string {
  if (isPlaceholderNama(name)) {
    return fallbackBlok.slice(0, 3).toUpperCase();
  }
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

function useInlineRowEditor(
  warga: ResidentPayment,
  onInlineUpdatePayment: (payment: ResidentPayment, patch: InlinePaymentPatch) => Promise<void>,
) {
  const displayBlok = formatDisplayBlok(warga);
  const displayNama = isPlaceholderNama(warga.nama) ? '' : warga.nama;
  const keteranganItems = getKeteranganItems(warga);
  const keteranganCombined = getKeteranganString(warga);
  const barangText = warga.sumbanganBarang?.trim() || '';
  const isBarangOnly = warga.totalIuran === 0 && barangText.length > 0;

  const [blokFocused, setBlokFocused] = useState(false);
  const [blokDraft, setBlokDraft] = useState(displayBlok);

  const [namaFocused, setNamaFocused] = useState(false);
  const [namaDraft, setNamaDraft] = useState(displayNama);

  const [iuranFocused, setIuranFocused] = useState(false);
  const [iuranDraft, setIuranDraft] = useState(String(warga.totalIuran));

  const [barangFocused, setBarangFocused] = useState(false);
  const [barangDraft, setBarangDraft] = useState(barangText);

  const [ketFocused, setKetFocused] = useState(false);
  const [ketDraft, setKetDraft] = useState(keteranganCombined);

  const [saving, setSaving] = useState(false);
  const cancelRef = useRef(false);

  useEffect(() => {
    if (!blokFocused) setBlokDraft(displayBlok);
  }, [displayBlok, blokFocused]);

  useEffect(() => {
    if (!namaFocused) setNamaDraft(displayNama);
  }, [displayNama, namaFocused]);

  useEffect(() => {
    if (!iuranFocused) setIuranDraft(String(warga.totalIuran));
  }, [warga.totalIuran, iuranFocused]);

  useEffect(() => {
    if (!barangFocused) setBarangDraft(barangText);
  }, [barangText, barangFocused]);

  useEffect(() => {
    if (!ketFocused) setKetDraft(keteranganCombined);
  }, [keteranganCombined, ketFocused]);

  const commitBlok = async () => {
    setBlokFocused(false);
    if (cancelRef.current) {
      cancelRef.current = false;
      setBlokDraft(displayBlok);
      return;
    }
    const parsed = parseBlokInput(blokDraft);
    if (!parsed || isForbiddenHouseNumber(parsed.nomorRumah)) {
      setBlokDraft(displayBlok);
      return;
    }
    const formatted = formatBlokCode(parsed.blokGroup, parsed.nomorRumah);
    setBlokDraft(formatted);
    if (
      parsed.blokGroup === warga.blokGroup &&
      parsed.nomorRumah === warga.nomorRumah &&
      formatted === warga.blok
    ) {
      return;
    }
    setSaving(true);
    try {
      await onInlineUpdatePayment(warga, {
        blokGroup: parsed.blokGroup,
        nomorRumah: parsed.nomorRumah,
        rt: parsed.blokGroup !== warga.blokGroup ? parsed.rt : warga.rt,
      });
    } finally {
      setSaving(false);
    }
  };

  const commitNama = async () => {
    setNamaFocused(false);
    if (cancelRef.current) {
      cancelRef.current = false;
      setNamaDraft(displayNama);
      return;
    }
    const cleaned = namaDraft.trim().slice(0, 80);
    if (cleaned === displayNama) {
      setNamaDraft(displayNama);
      return;
    }
    if (!cleaned && warga.isPlaceholder) {
      setNamaDraft('');
      return;
    }
    setSaving(true);
    try {
      await onInlineUpdatePayment(warga, { nama: cleaned || PLACEHOLDER_NAMA_SENTINEL });
    } finally {
      setSaving(false);
    }
  };

  const commitIuran = async () => {
    setIuranFocused(false);
    if (cancelRef.current) {
      cancelRef.current = false;
      setIuranDraft(String(warga.totalIuran));
      return;
    }
    const parsed = iuranDraft.trim() === '' ? 0 : Number.parseInt(iuranDraft, 10) || 0;
    const clamped = Math.max(0, Math.min(100000000, parsed));
    if (clamped === warga.totalIuran) {
      setIuranDraft(String(warga.totalIuran));
      return;
    }
    setSaving(true);
    try {
      await onInlineUpdatePayment(warga, { totalIuran: clamped });
    } finally {
      setSaving(false);
    }
  };

  const commitBarang = async () => {
    setBarangFocused(false);
    if (cancelRef.current) {
      cancelRef.current = false;
      setBarangDraft(barangText);
      return;
    }
    const cleaned = barangDraft.trim().slice(0, 160);
    if (cleaned === barangText) {
      setBarangDraft(barangText);
      return;
    }
    setSaving(true);
    try {
      await onInlineUpdatePayment(warga, { sumbanganBarang: cleaned });
    } finally {
      setSaving(false);
    }
  };

  const commitKeterangan = async () => {
    setKetFocused(false);
    if (cancelRef.current) {
      cancelRef.current = false;
      setKetDraft(keteranganCombined);
      return;
    }
    const cleaned = ketDraft.trim().slice(0, 200);
    if (cleaned === keteranganCombined) {
      setKetDraft(keteranganCombined);
      return;
    }
    setSaving(true);
    try {
      await onInlineUpdatePayment(warga, { catatan: cleaned, clearPartisipasi: true });
    } finally {
      setSaving(false);
    }
  };

  const applyIuranPreset = async (amount: number) => {
    setIuranFocused(false);
    setIuranDraft(String(amount));
    if (amount === warga.totalIuran) return;
    setSaving(true);
    try {
      await onInlineUpdatePayment(warga, { totalIuran: amount });
    } finally {
      setSaving(false);
    }
  };

  const applyKeteranganPreset = async (value: string) => {
    setKetFocused(false);
    setKetDraft(value);
    if (value === keteranganCombined) return;
    setSaving(true);
    try {
      await onInlineUpdatePayment(warga, { catatan: value, clearPartisipasi: true });
    } finally {
      setSaving(false);
    }
  };

  const handleFieldKeyDown = (e: KeyboardEvent<HTMLInputElement>, onCancel: () => void) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.currentTarget.blur();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancelRef.current = true;
      onCancel();
      e.currentTarget.blur();
    }
  };

  const iuranColorClass =
    warga.statusBayar === 'lunas'
      ? 'text-[#15803D]'
      : warga.statusBayar === 'sebagian'
        ? 'text-[#B45309]'
        : 'text-[#B91C1C]';

  return {
    displayBlok,
    displayNama,
    keteranganItems,
    keteranganCombined,
    barangText,
    isBarangOnly,
    blokFocused,
    setBlokFocused,
    blokDraft,
    setBlokDraft,
    namaFocused,
    setNamaFocused,
    namaDraft,
    setNamaDraft,
    iuranFocused,
    setIuranFocused,
    iuranDraft,
    setIuranDraft,
    barangFocused,
    setBarangFocused,
    barangDraft,
    setBarangDraft,
    ketFocused,
    setKetFocused,
    ketDraft,
    setKetDraft,
    saving,
    commitBlok,
    commitNama,
    commitIuran,
    commitBarang,
    commitKeterangan,
    applyIuranPreset,
    applyKeteranganPreset,
    handleFieldKeyDown,
    iuranColorClass,
  };
}

interface InlineEditableRowProps {
  rowNumber: number;
  warga: ResidentPayment;
  isSelected: boolean;
  isDuplicate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onSelectPayment: (payment: ResidentPayment) => void;
  onEditPayment: (payment: ResidentPayment) => void;
  onInlineUpdatePayment: (payment: ResidentPayment, patch: InlinePaymentPatch) => Promise<void>;
  onDeletePayment: (payment: ResidentPayment) => void;
  onOpenQuickPicker: (request: QuickPickerRequest) => void;
  onRequestIuranConfirm: (request: PendingIuranConfirm) => void;
}

/* Fast zero-hook read-only row for public visitors (renders 400+ block rows instantaneously) */
const ReadOnlyLedgerRow = memo(function ReadOnlyLedgerRow({
  rowNumber,
  warga,
  isSelected,
  onSelectPayment,
}: {
  rowNumber: number;
  warga: ResidentPayment;
  isSelected: boolean;
  onSelectPayment: (payment: ResidentPayment) => void;
}) {
  const displayBlok = formatDisplayBlok(warga);
  const hasRealNama = !isPlaceholderNama(warga.nama);
  const barangText = warga.sumbanganBarang?.trim() || '';
  const isBarangOnly = warga.totalIuran === 0 && barangText.length > 0;
  const keteranganItems = getKeteranganItems(warga);
  const iuranColorClass =
    warga.statusBayar === 'lunas'
      ? 'text-[#15803D]'
      : warga.statusBayar === 'sebagian'
        ? 'text-[#B45309]'
        : 'text-[#B91C1C]';

  return (
    <tr
      onClick={() => onSelectPayment(warga)}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
          e.preventDefault();
          onSelectPayment(warga);
        }
      }}
      tabIndex={0}
      className={`group cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#166534] ${
        isSelected ? 'bg-[#EEF6F0]' : 'hover:bg-[#F7FAF8]'
      }`}
    >
      <td className="py-2 pl-3 pr-1.5 md:pl-4 md:pr-2 text-center font-mono tabular-nums text-[#5A6B60] align-top md:align-middle">
        {rowNumber}
      </td>
      <td
        className={`py-2 pl-2 pr-1.5 md:pl-4 md:pr-2 align-top md:align-middle break-words border-r border-[#E9DCC0] transition-colors ${
          isSelected ? 'bg-[#F3E7C6]' : 'bg-[#FBF5E4] group-hover:bg-[#F5EBD0]'
        }`}
      >
        <span className="block font-mono font-bold tabular-nums text-[#5C3D0A] leading-tight md:px-1">
          {displayBlok}
        </span>
      </td>
      <td className="py-2 px-1 md:px-2 font-medium text-[#111A15] align-top md:align-middle break-words">
        {hasRealNama ? <span className="block leading-snug md:px-1">{warga.nama}</span> : null}
      </td>
      <td className="py-2 px-1 md:px-2 text-left align-top md:align-middle">
        {isBarangOnly ? (
          <span className="text-[#87968C] md:px-1">—</span>
        ) : (
          <span
            className={`block font-mono font-semibold tabular-nums text-[10.5px] sm:text-xs md:text-sm leading-tight md:px-1 whitespace-nowrap ${iuranColorClass}`}
          >
            {formatRupiah(warga.totalIuran)}
          </span>
        )}
      </td>
      <td className="py-2 px-1 md:px-2 text-[#111A15] align-top md:align-middle break-words">
        {barangText ? (
          <span className="block font-medium text-[#166534] leading-snug md:px-1">
            {barangText}
          </span>
        ) : (
          <span className="text-[#87968C] md:px-1">—</span>
        )}
      </td>
      <td className="py-2 pl-1 pr-2 md:pl-2 md:pr-5 text-[#394A40] align-top md:align-middle break-words">
        {keteranganItems.length > 0 ? (
          <span className="block leading-snug md:px-1">{keteranganItems.join(' · ')}</span>
        ) : (
          <span className="text-[#87968C] md:px-1">—</span>
        )}
      </td>
    </tr>
  );
});

/* Responsive 5-Column Inline-Editable Row for Ketua RT & Bendahara */
const InlineEditableRow = memo(function InlineEditableRow({
  rowNumber,
  warga,
  isSelected,
  isDuplicate,
  canDelete,
  onSelectPayment,
  onEditPayment,
  onInlineUpdatePayment,
  onDeletePayment,
  onOpenQuickPicker,
  onRequestIuranConfirm,
}: InlineEditableRowProps) {
  const ed = useInlineRowEditor(warga, onInlineUpdatePayment);
  const [iuranManual, setIuranManual] = useState(false);
  const [ketManual, setKetManual] = useState(false);
  const iuranInputRef = useRef<HTMLInputElement | null>(null);
  const ketInputRef = useRef<HTMLInputElement | null>(null);
  const iuranCancelRef = useRef(false);

  const openIuranConfirm = (nextAmount: number) => {
    const clamped = Math.max(0, Math.min(100000000, Math.round(nextAmount)));
    setIuranManual(false);
    ed.setIuranFocused(false);
    if (clamped === warga.totalIuran) {
      ed.setIuranDraft(String(warga.totalIuran));
      return;
    }
    ed.setIuranDraft(String(warga.totalIuran));
    onRequestIuranConfirm({
      warga,
      previousAmount: warga.totalIuran,
      nextAmount: clamped,
      barang: ed.barangText,
      keterangan: ed.keteranganCombined,
      onReopenEdit: (draftAmount) => {
        iuranCancelRef.current = false;
        setIuranManual(true);
        ed.setIuranFocused(true);
        ed.setIuranDraft(draftAmount > 0 ? String(draftAmount) : '');
        requestAnimationFrame(() => {
          iuranInputRef.current?.focus();
          iuranInputRef.current?.select();
        });
      },
      onCommit: async () => {
        await ed.applyIuranPreset(clamped);
      },
    });
  };

  const submitManualIuran = () => {
    const parsed = ed.iuranDraft.trim() === '' ? 0 : Number.parseInt(ed.iuranDraft, 10) || 0;
    openIuranConfirm(parsed);
  };

  return (
    <tr
      onClick={() => onSelectPayment(warga)}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
          e.preventDefault();
          onSelectPayment(warga);
        }
      }}
      tabIndex={0}
      className={`group cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#166534] ${
        isSelected ? 'bg-[#EEF6F0]' : 'hover:bg-[#F7FAF8]'
      } ${ed.saving ? 'opacity-65' : ''}`}
    >
      {/* Kolom Nomor */}
      <td className="py-2 pl-3 pr-1.5 md:pl-4 md:pr-2 text-center font-mono tabular-nums text-[#5A6B60] align-middle">
        {rowNumber}
      </td>

      {/* Kolom Blok */}
      <td
        className={`py-2 pl-3 pr-2 align-middle border-r border-[#E9DCC0] transition-colors ${
          isSelected ? 'bg-[#F3E7C6]' : 'bg-[#FBF5E4] group-hover:bg-[#F5EBD0]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="space-y-0.5">
          <input
            type="text"
            maxLength={20}
            aria-label={`Blok ${ed.displayNama || ed.displayBlok}`}
            value={ed.blokFocused ? ed.blokDraft : ed.displayBlok}
            onFocus={(e) => {
              ed.setBlokFocused(true);
              ed.setBlokDraft(ed.displayBlok);
              const input = e.currentTarget;
              requestAnimationFrame(() => input.select());
            }}
            onChange={(e) => ed.setBlokDraft(e.target.value)}
            onBlur={() => void ed.commitBlok()}
            onKeyDown={(e) =>
              ed.handleFieldKeyDown(e, () => {
                ed.setBlokFocused(false);
                ed.setBlokDraft(ed.displayBlok);
              })
            }
            className={`w-full min-w-0 h-8 px-2 text-sm font-mono font-bold tabular-nums rounded-lg border transition-colors focus:bg-white focus:border-[#9A6E1B] focus:ring-2 focus:ring-[#9A6E1B]/20 focus:outline-none text-[#5C3D0A] ${
              ed.blokFocused
                ? 'bg-white border-[#9A6E1B]'
                : isDuplicate
                  ? 'bg-[#FEF3C7] border-[#D9A73E] hover:border-[#B88422]'
                  : 'bg-transparent border-transparent hover:border-[#DCC796]'
            }`}
          />
          {canDelete && isDuplicate && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold text-[#7A540E] bg-[#FDE68A] rounded">
              Ganda
            </span>
          )}
        </div>
      </td>

      {/* Kolom Nama */}
      <td
        className="py-2 px-1 md:px-2 font-medium text-[#111A15] align-top md:align-middle break-words"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          type="text"
          maxLength={80}
          aria-label={`Nama warga ${ed.displayBlok}`}
          value={ed.namaFocused ? ed.namaDraft : ed.displayNama}
          placeholder=""
          onFocus={() => {
            ed.setNamaFocused(true);
            ed.setNamaDraft(ed.displayNama);
          }}
          onChange={(e) => ed.setNamaDraft(e.target.value)}
          onBlur={() => void ed.commitNama()}
          onKeyDown={(e) =>
            ed.handleFieldKeyDown(e, () => {
              ed.setNamaFocused(false);
              ed.setNamaDraft(ed.displayNama);
            })
          }
          className={`w-full min-w-0 h-7 md:h-8 px-1 md:px-2 text-[11px] sm:text-xs md:text-sm font-medium rounded-md md:rounded-lg border transition-colors focus:bg-white focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15 focus:outline-none text-[#111A15] ${
            ed.namaFocused
              ? 'bg-white border-[#166534]'
              : ed.displayNama
                ? 'bg-transparent border-transparent hover:border-[#D4DDD6]'
                : 'bg-transparent border-dashed border-[#D7E0DA] hover:border-[#9EB3A5]'
          }`}
        />
      </td>

      {/* Kolom Iuran */}
      <td
        className="py-2 px-1 md:px-2 text-left align-top md:align-middle"
        onClick={(e) => e.stopPropagation()}
      >
        {iuranManual ? (
          <div className="flex items-center gap-1 w-full min-w-0">
            <input
              ref={iuranInputRef}
              type="text"
              inputMode="numeric"
              aria-label={`Iuran ${ed.displayNama || ed.displayBlok}`}
              value={ed.iuranDraft}
              placeholder="0"
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, 9);
                ed.setIuranDraft(digits);
              }}
              onBlur={(e) => {
                if (e.currentTarget.parentElement?.contains(e.relatedTarget as Node)) return;
                if (iuranCancelRef.current) {
                  iuranCancelRef.current = false;
                  return;
                }
                submitManualIuran();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  submitManualIuran();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  iuranCancelRef.current = true;
                  setIuranManual(false);
                  ed.setIuranFocused(false);
                  ed.setIuranDraft(String(warga.totalIuran));
                }
              }}
              className="flex-1 min-w-0 h-8 px-2 text-sm text-left font-mono font-semibold tabular-nums rounded-lg border bg-white border-[#166534] ring-2 ring-[#166534]/15 focus:outline-none text-[#111A15]"
            />
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => submitManualIuran()}
              title="Konfirmasi nominal iuran"
              aria-label={`Konfirmasi iuran ${ed.displayNama || ed.displayBlok}`}
              className="w-8 h-8 shrink-0 inline-flex items-center justify-center rounded-lg bg-[#166534] hover:bg-[#14532D] text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#166534]"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            aria-label={`Pilih nominal iuran ${ed.displayNama || ed.displayBlok}`}
            onClick={(e) => {
              e.stopPropagation();
              onOpenQuickPicker({
                kind: 'iuran',
                anchorRect: e.currentTarget.getBoundingClientRect(),
                currentValue: warga.totalIuran,
                onSelectPreset: (val) => {
                  openIuranConfirm(Number(val));
                },
                onSelectManual: () => {
                  iuranCancelRef.current = false;
                  setIuranManual(true);
                  ed.setIuranFocused(true);
                  ed.setIuranDraft(warga.totalIuran > 0 ? String(warga.totalIuran) : '');
                  requestAnimationFrame(() => {
                    iuranInputRef.current?.focus();
                    iuranInputRef.current?.select();
                  });
                },
              });
            }}
            className={`w-full min-w-0 h-8 px-2 text-sm text-left font-mono font-semibold tabular-nums rounded-lg border transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#166534] ${
              warga.totalIuran === 0 && !ed.isBarangOnly
                ? 'bg-transparent border-dashed border-[#D7E0DA] hover:border-[#9EB3A5] text-[#B91C1C]/75'
                : ed.isBarangOnly
                  ? 'bg-transparent border-transparent hover:border-[#D4DDD6] text-[#87968C]'
                  : `bg-transparent border-transparent hover:border-[#D4DDD6] ${ed.iuranColorClass}`
            }`}
          >
            {ed.isBarangOnly ? '—' : formatRupiah(warga.totalIuran)}
          </button>
        )}
      </td>

      {/* Kolom Barang */}
      <td
        className="py-2 px-1 md:px-2 text-[#111A15] align-top md:align-middle break-words"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          type="text"
          maxLength={160}
          aria-label={`Barang ${ed.displayNama || ed.displayBlok}`}
          value={ed.barangFocused ? ed.barangDraft : ed.barangText}
          placeholder="+ Barang"
          onFocus={() => {
            ed.setBarangFocused(true);
            ed.setBarangDraft(ed.barangText);
          }}
          onChange={(e) => ed.setBarangDraft(e.target.value)}
          onBlur={() => void ed.commitBarang()}
          onKeyDown={(e) =>
            ed.handleFieldKeyDown(e, () => {
              ed.setBarangFocused(false);
              ed.setBarangDraft(ed.barangText);
            })
          }
          className={`w-full min-w-0 h-7 md:h-8 px-1 md:px-2 text-[11px] sm:text-xs md:text-sm rounded-md md:rounded-lg border transition-colors focus:bg-white focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15 focus:outline-none focus:text-[#111A15] ${
            ed.barangFocused
              ? 'bg-white border-[#166534] text-[#111A15]'
              : ed.barangText
                ? 'bg-transparent border-transparent hover:border-[#D4DDD6] font-medium text-[#166534]'
                : 'bg-transparent border-dashed border-[#D7E0DA] hover:border-[#9EB3A5] placeholder:text-[#9AA9A0]'
          }`}
        />
      </td>

      {/* Kolom Keterangan */}
      <td
        className="py-2 pl-1 pr-1 md:pl-2 md:pr-2 text-[#394A40] align-top md:align-middle break-words"
        onClick={(e) => e.stopPropagation()}
      >
        {ketManual ? (
          <input
            ref={ketInputRef}
            type="text"
            maxLength={200}
            aria-label={`Keterangan ${ed.displayNama || ed.displayBlok}`}
            value={ed.ketDraft}
            placeholder="Tulis keterangan..."
            onChange={(e) => ed.setKetDraft(e.target.value)}
            onBlur={() => {
              setKetManual(false);
              void ed.commitKeterangan();
            }}
            onKeyDown={(e) =>
              ed.handleFieldKeyDown(e, () => {
                setKetManual(false);
                ed.setKetFocused(false);
                ed.setKetDraft(ed.keteranganCombined);
              })
            }
            className="w-full min-w-0 h-7 md:h-8 px-1 md:px-2 text-[11px] sm:text-xs md:text-sm rounded-md md:rounded-lg border bg-white border-[#166534] ring-2 ring-[#166534]/15 focus:outline-none text-[#111A15]"
          />
        ) : (
          <button
            type="button"
            aria-label={`Pilih keterangan ${ed.displayNama || ed.displayBlok}`}
            onClick={(e) => {
              e.stopPropagation();
              onOpenQuickPicker({
                kind: 'keterangan',
                anchorRect: e.currentTarget.getBoundingClientRect(),
                currentValue: ed.keteranganCombined,
                onSelectPreset: (val) => {
                  void ed.applyKeteranganPreset(String(val));
                },
                onSelectManual: () => {
                  setKetManual(true);
                  ed.setKetFocused(true);
                  ed.setKetDraft(ed.keteranganCombined);
                  requestAnimationFrame(() => {
                    ketInputRef.current?.focus();
                    ketInputRef.current?.select();
                  });
                },
              });
            }}
            className={`w-full min-w-0 h-7 md:h-8 px-1 md:px-2 text-[11px] sm:text-xs md:text-sm text-left rounded-md md:rounded-lg border transition-colors truncate focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#166534] ${
              ed.keteranganCombined
                ? 'bg-transparent border-transparent hover:border-[#D4DDD6] text-[#394A40]'
                : 'bg-transparent border-dashed border-[#D7E0DA] hover:border-[#9EB3A5] text-[#9AA9A0]'
            }`}
          >
            {ed.keteranganCombined || '+ Ket.'}
          </button>
        )}
      </td>

      <td
        className="py-1.5 pl-0.5 pr-1.5 md:py-2 md:pl-1.5 md:pr-5 text-right align-middle"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-col sm:flex-row items-center justify-end gap-0.5">
          <button
            type="button"
            onClick={() => onEditPayment(warga)}
            title="Edit data jika ada kesalahan"
            aria-label={`Edit ${ed.displayNama || ed.displayBlok}`}
            className="p-1 md:p-1.5 text-[#5A6B60] hover:text-[#111A15] hover:bg-[#EFF3F0] rounded-md md:rounded-lg transition-colors"
          >
            <Pencil className="w-3 h-3 md:w-3.5 md:h-3.5" />
          </button>
          {canDelete && (
            <button
              type="button"
              onClick={() => onDeletePayment(warga)}
              title="Hapus blok / data warga"
              aria-label={`Hapus ${ed.displayNama || ed.displayBlok}`}
              className="p-1 md:p-1.5 text-[#B91C1C] hover:bg-[#FDF2F2] rounded-md md:rounded-lg transition-colors"
            >
              <Trash2 className="w-3 h-3 md:w-3.5 md:h-3.5" />
            </button>
          )}
        </div>
      </td>
    </tr>
  );
});

/* Spacious Unclipped Mobile Inline-Editable Row for Admin & Bendahara */
const MobileEditableRow = memo(function MobileEditableRow({
  rowNumber,
  warga,
  isSelected,
  isDuplicate,
  canDelete,
  onSelectPayment,
  onEditPayment,
  onInlineUpdatePayment,
  onDeletePayment,
  onOpenQuickPicker,
  onRequestIuranConfirm,
}: InlineEditableRowProps) {
  const ed = useInlineRowEditor(warga, onInlineUpdatePayment);
  const [iuranManual, setIuranManual] = useState(false);
  const [ketManual, setKetManual] = useState(false);
  const iuranInputRef = useRef<HTMLInputElement | null>(null);
  const ketInputRef = useRef<HTMLInputElement | null>(null);
  const iuranCancelRef = useRef(false);

  const openIuranConfirm = (nextAmount: number) => {
    const clamped = Math.max(0, Math.min(100000000, Math.round(nextAmount)));
    setIuranManual(false);
    ed.setIuranFocused(false);
    if (clamped === warga.totalIuran) {
      ed.setIuranDraft(String(warga.totalIuran));
      return;
    }
    ed.setIuranDraft(String(warga.totalIuran));
    onRequestIuranConfirm({
      warga,
      previousAmount: warga.totalIuran,
      nextAmount: clamped,
      barang: ed.barangText,
      keterangan: ed.keteranganCombined,
      onReopenEdit: (draftAmount) => {
        iuranCancelRef.current = false;
        setIuranManual(true);
        ed.setIuranFocused(true);
        ed.setIuranDraft(draftAmount > 0 ? String(draftAmount) : '');
        requestAnimationFrame(() => {
          iuranInputRef.current?.focus();
          iuranInputRef.current?.select();
        });
      },
      onCommit: async () => {
        await ed.applyIuranPreset(clamped);
      },
    });
  };

  const submitManualIuran = () => {
    const parsed = ed.iuranDraft.trim() === '' ? 0 : Number.parseInt(ed.iuranDraft, 10) || 0;
    openIuranConfirm(parsed);
  };

  return (
    <div
      onClick={() => onSelectPayment(warga)}
      className={`p-3.5 space-y-2.5 transition-colors ${
        isSelected
          ? 'bg-[#EEF6F0]'
          : isDuplicate && canDelete
            ? 'bg-[#FFFBF2]'
            : 'bg-white'
      } ${ed.saving ? 'opacity-65' : ''}`}
    >
      {/* Baris 1: Nomor + Blok penuh + RT + badge Ganda + tombol Edit & Hapus */}
      <div
        className="flex items-center justify-between gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="text-[11px] font-mono font-semibold tabular-nums text-[#5A6B60] min-w-[20px] shrink-0">
            {rowNumber}.
          </span>
          <input
            type="text"
            maxLength={20}
            aria-label={`Blok ${ed.displayNama || ed.displayBlok}`}
            value={ed.blokFocused ? ed.blokDraft : ed.displayBlok}
            onFocus={(e) => {
              ed.setBlokFocused(true);
              ed.setBlokDraft(ed.displayBlok);
              const input = e.currentTarget;
              requestAnimationFrame(() => input.select());
            }}
            onChange={(e) => ed.setBlokDraft(e.target.value)}
            onBlur={() => void ed.commitBlok()}
            onKeyDown={(e) =>
              ed.handleFieldKeyDown(e, () => {
                ed.setBlokFocused(false);
                ed.setBlokDraft(ed.displayBlok);
              })
            }
            className={`min-w-0 w-28 h-8 px-2.5 text-xs font-mono font-bold tabular-nums rounded-lg border transition-colors focus:bg-white focus:border-[#9A6E1B] focus:outline-none text-[#5C3D0A] ${
              ed.blokFocused
                ? 'bg-white border-[#9A6E1B]'
                : isDuplicate && canDelete
                  ? 'bg-[#FEF3C7] border-[#D9A73E]'
                  : 'bg-[#FBF5E4] border-[#E0CFA4]'
            }`}
          />
          <span className="text-[11px] font-medium text-[#5A6B60] whitespace-nowrap shrink-0">
            {warga.rt}
          </span>
          {canDelete && isDuplicate && (
            <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold text-[#926B20] bg-[#FEF3C7] rounded whitespace-nowrap shrink-0">
              Ganda
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onEditPayment(warga)}
            title="Edit data lengkap"
            aria-label={`Edit ${ed.displayNama || ed.displayBlok}`}
            className="p-2 text-[#4D5E53] bg-[#F3F6F4] hover:text-[#111A15] hover:bg-[#E7EEE9] rounded-lg transition-colors"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          {canDelete && (
            <button
              type="button"
              onClick={() => onDeletePayment(warga)}
              title="Hapus permanen blok ini"
              aria-label={`Hapus ${ed.displayNama || ed.displayBlok}`}
              className="p-2 text-[#B91C1C] bg-[#FDF2F2] hover:bg-[#FAE2E2] rounded-lg transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Baris 2: Nama Warga & Iuran sejajar */}
      <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
        <input
          type="text"
          maxLength={80}
          aria-label={`Nama warga ${ed.displayBlok}`}
          value={ed.namaFocused ? ed.namaDraft : ed.displayNama}
          placeholder="+ Nama warga"
          onFocus={() => {
            ed.setNamaFocused(true);
            ed.setNamaDraft(ed.displayNama);
          }}
          onChange={(e) => ed.setNamaDraft(e.target.value)}
          onBlur={() => void ed.commitNama()}
          onKeyDown={(e) =>
            ed.handleFieldKeyDown(e, () => {
              ed.setNamaFocused(false);
              ed.setNamaDraft(ed.displayNama);
            })
          }
          className={`flex-1 min-w-0 h-9 px-3 text-sm font-medium rounded-lg border transition-colors focus:bg-white focus:border-[#166534] focus:outline-none text-[#111A15] placeholder:text-[#8E9E93] ${
            ed.namaFocused
              ? 'bg-white border-[#166534]'
              : ed.displayNama
                ? 'bg-[#FAFBF9] border-[#E2EAE4]'
                : 'bg-white border-dashed border-[#CFD9D2]'
          }`}
        />

        {iuranManual ? (
          <div className="flex items-center gap-1 w-[156px] shrink-0">
            <input
              ref={iuranInputRef}
              type="text"
              inputMode="numeric"
              aria-label={`Iuran ${ed.displayNama || ed.displayBlok}`}
              value={ed.iuranDraft}
              placeholder="Nominal Rp"
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, 9);
                ed.setIuranDraft(digits);
              }}
              onBlur={(e) => {
                if (e.currentTarget.parentElement?.contains(e.relatedTarget as Node)) return;
                if (iuranCancelRef.current) {
                  iuranCancelRef.current = false;
                  return;
                }
                submitManualIuran();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  submitManualIuran();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  iuranCancelRef.current = true;
                  setIuranManual(false);
                  ed.setIuranFocused(false);
                  ed.setIuranDraft(String(warga.totalIuran));
                }
              }}
              className="flex-1 min-w-0 h-9 px-2 text-xs text-right font-mono font-semibold tabular-nums rounded-lg border bg-white border-[#166534] focus:outline-none text-[#111A15]"
            />
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => submitManualIuran()}
              title="Konfirmasi nominal iuran"
              aria-label={`Konfirmasi iuran ${ed.displayNama || ed.displayBlok}`}
              className="w-9 h-9 shrink-0 inline-flex items-center justify-center rounded-lg bg-[#166534] hover:bg-[#14532D] text-white transition-colors"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            aria-label={`Pilih nominal iuran ${ed.displayNama || ed.displayBlok}`}
            onClick={(e) => {
              e.stopPropagation();
              onOpenQuickPicker({
                kind: 'iuran',
                anchorRect: e.currentTarget.getBoundingClientRect(),
                currentValue: warga.totalIuran,
                onSelectPreset: (val) => {
                  openIuranConfirm(Number(val));
                },
                onSelectManual: () => {
                  iuranCancelRef.current = false;
                  setIuranManual(true);
                  ed.setIuranFocused(true);
                  ed.setIuranDraft(warga.totalIuran > 0 ? String(warga.totalIuran) : '');
                  requestAnimationFrame(() => {
                    iuranInputRef.current?.focus();
                    iuranInputRef.current?.select();
                  });
                },
              });
            }}
            className={`w-[128px] shrink-0 h-9 px-2.5 text-xs text-right font-mono font-semibold tabular-nums rounded-lg border transition-colors whitespace-nowrap ${
              warga.totalIuran === 0 && !ed.isBarangOnly
                ? 'bg-white border-dashed border-[#CFD9D2] text-[#B91C1C]/80'
                : ed.isBarangOnly
                  ? 'bg-[#FAFBF9] border-[#E2EAE4] text-[#87968C]'
                  : `bg-[#FAFBF9] border-[#E2EAE4] ${ed.iuranColorClass}`
            }`}
          >
            {ed.isBarangOnly ? 'Barang' : formatRupiah(warga.totalIuran)}
          </button>
        )}
      </div>

      {/* Baris 3: Barang & Keterangan sejajar */}
      <div className="grid grid-cols-2 gap-2" onClick={(e) => e.stopPropagation()}>
        <input
          type="text"
          maxLength={160}
          aria-label={`Barang ${ed.displayNama || ed.displayBlok}`}
          value={ed.barangFocused ? ed.barangDraft : ed.barangText}
          placeholder="+ Barang"
          onFocus={() => {
            ed.setBarangFocused(true);
            ed.setBarangDraft(ed.barangText);
          }}
          onChange={(e) => ed.setBarangDraft(e.target.value)}
          onBlur={() => void ed.commitBarang()}
          onKeyDown={(e) =>
            ed.handleFieldKeyDown(e, () => {
              ed.setBarangFocused(false);
              ed.setBarangDraft(ed.barangText);
            })
          }
          className={`w-full min-w-0 h-9 px-3 text-xs rounded-lg border transition-colors focus:bg-white focus:border-[#166534] focus:outline-none ${
            ed.barangFocused
              ? 'bg-white border-[#166534] text-[#111A15]'
              : ed.barangText
                ? 'bg-[#FAFBF9] border-[#E2EAE4] font-medium text-[#166534]'
                : 'bg-white border-dashed border-[#CFD9D2] text-[#111A15] placeholder:text-[#8E9E93]'
          }`}
        />

        {ketManual ? (
          <input
            ref={ketInputRef}
            type="text"
            maxLength={200}
            aria-label={`Keterangan ${ed.displayNama || ed.displayBlok}`}
            value={ed.ketDraft}
            placeholder="Keterangan..."
            onChange={(e) => ed.setKetDraft(e.target.value)}
            onBlur={() => {
              setKetManual(false);
              void ed.commitKeterangan();
            }}
            onKeyDown={(e) =>
              ed.handleFieldKeyDown(e, () => {
                setKetManual(false);
                ed.setKetFocused(false);
                ed.setKetDraft(ed.keteranganCombined);
              })
            }
            className="w-full min-w-0 h-9 px-3 text-xs rounded-lg border bg-white border-[#166534] focus:outline-none text-[#111A15]"
          />
        ) : (
          <button
            type="button"
            aria-label={`Pilih keterangan ${ed.displayNama || ed.displayBlok}`}
            onClick={(e) => {
              e.stopPropagation();
              onOpenQuickPicker({
                kind: 'keterangan',
                anchorRect: e.currentTarget.getBoundingClientRect(),
                currentValue: ed.keteranganCombined,
                onSelectPreset: (val) => {
                  void ed.applyKeteranganPreset(String(val));
                },
                onSelectManual: () => {
                  setKetManual(true);
                  ed.setKetFocused(true);
                  ed.setKetDraft(ed.keteranganCombined);
                  requestAnimationFrame(() => {
                    ketInputRef.current?.focus();
                    ketInputRef.current?.select();
                  });
                },
              });
            }}
            className={`w-full min-w-0 h-9 px-3 text-xs text-left rounded-lg border transition-colors truncate ${
              ed.keteranganCombined
                ? 'bg-[#FAFBF9] border-[#E2EAE4] text-[#394A40]'
                : 'bg-white border-dashed border-[#CFD9D2] text-[#8E9E93]'
            }`}
          >
            {ed.keteranganCombined || '+ Ket.'}
          </button>
        )}
      </div>
    </div>
  );
});

interface InlineQuickAddProps {
  targetPerRumah: number;
  onCreate: (input: PaymentInput) => Promise<void>;
  onOpenQuickPicker: (request: QuickPickerRequest) => void;
}

function InlineQuickAdd({ targetPerRumah, onCreate, onOpenQuickPicker }: InlineQuickAddProps) {
  const [blokText, setBlokText] = useState('');
  const [namaText, setNamaText] = useState('');
  const [iuranText, setIuranText] = useState('');
  const [barangText, setBarangText] = useState('');
  const [ketText, setKetText] = useState('');
  const [iuranManual, setIuranManual] = useState(false);
  const [ketManual, setKetManual] = useState(false);
  const iuranInputRef = useRef<HTMLInputElement | null>(null);
  const ketInputRef = useRef<HTMLInputElement | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorHint, setErrorHint] = useState<string | null>(null);

  const canSubmit = blokText.trim().length > 0 && !saving;

  const handleSave = async () => {
    setErrorHint(null);
    const parsedBlok = parseBlokInput(blokText);
    if (!parsedBlok) {
      setErrorHint('Format blok contoh: B1.1, b1 1, b1/1, atau B1 no 1');
      return;
    }
    if (isForbiddenHouseNumber(parsedBlok.nomorRumah)) {
      setErrorHint('Sesuai denah Mabu Park, pada tiap blok tidak ada nomor 13.');
      return;
    }
    const cleanNama = namaText.trim() || PLACEHOLDER_NAMA_SENTINEL;

    const numericIuran = iuranText.trim() === '' ? 0 : Number.parseInt(iuranText, 10) || 0;
    const clampedIuran = Math.max(0, Math.min(100000000, numericIuran));
    const cleanBarang = barangText.trim().slice(0, 160);
    const shouldClearKet = clampedIuran <= 0 && isPlaceholderNama(cleanNama);
    const cleanKet = shouldClearKet ? '' : ketText.trim().slice(0, 200);
    const derivedStatus = deriveStatusBayar(clampedIuran, cleanBarang, targetPerRumah);

    setSaving(true);
    try {
      await onCreate({
        blokGroup: parsedBlok.blokGroup,
        nomorRumah: parsedBlok.nomorRumah,
        rt: parsedBlok.rt,
        nama: cleanNama.slice(0, 80),
        statusBayar: derivedStatus,
        totalIuran: clampedIuran,
        sumbanganBarang: cleanBarang,
        partisipasi: [],
        catatan: cleanKet,
      });
      setBlokText('');
      setNamaText('');
      setIuranText('');
      setBarangText('');
      setKetText('');
      setIuranManual(false);
      setKetManual(false);
    } catch {
      setErrorHint('Gagal menyimpan. Coba lagi.');
    } finally {
      setSaving(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void handleSave();
    }
  };

  const formatBlokOnBlur = () => {
    const parsed = parseBlokInput(blokText);
    if (parsed) {
      setBlokText(formatBlokCode(parsed.blokGroup, parsed.nomorRumah));
    }
  };

  const parsedQuickIuran = iuranText.trim() === '' ? 0 : Number.parseInt(iuranText, 10) || 0;

  return (
    <>
      <tr className="bg-[#F6FAF7]/90 border-t border-[#DCE6DF]">
        <td className="py-2 pl-3 pr-1.5 md:py-2.5 md:pl-4 md:pr-2 text-center font-mono text-xs text-[#8E9E93]">
          +
        </td>
        <td className="py-2 pl-2 pr-1.5 md:py-2.5 md:pl-4 md:pr-2 bg-[#FBF5E4]/85 border-r border-[#E9DCC0]">
          <input
            type="text"
            maxLength={20}
            aria-label="Blok warga baru"
            value={blokText}
            onChange={(e) => {
              setBlokText(e.target.value);
              if (errorHint) setErrorHint(null);
            }}
            onBlur={formatBlokOnBlur}
            onKeyDown={handleKeyDown}
            placeholder="B1.1"
            className="w-full min-w-0 h-7 md:h-8 px-1.5 md:px-2 text-[10.5px] sm:text-xs md:text-sm font-mono font-bold bg-white border border-[#DFCFA7] rounded-md md:rounded-lg text-[#5C3D0A] placeholder:text-[#A89160] focus:border-[#9A6E1B] focus:ring-2 focus:ring-[#9A6E1B]/20 focus:outline-none"
          />
        </td>
        <td className="py-2 px-1 md:py-2.5 md:px-2">
          <input
            type="text"
            maxLength={80}
            aria-label="Nama warga baru"
            value={namaText}
            onChange={(e) => {
              setNamaText(e.target.value);
              if (errorHint) setErrorHint(null);
            }}
            onKeyDown={handleKeyDown}
            placeholder="+ Nama"
            className="w-full min-w-0 h-7 md:h-8 px-1 md:px-2 text-[11px] sm:text-xs md:text-sm bg-white border border-[#CED8D0] rounded-md md:rounded-lg text-[#111A15] placeholder:text-[#9AA9A0] focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15 focus:outline-none"
          />
        </td>
        <td className="py-2 px-1 md:py-2.5 md:px-2">
          {iuranManual ? (
            <div className="flex items-center gap-1 w-full min-w-0">
              <input
                ref={iuranInputRef}
                type="text"
                inputMode="numeric"
                aria-label="Iuran warga baru"
                value={iuranText}
                onChange={(e) => setIuranText(e.target.value.replace(/\D/g, '').slice(0, 9))}
                onBlur={(e) => {
                  if (e.currentTarget.parentElement?.contains(e.relatedTarget as Node)) return;
                  setIuranManual(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    setIuranManual(false);
                  } else {
                    handleKeyDown(e);
                  }
                }}
                placeholder="Rp"
                className="flex-1 min-w-0 h-7 md:h-8 px-1 md:px-2 text-[10.5px] sm:text-xs md:text-sm text-left font-mono tabular-nums bg-white border border-[#166534] ring-2 ring-[#166534]/15 rounded-md md:rounded-lg text-[#111A15] placeholder:text-[#9AA9A0] focus:outline-none"
              />
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setIuranManual(false)}
                title="Konfirmasi nominal iuran"
                aria-label="Konfirmasi iuran warga baru"
                className="w-7 h-7 md:w-8 md:h-8 shrink-0 inline-flex items-center justify-center rounded-md md:rounded-lg bg-[#166534] hover:bg-[#14532D] text-white transition-colors"
              >
                <Check className="w-3.5 h-3.5 md:w-4 md:h-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              aria-label="Pilih nominal iuran warga baru"
              onClick={(e) => {
                onOpenQuickPicker({
                  kind: 'iuran',
                  anchorRect: e.currentTarget.getBoundingClientRect(),
                  currentValue: parsedQuickIuran,
                  onSelectPreset: (val) => {
                    setIuranText(String(val));
                  },
                  onSelectManual: () => {
                    setIuranManual(true);
                    requestAnimationFrame(() => {
                      iuranInputRef.current?.focus();
                      iuranInputRef.current?.select();
                    });
                  },
                });
              }}
              className={`w-full min-w-0 h-7 md:h-8 px-1 md:px-2 text-[10.5px] sm:text-xs md:text-sm text-left font-mono tabular-nums bg-white border border-[#CED8D0] hover:border-[#166534] rounded-md md:rounded-lg truncate transition-colors ${
                parsedQuickIuran > 0 ? 'font-semibold text-[#111A15]' : 'text-[#9AA9A0]'
              }`}
            >
              {parsedQuickIuran > 0 ? formatRupiah(parsedQuickIuran) : 'Rp'}
            </button>
          )}
        </td>
        <td className="py-2 px-1 md:py-2.5 md:px-2">
          <input
            type="text"
            maxLength={160}
            aria-label="Sumbangan barang warga baru"
            value={barangText}
            onChange={(e) => setBarangText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Barang"
            className="w-full min-w-0 h-7 md:h-8 px-1 md:px-2 text-[11px] sm:text-xs md:text-sm bg-white border border-[#CED8D0] rounded-md md:rounded-lg text-[#111A15] placeholder:text-[#9AA9A0] focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15 focus:outline-none"
          />
        </td>
        <td className="py-2 px-1 md:py-2.5 md:px-2">
          {ketManual ? (
            <input
              ref={ketInputRef}
              type="text"
              maxLength={200}
              aria-label="Keterangan warga baru"
              value={ketText}
              onChange={(e) => setKetText(e.target.value)}
              onBlur={() => setKetManual(false)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  setKetManual(false);
                } else {
                  handleKeyDown(e);
                }
              }}
              placeholder="Ket."
              className="w-full min-w-0 h-7 md:h-8 px-1 md:px-2 text-[11px] sm:text-xs md:text-sm bg-white border border-[#166534] ring-2 ring-[#166534]/15 rounded-md md:rounded-lg text-[#111A15] placeholder:text-[#9AA9A0] focus:outline-none"
            />
          ) : (
            <button
              type="button"
              aria-label="Pilih keterangan warga baru"
              onClick={(e) => {
                onOpenQuickPicker({
                  kind: 'keterangan',
                  anchorRect: e.currentTarget.getBoundingClientRect(),
                  currentValue: ketText,
                  onSelectPreset: (val) => {
                    setKetText(String(val));
                  },
                  onSelectManual: () => {
                    setKetManual(true);
                    requestAnimationFrame(() => {
                      ketInputRef.current?.focus();
                      ketInputRef.current?.select();
                    });
                  },
                });
              }}
              className={`w-full min-w-0 h-7 md:h-8 px-1 md:px-2 text-[11px] sm:text-xs md:text-sm text-left bg-white border border-[#CED8D0] hover:border-[#166534] rounded-md md:rounded-lg truncate transition-colors ${
                ketText.trim() ? 'text-[#111A15]' : 'text-[#9AA9A0]'
              }`}
            >
              {ketText.trim() || 'Ket.'}
            </button>
          )}
        </td>
        <td className="py-2 pl-0.5 pr-1.5 md:py-2.5 md:pl-1.5 md:pr-5 text-right">
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => void handleSave()}
            title="Simpan baris warga baru"
            aria-label="Simpan baris warga baru"
            className="inline-flex items-center justify-center gap-1 w-6 h-7 md:w-auto md:h-8 md:px-2.5 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] disabled:opacity-45 rounded-md md:rounded-lg transition-colors"
          >
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden md:inline">{saving ? '...' : 'Simpan'}</span>
          </button>
        </td>
      </tr>
      {errorHint && (
        <tr className="bg-[#FDF2F2]">
          <td colSpan={7} className="px-3 md:px-4 py-1.5 text-xs font-medium text-[#B91C1C]">
            {errorHint}
          </td>
        </tr>
      )}
    </>
  );
}

function MobileQuickAdd({ targetPerRumah, onCreate, onOpenQuickPicker }: InlineQuickAddProps) {
  const [blokText, setBlokText] = useState('');
  const [namaText, setNamaText] = useState('');
  const [iuranText, setIuranText] = useState('');
  const [barangText, setBarangText] = useState('');
  const [ketText, setKetText] = useState('');
  const [iuranManual, setIuranManual] = useState(false);
  const [ketManual, setKetManual] = useState(false);
  const iuranInputRef = useRef<HTMLInputElement | null>(null);
  const ketInputRef = useRef<HTMLInputElement | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorHint, setErrorHint] = useState<string | null>(null);

  const canSubmit = blokText.trim().length > 0 && !saving;
  const parsedQuickIuran = iuranText.trim() === '' ? 0 : Number.parseInt(iuranText, 10) || 0;

  const handleSave = async () => {
    setErrorHint(null);
    const parsedBlok = parseBlokInput(blokText);
    if (!parsedBlok) {
      setErrorHint('Format blok contoh: B1.1, C1 5, atau B1 no 1');
      return;
    }
    if (isForbiddenHouseNumber(parsedBlok.nomorRumah)) {
      setErrorHint('Sesuai denah Mabu Park, pada tiap blok tidak ada nomor 13.');
      return;
    }
    const cleanNama = namaText.trim() || PLACEHOLDER_NAMA_SENTINEL;
    const clampedIuran = Math.max(0, Math.min(100000000, parsedQuickIuran));
    const cleanBarang = barangText.trim().slice(0, 160);
    const shouldClearKet = clampedIuran <= 0 && isPlaceholderNama(cleanNama);
    const cleanKet = shouldClearKet ? '' : ketText.trim().slice(0, 200);
    const derivedStatus = deriveStatusBayar(clampedIuran, cleanBarang, targetPerRumah);

    setSaving(true);
    try {
      await onCreate({
        blokGroup: parsedBlok.blokGroup,
        nomorRumah: parsedBlok.nomorRumah,
        rt: parsedBlok.rt,
        nama: cleanNama.slice(0, 80),
        statusBayar: derivedStatus,
        totalIuran: clampedIuran,
        sumbanganBarang: cleanBarang,
        partisipasi: [],
        catatan: cleanKet,
      });
      setBlokText('');
      setNamaText('');
      setIuranText('');
      setBarangText('');
      setKetText('');
      setIuranManual(false);
      setKetManual(false);
    } catch {
      setErrorHint('Gagal menyimpan. Coba lagi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-3.5 bg-[#F4FAF6] border-t border-[#DCE6DF] space-y-2.5">
      <p className="text-[11px] font-semibold text-[#166534]">Tambah Blok / Warga Baru</p>
      {errorHint && (
        <p className="text-xs font-medium text-[#B91C1C] bg-[#FDF2F2] border border-[#EBCACA] rounded-lg px-2.5 py-1.5">
          {errorHint}
        </p>
      )}
      <input
        type="text"
        maxLength={20}
        aria-label="Blok warga baru"
        value={blokText}
        onChange={(e) => {
          setBlokText(e.target.value);
          if (errorHint) setErrorHint(null);
        }}
        onBlur={() => {
          const parsed = parseBlokInput(blokText);
          if (parsed) setBlokText(formatBlokCode(parsed.blokGroup, parsed.nomorRumah));
        }}
        placeholder="Blok (mis. B1.1, C1 5)"
        className="w-full h-9 px-3 text-xs font-mono font-bold bg-[#FBF5E4] border border-[#E0CFA4] rounded-lg text-[#5C3D0A] placeholder:text-[#A89160] focus:bg-white focus:border-[#9A6E1B] focus:outline-none"
      />
      <div className="flex items-center gap-2">
        <input
          type="text"
          maxLength={80}
          aria-label="Nama warga baru"
          value={namaText}
          onChange={(e) => setNamaText(e.target.value)}
          placeholder="+ Nama warga"
          className="flex-1 min-w-0 h-9 px-3 text-xs bg-white border border-[#CED8D0] rounded-lg text-[#111A15] placeholder:text-[#8E9E93] focus:border-[#166534] focus:outline-none"
        />
        {iuranManual ? (
          <div className="flex items-center gap-1 w-[156px] shrink-0">
            <input
              ref={iuranInputRef}
              type="text"
              inputMode="numeric"
              aria-label="Iuran warga baru"
              value={iuranText}
              onChange={(e) => setIuranText(e.target.value.replace(/\D/g, '').slice(0, 9))}
              onBlur={(e) => {
                if (e.currentTarget.parentElement?.contains(e.relatedTarget as Node)) return;
                setIuranManual(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'Escape') {
                  e.preventDefault();
                  setIuranManual(false);
                }
              }}
              placeholder="Nominal Rp"
              className="flex-1 min-w-0 h-9 px-2 text-xs text-right font-mono tabular-nums bg-white border border-[#166534] rounded-lg text-[#111A15] focus:outline-none"
            />
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setIuranManual(false)}
              title="Konfirmasi nominal iuran"
              aria-label="Konfirmasi iuran warga baru"
              className="w-9 h-9 shrink-0 inline-flex items-center justify-center rounded-lg bg-[#166534] hover:bg-[#14532D] text-white transition-colors"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={(e) => {
              onOpenQuickPicker({
                kind: 'iuran',
                anchorRect: e.currentTarget.getBoundingClientRect(),
                currentValue: parsedQuickIuran,
                onSelectPreset: (val) => setIuranText(String(val)),
                onSelectManual: () => {
                  setIuranManual(true);
                  requestAnimationFrame(() => {
                    iuranInputRef.current?.focus();
                    iuranInputRef.current?.select();
                  });
                },
              });
            }}
            className={`w-[128px] shrink-0 h-9 px-2.5 text-xs text-right font-mono tabular-nums bg-white border border-[#CED8D0] rounded-lg whitespace-nowrap ${
              parsedQuickIuran > 0 ? 'font-semibold text-[#111A15]' : 'text-[#8E9E93]'
            }`}
          >
            {parsedQuickIuran > 0 ? formatRupiah(parsedQuickIuran) : 'Pilih Nominal'}
          </button>
        )}
      </div>
      <div className="flex items-center gap-2">
        <input
          type="text"
          maxLength={160}
          aria-label="Sumbangan barang warga baru"
          value={barangText}
          onChange={(e) => setBarangText(e.target.value)}
          placeholder="+ Barang"
          className="flex-1 min-w-0 h-9 px-3 text-xs bg-white border border-[#CED8D0] rounded-lg text-[#111A15] placeholder:text-[#8E9E93] focus:border-[#166534] focus:outline-none"
        />
      </div>
      <div className="flex items-center gap-2">
        {ketManual ? (
          <input
            ref={ketInputRef}
            type="text"
            maxLength={200}
            aria-label="Keterangan warga baru"
            value={ketText}
            onChange={(e) => setKetText(e.target.value)}
            onBlur={() => setKetManual(false)}
            placeholder="Keterangan..."
            className="flex-1 min-w-0 h-9 px-3 text-xs bg-white border border-[#166534] rounded-lg text-[#111A15] focus:outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={(e) => {
              onOpenQuickPicker({
                kind: 'keterangan',
                anchorRect: e.currentTarget.getBoundingClientRect(),
                currentValue: ketText,
                onSelectPreset: (val) => setKetText(String(val)),
                onSelectManual: () => {
                  setKetManual(true);
                  requestAnimationFrame(() => {
                    ketInputRef.current?.focus();
                    ketInputRef.current?.select();
                  });
                },
              });
            }}
            className={`flex-1 min-w-0 h-9 px-3 text-xs text-left bg-white border border-[#CED8D0] rounded-lg truncate ${
              ketText.trim() ? 'text-[#111A15]' : 'text-[#8E9E93]'
            }`}
          >
            {ketText.trim() || '+ Keterangan'}
          </button>
        )}
        <button
          type="button"
          disabled={!canSubmit}
          onClick={() => void handleSave()}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] disabled:opacity-45 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Check className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{saving ? '...' : 'Simpan'}</span>
        </button>
      </div>
    </div>
  );
}

export function ResidentLedger({
  program,
  rows,
  allPayments,
  totalCount,
  searchQuery,
  onSearchChange,
  rtFilter,
  onRtFilterChange,
  blokGroupFilter,
  onBlokGroupFilterChange,
  statusFilter,
  onStatusFilterChange,
  groupCounts,
  sortField,
  sortDirection,
  onSortChange,
  viewMode,
  onViewModeChange,
  onResetFilters,
  hasActiveFilters,
  selectedPaymentId,
  onSelectPayment,
  canEdit,
  canDelete,
  duplicateBlokKeys,
  onOpenBlockAudit,
  onAddPayment,
  onEditPayment,
  onInlineUpdatePayment,
  onInlineCreatePayment,
  onDeletePayment,
}: ResidentLedgerProps) {
  const subtotalIuran = rows.reduce((sum, w) => sum + w.totalIuran, 0);
  const subtotalTarget = rows.length * program.targetPerRumah;
  const jumlahBarang = rows.filter((w) => Boolean(w.sumbanganBarang?.trim())).length;
  const totalPartisipasiIuran = allPayments.filter((w) => w.totalIuran > 0).length;
  const hasAnyParticipation =
    totalPartisipasiIuran > 0 ||
    allPayments.some((w) => Boolean(w.sumbanganBarang?.trim()));
  const waSummaryUrl = buildWhatsappIuranSummaryUrl(program, allPayments);
  const programTheme = getProgramTheme(program);

  const [quickPicker, setQuickPicker] = useState<QuickPickerRequest | null>(null);
  const openQuickPicker = useCallback((request: QuickPickerRequest) => {
    setQuickPicker(request);
  }, []);
  const closeQuickPicker = useCallback(() => {
    setQuickPicker(null);
  }, []);

  const [pendingIuranConfirm, setPendingIuranConfirm] = useState<PendingIuranConfirm | null>(null);
  const [confirmingIuran, setConfirmingIuran] = useState(false);
  const [confirmIuranError, setConfirmIuranError] = useState<string | null>(null);
  const [savedWaReply, setSavedWaReply] = useState<{
    message: string;
    url: string;
    blokLabel: string;
  } | null>(null);
  const [copiedSavedWa, setCopiedSavedWa] = useState(false);

  const requestIuranConfirm = useCallback((request: PendingIuranConfirm) => {
    setConfirmIuranError(null);
    setPendingIuranConfirm(request);
  }, []);

  const closeIuranConfirm = useCallback(() => {
    if (confirmingIuran) return;
    setConfirmIuranError(null);
    setPendingIuranConfirm(null);
  }, [confirmingIuran]);

  const handleEditFromConfirm = useCallback(() => {
    if (!pendingIuranConfirm || confirmingIuran) return;
    const { nextAmount, onReopenEdit } = pendingIuranConfirm;
    setConfirmIuranError(null);
    setPendingIuranConfirm(null);
    requestAnimationFrame(() => onReopenEdit(nextAmount));
  }, [pendingIuranConfirm, confirmingIuran]);

  const handleConfirmIuranOk = useCallback(async () => {
    if (!pendingIuranConfirm || confirmingIuran) return;
    const { warga, nextAmount, barang, keterangan, onCommit } = pendingIuranConfirm;
    setConfirmingIuran(true);
    setConfirmIuranError(null);
    try {
      await onCommit();
      setPendingIuranConfirm(null);
      if (nextAmount > 0 || barang.trim().length > 0) {
        const updatedSnapshot = {
          blokGroup: warga.blokGroup,
          nomorRumah: warga.nomorRumah,
          rt: warga.rt,
          nama: warga.nama,
          totalIuran: nextAmount,
          sumbanganBarang: barang,
          catatan: keterangan,
          partisipasi: [],
          statusBayar: deriveStatusBayar(nextAmount, barang, program.targetPerRumah),
        };
        setCopiedSavedWa(false);
        setSavedWaReply({
          message: buildWhatsappPaymentConfirmationMessage(program, updatedSnapshot),
          url: buildWhatsappPaymentConfirmationUrl(program, updatedSnapshot),
          blokLabel: formatDisplayBlok(warga),
        });
      }
    } catch {
      setConfirmIuranError('Gagal menyimpan nominal iuran. Silakan coba lagi.');
    } finally {
      setConfirmingIuran(false);
    }
  }, [pendingIuranConfirm, confirmingIuran, program]);

  const handleCopySavedWa = useCallback(async () => {
    if (!savedWaReply) return;
    try {
      await navigator.clipboard.writeText(savedWaReply.message);
      setCopiedSavedWa(true);
      window.setTimeout(() => setCopiedSavedWa(false), 2000);
    } catch {
      setCopiedSavedWa(false);
    }
  }, [savedWaReply]);

  useEffect(() => {
    if (!pendingIuranConfirm && !savedWaReply) return;
    const handleKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && !confirmingIuran) {
        if (savedWaReply) {
          setSavedWaReply(null);
          return;
        }
        setConfirmIuranError(null);
        setPendingIuranConfirm(null);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [pendingIuranConfirm, savedWaReply, confirmingIuran]);

  const initialSavedWidths = useRef<ColumnWidths | null>(loadSavedColumnWidths());
  const hasCustomWidthsRef = useRef<boolean>(initialSavedWidths.current !== null);
  const autoFittedOnceRef = useRef<boolean>(false);
  const [columnWidths, setColumnWidths] = useState<ColumnWidths>(
    () => initialSavedWidths.current ?? DEFAULT_COLUMN_WIDTHS,
  );
  const [resizingCol, setResizingCol] = useState<ColumnKey | null>(null);

  useEffect(() => {
    if (hasCustomWidthsRef.current || autoFittedOnceRef.current || rows.length === 0) return;
    autoFittedOnceRef.current = true;
    setColumnWidths(computeAutoFitWidths(rows, subtotalIuran, canEdit));
  }, [rows, subtotalIuran, canEdit]);

  const handleAutoFitAll = useCallback(() => {
    const fitted = computeAutoFitWidths(rows, subtotalIuran, canEdit);
    hasCustomWidthsRef.current = true;
    setColumnWidths(fitted);
    saveColumnWidths(fitted);
  }, [rows, subtotalIuran, canEdit]);

  const handleAutoFitColumn = useCallback(
    (key: ColumnKey) => {
      const fittedWidth = measureColumnAutoWidth(key, rows, subtotalIuran, canEdit);
      hasCustomWidthsRef.current = true;
      setColumnWidths((prev) => {
        const next = { ...prev, [key]: fittedWidth };
        saveColumnWidths(next);
        return next;
      });
    },
    [rows, subtotalIuran, canEdit],
  );

  const handleStartColumnResize = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>, key: ColumnKey) => {
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startWidth = columnWidths[key];
      let latestWidth = startWidth;

      setResizingCol(key);
      hasCustomWidthsRef.current = true;
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';

      const handleMove = (moveEvent: PointerEvent) => {
        const delta = moveEvent.clientX - startX;
        latestWidth = clampColumnWidth(key, startWidth + delta);
        setColumnWidths((prev) => (prev[key] === latestWidth ? prev : { ...prev, [key]: latestWidth }));
      };

      const handleUp = () => {
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        setResizingCol(null);
        setColumnWidths((prev) => {
          const next = { ...prev, [key]: latestWidth };
          saveColumnWidths(next);
          return next;
        });
      };

      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp);
    },
    [columnWidths],
  );

  const totalTableWidth =
    columnWidths.no +
    columnWidths.blok +
    columnWidths.nama +
    columnWidths.iuran +
    columnWidths.barang +
    columnWidths.keterangan +
    (canEdit ? columnWidths.aksi : 0);

  const renderResizeHandle = (key: ColumnKey, label: string) => (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={`Ubah lebar kolom ${label} (klik ganda untuk sesuaikan otomatis)`}
      title="Geser untuk ubah lebar • Klik ganda sesuaikan otomatis"
      onPointerDown={(e) => handleStartColumnResize(e, key)}
      onDoubleClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        handleAutoFitColumn(key);
      }}
      onClick={(e) => e.stopPropagation()}
      className="group/resizer absolute top-0 right-0 h-full w-2.5 -mr-1 cursor-col-resize select-none touch-none z-10 flex items-center justify-center"
    >
      <span
        className={`block h-3/5 w-[2px] rounded-full transition-colors ${
          resizingCol === key
            ? 'bg-[#166534] h-full'
            : 'bg-[#CBD6CE]/80 group-hover/resizer:bg-[#166534] group-hover/resizer:h-4/5'
        }`}
      />
    </div>
  );

  useEffect(() => {
    if (!quickPicker) return;
    const handleKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setQuickPicker(null);
    };
    const handleDismiss = () => setQuickPicker(null);
    window.addEventListener('keydown', handleKey);
    window.addEventListener('scroll', handleDismiss, true);
    window.addEventListener('resize', handleDismiss);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('scroll', handleDismiss, true);
      window.removeEventListener('resize', handleDismiss);
    };
  }, [quickPicker]);

  const showEmptyState =
    rows.length === 0 && (!canEdit || hasActiveFilters || viewMode === 'kartu');

  return (
    <section
      id="daftar-warga"
      aria-labelledby="daftar-warga-heading"
      className="scroll-mt-6 min-w-0 w-full space-y-4"
    >
      {/* Section Header — Centered on mobile, left-right on desktop */}
      <div className="flex flex-col items-center sm:flex-row sm:items-center justify-between gap-3">
        <h2
          id="daftar-warga-heading"
          className="text-base sm:text-xl font-bold tracking-tight text-[#111A15] text-center sm:text-left text-balance"
        >
          Daftar Warga — {renderUnbrokenText(program.labelSingkat)}
        </h2>

        <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2.5">
          {canEdit && (
            <button
              type="button"
              onClick={onAddPayment}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-xl transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534]"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tambah Warga</span>
            </button>
          )}

          {/* View Mode Segmented Control */}
          <div
            role="group"
            aria-label="Mode tampilan daftar warga"
            className="inline-flex items-center p-1 bg-[#E7EEE9] rounded-xl"
          >
            <button
              type="button"
              onClick={() => onViewModeChange('tabel')}
              aria-pressed={viewMode === 'tabel'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534] ${
                viewMode === 'tabel'
                  ? 'bg-white text-[#111A15] shadow-xs'
                  : 'text-[#4D5E53] hover:text-[#111A15]'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tabel</span>
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('kartu')}
              aria-pressed={viewMode === 'kartu'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534] ${
                viewMode === 'kartu'
                  ? 'bg-white text-[#111A15] shadow-xs'
                  : 'text-[#4D5E53] hover:text-[#111A15]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Kartu Blok</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Ledger Surface */}
      <div className="mabu-surface rounded-2xl overflow-hidden w-full min-w-0">
        {/* Filter Toolbar */}
        <div className="p-3.5 sm:p-5 border-b border-[#E8EEEA] space-y-3 bg-[#FCFDFC]">
          <div className="flex flex-col lg:flex-row lg:items-center gap-3 min-w-0">
            {/* Search Input dengan Efek Laser Keliling */}
            <div className="mabu-search-laser group relative w-full lg:flex-1 min-w-0 rounded-xl">
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-10 w-full h-full overflow-visible opacity-90 group-focus-within:opacity-100 transition-opacity"
                fill="none"
              >
                {/* Halo lembut mengikuti jalur laser */}
                <rect
                  x="0"
                  y="0"
                  width="100%"
                  height="100%"
                  rx="12"
                  ry="12"
                  pathLength={100}
                  stroke="#22C55E"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeOpacity="0.4"
                  className="mabu-laser-tail"
                  style={{ filter: 'blur(2.5px)' }}
                />
                {/* Ekor laser hijau */}
                <rect
                  x="0"
                  y="0"
                  width="100%"
                  height="100%"
                  rx="12"
                  ry="12"
                  pathLength={100}
                  stroke="#16A34A"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeOpacity="0.7"
                  className="mabu-laser-tail"
                />
                {/* Badan laser terang */}
                <rect
                  x="0"
                  y="0"
                  width="100%"
                  height="100%"
                  rx="12"
                  ry="12"
                  pathLength={100}
                  stroke="#22C55E"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  className="mabu-laser-mid"
                />
                {/* Ujung inti laser putih-hijau */}
                <rect
                  x="0"
                  y="0"
                  width="100%"
                  height="100%"
                  rx="12"
                  ry="12"
                  pathLength={100}
                  stroke="#DCFCE7"
                  strokeWidth="2"
                  strokeLinecap="round"
                  className="mabu-laser-tip"
                />
              </svg>
              <Search
                className="w-4 h-4 text-[#166534]/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-20"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Cari nama warga atau blok (mis. B1 no 1, B1.1, Budi)..."
                aria-label="Cari nama warga atau blok"
                className="relative z-0 w-full h-10 pl-10 pr-9 text-sm bg-white border border-[#CFE0D4] rounded-xl text-[#111A15] placeholder:text-[#78897E] focus:border-[#166534]/70 focus:outline-none transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2 top-1/2 -translate-y-1/2 z-20 p-1 text-[#68796E] hover:text-[#111A15] rounded"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* RT Filter */}
            <div
              role="group"
              aria-label="Filter wilayah RT"
              className="w-full sm:w-auto grid grid-cols-3 sm:inline-flex items-center p-1 bg-[#EDF2EE] rounded-xl"
            >
              {(
                [
                  { value: 'semua', label: 'Semua RT' },
                  { value: 'RT.09', label: 'RT. 09' },
                  { value: 'RT.10', label: 'RT. 10' },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => onRtFilterChange(option.value)}
                  aria-pressed={rtFilter === option.value}
                  className={`px-2 sm:px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534] ${
                    rtFilter === option.value
                      ? 'bg-white text-[#111A15] shadow-xs'
                      : 'text-[#4D5E53] hover:text-[#111A15]'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            {/* Status Group Filter: Sudah Bayar / Belum Bayar / Semua */}
            <div
              role="group"
              aria-label="Kelompok status pembayaran"
              className="w-full sm:w-auto grid grid-cols-3 sm:inline-flex items-center p-1 bg-[#EDF2EE] rounded-xl"
            >
              {(
                [
                  { value: 'sudah', label: 'Sudah Bayar' },
                  { value: 'belum', label: 'Belum Bayar' },
                  { value: 'semua', label: 'Semua' },
                ] as const
              ).map((option) => {
                const isActive =
                  option.value === 'sudah'
                    ? statusFilter === 'sudah' ||
                      statusFilter === 'lunas' ||
                      statusFilter === 'sebagian'
                    : statusFilter === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => onStatusFilterChange(option.value)}
                    aria-pressed={isActive}
                    className={`flex items-center justify-center px-2 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-bold rounded-lg transition-all whitespace-nowrap text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534] ${
                      isActive
                        ? 'bg-white text-[#111A15] shadow-xs'
                        : 'text-[#4D5E53] hover:text-[#111A15]'
                    }`}
                  >
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Second Row: Blok + Kirim ke WA + Proposal PDF (Sejajar 1 Baris di HP & Desktop) */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2 sm:gap-3 pt-1">
            <div className="flex items-center justify-between gap-1.5 sm:gap-2 flex-nowrap w-full sm:w-auto sm:flex-1 min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 sm:flex-initial">
                <label
                  htmlFor="blok-filter"
                  className="hidden sm:inline text-xs font-medium text-[#4D5E53] whitespace-nowrap shrink-0"
                >
                  Blok:
                </label>
                <select
                  id="blok-filter"
                  aria-label="Filter Blok"
                  value={blokGroupFilter}
                  onChange={(e) => onBlokGroupFilterChange(e.target.value)}
                  className="w-full sm:w-auto min-w-0 h-9 px-2 sm:px-3 pr-5 sm:pr-7 text-[11px] sm:text-xs font-medium bg-white border border-[#D4DDD6] rounded-lg text-[#111A15] focus:border-[#166534] focus:outline-none truncate"
                >
                  <option value="semua">Semua Blok</option>
                  {UNIQUE_BLOCK_CODES.map((code) => (
                    <option key={code} value={code}>
                      Blok {code}
                    </option>
                  ))}
                </select>
              </div>

              {(hasAnyParticipation || programTheme.showProposalPdf) && (
                <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap shrink-0">
                  {hasAnyParticipation && (
                    <a
                      href={waSummaryUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Bagikan rekap keseluruhan iuran warga yang sudah berpartisipasi ke WhatsApp"
                      className="inline-flex items-center justify-center gap-1 sm:gap-1.5 h-9 px-2 sm:px-3 text-[11px] sm:text-xs font-semibold rounded-lg bg-[#15803D] hover:bg-[#166534] text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534]"
                    >
                      <MessageCircle className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" aria-hidden="true" />
                      <span className="sm:hidden">Kirim ke WA</span>
                      <span className="hidden sm:inline">Share Rekap WA ({totalPartisipasiIuran})</span>
                    </a>
                  )}

                  {programTheme.showProposalPdf && (
                    <a
                      href={MABU_PARK_PROPOSAL_PDF}
                      target="_blank"
                      rel="noopener noreferrer"
                      download="Proposal_Perluasan_Mushola_Al_Ikhlas_Mabu_Park.pdf"
                      title="Buka atau unduh PDF Proposal Perluasan & Kanopi Mushola Al-Ikhlas"
                      className="inline-flex items-center justify-center gap-1 sm:gap-1.5 h-9 px-2 sm:px-3 text-[11px] sm:text-xs font-semibold rounded-lg border border-[#E4D5B1] bg-[#FBF5E4] text-[#6B4A10] hover:bg-[#F4E9CC] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A6E1B]"
                    >
                      <FileText className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" aria-hidden="true" />
                      <span>Proposal PDF</span>
                    </a>
                  )}
                </div>
              )}
            </div>

            {((viewMode === 'tabel' && rows.length > 0) ||
              (canDelete && duplicateBlokKeys.size > 0) ||
              hasActiveFilters) && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {viewMode === 'tabel' && rows.length > 0 && (
                  <button
                    type="button"
                    onClick={handleAutoFitAll}
                    title="Sesuaikan lebar semua kolom otomatis mengikuti teks"
                    className={`${canEdit ? 'hidden md:inline-flex' : 'inline-flex'} items-center gap-1.5 h-9 px-3 text-xs font-medium rounded-lg border border-[#D4DDD6] bg-white text-[#394A40] hover:bg-[#F3F6F4] hover:border-[#9EB3A5] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534]`}
                  >
                    <MoveHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Sesuaikan Lebar</span>
                  </button>
                )}

                {canDelete && duplicateBlokKeys.size > 0 && (
                  <button
                    type="button"
                    onClick={onOpenBlockAudit}
                    className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 bg-[#FEF3C7] border-[#E8D090] text-[#926B20] hover:bg-[#FDE68A]"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Blok Ganda ({duplicateBlokKeys.size})</span>
                  </button>
                )}

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={onResetFilters}
                    className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-[#166534] hover:bg-[#EFF6F1] rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534]"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reset Filter</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Empty State */}
        {showEmptyState ? (
          <div className="p-10 sm:p-12 text-center space-y-3">
            <p className="text-base font-semibold text-[#111A15]">
              {totalCount === 0
                ? 'Belum ada data warga pada program ini'
                : 'Tidak ada data warga yang cocok'}
            </p>
            <p className="text-sm text-[#5A6B60] max-w-md mx-auto">
              {totalCount === 0
                ? 'Ketua RT atau Bendahara dapat menambahkan data warga dan status pembayarannya.'
                : 'Ubah kata kunci pencarian atau hapus sebagian filter untuk melihat daftar warga lainnya.'}
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="px-4 py-2 text-sm font-medium text-[#111A15] border border-[#CED8D0] bg-white hover:bg-[#F3F6F4] rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  Reset Semua Filter
                </button>
              )}
              {canEdit && (
                <button
                  type="button"
                  onClick={onAddPayment}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#166534] hover:bg-[#14532D] rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  Tambah Warga Pertama
                </button>
              )}
            </div>
          </div>
        ) : viewMode === 'tabel' ? (
          <>
            {/* Mobile Editable Cards View (Zero Clipping for Admin / Bendahara) */}
            {canEdit && (
              <div className="md:hidden divide-y divide-[#E6ECE7]">
                {rows.map((warga, index) => (
                  <MobileEditableRow
                    key={warga.id}
                    rowNumber={index + 1}
                    warga={warga}
                    isSelected={selectedPaymentId === warga.id}
                    isDuplicate={duplicateBlokKeys.has(getNormalizedBlokKey(warga))}
                    canEdit={canEdit}
                    canDelete={canDelete}
                    onSelectPayment={onSelectPayment}
                    onEditPayment={onEditPayment}
                    onInlineUpdatePayment={onInlineUpdatePayment}
                    onDeletePayment={onDeletePayment}
                    onOpenQuickPicker={openQuickPicker}
                    onRequestIuranConfirm={requestIuranConfirm}
                  />
                ))}
                {!hasActiveFilters && (
                  <MobileQuickAdd
                    targetPerRumah={program.targetPerRumah}
                    onCreate={onInlineCreatePayment}
                    onOpenQuickPicker={openQuickPicker}
                  />
                )}
                <div className="px-3.5 py-3 bg-[#F8FAF8] border-t border-[#DFE6E1] flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[#4D5E53] tabular-nums">
                  <span className="font-mono font-bold text-[#111A15] whitespace-nowrap">
                    {formatRupiah(subtotalIuran)}
                  </span>
                  {jumlahBarang > 0 && (
                    <span className="text-[#166534] font-semibold whitespace-nowrap">
                      {jumlahBarang} barang
                    </span>
                  )}
                  <span className="whitespace-nowrap">
                    {subtotalTarget > 0
                      ? `${Math.round((subtotalIuran / subtotalTarget) * 1000) / 10}%`
                      : '0%'}
                  </span>
                  {(hasAnyParticipation || programTheme.showProposalPdf) && (
                    <div className="flex items-center gap-1.5 flex-nowrap shrink-0">
                      {hasAnyParticipation && (
                        <a
                          href={waSummaryUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Bagikan rekap keseluruhan iuran ke WhatsApp"
                          className="inline-flex items-center justify-center gap-1 h-7 px-2.5 text-[11px] font-semibold rounded-md bg-[#15803D] hover:bg-[#166534] text-white transition-colors whitespace-nowrap shrink-0"
                        >
                          <MessageCircle className="w-3 h-3" aria-hidden="true" />
                          <span>Kirim ke WA</span>
                        </a>
                      )}
                      {programTheme.showProposalPdf && (
                        <a
                          href={MABU_PARK_PROPOSAL_PDF}
                          target="_blank"
                          rel="noopener noreferrer"
                          download="Proposal_Perluasan_Mushola_Al_Ikhlas_Mabu_Park.pdf"
                          title="Buka atau unduh PDF Proposal Perluasan & Kanopi Mushola Al-Ikhlas"
                          className="inline-flex items-center justify-center gap-1 h-7 px-2.5 text-[11px] font-semibold rounded-md border border-[#E4D5B1] bg-[#FBF5E4] text-[#6B4A10] hover:bg-[#F4E9CC] transition-colors whitespace-nowrap shrink-0"
                        >
                          <FileText className="w-3 h-3" aria-hidden="true" />
                          <span>Proposal PDF</span>
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Desktop Ledger Table (and Public Table) with Excel-like Resizable Columns */}
            <div className={`${canEdit ? 'hidden md:block' : 'block'} w-full overflow-x-auto`}>
              <table
                style={{ width: `${totalTableWidth}px` }}
                className="table-fixed text-left border-collapse border-r border-[#EEF2EF]"
              >
                <colgroup>
                  <col style={{ width: `${columnWidths.no}px` }} />
                  <col style={{ width: `${columnWidths.blok}px` }} />
                  <col style={{ width: `${columnWidths.nama}px` }} />
                  <col style={{ width: `${columnWidths.iuran}px` }} />
                  <col style={{ width: `${columnWidths.barang}px` }} />
                  <col style={{ width: `${columnWidths.keterangan}px` }} />
                  {canEdit && <col style={{ width: `${columnWidths.aksi}px` }} />}
                </colgroup>
                <thead>
                  <tr className="border-b border-[#E8EEEA] bg-[#F8FAF8] text-xs font-medium text-[#4D5E53]">
                    <th
                      scope="col"
                      className="relative py-3 pl-3 pr-2 md:py-3.5 md:pl-3.5 text-center font-semibold text-[#5A6B60]"
                    >
                      <span>No</span>
                      {renderResizeHandle('no', 'No')}
                    </th>
                    <th
                      scope="col"
                      className="relative py-3 pl-3 pr-2.5 md:py-3.5 md:pl-4 bg-[#F4E9CC] text-[#6B4A10] border-r border-[#E4D5B1]"
                    >
                      <button
                        type="button"
                        onClick={() => onSortChange('blok')}
                        className={`inline-flex items-center gap-1 font-bold hover:text-[#4A3207] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A6E1B] rounded ${
                          sortField === 'blok' ? 'text-[#4A3207]' : 'text-[#6B4A10]'
                        }`}
                      >
                        <span>Blok</span>
                        <span className="hidden sm:inline-flex">
                          <SortIcon field="blok" activeField={sortField} direction={sortDirection} />
                        </span>
                      </button>
                      {renderResizeHandle('blok', 'Blok')}
                    </th>
                    <th
                      scope="col"
                      className="relative py-3 px-2 md:py-3.5 md:px-3 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => onSortChange('nama')}
                        className={`inline-flex items-center gap-1 hover:text-[#111A15] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534] rounded ${
                          sortField === 'nama' ? 'text-[#166534]' : ''
                        }`}
                      >
                        <span>
                          Nama<span className="hidden md:inline"> Warga</span>
                        </span>
                        <span className="hidden sm:inline-flex">
                          <SortIcon field="nama" activeField={sortField} direction={sortDirection} />
                        </span>
                      </button>
                      {renderResizeHandle('nama', 'Nama Warga')}
                    </th>
                    <th
                      scope="col"
                      className="relative py-3 px-2 md:py-3.5 md:px-3 text-left overflow-hidden"
                    >
                      <div className="inline-flex items-center justify-start gap-1">
                        <button
                          type="button"
                          onClick={() => onSortChange('totalIuran')}
                          className={`inline-flex items-center justify-start gap-1 hover:text-[#111A15] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534] rounded ${
                            sortField === 'totalIuran' ? 'text-[#166534]' : ''
                          }`}
                        >
                          <span>Iuran</span>
                          <span className="hidden sm:inline-flex">
                            <SortIcon
                              field="totalIuran"
                              activeField={sortField}
                              direction={sortDirection}
                            />
                          </span>
                        </button>
                        {hasAnyParticipation && (
                          <a
                            href={waSummaryUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Share rekap keseluruhan iuran via WhatsApp"
                            aria-label="Share rekap keseluruhan iuran via WhatsApp"
                            className="inline-flex items-center justify-center w-6 h-6 shrink-0 rounded-md bg-[#15803D] hover:bg-[#166534] text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#166534]"
                          >
                            <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                      {renderResizeHandle('iuran', 'Iuran')}
                    </th>
                    <th
                      scope="col"
                      className="relative py-3 px-2 md:py-3.5 md:px-3 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => onSortChange('sumbanganBarang')}
                        className={`inline-flex items-center gap-1 hover:text-[#111A15] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534] rounded ${
                          sortField === 'sumbanganBarang' ? 'text-[#166534]' : ''
                        }`}
                      >
                        <span>Barang</span>
                        <span className="hidden sm:inline-flex">
                          <SortIcon
                            field="sumbanganBarang"
                            activeField={sortField}
                            direction={sortDirection}
                          />
                        </span>
                      </button>
                      {renderResizeHandle('barang', 'Barang')}
                    </th>
                    <th
                      scope="col"
                      className="relative py-3 pl-2 pr-3 md:py-3.5 md:pl-3 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => onSortChange('partisipasi')}
                        className={`inline-flex items-center gap-1 hover:text-[#111A15] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534] rounded ${
                          sortField === 'partisipasi' ? 'text-[#166534]' : ''
                        }`}
                      >
                        <span>Keterangan</span>
                        <span className="hidden sm:inline-flex">
                          <SortIcon
                            field="partisipasi"
                            activeField={sortField}
                            direction={sortDirection}
                          />
                        </span>
                      </button>
                      {renderResizeHandle('keterangan', 'Keterangan')}
                    </th>
                    {canEdit && (
                      <th
                        scope="col"
                        className="relative py-3 pl-2 pr-5 md:py-3.5 text-right whitespace-nowrap"
                      >
                        <span>Aksi</span>
                        {renderResizeHandle('aksi', 'Aksi')}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2EF] text-xs md:text-sm">
                  {rows.map((warga, index) =>
                    canEdit ? (
                      <InlineEditableRow
                        key={warga.id}
                        rowNumber={index + 1}
                        warga={warga}
                        isSelected={selectedPaymentId === warga.id}
                        isDuplicate={duplicateBlokKeys.has(getNormalizedBlokKey(warga))}
                        canEdit={canEdit}
                        canDelete={canDelete}
                        onSelectPayment={onSelectPayment}
                        onEditPayment={onEditPayment}
                        onInlineUpdatePayment={onInlineUpdatePayment}
                        onDeletePayment={onDeletePayment}
                        onOpenQuickPicker={openQuickPicker}
                        onRequestIuranConfirm={requestIuranConfirm}
                      />
                    ) : (
                      <ReadOnlyLedgerRow
                        key={warga.id}
                        rowNumber={index + 1}
                        warga={warga}
                        isSelected={selectedPaymentId === warga.id}
                        onSelectPayment={onSelectPayment}
                      />
                    ),
                  )}
                  {canEdit && !hasActiveFilters && (
                    <InlineQuickAdd
                      targetPerRumah={program.targetPerRumah}
                      onCreate={onInlineCreatePayment}
                      onOpenQuickPicker={openQuickPicker}
                    />
                  )}
                </tbody>
                <tfoot>
                  <tr className="border-t border-[#DFE6E1] bg-[#F8FAF8] text-xs font-medium text-[#4D5E53]">
                    <td colSpan={3} className="py-3 pl-4 pr-2 md:py-3.5 md:pl-5" />
                    <td className="py-3 px-2 md:py-3.5 md:px-3 text-left font-mono text-xs md:text-sm font-semibold tabular-nums text-[#111A15] whitespace-nowrap">
                      {formatRupiah(subtotalIuran)}
                    </td>
                    <td className="py-3 px-2 md:py-3.5 md:px-3 font-medium text-[#166534] tabular-nums whitespace-nowrap">
                      {jumlahBarang > 0 ? `${jumlahBarang} barang` : '—'}
                    </td>
                    <td
                      colSpan={canEdit ? 2 : 1}
                      className="py-3 pl-2 pr-4 md:py-3.5 md:pl-3 md:pr-5 text-right tabular-nums whitespace-nowrap"
                    >
                      {subtotalTarget > 0
                        ? `${Math.round((subtotalIuran / subtotalTarget) * 1000) / 10}%`
                        : '0%'}
                      <span className="hidden md:inline"> target</span>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        ) : (
          /* Modern Block Card Grid View */
          <div className="p-4 sm:p-5 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
              {rows.map((warga) => {
                const isSelected = selectedPaymentId === warga.id;
                const keteranganItems = getKeteranganItems(warga);
                const barangText = warga.sumbanganBarang?.trim() || '';
                const isBarangOnly = warga.totalIuran === 0 && barangText.length > 0;
                return (
                  <div
                    key={warga.id}
                    onClick={() => onSelectPayment(warga)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectPayment(warga);
                      }
                    }}
                    className={`cursor-pointer text-left p-4 rounded-xl border transition-all duration-150 flex flex-col justify-between gap-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534] ${
                      isSelected
                        ? 'bg-[#EEF6F0] border-[#166534]'
                        : 'bg-white border-[#DFE6E1] hover:border-[#9EB3A5] hover:-translate-y-0.5'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-9 h-9 rounded-lg bg-[#FBF5E4] border border-[#E6D6AE] text-[#6B4A10] text-xs font-bold font-mono inline-flex items-center justify-center shrink-0">
                          {getInitials(warga.nama, warga.blokGroup)}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold font-mono tabular-nums text-[#6B4A10]">
                            Blok {formatDisplayBlok(warga)}
                          </p>
                          {!isPlaceholderNama(warga.nama) && (
                            <h3 className="text-sm font-semibold text-[#111A15] truncate">
                              {warga.nama}
                            </h3>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-[#5A6B60]">Iuran</span>
                        {isBarangOnly ? (
                          <span className="text-sm text-[#87968C]">—</span>
                        ) : (
                          <span
                            className={`text-sm font-semibold font-mono tabular-nums ${
                              warga.statusBayar === 'lunas'
                                ? 'text-[#15803D]'
                                : warga.statusBayar === 'sebagian'
                                  ? 'text-[#B45309]'
                                  : 'text-[#B91C1C]'
                            }`}
                          >
                            {formatRupiah(warga.totalIuran)}
                          </span>
                        )}
                      </div>
                      {barangText && (
                        <div className="flex items-start justify-between gap-2 text-xs">
                          <span className="text-[#5A6B60] shrink-0">Barang</span>
                          <span className="font-medium text-[#166534] text-right">{barangText}</span>
                        </div>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-[#EEF2EF] flex items-center justify-between gap-2 text-xs text-[#4D5E53]">
                      <span className="truncate">
                        {keteranganItems.length > 0 ? keteranganItems.join(' · ') : '—'}
                      </span>
                      {canEdit && (
                        <div className="flex items-center gap-2.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditPayment(warga);
                            }}
                            className="text-[#166534] font-medium hover:underline"
                          >
                            Edit
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeletePayment(warga);
                              }}
                              className="text-[#B91C1C] font-medium hover:underline"
                            >
                              Hapus
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-3 border-t border-[#E8EEEA] flex flex-wrap items-center justify-between gap-2 text-xs text-[#4D5E53] tabular-nums">
              <span>
                Menampilkan {rows.length} rumah · Target {formatRupiah(subtotalTarget)}
              </span>
              <span className="font-mono font-semibold text-sm text-[#111A15]">
                Subtotal: {formatRupiah(subtotalIuran)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Shared Click-to-Select Floating Picker for Iuran & Keterangan */}
      {quickPicker && (() => {
        const popoverWidth = 216;
        const estimatedHeight = quickPicker.kind === 'iuran' ? 256 : 220;
        const left = Math.max(
          12,
          Math.min(quickPicker.anchorRect.left, window.innerWidth - popoverWidth - 12),
        );
        const spaceBelow = window.innerHeight - quickPicker.anchorRect.bottom;
        const openUpward = spaceBelow < estimatedHeight && quickPicker.anchorRect.top > spaceBelow;
        const positionStyle = openUpward
          ? { left, bottom: Math.max(12, window.innerHeight - quickPicker.anchorRect.top + 6) }
          : { left, top: Math.min(window.innerHeight - 60, quickPicker.anchorRect.bottom + 6) };

        return (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={closeQuickPicker}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-label={
                quickPicker.kind === 'iuran' ? 'Pilih nominal iuran' : 'Pilih keterangan pembayaran'
              }
              style={positionStyle}
              className="fixed z-50 w-[216px] bg-white rounded-xl border border-[#CED8D0] shadow-lg p-1.5 space-y-0.5"
            >
              <p className="px-2 pt-1 pb-1 text-[11px] font-semibold text-[#5A6B60]">
                {quickPicker.kind === 'iuran' ? 'Pilih Nominal Iuran' : 'Pilih Keterangan'}
              </p>

              {quickPicker.kind === 'iuran'
                ? IURAN_PRESETS.map((amount) => {
                    const isSelected = Number(quickPicker.currentValue) === amount;
                    return (
                      <button
                        key={amount}
                        type="button"
                        onClick={() => {
                          const cb = quickPicker.onSelectPreset;
                          closeQuickPicker();
                          cb(amount);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-2 text-xs font-mono font-semibold tabular-nums rounded-lg transition-colors text-left ${
                          isSelected
                            ? 'bg-[#EEF6F0] text-[#166534]'
                            : 'text-[#111A15] hover:bg-[#F3F7F4]'
                        }`}
                      >
                        <span>{formatRupiah(amount)}</span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-[#166534]" />}
                      </button>
                    );
                  })
                : KETERANGAN_OPTIONS.map((option) => {
                    const isSelected = String(quickPicker.currentValue).trim() === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => {
                          const cb = quickPicker.onSelectPreset;
                          closeQuickPicker();
                          cb(option);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-2 text-xs font-medium rounded-lg transition-colors text-left ${
                          isSelected
                            ? 'bg-[#EEF6F0] text-[#166534] font-semibold'
                            : 'text-[#111A15] hover:bg-[#F3F7F4]'
                        }`}
                      >
                        <span className="truncate">{option}</span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-[#166534] shrink-0" />}
                      </button>
                    );
                  })}

              <div className="border-t border-[#E8EEEA] my-1" />

              <button
                type="button"
                onClick={() => {
                  const cb = quickPicker.onSelectManual;
                  closeQuickPicker();
                  cb();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-semibold text-[#166534] hover:bg-[#EEF6F0] rounded-lg transition-colors text-left"
              >
                <Pencil className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Tulis manual</span>
              </button>
            </div>
          </>
        );
      })()}

      {/* Modal Konfirmasi Nominal Iuran Warga (Tombol Edit & OK) */}
      {pendingIuranConfirm && (() => {
        const { warga, previousAmount, nextAmount, barang, keterangan } = pendingIuranConfirm;
        const displayBlok = formatDisplayBlok(warga);
        const hasRealNama = !isPlaceholderNama(warga.nama);
        const nextStatus = deriveStatusBayar(nextAmount, barang, program.targetPerRumah);
        const nextStatusLabel =
          nextStatus === 'lunas'
            ? 'Lunas'
            : nextStatus === 'sebagian'
              ? 'Sebagian'
              : 'Belum Bayar';
        const nextStatusClass =
          nextStatus === 'lunas'
            ? 'bg-[#EEF6F0] text-[#15803D] border-[#C6DACA]'
            : nextStatus === 'sebagian'
              ? 'bg-[#FFF8EB] text-[#B45309] border-[#EDD5A6]'
              : 'bg-[#FDF2F2] text-[#B91C1C] border-[#EBCACA]';
        const willMoveToPaid = warga.statusBayar === 'belum' && nextStatus !== 'belum';

        return (
          <div
            className="fixed inset-0 z-50 bg-[#111A15]/45 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-iuran-title"
            onClick={closeIuranConfirm}
          >
            <div
              className="w-full max-w-sm bg-white border border-[#DFE6E1] rounded-2xl shadow-xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-[#E8EEEA] flex items-start justify-between gap-3">
                <div>
                  <h3 id="confirm-iuran-title" className="text-base font-bold text-[#111A15]">
                    Konfirmasi Iuran Warga
                  </h3>
                  <p className="text-xs text-[#5A6B60] mt-0.5">
                    Pastikan nominal sudah benar sebelum disimpan.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeIuranConfirm}
                  disabled={confirmingIuran}
                  aria-label="Tutup konfirmasi"
                  className="p-1.5 -mr-1.5 -mt-1 text-[#5A6B60] hover:text-[#111A15] hover:bg-[#F3F6F4] rounded-lg disabled:opacity-50"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                {confirmIuranError && (
                  <div className="p-2.5 rounded-lg bg-[#FDF2F2] border border-[#EBCACA] text-xs font-medium text-[#B91C1C]">
                    {confirmIuranError}
                  </div>
                )}

                <div className="p-3.5 rounded-xl bg-[#FAFBF9] border border-[#E6ECE7] space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#5A6B60]">Blok / RT</span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-[#FBF5E4] border border-[#E0CFA4] font-mono font-bold text-[#5C3D0A]">
                        {displayBlok}
                      </span>
                      <span className="text-[#5A6B60] font-medium">{warga.rt}</span>
                    </span>
                  </div>

                  {hasRealNama && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[#5A6B60] shrink-0">Nama Warga</span>
                      <span className="font-semibold text-[#111A15] text-right truncate">
                        {warga.nama}
                      </span>
                    </div>
                  )}

                  <div className="pt-2 border-t border-[#E8EEEA] flex items-center justify-between gap-2">
                    <span className="text-[#5A6B60]">Sebelumnya</span>
                    <span className="font-mono font-medium tabular-nums text-[#68796E]">
                      {formatRupiah(previousAmount)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#111A15]">Nominal Baru</span>
                    <span className="text-base font-mono font-bold tabular-nums text-[#166534]">
                      {formatRupiah(nextAmount)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#5A6B60]">Status</span>
                    <span
                      className={`px-2 py-0.5 rounded-md border font-semibold ${nextStatusClass}`}
                    >
                      {nextStatusLabel}
                    </span>
                  </div>

                  {barang && (
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-[#5A6B60] shrink-0">Barang</span>
                      <span className="font-medium text-[#166534] text-right">{barang}</span>
                    </div>
                  )}

                  {keterangan && (
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-[#5A6B60] shrink-0">Keterangan</span>
                      <span className="text-[#394A40] text-right">{keterangan}</span>
                    </div>
                  )}
                </div>

                {willMoveToPaid && (
                  <p className="text-[11px] leading-relaxed text-[#4D5E53] bg-[#F4F9F5] border border-[#D4E6D9] rounded-lg px-3 py-2">
                    Belum tersimpan. Setelah klik <strong>OK</strong>, data warga ini akan
                    berpindah ke daftar <strong>Sudah Bayar</strong>.
                  </p>
                )}
              </div>

              <div className="px-5 py-3.5 bg-[#FAFBF9] border-t border-[#E8EEEA] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={confirmingIuran}
                  onClick={handleEditFromConfirm}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#394A40] bg-white border border-[#CED8D0] hover:bg-[#F3F6F4] hover:border-[#9EB3A5] disabled:opacity-50 rounded-xl transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  disabled={confirmingIuran}
                  onClick={() => void handleConfirmIuranOk()}
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 rounded-xl transition-colors"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{confirmingIuran ? 'Menyimpan...' : 'OK'}</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal Balasan Konfirmasi WhatsApp setelah Pembayaran Tersimpan */}
      {savedWaReply && (
        <div
          className="fixed inset-0 z-50 bg-[#111A15]/45 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="saved-wa-reply-title"
          onClick={() => setSavedWaReply(null)}
        >
          <div
            className="w-full max-w-md bg-white border border-[#DFE6E1] rounded-2xl shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#E8EEEA] flex items-start justify-between gap-3">
              <div>
                <h3 id="saved-wa-reply-title" className="text-base font-bold text-[#111A15]">
                  Pembayaran Tersimpan · Blok {savedWaReply.blokLabel}
                </h3>
                <p className="text-xs text-[#5A6B60] mt-0.5">
                  Balasan konfirmasi WhatsApp siap disalin atau dikirim ke warga.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSavedWaReply(null)}
                aria-label="Tutup balasan WhatsApp"
                className="p-1.5 -mr-1.5 -mt-1 text-[#5A6B60] hover:text-[#111A15] hover:bg-[#F3F6F4] rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5">
              <div className="p-3.5 rounded-xl bg-[#F6FAF7] border border-[#D4E6D9] text-xs leading-relaxed text-[#24342B] whitespace-pre-line max-h-64 overflow-y-auto">
                {savedWaReply.message}
              </div>
            </div>

            <div className="px-5 py-3.5 bg-[#FAFBF9] border-t border-[#E8EEEA] flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSavedWaReply(null)}
                className="px-3.5 py-2 text-xs font-semibold text-[#394A40] bg-white border border-[#CED8D0] hover:bg-[#F3F6F4] rounded-xl transition-colors"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => void handleCopySavedWa()}
                className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors ${
                  copiedSavedWa
                    ? 'bg-[#EEF6F0] border-[#166534] text-[#166534]'
                    : 'bg-white border-[#CED8D0] text-[#394A40] hover:bg-[#F3F6F4]'
                }`}
              >
                {copiedSavedWa ? (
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
                href={savedWaReply.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-[#15803D] hover:bg-[#166534] text-white transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Kirim ke WA</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
