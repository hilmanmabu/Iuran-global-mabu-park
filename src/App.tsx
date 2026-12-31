import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  FlaskConical,
  FolderKanban,
  Home,
  Image as ImageIcon,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  Plus,
  QrCode,
  Receipt,
  ShieldCheck,
  TableProperties,
  Users,
} from 'lucide-react';
import { BlockAuditModal } from './components/BlockAuditModal';
import { BlockMap } from './components/BlockMap';
import { LoginModal } from './components/LoginModal';
import { OfficerManagementModal, OfficerModalTab } from './components/OfficerManagementModal';
import { PaymentFormModal } from './components/PaymentFormModal';
import { PaymentMethodsModal } from './components/PaymentMethodsModal';
import { PosterSettingsModal } from './components/PosterSettingsModal';
import { ProgramInfoModal } from './components/ProgramInfoModal';
import { ResidentDetailDrawer } from './components/ResidentDetailDrawer';
import {
  ResidentLedger,
  SortDirection,
  SortField,
  ViewMode,
} from './components/ResidentLedger';
import { SummaryStrip } from './components/SummaryStrip';
import {
  DEFAULT_POSTER_LABEL,
  DuesProgram,
  MABU_PARK_LOGO,
  MABU_PARK_MUSHOLA_PREVIEW,
  MABU_PARK_QRIS_MUKHOLIS,
  ProgramThemeKey,
  ResidentPayment,
  RtZone,
  StatusFilter,
  compareBlok,
  formatBlokCode,
  formatDisplayBlok,
  getDuplicateBlokKeys,
  getNormalizedBlokKey,
  getProgramTheme,
  isPlaceholderNama,
  isSudahBayar,
  isValidPosterBgUrl,
  parseBlokInput,
} from './data/wargaData';
import { useMabuParkData } from './hooks/useMabuParkData';
import { renderUnbrokenText } from './utils/formatText';
import mabuParkBackdrop from './assets/images/mabu_park_backdrop_1798061949386.jpg';
import posterKeagamaan from './assets/images/poster_keagamaan_1798739523381.jpg';
import posterHutRi from './assets/images/poster_hut_ri_1798739522442.jpg';
import posterLingkungan from './assets/images/poster_lingkungan_1798739523219.jpg';

type SectionId = 'ringkasan' | 'daftar-warga' | 'peta-blok';

export default function App() {
  const {
    user,
    role,
    isOfficer,
    isAdmin,
    isAdmin1,
    currentOfficerName,
    authError,
    clearAuthError,
    signingIn,
    signInWithGoogle,
    signInAsAdmin1,
    signOutUser,
    settings,
    activeProgram,
    officialActiveProgramId,
    isViewingOfficialActive,
    isViewingDraft,
    selectViewedProgram,
    payments,
    deletedDefaultSlots,
    expenses,
    allPrograms,
    draftPrograms,
    officers,
    paymentMethods,
    isLoadingPublic,
    createProgram,
    updateProgram,
    updateProgramTitle,
    updateProgramPoster,
    setActiveProgram,
    approveDraftProgram,
    moveProgramToDraft,
    deleteProgram,
    savePayment,
    inlineUpdatePayment,
    deletePayment,
    restoreDeletedBlock,
    restoreAllDeletedBlocks,
    saveExpense,
    deleteExpense,
    savePaymentMethod,
    deletePaymentMethod,
    updatePublicOfficerNames,
    addOfficer,
    updateOfficer,
    deleteOfficer,
  } = useMabuParkData();

  // Filters & view state
  const [searchQuery, setSearchQuery] = useState('');
  const [rtFilter, setRtFilter] = useState<'semua' | RtZone>('semua');
  const [blokGroupFilter, setBlokGroupFilter] = useState<string>('semua');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('sudah');
  const [sortField, setSortField] = useState<SortField>('blok');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [viewMode, setViewMode] = useState<ViewMode>('tabel');
  const [activeSection, setActiveSection] = useState<SectionId>('daftar-warga');

  // Inline program title edit state (Ketua RT & Bendahara)
  const [titleFocused, setTitleFocused] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const titleCancelRef = useRef(false);

  // Drawer & modal state
  const [selectedPaymentId, setSelectedPaymentId] = useState<string | null>(null);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState<ResidentPayment | null>(null);
  const [pendingDeletePayment, setPendingDeletePayment] = useState<ResidentPayment | null>(null);
  const [officerModalOpen, setOfficerModalOpen] = useState(false);
  const [officerModalTab, setOfficerModalTab] = useState<OfficerModalTab>('program');
  const [officerModalNewProgram, setOfficerModalNewProgram] = useState(false);
  const [publicProgramInfoOpen, setPublicProgramInfoOpen] = useState(false);
  const [paymentMethodsModalOpen, setPaymentMethodsModalOpen] = useState(false);
  const [blockAuditModalOpen, setBlockAuditModalOpen] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [posterModalOpen, setPosterModalOpen] = useState(false);
  const [posterCustomBgFailed, setPosterCustomBgFailed] = useState(false);
  const [pendingApproveDraft, setPendingApproveDraft] = useState<DuesProgram | null>(null);
  const [accKeepPayments, setAccKeepPayments] = useState(false);
  const [accKeepExpenses, setAccKeepExpenses] = useState(false);
  const [accSetAsActive, setAccSetAsActive] = useState(false);
  const [accBusy, setAccBusy] = useState(false);
  const [accError, setAccError] = useState<string | null>(null);

  const openApproveDraftDialog = (draft: DuesProgram) => {
    setAccKeepPayments(false);
    setAccKeepExpenses(false);
    setAccSetAsActive(false);
    setAccError(null);
    setPendingApproveDraft(draft);
  };

  const handleConfirmApproveDraft = async () => {
    if (!pendingApproveDraft) return;
    setAccBusy(true);
    setAccError(null);
    try {
      await approveDraftProgram(pendingApproveDraft.id, {
        setAsActive: accSetAsActive,
        keepTestPayments: accKeepPayments,
        keepTestExpenses: accKeepExpenses,
      });
      setPendingApproveDraft(null);
    } catch (err) {
      setAccError(err instanceof Error ? err.message : 'Gagal menyetujui (ACC) program.');
    } finally {
      setAccBusy(false);
    }
  };

  useEffect(() => {
    setPosterCustomBgFailed(false);
  }, [activeProgram.posterBgUrl, activeProgram.id]);

  useEffect(() => {
    if (!titleFocused) {
      setTitleDraft(activeProgram.nama);
    }
  }, [activeProgram.nama, titleFocused]);

  // Close login modal automatically once officer signs in successfully
  useEffect(() => {
    if (isOfficer && loginModalOpen) {
      setLoginModalOpen(false);
    }
  }, [isOfficer, loginModalOpen]);

  // Track visible section for active Bottom Navigation Dock indicator
  useEffect(() => {
    const ids: SectionId[] = ['daftar-warga', 'ringkasan', 'peta-blok'];
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) {
          setActiveSection(visible[0].target.id as SectionId);
        }
      },
      { rootMargin: '-18% 0px -55% 0px', threshold: [0.1, 0.35, 0.6] },
    );

    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [isLoadingPublic]);

  const selectedPayment = useMemo(
    () => payments.find((p) => p.id === selectedPaymentId) ?? null,
    [payments, selectedPaymentId],
  );

  const duplicateBlokKeys = useMemo(() => getDuplicateBlokKeys(payments), [payments]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    rtFilter !== 'semua' ||
    blokGroupFilter !== 'semua' ||
    statusFilter !== 'sudah';

  const handleResetFilters = () => {
    setSearchQuery('');
    setRtFilter('semua');
    setBlokGroupFilter('semua');
    setStatusFilter('sudah');
  };

  const handleSortChange = (field: SortField) => {
    if (field === sortField) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection(field === 'totalIuran' || field === 'partisipasi' ? 'desc' : 'asc');
    }
  };

  const baseFilteredRows = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return payments.filter((warga) => {
      if (rtFilter !== 'semua' && warga.rt !== rtFilter) {
        return false;
      }
      if (blokGroupFilter !== 'semua' && warga.blokGroup !== blokGroupFilter) {
        return false;
      }
      if (query) {
        const displayBlok = formatDisplayBlok(warga).toLowerCase();
        const parsedQueryBlok = parseBlokInput(query);
        const normalizedQueryBlok = parsedQueryBlok
          ? formatBlokCode(parsedQueryBlok.blokGroup, parsedQueryBlok.nomorRumah).toLowerCase()
          : '';
        const matchesBlok =
          displayBlok.includes(query) ||
          warga.blok.toLowerCase().includes(query) ||
          (normalizedQueryBlok !== '' && displayBlok === normalizedQueryBlok);
        const matchesGroup = warga.blokGroup.toLowerCase().includes(query);
        const matchesNama = !isPlaceholderNama(warga.nama) && warga.nama.toLowerCase().includes(query);
        const matchesBarang = (warga.sumbanganBarang || '').toLowerCase().includes(query);
        const matchesCatatan = (warga.catatan || '').toLowerCase().includes(query);
        const matchesPeran = warga.partisipasi.some((p) => p.toLowerCase().includes(query));
        return (
          matchesBlok ||
          matchesGroup ||
          matchesNama ||
          matchesBarang ||
          matchesCatatan ||
          matchesPeran
        );
      }
      return true;
    });
  }, [payments, searchQuery, rtFilter, blokGroupFilter]);

  const groupCounts = useMemo(() => {
    let sudah = 0;
    let belum = 0;
    for (const warga of baseFilteredRows) {
      if (isSudahBayar(warga)) {
        sudah += 1;
      } else {
        belum += 1;
      }
    }
    return {
      semua: baseFilteredRows.length,
      sudah,
      belum,
    };
  }, [baseFilteredRows]);

  const filteredAndSortedRows = useMemo(() => {
    const filtered = baseFilteredRows.filter((warga) => {
      if (statusFilter === 'semua') return true;
      if (statusFilter === 'sudah') return isSudahBayar(warga);
      if (statusFilter === 'belum') return !isSudahBayar(warga);
      return warga.statusBayar === statusFilter;
    });

    const sorted = [...filtered].sort((a, b) => {
      let comparison = 0;
      switch (sortField) {
        case 'blok':
          comparison = compareBlok(a, b);
          break;
        case 'nama': {
          const nameA = isPlaceholderNama(a.nama) ? '' : a.nama;
          const nameB = isPlaceholderNama(b.nama) ? '' : b.nama;
          if (!nameA && nameB) return 1;
          if (nameA && !nameB) return -1;
          comparison = nameA.localeCompare(nameB, 'id');
          break;
        }
        case 'totalIuran':
          comparison = a.totalIuran - b.totalIuran;
          break;
        case 'sumbanganBarang':
          comparison = (a.sumbanganBarang || '').localeCompare(b.sumbanganBarang || '', 'id');
          break;
        case 'partisipasi':
          comparison = a.partisipasi.length - b.partisipasi.length;
          break;
      }
      return sortDirection === 'asc' ? comparison : -comparison;
    });

    return sorted;
  }, [baseFilteredRows, statusFilter, sortField, sortDirection]);

  const handleConfirmDeletePayment = async () => {
    if (!pendingDeletePayment) return;
    await deletePayment(activeProgram.id, pendingDeletePayment);
    if (selectedPaymentId === pendingDeletePayment.id) {
      setSelectedPaymentId(null);
    }
    setPendingDeletePayment(null);
  };

  const handleOpenProgramAction = () => {
    setPublicProgramInfoOpen(true);
  };

  const programTheme = getProgramTheme(activeProgram);
  const themeBackdrops: Record<ProgramThemeKey, string> = useMemo(
    () => ({
      mushola: MABU_PARK_MUSHOLA_PREVIEW,
      religious: posterKeagamaan,
      event: posterHutRi,
      environment: posterLingkungan,
      general: mabuParkBackdrop,
    }),
    [],
  );
  const customPosterBg = (activeProgram.posterBgUrl || '').trim();
  const posterBackdropSrc =
    customPosterBg && isValidPosterBgUrl(customPosterBg) && !posterCustomBgFailed
      ? customPosterBg
      : themeBackdrops[programTheme.key];
  const posterLabelText = activeProgram.posterLabel?.trim() || DEFAULT_POSTER_LABEL;
  const posterPeriodText = activeProgram.periode?.trim() || '';

  return (
    <div
      data-program-theme={programTheme.key}
      className="relative min-h-screen w-full max-w-full overflow-x-clip flex flex-col mabu-bg-canvas text-[#111A15] pb-24"
    >
      {/* Layered Mabu Park Botanical & Architectural Background */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none fixed inset-0 z-0 overflow-hidden"
      >
        {/* Subtle Architectural Estate Contour Lines */}
        <svg
          className="absolute inset-0 w-full h-full opacity-[0.055]"
          style={{ color: 'var(--mabu-contour, #166534)' }}
          viewBox="0 0 1440 900"
          fill="none"
          preserveAspectRatio="xMidYMid slice"
        >
          <path
            d="M-80 680C180 610 380 760 640 700C900 640 1120 500 1520 560"
            stroke="currentColor"
            strokeWidth="1.25"
          />
          <path
            d="M-80 730C210 660 400 810 670 745C940 680 1160 555 1520 620"
            stroke="currentColor"
            strokeWidth="1"
          />
          <path
            d="M-80 785C240 720 430 865 710 795C980 730 1190 615 1520 685"
            stroke="currentColor"
            strokeWidth="0.9"
          />
          <circle cx="1320" cy="790" r="180" stroke="currentColor" strokeWidth="0.9" strokeDasharray="4 6" />
          <circle cx="1320" cy="790" r="125" stroke="currentColor" strokeWidth="0.75" />
          <circle cx="110" cy="520" r="145" stroke="currentColor" strokeWidth="0.85" strokeDasharray="3 6" />
        </svg>

        {/* Soft Ambient Theme Glows */}
        <div
          className="absolute -bottom-32 -left-24 w-[360px] h-[360px] rounded-full blur-3xl"
          style={{ backgroundColor: 'var(--mabu-glow-top, rgba(22, 101, 52, 0.06))' }}
        />
        <div
          className="absolute top-[42%] -right-28 w-[340px] h-[340px] rounded-full blur-3xl"
          style={{ backgroundColor: 'var(--mabu-glow-1, rgba(212, 166, 74, 0.06))' }}
        />
      </div>

      {/* Scenic Mabu Park Watercolor Horizon Backdrop Behind Header */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-x-0 top-0 z-0 h-[340px] sm:h-[430px] lg:h-[470px] overflow-hidden"
      >
        <img
          src={mabuParkBackdrop}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center opacity-75 sm:opacity-80 scale-[1.01]"
        />
        {/* Soft center readability veil so header title and logo stay razor-sharp */}
        <div className="mabu-header-veil absolute inset-0" />
        {/* Seamless fade into page canvas */}
        <div className="mabu-header-fade absolute inset-x-0 bottom-0 h-44 sm:h-52" />
      </div>

      {/* Main Content — Directly Displays Ongoing Program */}
      <main className="relative z-10 flex-1 min-w-0 max-w-[1200px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-8 pb-8 space-y-7 sm:space-y-8">
        {/* Loading Skeleton */}
        {isLoadingPublic ? (
          <div className="space-y-6 animate-pulse">
            <div className="h-56 bg-white/90 border border-[#DFE6E1] rounded-3xl" />
            <div className="h-72 bg-white/90 border border-[#DFE6E1] rounded-2xl" />
            <div className="h-44 bg-white/90 border border-[#DFE6E1] rounded-2xl" />
          </div>
        ) : (
          <>
            {/* 1. Teratas: Poster 3D Program Berjalan (Background & Tema Otomatis Sesuai Acara) */}
            <header
              data-poster-theme={programTheme.key}
              className="mabu-poster-card min-w-0 w-full"
            >
              {/* Theme Poster Background Image */}
              <img
                src={posterBackdropSrc}
                alt={`Latar poster ${activeProgram.nama}`}
                referrerPolicy="no-referrer"
                onError={() => {
                  if (customPosterBg) setPosterCustomBgFailed(true);
                }}
                className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-center scale-[1.015]"
              />
              {/* Theme Contrast & Atmosphere Scrim */}
              <div
                aria-hidden="true"
                className="mabu-poster-overlay pointer-events-none absolute inset-0"
              />
              {/* Subtle Inner Ornamental Hairline Frame */}
              <div
                aria-hidden="true"
                className="mabu-poster-inner-frame pointer-events-none absolute inset-2.5 sm:inset-3.5 rounded-[1.1rem]"
              />

              {/* Subtle Admin Button to Edit Poster Label, Period & Background Anytime */}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setPosterModalOpen(true)}
                  className="absolute top-3.5 right-3.5 sm:top-5 sm:right-5 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold text-white bg-[#111A15]/55 hover:bg-[#111A15]/75 backdrop-blur-md border border-white/40 shadow-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  title="Ubah teks atas, bulan & tahun, serta background poster"
                >
                  <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Ubah Poster</span>
                </button>
              )}

              {/* Poster Foreground Content (Every Text Rendered in Crisp 3D) */}
              <div className="relative z-10 px-5 sm:px-10 lg:px-14 py-8 sm:py-11 lg:py-12 flex flex-col items-center text-center gap-3.5 sm:gap-4">
                <img
                  src={MABU_PARK_LOGO}
                  alt="Logo Warga Perumahan Mabu Park RT. 09 - 10"
                  referrerPolicy="no-referrer"
                  className="mabu-poster-logo-3d w-20 h-20 sm:w-24 sm:h-24 rounded-full object-contain shrink-0 bg-white/95 p-1 ring-2 ring-white"
                />

                <div className="space-y-3 min-w-0 w-full max-w-4xl flex flex-col items-center">
                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => setPosterModalOpen(true)}
                      title="Klik untuk ubah teks atas, bulan & tahun, atau background poster"
                      className="mabu-poster-eyebrow-3d inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 px-3.5 py-1 rounded-full text-[11px] sm:text-xs font-bold tracking-wide hover:brightness-110 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                      <span>{posterLabelText}</span>
                      {posterPeriodText && (
                        <>
                          <span aria-hidden="true" className="opacity-70">&middot;</span>
                          <span>{posterPeriodText}</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <div className="mabu-poster-eyebrow-3d inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 px-3.5 py-1 rounded-full text-[11px] sm:text-xs font-bold tracking-wide">
                      <span>{posterLabelText}</span>
                      {posterPeriodText && (
                        <>
                          <span aria-hidden="true" className="opacity-70">&middot;</span>
                          <span>{posterPeriodText}</span>
                        </>
                      )}
                    </div>
                  )}

                  {isAdmin && titleFocused ? (
                    <input
                      type="text"
                      autoFocus
                      maxLength={100}
                      aria-label="Edit judul program berjalan"
                      value={titleDraft}
                      onChange={(e) => setTitleDraft(e.target.value)}
                      onBlur={() => {
                        setTitleFocused(false);
                        if (titleCancelRef.current) {
                          titleCancelRef.current = false;
                          setTitleDraft(activeProgram.nama);
                          return;
                        }
                        const clean = titleDraft.trim();
                        if (clean.length >= 2 && clean !== activeProgram.nama) {
                          void updateProgramTitle(activeProgram.id, clean);
                        } else {
                          setTitleDraft(activeProgram.nama);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          e.currentTarget.blur();
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          titleCancelRef.current = true;
                          setTitleDraft(activeProgram.nama);
                          e.currentTarget.blur();
                        }
                      }}
                      className="w-full max-w-3xl text-center text-2xl sm:text-4xl lg:text-[44px] font-extrabold tracking-tight text-[#111A15] bg-white/95 border-2 border-[#166534] ring-4 ring-white/40 focus:outline-none rounded-xl px-3 py-1.5 shadow-lg transition-colors"
                    />
                  ) : isAdmin ? (
                    <button
                      type="button"
                      onClick={() => {
                        setTitleDraft(activeProgram.nama);
                        setTitleFocused(true);
                      }}
                      title="Klik untuk edit judul program berjalan"
                      className="w-full rounded-xl px-2 py-1 border border-transparent hover:border-white/50 hover:bg-white/10 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                      <h1 className="mabu-poster-title-3d text-[26px] sm:text-4xl lg:text-[46px] font-extrabold leading-[1.16] text-balance">
                        {renderUnbrokenText(activeProgram.nama)}
                      </h1>
                    </button>
                  ) : (
                    <h1 className="mabu-poster-title-3d text-[26px] sm:text-4xl lg:text-[46px] font-extrabold leading-[1.16] text-balance">
                      {renderUnbrokenText(activeProgram.nama)}
                    </h1>
                  )}
                </div>
              </div>
            </header>

            {/* Notice when Ketua RT is testing a private unapproved draft or viewing another program */}
            {isViewingDraft && isAdmin ? (
              <div className="rounded-xl border border-[#E6CA8C] bg-[#FFFDF7] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-sm">
                <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#FEF3C7] border border-[#E5C170] flex items-center justify-center shrink-0">
                    <FlaskConical className="w-4 h-4 text-[#92400E]" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-bold text-[#92400E] flex flex-wrap items-center gap-1.5">
                      <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Mode Uji Coba Ketua RT (Belum ACC · Privat)</span>
                    </p>
                    <p className="text-[#6B5A3A] leading-snug">
                      Program <strong className="text-[#111A15]">{renderUnbrokenText(activeProgram.nama)}</strong> tidak terlihat oleh warga &amp; Bendahara. Program yang sedang berjalan tetap utuh.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openApproveDraftDialog(activeProgram)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg transition-colors whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>ACC &amp; Terbitkan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => selectViewedProgram(null)}
                    className="px-3 py-1.5 font-semibold text-[#92400E] bg-white border border-[#E5C170] hover:bg-[#FEF3C7] rounded-lg transition-colors whitespace-nowrap"
                  >
                    Kembali ke Program Aktif
                  </button>
                </div>
              </div>
            ) : !isViewingOfficialActive ? (
              <div className="mabu-surface rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#394A40]">
                  Sedang menampilkan program lain:{' '}
                  <strong className="text-[#111A15]">{renderUnbrokenText(activeProgram.nama)}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => selectViewedProgram(null)}
                  className="px-3 py-1 font-semibold text-[#166534] bg-[#EFF6F1] hover:bg-[#E1EFE5] rounded-lg transition-colors whitespace-nowrap"
                >
                  Kembali ke Program Aktif
                </button>
              </div>
            ) : null}

            {/* 2. Kedua: Kolom Daftar Iuran Warga */}
            <ResidentLedger
              program={activeProgram}
              rows={filteredAndSortedRows}
              allPayments={payments}
              totalCount={payments.length}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              rtFilter={rtFilter}
              onRtFilterChange={setRtFilter}
              blokGroupFilter={blokGroupFilter}
              onBlokGroupFilterChange={setBlokGroupFilter}
              statusFilter={statusFilter}
              onStatusFilterChange={setStatusFilter}
              groupCounts={groupCounts}
              sortField={sortField}
              sortDirection={sortDirection}
              onSortChange={handleSortChange}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              onResetFilters={handleResetFilters}
              hasActiveFilters={hasActiveFilters}
              selectedPaymentId={selectedPaymentId}
              onSelectPayment={(p) => setSelectedPaymentId(p.id)}
              canEdit={isOfficer}
              canDelete={isAdmin}
              duplicateBlokKeys={duplicateBlokKeys}
              onOpenBlockAudit={() => setBlockAuditModalOpen(true)}
              onAddPayment={() => {
                setEditingPayment(null);
                setPaymentModalOpen(true);
              }}
              onEditPayment={(p) => {
                setEditingPayment(p);
                setPaymentModalOpen(true);
              }}
              onInlineUpdatePayment={(p, patch) =>
                inlineUpdatePayment(activeProgram.id, p, patch, activeProgram.targetPerRumah)
              }
              onInlineCreatePayment={(input) => savePayment(activeProgram.id, null, input)}
              onDeletePayment={(p) => setPendingDeletePayment(p)}
            />

            {/* Auth Error Notice (when Login modal is closed) */}
            {authError && !loginModalOpen && (
              <div className="p-4 rounded-2xl bg-[#FDF2F2] border border-[#EBCACA] text-xs font-medium text-[#B91C1C]">
                {authError}
              </div>
            )}

            {/* Officer Toolbar (Appears only after Ketua RT / Bendahara signs in) */}
            {isOfficer && (
              <div className="p-4 sm:p-5 rounded-2xl bg-[#EEF6F0] border border-[#C3DEC8] flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-white border border-[#CDE2D1] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4.5 h-4.5 text-[#166534]" aria-hidden="true" />
                  </div>
                  <div className="text-xs space-y-0.5">
                    <p className="font-semibold text-[#111A15]">
                      {currentOfficerName} ·{' '}
                      {isAdmin1 || role === 'admin' ? 'Ketua RT' : 'Bendahara'}
                    </p>
                    <p className="text-[#4D5E53]">
                      {isAdmin
                        ? 'Mode Ketua RT aktif — kelola iuran warga, program iuran, belanja, dan penanggung jawab.'
                        : 'Mode Bendahara aktif — akses khusus input dan pembaruan iuran masuk warga.'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPayment(null);
                      setPaymentModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-xl transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Tambah Warga</span>
                  </button>
                  {isAdmin && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setOfficerModalTab('belanja');
                          setOfficerModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#111A15] bg-white border border-[#C6D8CB] hover:bg-[#FAFBF9] rounded-xl transition-colors whitespace-nowrap"
                      >
                        <Receipt className="w-3.5 h-3.5 text-[#166534]" aria-hidden="true" />
                        <span>Belanja Program ({expenses.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOfficerModalTab('program');
                          setOfficerModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#111A15] bg-white border border-[#C6D8CB] hover:bg-[#FAFBF9] rounded-xl transition-colors whitespace-nowrap"
                      >
                        <FolderKanban className="w-3.5 h-3.5 text-[#166534]" aria-hidden="true" />
                        <span>Kelola Program ({allPrograms.length + draftPrograms.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOfficerModalTab('pengurus');
                          setOfficerModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#111A15] bg-white border border-[#C6D8CB] hover:bg-[#FAFBF9] rounded-xl transition-colors whitespace-nowrap"
                      >
                        <Users className="w-3.5 h-3.5 text-[#166534]" aria-hidden="true" />
                        <span>Ketua RT &amp; Bendahara</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={signOutUser}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#4D5E53] hover:text-[#111A15] rounded-xl transition-colors whitespace-nowrap"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Keluar</span>
                  </button>
                </div>
              </div>
            )}

            {/* 3. Ketiga: Ringkasan Dana & Perbandingan RT. 09 / RT. 10 */}
            <SummaryStrip
              program={activeProgram}
              payments={payments}
              activeRtFilter={rtFilter}
              activeStatusFilter={statusFilter}
              onSelectRt={setRtFilter}
              onSelectStatus={setStatusFilter}
            />

            {/* QRIS M. Mukholis */}
            <section
              aria-labelledby="qris-mukholis-heading"
              className="mabu-surface rounded-2xl overflow-hidden w-full min-w-0 p-5 sm:p-7"
            >
              <div className="max-w-md mx-auto text-center space-y-4">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[#166534]">Pembayaran QRIS</p>
                  <h2
                    id="qris-mukholis-heading"
                    className="text-lg sm:text-xl font-bold tracking-tight text-[#111A15]"
                  >
                    M. Mukholis
                  </h2>
                  <p className="text-xs font-mono text-[#5A6B60]">NMID: ID1025451528075</p>
                </div>
                <div className="rounded-xl border border-[#DCE5DE] bg-white p-2 sm:p-3 overflow-hidden">
                  <img
                    src={MABU_PARK_QRIS_MUKHOLIS}
                    alt="QRIS M. Mukholis - Perumahan Mabu Park"
                    className="w-full h-auto max-h-[540px] object-contain mx-auto rounded-lg"
                  />
                </div>
                <a
                  href={MABU_PARK_QRIS_MUKHOLIS}
                  download="QRIS_M_Mukholis_Mabu_Park.jpeg"
                  className="inline-flex items-center justify-center px-4 py-2 text-xs font-semibold text-[#166534] bg-[#EFF8F2] border border-[#BFE0C9] hover:bg-[#DCF1E3] rounded-xl transition-colors"
                >
                  Unduh Gambar QRIS
                </a>
              </div>
            </section>

            {/* Contoh Hasil Bangunan Mushola Al-Ikhlas (tampil khusus program Mushola) */}
            {programTheme.showMusholaPreview && (
              <section
                aria-labelledby="contoh-bangunan-heading"
                className="mabu-surface rounded-2xl overflow-hidden w-full min-w-0 p-5 sm:p-7 space-y-4"
              >
                <div className="text-center space-y-1">
                  <p className="text-xs font-semibold text-[#6B4A10]">Gambaran Rencana</p>
                  <h2
                    id="contoh-bangunan-heading"
                    className="text-lg sm:text-xl font-bold tracking-tight text-[#111A15]"
                  >
                    {renderUnbrokenText('Contoh Hasil Bangunan Mushola Al-Ikhlas')}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#5A6B60] max-w-2xl mx-auto">
                    {renderUnbrokenText(
                      'Ilustrasi rencana perluasan lantai keramik dan pembangunan kanopi Mushola Al-Ikhlas, Perumahan Mabu Park.',
                    )}
                  </p>
                </div>
                <div className="rounded-xl border border-[#DCE5DE] bg-[#F4F7F5] overflow-hidden">
                  <img
                    src={MABU_PARK_MUSHOLA_PREVIEW}
                    alt="Contoh rencana hasil bangunan perluasan dan kanopi Mushola Al-Ikhlas Perumahan Mabu Park"
                    className="w-full h-auto object-cover"
                  />
                </div>
              </section>
            )}

            {/* 4. Keempat: Denah & Direktori Blok Mabu Park */}
            <BlockMap
              program={activeProgram}
              payments={payments}
              activeBlokGroup={blokGroupFilter}
              onSelectBlokGroup={(blokCode, rt) => {
                setBlokGroupFilter(blokCode);
                if (blokCode !== 'semua') {
                  setRtFilter(rt);
                }
              }}
            />
          </>
        )}
      </main>

      {/* Subtle Civic Footer */}
      <footer className="relative z-10 max-w-[1200px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="pt-6 border-t border-[#DFE6E1] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#68796E]">
          <div className="flex items-center gap-2.5">
            <img
              src={MABU_PARK_LOGO}
              alt="Logo Mabu Park"
              referrerPolicy="no-referrer"
              className="w-6 h-6 rounded-full object-contain shrink-0"
            />
            <p>
              Warga Perumahan Mabu Park RT. 09 – 10 · Kalanganyar, Lebak ·{' '}
              {activeProgram.labelSingkat}
            </p>
          </div>
          <p>Transparansi Iuran Warga Mabu Park</p>
        </div>
      </footer>

      {/* Floating Glassmorphic Bottom Navigation Bar */}
      <div className="fixed bottom-3 inset-x-0 z-40 px-2.5 sm:px-4 pointer-events-none">
        <nav
          aria-label="Bottom Navigation Bar"
          className="pointer-events-auto max-w-xl w-full mx-auto bg-white/92 backdrop-blur-xl border border-[#D4DFD7] rounded-2xl shadow-[0_8px_30px_-8px_rgba(17,26,21,0.16)] px-1 sm:px-1.5 py-1.5"
        >
          <div className="grid grid-cols-6 gap-0.5 sm:gap-1">
            <a
              href="#daftar-warga"
              onClick={() => setActiveSection('daftar-warga')}
              aria-current={activeSection === 'daftar-warga' ? 'page' : undefined}
              className={`min-w-0 flex flex-col items-center justify-center py-2 px-0.5 sm:px-1 rounded-xl transition-colors gap-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534] ${
                activeSection === 'daftar-warga'
                  ? 'bg-[#EEF6F0] text-[#15803D] font-semibold'
                  : 'text-[#4D5E53] hover:text-[#111A15] hover:bg-[#F5F8F6] font-medium'
              }`}
            >
              <TableProperties className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
              <span className="text-[10px] sm:text-[11px] leading-none truncate max-w-full">Iuran</span>
            </a>

            <a
              href="#ringkasan"
              onClick={() => setActiveSection('ringkasan')}
              aria-current={activeSection === 'ringkasan' ? 'page' : undefined}
              className={`min-w-0 flex flex-col items-center justify-center py-2 px-0.5 sm:px-1 rounded-xl transition-colors gap-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534] ${
                activeSection === 'ringkasan'
                  ? 'bg-[#EEF6F0] text-[#15803D] font-semibold'
                  : 'text-[#4D5E53] hover:text-[#111A15] hover:bg-[#F5F8F6] font-medium'
              }`}
            >
              <Home className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
              <span className="text-[10px] sm:text-[11px] leading-none truncate max-w-full">Ringkasan</span>
            </a>

            <button
              type="button"
              onClick={handleOpenProgramAction}
              className={`min-w-0 flex flex-col items-center justify-center py-2 px-0.5 sm:px-1 rounded-xl transition-colors gap-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534] ${
                officerModalOpen || publicProgramInfoOpen
                  ? 'bg-[#EEF6F0] text-[#15803D] font-semibold'
                  : 'text-[#4D5E53] hover:text-[#111A15] hover:bg-[#F5F8F6] font-medium'
              }`}
            >
              <FolderKanban className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
              <span className="text-[10px] sm:text-[11px] leading-none truncate max-w-full">Program</span>
            </button>

            <button
              type="button"
              onClick={() => setPaymentMethodsModalOpen(true)}
              className={`min-w-0 flex flex-col items-center justify-center py-2 px-0.5 sm:px-1 rounded-xl transition-colors gap-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534] ${
                paymentMethodsModalOpen
                  ? 'bg-[#EEF6F0] text-[#15803D] font-semibold'
                  : 'text-[#4D5E53] hover:text-[#111A15] hover:bg-[#F5F8F6] font-medium'
              }`}
            >
              <QrCode className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
              <span className="text-[10px] sm:text-[11px] leading-none truncate max-w-full">Bayar</span>
            </button>

            <a
              href="#peta-blok"
              onClick={() => setActiveSection('peta-blok')}
              aria-current={activeSection === 'peta-blok' ? 'page' : undefined}
              className={`min-w-0 flex flex-col items-center justify-center py-2 px-0.5 sm:px-1 rounded-xl transition-colors gap-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534] ${
                activeSection === 'peta-blok'
                  ? 'bg-[#EEF6F0] text-[#15803D] font-semibold'
                  : 'text-[#4D5E53] hover:text-[#111A15] hover:bg-[#F5F8F6] font-medium'
              }`}
            >
              <MapPin className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
              <span className="text-[10px] sm:text-[11px] leading-none truncate max-w-full">Blok</span>
            </a>

            {isOfficer ? (
              <button
                type="button"
                onClick={signOutUser}
                className="min-w-0 flex flex-col items-center justify-center py-2 px-0.5 sm:px-1 rounded-xl text-[#15803D] hover:bg-[#EEF6F0] transition-colors gap-1 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534]"
              >
                <LogOut className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                <span className="text-[10px] sm:text-[11px] leading-none truncate max-w-full">Keluar</span>
              </button>
            ) : user ? (
              <button
                type="button"
                onClick={signOutUser}
                className="min-w-0 flex flex-col items-center justify-center py-2 px-0.5 sm:px-1 rounded-xl text-[#4D5E53] hover:text-[#111A15] hover:bg-[#F5F8F6] transition-colors gap-1 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534]"
              >
                <LogOut className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                <span className="text-[10px] sm:text-[11px] leading-none truncate max-w-full">Keluar</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setLoginModalOpen(true)}
                className={`min-w-0 flex flex-col items-center justify-center py-2 px-0.5 sm:px-1 rounded-xl transition-colors gap-1 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534] ${
                  loginModalOpen
                    ? 'bg-[#EEF6F0] text-[#15803D]'
                    : 'text-[#15803D] hover:bg-[#EEF6F0]'
                }`}
              >
                <LogIn className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                <span className="text-[10px] sm:text-[11px] leading-none truncate max-w-full">Login</span>
              </button>
            )}
          </div>
        </nav>
      </div>

      {/* Menu Pembayaran (QRIS Mushola + Rekening Bank & Dompet Digital oleh Ketua RT) */}
      <PaymentMethodsModal
        open={paymentMethodsModalOpen}
        programName={activeProgram.nama}
        paymentMethods={paymentMethods}
        canManage={isAdmin}
        onSaveMethod={savePaymentMethod}
        onDeleteMethod={deletePaymentMethod}
        onClose={() => setPaymentMethodsModalOpen(false)}
      />

      {/* Program Info, Minimize Ongoing & Multi-Program Menu Modal */}
      <ProgramInfoModal
        open={publicProgramInfoOpen}
        program={activeProgram}
        allPrograms={allPrograms}
        draftPrograms={draftPrograms}
        officialActiveProgramId={officialActiveProgramId}
        isViewingOfficialActive={isViewingOfficialActive}
        isViewingDraft={isViewingDraft}
        payments={payments}
        expenses={expenses}
        canEdit={isAdmin}
        onSelectProgram={(programId, isDraft) => selectViewedProgram(programId, Boolean(isDraft))}
        onActivateProgram={setActiveProgram}
        onApproveDraft={openApproveDraftDialog}
        onCreateNewProgram={() => {
          setOfficerModalTab('program');
          setOfficerModalNewProgram(true);
          setOfficerModalOpen(true);
        }}
        onManagePrograms={() => {
          setOfficerModalTab('program');
          setOfficerModalNewProgram(false);
          setOfficerModalOpen(true);
        }}
        onManageExpenses={() => {
          setOfficerModalTab('belanja');
          setOfficerModalNewProgram(false);
          setOfficerModalOpen(true);
        }}
        onClose={() => setPublicProgramInfoOpen(false)}
      />

      {/* Slide-over Resident Detail Drawer */}
      <ResidentDetailDrawer
        program={activeProgram}
        warga={selectedPayment}
        allPayments={payments}
        onClose={() => setSelectedPaymentId(null)}
        onSelectWarga={(p) => setSelectedPaymentId(p.id)}
        canEdit={isOfficer}
        canDelete={isAdmin}
        onEditWarga={(p) => {
          setSelectedPaymentId(null);
          setEditingPayment(p);
          setPaymentModalOpen(true);
        }}
        onDeleteWarga={(p) => setPendingDeletePayment(p)}
      />

      {/* Add / Edit Resident Payment Modal (Officers Only) */}
      {isOfficer && (
        <PaymentFormModal
          open={paymentModalOpen}
          program={activeProgram}
          editingPayment={editingPayment}
          onClose={() => {
            setPaymentModalOpen(false);
            setEditingPayment(null);
          }}
          onSubmit={(existingId, input) =>
            savePayment(activeProgram.id, existingId, input, editingPayment)
          }
        />
      )}

      {/* Menu Login Modal (Pengurus + 7x ketuk mata untuk Ketua RT. 10) */}
      <LoginModal
        open={loginModalOpen}
        signingIn={signingIn}
        authError={authError}
        onClose={() => {
          setLoginModalOpen(false);
          clearAuthError();
        }}
        onSignInOfficer={signInWithGoogle}
        onSignInAdmin1={signInAsAdmin1}
      />

      {/* Officer Management Modal (Ketua RT Only: Belanja + Program CRUD + Pengurus Registry) */}
      {isAdmin && (
        <OfficerManagementModal
          open={officerModalOpen}
          initialTab={officerModalTab}
          initialOpenNewProgram={officerModalNewProgram}
          isAdmin={isAdmin}
          isAdmin1={isAdmin1}
          settings={settings}
          activeProgram={activeProgram}
          payments={payments}
          expenses={expenses}
          allPrograms={allPrograms}
          draftPrograms={draftPrograms}
          officers={officers}
          activeResidentCount={payments.length}
          onClose={() => {
            setOfficerModalOpen(false);
            setOfficerModalNewProgram(false);
          }}
          onSaveExpense={saveExpense}
          onDeleteExpense={deleteExpense}
          onCreateProgram={createProgram}
          onUpdateProgram={updateProgram}
          onSetActiveProgram={setActiveProgram}
          onSelectTrialProgram={(draftId) => {
            selectViewedProgram(draftId, true);
            setOfficerModalOpen(false);
            setOfficerModalNewProgram(false);
          }}
          onApproveDraftProgram={approveDraftProgram}
          onMoveProgramToDraft={moveProgramToDraft}
          onDeleteProgram={deleteProgram}
          onUpdatePublicNames={updatePublicOfficerNames}
          onAddOfficer={addOfficer}
          onUpdateOfficer={updateOfficer}
          onDeleteOfficer={deleteOfficer}
        />
      )}

      {/* Admin Block Audit Modal (Duplicate permanent delete + restore missing blocks) */}
      {isAdmin && (
        <BlockAuditModal
          open={blockAuditModalOpen}
          payments={payments}
          deletedSlots={deletedDefaultSlots}
          onClose={() => setBlockAuditModalOpen(false)}
          onDeletePayment={(p) => setPendingDeletePayment(p)}
          onRestoreSlot={(slot) => restoreDeletedBlock(activeProgram.id, slot)}
          onRestoreAllSlots={(slots) => restoreAllDeletedBlocks(activeProgram.id, slots)}
          onAddNewBlock={() => {
            setEditingPayment(null);
            setPaymentModalOpen(true);
          }}
        />
      )}

      {/* Poster Customization Modal (Admin Only: Teks Atas, Bulan & Tahun, Judul, Background & Tema) */}
      {isAdmin && (
        <PosterSettingsModal
          open={posterModalOpen}
          program={activeProgram}
          themeBackdrops={themeBackdrops}
          onClose={() => setPosterModalOpen(false)}
          onSave={updateProgramPoster}
        />
      )}

      {/* Inline Delete Payment Confirmation Dialog */}
      {pendingDeletePayment && (() => {
        const isDupCopy = duplicateBlokKeys.has(getNormalizedBlokKey(pendingDeletePayment));
        return (
          <div
            className="fixed inset-0 z-50 bg-[#111A15]/45 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-payment-title"
            onClick={() => setPendingDeletePayment(null)}
          >
            <div
              className="w-full max-w-sm bg-white border border-[#DFE6E1] rounded-2xl p-6 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="space-y-1.5">
                <h2 id="delete-payment-title" className="text-base font-bold text-[#111A15]">
                  {isDupCopy ? 'Hapus Permanen Blok Ganda?' : 'Hapus Blok / Data Warga?'}
                </h2>
                <p className="text-xs text-[#5A6B60] leading-relaxed">
                  <strong className="text-[#111A15]">
                    Blok {formatDisplayBlok(pendingDeletePayment)}
                    {!isPlaceholderNama(pendingDeletePayment.nama)
                      ? ` — ${pendingDeletePayment.nama}`
                      : ''}
                  </strong>{' '}
                  {isDupCopy
                    ? 'adalah salinan blok ganda. Salinan ini akan dihapus permanen tanpa menghapus blok lainnya.'
                    : 'akan dihapus permanen dari program ini. Admin dapat menambahkannya kembali lewat menu Kelola Blok.'}
                </p>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingDeletePayment(null)}
                  className="px-3.5 py-2 text-xs font-medium text-[#394A40] bg-white border border-[#CED8D0] hover:bg-[#F3F6F4] rounded-xl"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmDeletePayment()}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-xl"
                >
                  Hapus Permanen
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ACC & Terbitkan Confirmation Dialog (triggered from Mode Uji Coba banner or ProgramInfoModal) */}
      {isAdmin && pendingApproveDraft && (
        <div
          className="fixed inset-0 z-50 bg-[#111A15]/45 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="app-acc-draft-title"
          onClick={() => !accBusy && setPendingApproveDraft(null)}
        >
          <div
            className="w-full max-w-md bg-white border border-[#DFE6E1] rounded-2xl p-6 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h2 id="app-acc-draft-title" className="text-base font-bold text-[#111A15]">
                ACC &amp; Terbitkan Program?
              </h2>
              <p className="text-xs text-[#5A6B60] leading-relaxed">
                Program <strong className="text-[#111A15]">{pendingApproveDraft.nama}</strong> ({pendingApproveDraft.periode}) akan resmi disetujui Ketua RT dan dapat dilihat oleh warga &amp; Bendahara.
              </p>
            </div>

            {accError && (
              <div className="p-2.5 rounded-lg bg-[#FDF2F2] border border-[#EBCACA] text-xs font-medium text-[#B91C1C]">
                {accError}
              </div>
            )}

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
                <span>Pertahankan catatan belanja hasil uji coba</span>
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
                disabled={accBusy}
                onClick={() => setPendingApproveDraft(null)}
                className="px-3.5 py-2 text-xs font-medium text-[#394A40] bg-white border border-[#CED8D0] hover:bg-[#F3F6F4] rounded-xl"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={accBusy}
                onClick={() => void handleConfirmApproveDraft()}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 rounded-xl"
              >
                {accBusy ? 'Memproses...' : 'Ya, ACC & Terbitkan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
