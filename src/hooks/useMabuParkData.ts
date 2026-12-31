import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  User,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  FIREBASE_PROJECT_ID,
  OperationType,
  admin1GoogleProvider,
  auth,
  db,
  emailToOfficerId,
  googleProvider,
  handleFirestoreError,
} from '../firebase';
import {
  BlockUnitSlot,
  DEFAULT_ACTIVE_PROGRAM,
  DEFAULT_EXPENSES,
  DEFAULT_PAYMENTS,
  DEFAULT_PUBLIC_SETTINGS,
  DELETED_SLOT_SENTINEL,
  DuesProgram,
  INITIAL_SEED_PAYMENTS,
  INITIAL_SEED_PROGRAM,
  OfficerRecord,
  OfficerRole,
  PLACEHOLDER_NAMA_SENTINEL,
  PaymentMethodRecord,
  PaymentMethodType,
  PosterThemeChoice,
  ProgramExpense,
  PublicSettings,
  ResidentPayment,
  RtZone,
  StatusBayar,
  VIRTUAL_PAYMENT_PREFIX,
  compareBlok,
  normalizeHouseNumber,
  deriveStatusBayar,
  findDefaultBlockSlot,
  formatBlokCode,
  getDeletedDefaultBlockSlots,
  isDeletedSlotPayment,
  isPlaceholderNama,
  isValidPosterBgUrl,
  MAX_POSTER_BG_DATA_URL_LEN,
  makeDeletedSlotDocId,
  makeExpenseDocId,
  makePaymentDocId,
  makePaymentMethodDocId,
  mergePaymentsWithAllBlocks,
  slugifyProgramId,
} from '../data/wargaData';

export interface ProgramInput {
  nama: string;
  labelSingkat: string;
  periode: string;
  deskripsi: string;
  targetPerRumah: number;
  daftarPeran: string[];
}

export interface ProgramPosterInput {
  nama: string;
  posterLabel: string;
  periode: string;
  posterTheme: PosterThemeChoice;
  posterBgUrl: string;
}

export interface PaymentInput {
  blokGroup: string;
  nomorRumah: string;
  rt: RtZone;
  nama: string;
  statusBayar: StatusBayar;
  totalIuran: number;
  sumbanganBarang: string;
  partisipasi: string[];
  catatan: string;
}

export interface ExpenseInput {
  namaItem: string;
  nominal: number;
  keterangan: string;
  tanggal: string;
}

export interface PaymentMethodInput {
  jenis: PaymentMethodType;
  provider: string;
  nomorAkun: string;
  atasNama: string;
  catatan: string;
}

export interface InlinePaymentPatch {
  blokGroup?: string;
  nomorRumah?: string;
  rt?: RtZone;
  nama?: string;
  totalIuran?: number;
  sumbanganBarang?: string;
  catatan?: string;
  clearPartisipasi?: boolean;
}

export function useMabuParkData() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [role, setRole] = useState<OfficerRole | null>(null);
  const [officerProfile, setOfficerProfile] = useState<OfficerRecord | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [activeProgramDoc, setActiveProgramDoc] = useState<DuesProgram | null>(null);
  const [programLoaded, setProgramLoaded] = useState(false);
  const [paymentsDoc, setPaymentsDoc] = useState<ResidentPayment[]>([]);
  const [paymentsLoaded, setPaymentsLoaded] = useState(false);
  const [expensesDoc, setExpensesDoc] = useState<ProgramExpense[]>([]);

  const [allProgramsDoc, setAllProgramsDoc] = useState<DuesProgram[]>([]);
  const [draftProgramsDoc, setDraftProgramsDoc] = useState<DuesProgram[]>([]);
  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(null);
  const [selectedProgramIsDraft, setSelectedProgramIsDraft] = useState(false);
  const [officers, setOfficers] = useState<OfficerRecord[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodRecord[]>([]);

  const isAdmin1 = Boolean(
    user?.email &&
      user.emailVerified &&
      user.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL,
  );
  const isOfficer = role === 'admin' || role === 'bendahara';
  const isAdmin = role === 'admin';

  const currentOfficerName =
    officerProfile?.nama ||
    user?.displayName ||
    (isAdmin1 ? 'Ketua RT' : isAdmin ? 'Ketua RT' : 'Bendahara');

  const isViewingDraft = Boolean(isAdmin && selectedProgramIsDraft && selectedProgramId);
  const activeCollectionName: 'programs' | 'adminDraftPrograms' = isViewingDraft
    ? 'adminDraftPrograms'
    : 'programs';

  // True when Firestore has not been initialized by an officer yet; public board shows default ongoing program immediately
  const isUsingDefaultData = !isViewingDraft && settingsLoaded && !settings;

  const displaySettings: PublicSettings = settings ?? DEFAULT_PUBLIC_SETTINGS;
  const displayProgram: DuesProgram = isUsingDefaultData
    ? DEFAULT_ACTIVE_PROGRAM
    : (activeProgramDoc ?? DEFAULT_ACTIVE_PROGRAM);
  const persistedPayments: ResidentPayment[] = isUsingDefaultData
    ? DEFAULT_PAYMENTS
    : paymentsDoc;
  const displayPayments: ResidentPayment[] = useMemo(
    () => mergePaymentsWithAllBlocks(persistedPayments),
    [persistedPayments],
  );
  const deletedDefaultSlots: BlockUnitSlot[] = useMemo(
    () => getDeletedDefaultBlockSlots(persistedPayments),
    [persistedPayments],
  );
  const displayExpenses: ProgramExpense[] = isUsingDefaultData
    ? DEFAULT_EXPENSES
    : expensesDoc;
  const displayAllPrograms: DuesProgram[] =
    allProgramsDoc.length > 0 ? allProgramsDoc : [DEFAULT_ACTIVE_PROGRAM];
  const displayDraftPrograms: DuesProgram[] = isAdmin ? draftProgramsDoc : [];

  // 1. Auth listener & strict allowlist RBAC lookup (reject any Google account not added by Ketua RT. 10)
  useEffect(() => {
    let unsubSelfOfficer: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, (firebaseUser) => {
      if (unsubSelfOfficer) {
        unsubSelfOfficer();
        unsubSelfOfficer = null;
      }

      if (!firebaseUser) {
        setUser(null);
        setRole(null);
        setOfficerProfile(null);
        setAuthReady(true);
        return;
      }

      if (!firebaseUser.email || !firebaseUser.emailVerified) {
        setUser(null);
        setRole(null);
        setOfficerProfile(null);
        setAuthError(
          'Login ditolak. Akun Google belum terverifikasi atau tidak terdaftar pada daftar Ketua RT. 10.',
        );
        setAuthReady(true);
        void signOut(auth);
        return;
      }

      const emailLower = firebaseUser.email.toLowerCase();
      const docId = emailToOfficerId(emailLower);
      const isBootstrap = emailLower === BOOTSTRAPPED_ADMIN_EMAIL;

      unsubSelfOfficer = onSnapshot(
        doc(db, 'officers', docId),
        (officerSnap) => {
          if (officerSnap.exists()) {
            const data = officerSnap.data() as Omit<OfficerRecord, 'id'>;
            const record: OfficerRecord = { id: officerSnap.id, ...data };
            setUser(firebaseUser);
            setOfficerProfile(record);
            setRole(isBootstrap ? 'admin' : record.role);
            setAuthError(null);
            setAuthReady(true);
          } else if (isBootstrap) {
            setUser(firebaseUser);
            setOfficerProfile(null);
            setRole('admin');
            setAuthError(null);
            setAuthReady(true);
          } else {
            setUser(null);
            setOfficerProfile(null);
            setRole(null);
            setAuthError(
              (prev) =>
                prev ||
                `Login ditolak. Akun Google ${emailLower} tidak ada di daftar yang ditambahkan oleh Ketua RT. 10.`,
            );
            setAuthReady(true);
            void signOut(auth);
          }
        },
        () => {
          if (isBootstrap) {
            setUser(firebaseUser);
            setOfficerProfile(null);
            setRole('admin');
            setAuthError(null);
            setAuthReady(true);
          } else {
            setUser(null);
            setOfficerProfile(null);
            setRole(null);
            setAuthError(
              (prev) =>
                prev ||
                `Login ditolak. Akun Google ${emailLower} tidak ada di daftar yang ditambahkan oleh Ketua RT. 10.`,
            );
            setAuthReady(true);
            void signOut(auth);
          }
        },
      );
    });

    return () => {
      if (unsubSelfOfficer) unsubSelfOfficer();
      unsubAuth();
    };
  }, []);

  // 2. Public listener: /settings/public
  useEffect(() => {
    const ref = doc(db, 'settings', 'public');
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          setSettings(snap.data() as PublicSettings);
        } else {
          setSettings(null);
        }
        setSettingsLoaded(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'settings/public');
      },
    );
    return unsub;
  }, []);

  const officialActiveProgramId = settings?.activeProgramId ?? null;
  const activeProgramId = selectedProgramId ?? officialActiveProgramId;

  useEffect(() => {
    setSelectedProgramId(null);
    setSelectedProgramIsDraft(false);
  }, [officialActiveProgramId]);

  useEffect(() => {
    if (!isAdmin && selectedProgramIsDraft) {
      setSelectedProgramId(null);
      setSelectedProgramIsDraft(false);
    }
  }, [isAdmin, selectedProgramIsDraft]);

  const selectViewedProgram = useCallback(
    (programId: string | null, isDraft = false) => {
      if (isDraft && !isAdmin) return;
      if (!programId || (!isDraft && programId === officialActiveProgramId)) {
        setSelectedProgramId(null);
        setSelectedProgramIsDraft(false);
      } else {
        setSelectedProgramId(programId);
        setSelectedProgramIsDraft(isDraft);
      }
    },
    [officialActiveProgramId, isAdmin],
  );

  const getProgramCollection = useCallback(
    (programId: string): 'programs' | 'adminDraftPrograms' => {
      if (
        isAdmin &&
        ((selectedProgramIsDraft && selectedProgramId === programId) ||
          draftProgramsDoc.some((p) => p.id === programId))
      ) {
        return 'adminDraftPrograms';
      }
      return 'programs';
    },
    [isAdmin, selectedProgramIsDraft, selectedProgramId, draftProgramsDoc],
  );

  // 3. Active / Viewed program document listener (routes strictly to adminDraftPrograms only for Admin trial view)
  useEffect(() => {
    if (!activeProgramId) {
      setActiveProgramDoc(null);
      setProgramLoaded(true);
      return;
    }

    setProgramLoaded(false);
    const colName = activeCollectionName;
    const path = `${colName}/${activeProgramId}`;
    const unsub = onSnapshot(
      doc(db, colName, activeProgramId),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Omit<DuesProgram, 'id'>;
          const cleanDeskripsi =
            /Dana bersama warga Perumahan Mabu Park RT\.?\s*09\s*[–-]\s*10 untuk lomba warga, dekorasi blok, dan malam tasyakuran/i.test(
              data.deskripsi || '',
            )
              ? ''
              : data.deskripsi || '';
          setActiveProgramDoc({
            id: snap.id,
            ...data,
            deskripsi: cleanDeskripsi,
            isDraft: colName === 'adminDraftPrograms',
          });
        } else {
          setActiveProgramDoc(null);
        }
        setProgramLoaded(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, path);
      },
    );
    return unsub;
  }, [activeProgramId, activeCollectionName]);

  // 4. Payments subcollection listener (for active program or Admin trial draft)
  useEffect(() => {
    if (!activeProgramId || !activeProgramDoc) {
      setPaymentsDoc([]);
      setPaymentsLoaded(true);
      return;
    }

    setPaymentsLoaded(false);
    const colName = activeCollectionName;
    const path = `${colName}/${activeProgramId}/payments`;
    const q = query(collection(db, colName, activeProgramId, 'payments'), limit(600));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => {
            const raw = d.data() as Omit<ResidentPayment, 'id'>;
            const normalizedBlok =
              raw.blokGroup && raw.nomorRumah
                ? formatBlokCode(raw.blokGroup, raw.nomorRumah)
                : raw.blok;
            return {
              id: d.id,
              ...raw,
              blok: normalizedBlok,
              sumbanganBarang: typeof raw.sumbanganBarang === 'string' ? raw.sumbanganBarang : '',
            };
          })
          .sort(compareBlok);
        setPaymentsDoc(list);
        setPaymentsLoaded(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );
    return unsub;
  }, [activeProgramId, activeProgramDoc, activeCollectionName]);

  // 4b. Expenses subcollection listener (for active program or Admin trial draft)
  useEffect(() => {
    if (!activeProgramId || !activeProgramDoc) {
      setExpensesDoc([]);
      return;
    }

    const colName = activeCollectionName;
    const path = `${colName}/${activeProgramId}/expenses`;
    const q = query(collection(db, colName, activeProgramId, 'expenses'), limit(200));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ProgramExpense, 'id'>),
        }));
        list.sort((a, b) => {
          const tA = a.createdAt?.toMillis?.() ?? 0;
          const tB = b.createdAt?.toMillis?.() ?? 0;
          if (tB !== tA) return tB - tA;
          return a.namaItem.localeCompare(b.namaItem, 'id');
        });
        setExpensesDoc(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );
    return unsub;
  }, [activeProgramId, activeProgramDoc, activeCollectionName]);

  // 5. Public listener: all Mabu Park programs list (read-only for residents, managed by officers)
  useEffect(() => {
    const q = query(collection(db, 'programs'), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => {
          const data = d.data() as Omit<DuesProgram, 'id'>;
          const cleanDeskripsi =
            /Dana bersama warga Perumahan Mabu Park RT\.?\s*09\s*[–-]\s*10 untuk lomba warga, dekorasi blok, dan malam tasyakuran/i.test(
              data.deskripsi || '',
            )
              ? ''
              : data.deskripsi || '';
          return {
            id: d.id,
            ...data,
            deskripsi: cleanDeskripsi,
          };
        });
        list.sort((a, b) => {
          const tA = a.createdAt?.toMillis?.() ?? 0;
          const tB = b.createdAt?.toMillis?.() ?? 0;
          return tB - tA;
        });
        setAllProgramsDoc(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'programs');
      },
    );
    return unsub;
  }, []);

  // 5a. Ketua RT / Admin ONLY listener: private unapproved trial programs (/adminDraftPrograms)
  useEffect(() => {
    if (!authReady || !isAdmin) {
      setDraftProgramsDoc([]);
      return;
    }

    const q = query(collection(db, 'adminDraftPrograms'), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => {
          const data = d.data() as Omit<DuesProgram, 'id'>;
          return {
            id: d.id,
            ...data,
            deskripsi: data.deskripsi || '',
            isDraft: true,
          };
        });
        list.sort((a, b) => {
          const tA = a.createdAt?.toMillis?.() ?? 0;
          const tB = b.createdAt?.toMillis?.() ?? 0;
          return tB - tA;
        });
        setDraftProgramsDoc(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'adminDraftPrograms');
      },
    );
    return unsub;
  }, [authReady, isAdmin]);

  // 5b. Public listener: payment methods (rekening bank & dompet digital)
  useEffect(() => {
    const q = query(collection(db, 'paymentMethods'), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PaymentMethodRecord, 'id'>),
        }));
        list.sort((a, b) => {
          const tA = a.createdAt?.toMillis?.() ?? 0;
          const tB = b.createdAt?.toMillis?.() ?? 0;
          if (tA !== tB) return tA - tB;
          return a.provider.localeCompare(b.provider, 'id');
        });
        setPaymentMethods(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'paymentMethods');
      },
    );
    return unsub;
  }, []);

  // 6. Admin 1-only listener: officers registry
  useEffect(() => {
    if (!authReady || !isAdmin1) {
      setOfficers([]);
      return;
    }

    const q = query(collection(db, 'officers'), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<OfficerRecord, 'id'>),
        }));
        list.sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
        setOfficers(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'officers');
      },
    );
    return unsub;
  }, [authReady, isAdmin1]);

  // Handle Google Sign-In redirect result (fallback when browser blocks popups on mobile/custom domain)
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const result = await getRedirectResult(auth);
        if (!active || !result?.user) return;
        const intent = window.sessionStorage.getItem('mabu_auth_intent');
        window.sessionStorage.removeItem('mabu_auth_intent');

        const emailLower = result.user.email?.toLowerCase() ?? '';
        if (!emailLower || !result.user.emailVerified) {
          setUser(null);
          setRole(null);
          setOfficerProfile(null);
          setAuthError(
            'Login ditolak. Akun Google belum terverifikasi atau tidak terdaftar pada daftar Ketua RT. 10.',
          );
          await signOut(auth);
          return;
        }

        if (intent === 'admin1' && emailLower !== BOOTSTRAPPED_ADMIN_EMAIL) {
          setUser(null);
          setRole(null);
          setOfficerProfile(null);
          setAuthError(
            `Login ditolak. Akses Ketua RT. 10 hanya dapat menggunakan email ${BOOTSTRAPPED_ADMIN_EMAIL}.`,
          );
          await signOut(auth);
          return;
        }

        const isBootstrap = emailLower === BOOTSTRAPPED_ADMIN_EMAIL;
        if (!isBootstrap) {
          const officerSnap = await getDoc(doc(db, 'officers', emailToOfficerId(emailLower)));
          if (!officerSnap.exists()) {
            setUser(null);
            setRole(null);
            setOfficerProfile(null);
            setAuthError(
              `Login ditolak. Akun Google ${emailLower} tidak ada di daftar yang ditambahkan oleh Ketua RT. 10.`,
            );
            await signOut(auth);
          }
        }
      } catch (err) {
        if (!active) return;
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code ?? '')
            : '';
        if (code === 'auth/unauthorized-domain') {
          const host = typeof window !== 'undefined' ? window.location.hostname : 'domain ini';
          setAuthError(
            `Domain "${host}" belum diizinkan di Firebase Authentication. Tambahkan "${host}" di Firebase Console (${FIREBASE_PROJECT_ID}) → Authentication → Settings → Authorized domains.`,
          );
        }
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  // --- Auth Actions ---
  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const getFirebaseAuthCode = (err: unknown): string => {
    if (typeof err === 'object' && err !== null && 'code' in err) {
      return String((err as { code?: unknown }).code ?? '');
    }
    return '';
  };

  const formatGoogleAuthError = (err: unknown, fallback: string): string | null => {
    const code = getFirebaseAuthCode(err);
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return null;
    }
    if (code === 'auth/unauthorized-domain') {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'domain ini';
      return `Domain "${host}" belum didaftarkan di Firebase Authentication. Tambahkan "${host}" pada Firebase Console (${FIREBASE_PROJECT_ID}) → Authentication → Settings → Authorized domains.`;
    }
    if (code === 'auth/network-request-failed') {
      return 'Koneksi internet bermasalah saat menghubungi Google. Periksa jaringan Anda lalu coba lagi.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Terlalu banyak percobaan login. Tunggu beberapa saat lalu coba lagi.';
    }
    return code ? `${fallback} (${code})` : fallback;
  };

  const signInWithGoogle = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const emailLower = result.user.email?.toLowerCase() ?? '';
      if (!emailLower || !result.user.emailVerified) {
        setUser(null);
        setRole(null);
        setOfficerProfile(null);
        setAuthError(
          'Login ditolak. Akun Google belum terverifikasi atau tidak terdaftar pada daftar Ketua RT. 10.',
        );
        await signOut(auth);
        return;
      }

      const isBootstrap = emailLower === BOOTSTRAPPED_ADMIN_EMAIL;
      if (!isBootstrap) {
        const docId = emailToOfficerId(emailLower);
        const officerSnap = await getDoc(doc(db, 'officers', docId));
        if (!officerSnap.exists()) {
          setUser(null);
          setRole(null);
          setOfficerProfile(null);
          setAuthError(
            `Login ditolak. Akun Google ${emailLower} tidak ada di daftar yang ditambahkan oleh Ketua RT. 10.`,
          );
          await signOut(auth);
          return;
        }
      }
    } catch (err) {
      const code = getFirebaseAuthCode(err);
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          window.sessionStorage.setItem('mabu_auth_intent', 'officer');
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr) {
          const redirectMsg = formatGoogleAuthError(
            redirectErr,
            'Gagal mengalihkan ke halaman login Google.',
          );
          if (redirectMsg) setAuthError(redirectMsg);
          return;
        }
      }
      const friendly = formatGoogleAuthError(
        err,
        'Gagal masuk dengan akun Google. Silakan coba lagi.',
      );
      if (friendly) setAuthError(friendly);
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signInAsAdmin1 = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, admin1GoogleProvider);
      const email = result.user.email?.toLowerCase() ?? '';
      if (email !== BOOTSTRAPPED_ADMIN_EMAIL || !result.user.emailVerified) {
        setUser(null);
        setRole(null);
        setOfficerProfile(null);
        setAuthError(
          `Login ditolak. Akses Ketua RT. 10 hanya dapat menggunakan email ${BOOTSTRAPPED_ADMIN_EMAIL}.`,
        );
        await signOut(auth);
        return;
      }
    } catch (err) {
      const code = getFirebaseAuthCode(err);
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          window.sessionStorage.setItem('mabu_auth_intent', 'admin1');
          await signInWithRedirect(auth, admin1GoogleProvider);
          return;
        } catch (redirectErr) {
          const redirectMsg = formatGoogleAuthError(
            redirectErr,
            'Gagal mengalihkan ke halaman login Google Ketua RT.',
          );
          if (redirectMsg) setAuthError(redirectMsg);
          return;
        }
      }
      const friendly = formatGoogleAuthError(
        err,
        'Gagal masuk dengan akun Google Ketua RT. Silakan coba lagi.',
      );
      if (friendly) setAuthError(friendly);
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  // Helper: Persist initial program into Firestore on first explicit officer write
  const ensureDatabaseSeeded = useCallback(async () => {
    if (!user || !isAdmin || settings) return;
    const now = serverTimestamp();
    const uid = user.uid;
    const actorName = currentOfficerName.slice(0, 80);

    const batch = writeBatch(db);
    batch.set(doc(db, 'programs', INITIAL_SEED_PROGRAM.id), {
      nama: INITIAL_SEED_PROGRAM.nama,
      labelSingkat: INITIAL_SEED_PROGRAM.labelSingkat,
      periode: INITIAL_SEED_PROGRAM.periode,
      deskripsi: INITIAL_SEED_PROGRAM.deskripsi,
      targetPerRumah: INITIAL_SEED_PROGRAM.targetPerRumah,
      daftarPeran: INITIAL_SEED_PROGRAM.daftarPeran,
      createdBy: uid,
      updatedBy: uid,
      updatedByName: actorName,
      createdAt: now,
      updatedAt: now,
    });

    batch.set(doc(db, 'settings', 'public'), {
      activeProgramId: INITIAL_SEED_PROGRAM.id,
      adminName: DEFAULT_PUBLIC_SETTINGS.adminName,
      bendaharaName: DEFAULT_PUBLIC_SETTINGS.bendaharaName,
      updatedBy: uid,
      updatedByName: actorName,
      updatedAt: now,
    });

    for (const sample of INITIAL_SEED_PAYMENTS) {
      batch.set(doc(db, 'programs', INITIAL_SEED_PROGRAM.id, 'payments', sample.id), {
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
        updatedBy: uid,
        updatedByName: actorName,
        createdAt: now,
        updatedAt: now,
      });
    }

    await batch.commit();
  }, [user, isAdmin, settings, currentOfficerName]);

  // --- Write Operations ---
  const createProgram = useCallback(
    async (
      input: ProgramInput,
      setAsActive: boolean,
      copyResidents: boolean,
      asDraft = true,
    ) => {
      if (!user || !isAdmin) return;
      const uid = user.uid;
      const actorName = currentOfficerName.slice(0, 80);
      const programId = slugifyProgramId(input.labelSingkat || input.nama);
      const cleanPeran = input.daftarPeran
        .map((p) => p.trim().slice(0, 60))
        .filter(Boolean)
        .slice(0, 10);

      const now = serverTimestamp();
      const targetCol = asDraft ? 'adminDraftPrograms' : 'programs';
      const shouldActivate = !asDraft && (setAsActive || !settings);

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, targetCol, programId), {
          nama: input.nama.trim().slice(0, 100),
          labelSingkat: input.labelSingkat.trim().slice(0, 40),
          periode: input.periode.trim().slice(0, 50),
          deskripsi: input.deskripsi.trim().slice(0, 400),
          targetPerRumah: Math.max(0, Math.min(100000000, Math.round(input.targetPerRumah))),
          daftarPeran: cleanPeran,
          createdBy: uid,
          updatedBy: uid,
          updatedByName: actorName,
          createdAt: now,
          updatedAt: now,
        });

        if (shouldActivate) {
          const settingsRef = doc(db, 'settings', 'public');
          if (settings) {
            batch.update(settingsRef, {
              activeProgramId: programId,
              updatedBy: uid,
              updatedByName: actorName,
              updatedAt: now,
            });
          } else {
            batch.set(settingsRef, {
              activeProgramId: programId,
              adminName: DEFAULT_PUBLIC_SETTINGS.adminName,
              bendaharaName: DEFAULT_PUBLIC_SETTINGS.bendaharaName,
              updatedBy: uid,
              updatedByName: actorName,
              updatedAt: now,
            });
          }
        }

        if (copyResidents && persistedPayments.length > 0) {
          const toCopy = persistedPayments.filter((r) => !isDeletedSlotPayment(r)).slice(0, 450);
          for (const resident of toCopy) {
            const newPayId = makePaymentDocId(resident.blokGroup, resident.nomorRumah);
            batch.set(doc(db, targetCol, programId, 'payments', newPayId), {
              blokGroup: resident.blokGroup.slice(0, 10),
              nomorRumah: resident.nomorRumah.slice(0, 10),
              blok: resident.blok.slice(0, 20),
              rt: resident.rt,
              nama: (resident.nama.trim() || PLACEHOLDER_NAMA_SENTINEL).slice(0, 80),
              statusBayar: 'belum',
              totalIuran: 0,
              sumbanganBarang: '',
              partisipasi: [],
              catatan: '',
              updatedBy: uid,
              updatedByName: actorName,
              createdAt: now,
              updatedAt: now,
            });
          }
        }

        await batch.commit();
        return programId;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `${targetCol}/${programId}`);
        return undefined;
      }
    },
    [user, isAdmin, currentOfficerName, settings, persistedPayments],
  );

  const updateProgram = useCallback(
    async (programId: string, input: ProgramInput) => {
      if (!user || !isAdmin) return;
      const colName = getProgramCollection(programId);
      const cleanPeran = input.daftarPeran
        .map((p) => p.trim().slice(0, 60))
        .filter(Boolean)
        .slice(0, 10);
      const path = `${colName}/${programId}`;
      try {
        if (colName === 'programs') await ensureDatabaseSeeded();
        await updateDoc(doc(db, colName, programId), {
          nama: input.nama.trim().slice(0, 100),
          labelSingkat: input.labelSingkat.trim().slice(0, 40),
          periode: input.periode.trim().slice(0, 50),
          deskripsi: input.deskripsi.trim().slice(0, 400),
          targetPerRumah: Math.max(0, Math.min(100000000, Math.round(input.targetPerRumah))),
          daftarPeran: cleanPeran,
          updatedBy: user.uid,
          updatedByName: currentOfficerName.slice(0, 80),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [user, isAdmin, currentOfficerName, ensureDatabaseSeeded, getProgramCollection],
  );

  const updateProgramTitle = useCallback(
    async (programId: string, nextNama: string) => {
      if (!user || !isAdmin) return;
      const cleanNama = nextNama.trim().slice(0, 100);
      if (cleanNama.length < 2) return;
      if (cleanNama === displayProgram.nama) return;

      const colName = getProgramCollection(programId);
      const path = `${colName}/${programId}`;
      try {
        if (colName === 'programs') await ensureDatabaseSeeded();
        await updateDoc(doc(db, colName, programId), {
          nama: cleanNama,
          updatedBy: user.uid,
          updatedByName: currentOfficerName.slice(0, 80),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [user, isAdmin, currentOfficerName, displayProgram.nama, ensureDatabaseSeeded, getProgramCollection],
  );

  const updateProgramPoster = useCallback(
    async (programId: string, input: ProgramPosterInput) => {
      if (!user || !isAdmin) return;
      const cleanNama = input.nama.trim().slice(0, 100);
      const cleanPeriode = input.periode.trim().slice(0, 50);
      const cleanLabel = input.posterLabel.trim().slice(0, 80);
      const cleanBgUrl = input.posterBgUrl.trim().slice(0, MAX_POSTER_BG_DATA_URL_LEN);
      if (cleanNama.length < 2 || cleanPeriode.length < 2) return;
      if (!isValidPosterBgUrl(cleanBgUrl)) {
        throw new Error('Gambar background tidak valid atau melebihi batas ukuran.');
      }

      const colName = getProgramCollection(programId);
      const path = `${colName}/${programId}`;
      try {
        if (colName === 'programs') await ensureDatabaseSeeded();
        await updateDoc(doc(db, colName, programId), {
          nama: cleanNama,
          periode: cleanPeriode,
          posterLabel: cleanLabel,
          posterTheme: input.posterTheme,
          posterBgUrl: cleanBgUrl,
          updatedBy: user.uid,
          updatedByName: currentOfficerName.slice(0, 80),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [user, isAdmin, currentOfficerName, ensureDatabaseSeeded, getProgramCollection],
  );

  const setActiveProgram = useCallback(
    async (programId: string) => {
      if (!user || !isAdmin) return;
      if (draftProgramsDoc.some((p) => p.id === programId)) {
        throw new Error('Program belum di-ACC Ketua RT. Gunakan tombol ACC & Terbitkan terlebih dahulu.');
      }
      try {
        await ensureDatabaseSeeded();
        await updateDoc(doc(db, 'settings', 'public'), {
          activeProgramId: programId,
          updatedBy: user.uid,
          updatedByName: currentOfficerName.slice(0, 80),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, 'settings/public');
      }
    },
    [user, isAdmin, currentOfficerName, ensureDatabaseSeeded, draftProgramsDoc],
  );

  const approveDraftProgram = useCallback(
    async (
      draftId: string,
      options: { setAsActive: boolean; keepTestPayments: boolean; keepTestExpenses: boolean },
    ) => {
      if (!user || !isAdmin) return;
      const draftRef = doc(db, 'adminDraftPrograms', draftId);
      const targetRef = doc(db, 'programs', draftId);
      try {
        const draftSnap = await getDoc(draftRef);
        if (!draftSnap.exists()) {
          throw new Error('Program uji coba tidak ditemukan.');
        }
        const draftData = draftSnap.data() as Omit<DuesProgram, 'id'>;
        const now = serverTimestamp();
        const uid = user.uid;
        const actorName = currentOfficerName.slice(0, 80);

        const programPayload: Record<string, unknown> = {
          nama: (draftData.nama || '').trim().slice(0, 100),
          labelSingkat: (draftData.labelSingkat || '').trim().slice(0, 40),
          periode: (draftData.periode || '').trim().slice(0, 50),
          deskripsi: (draftData.deskripsi || '').trim().slice(0, 400),
          targetPerRumah: Math.max(
            0,
            Math.min(100000000, Math.round(Number(draftData.targetPerRumah) || 0)),
          ),
          daftarPeran: Array.isArray(draftData.daftarPeran)
            ? draftData.daftarPeran.slice(0, 10)
            : [],
          createdBy: uid,
          updatedBy: uid,
          updatedByName: actorName,
          createdAt: now,
          updatedAt: now,
        };
        if (typeof draftData.posterLabel === 'string') {
          programPayload.posterLabel = draftData.posterLabel.slice(0, 80);
        }
        if (draftData.posterTheme) {
          programPayload.posterTheme = draftData.posterTheme;
        }
        if (typeof draftData.posterBgUrl === 'string' && isValidPosterBgUrl(draftData.posterBgUrl)) {
          programPayload.posterBgUrl = draftData.posterBgUrl.slice(0, MAX_POSTER_BG_DATA_URL_LEN);
        }

        const createBatch = writeBatch(db);
        createBatch.set(targetRef, programPayload);
        if (options.setAsActive) {
          const settingsRef = doc(db, 'settings', 'public');
          if (settings) {
            createBatch.update(settingsRef, {
              activeProgramId: draftId,
              updatedBy: uid,
              updatedByName: actorName,
              updatedAt: now,
            });
          } else {
            createBatch.set(settingsRef, {
              activeProgramId: draftId,
              adminName: DEFAULT_PUBLIC_SETTINGS.adminName,
              bendaharaName: DEFAULT_PUBLIC_SETTINGS.bendaharaName,
              updatedBy: uid,
              updatedByName: actorName,
              updatedAt: now,
            });
          }
        }
        await createBatch.commit();

        // Copy & clean up draft payments
        const draftPaySnap = await getDocs(
          query(collection(db, 'adminDraftPrograms', draftId, 'payments'), limit(480)),
        );
        if (!draftPaySnap.empty) {
          const payBatch = writeBatch(db);
          draftPaySnap.docs.forEach((d) => {
            if (options.keepTestPayments) {
              const raw = d.data();
              payBatch.set(doc(db, 'programs', draftId, 'payments', d.id), {
                ...raw,
                updatedBy: uid,
                updatedByName: actorName,
                createdAt: now,
                updatedAt: now,
              });
            }
            payBatch.delete(d.ref);
          });
          await payBatch.commit();
        }

        // Copy & clean up draft expenses
        const draftExpSnap = await getDocs(
          query(collection(db, 'adminDraftPrograms', draftId, 'expenses'), limit(200)),
        );
        if (!draftExpSnap.empty) {
          const expBatch = writeBatch(db);
          draftExpSnap.docs.forEach((d) => {
            if (options.keepTestExpenses) {
              const raw = d.data();
              expBatch.set(doc(db, 'programs', draftId, 'expenses', d.id), {
                ...raw,
                updatedBy: uid,
                updatedByName: actorName,
                createdAt: now,
                updatedAt: now,
              });
            }
            expBatch.delete(d.ref);
          });
          await expBatch.commit();
        }

        await deleteDoc(draftRef);

        if (options.setAsActive) {
          setSelectedProgramId(null);
          setSelectedProgramIsDraft(false);
        } else if (selectedProgramId === draftId && selectedProgramIsDraft) {
          setSelectedProgramIsDraft(false);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `programs/${draftId}`);
        throw error;
      }
    },
    [user, isAdmin, currentOfficerName, settings, selectedProgramId, selectedProgramIsDraft],
  );

  const moveProgramToDraft = useCallback(
    async (programId: string) => {
      if (!user || !isAdmin) return;
      if (displaySettings.activeProgramId === programId) {
        throw new Error(
          'Program yang sedang berjalan tidak dapat ditarik ke Uji Coba. Aktifkan program lain terlebih dahulu.',
        );
      }
      try {
        const progRef = doc(db, 'programs', programId);
        const progSnap = await getDoc(progRef);
        if (!progSnap.exists()) return;
        const progData = progSnap.data() as Omit<DuesProgram, 'id'>;
        const now = serverTimestamp();
        const uid = user.uid;
        const actorName = currentOfficerName.slice(0, 80);

        const draftPayload: Record<string, unknown> = {
          nama: (progData.nama || '').trim().slice(0, 100),
          labelSingkat: (progData.labelSingkat || '').trim().slice(0, 40),
          periode: (progData.periode || '').trim().slice(0, 50),
          deskripsi: (progData.deskripsi || '').trim().slice(0, 400),
          targetPerRumah: Math.max(
            0,
            Math.min(100000000, Math.round(Number(progData.targetPerRumah) || 0)),
          ),
          daftarPeran: Array.isArray(progData.daftarPeran)
            ? progData.daftarPeran.slice(0, 10)
            : [],
          createdBy: uid,
          updatedBy: uid,
          updatedByName: actorName,
          createdAt: now,
          updatedAt: now,
        };
        if (typeof progData.posterLabel === 'string') {
          draftPayload.posterLabel = progData.posterLabel.slice(0, 80);
        }
        if (progData.posterTheme) {
          draftPayload.posterTheme = progData.posterTheme;
        }
        if (typeof progData.posterBgUrl === 'string' && isValidPosterBgUrl(progData.posterBgUrl)) {
          draftPayload.posterBgUrl = progData.posterBgUrl.slice(0, MAX_POSTER_BG_DATA_URL_LEN);
        }

        await setDoc(doc(db, 'adminDraftPrograms', programId), draftPayload);

        const paySnap = await getDocs(
          query(collection(db, 'programs', programId, 'payments'), limit(480)),
        );
        if (!paySnap.empty) {
          const payBatch = writeBatch(db);
          paySnap.docs.forEach((d) => {
            payBatch.set(doc(db, 'adminDraftPrograms', programId, 'payments', d.id), {
              ...d.data(),
              updatedBy: uid,
              updatedByName: actorName,
              createdAt: now,
              updatedAt: now,
            });
            payBatch.delete(d.ref);
          });
          await payBatch.commit();
        }

        const expSnap = await getDocs(
          query(collection(db, 'programs', programId, 'expenses'), limit(200)),
        );
        if (!expSnap.empty) {
          const expBatch = writeBatch(db);
          expSnap.docs.forEach((d) => {
            expBatch.set(doc(db, 'adminDraftPrograms', programId, 'expenses', d.id), {
              ...d.data(),
              updatedBy: uid,
              updatedByName: actorName,
              createdAt: now,
              updatedAt: now,
            });
            expBatch.delete(d.ref);
          });
          await expBatch.commit();
        }

        await deleteDoc(progRef);
        if (selectedProgramId === programId) {
          setSelectedProgramIsDraft(true);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `programs/${programId}`);
        throw error;
      }
    },
    [user, isAdmin, currentOfficerName, displaySettings.activeProgramId, selectedProgramId],
  );

  const deleteProgram = useCallback(
    async (programId: string) => {
      if (!user || !isAdmin) return;
      const colName = getProgramCollection(programId);
      if (colName === 'programs' && displaySettings.activeProgramId === programId) {
        throw new Error('Aktifkan program lain terlebih dahulu sebelum menghapus program ini.');
      }
      const path = `${colName}/${programId}`;
      try {
        const paySnap = await getDocs(
          query(collection(db, colName, programId, 'payments'), limit(480)),
        );
        if (!paySnap.empty) {
          const batch = writeBatch(db);
          paySnap.docs.forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }
        const expSnap = await getDocs(
          query(collection(db, colName, programId, 'expenses'), limit(200)),
        );
        if (!expSnap.empty) {
          const batch = writeBatch(db);
          expSnap.docs.forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }
        await deleteDoc(doc(db, colName, programId));
        if (selectedProgramId === programId) {
          setSelectedProgramId(null);
          setSelectedProgramIsDraft(false);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [user, isAdmin, displaySettings.activeProgramId, getProgramCollection, selectedProgramId],
  );

  const savePayment = useCallback(
    async (
      programId: string,
      existingId: string | null,
      input: PaymentInput,
      previousPayment?: ResidentPayment | null,
    ) => {
      if (!user || !isOfficer) return;
      const cleanGroup = input.blokGroup.replace('-S', '').trim().toUpperCase().slice(0, 10);
      const cleanNum = normalizeHouseNumber(input.nomorRumah).slice(0, 10);
      const cleanBlok = formatBlokCode(cleanGroup, cleanNum).slice(0, 20);
      const cleanPeran = input.partisipasi
        .map((p) => p.trim().slice(0, 60))
        .filter(Boolean)
        .slice(0, 10);

      const now = serverTimestamp();
      const actorName = currentOfficerName.slice(0, 80);

      const cleanNama = (input.nama.trim() || PLACEHOLDER_NAMA_SENTINEL).slice(0, 80);
      const cleanIuran = Math.max(0, Math.min(100000000, Math.round(input.totalIuran)));
      const shouldClearKeterangan = cleanIuran <= 0 && isPlaceholderNama(cleanNama);

      const baseFields = {
        blokGroup: cleanGroup,
        nomorRumah: cleanNum,
        blok: cleanBlok,
        rt: input.rt,
        nama: cleanNama,
        statusBayar: input.statusBayar,
        totalIuran: cleanIuran,
        sumbanganBarang: input.sumbanganBarang.trim().slice(0, 160),
        partisipasi: shouldClearKeterangan ? [] : cleanPeran,
        catatan: shouldClearKeterangan ? '' : input.catatan.trim().slice(0, 200),
        updatedBy: user.uid,
        updatedByName: actorName,
        updatedAt: now,
      };

      const isRealExisting =
        Boolean(existingId) && !existingId?.startsWith(VIRTUAL_PAYMENT_PREFIX);
      const colName = getProgramCollection(programId);
      if (colName === 'adminDraftPrograms' && !isAdmin) return;

      try {
        if (colName === 'programs') await ensureDatabaseSeeded();
        const batch = writeBatch(db);

        if (isRealExisting && existingId) {
          batch.update(doc(db, colName, programId, 'payments', existingId), baseFields);
        } else {
          const newId = makePaymentDocId(cleanGroup, cleanNum);
          batch.set(doc(db, colName, programId, 'payments', newId), {
            ...baseFields,
            createdAt: now,
          });
        }

        // If target slot was previously tombstoned as deleted, remove its tombstone
        const targetDefaultSlot = findDefaultBlockSlot(input.rt, cleanGroup, cleanNum);
        if (targetDefaultSlot) {
          const targetDelId = makeDeletedSlotDocId(
            targetDefaultSlot.rt,
            targetDefaultSlot.blokGroup,
            targetDefaultSlot.nomorRumah,
          );
          if (paymentsDoc.some((p) => p.id === targetDelId)) {
            batch.delete(doc(db, colName, programId, 'payments', targetDelId));
          }
        }

        // If editing moved a row away from its previous default block slot, tombstone the old slot
        if (previousPayment) {
          const prevCleanGroup = previousPayment.blokGroup.replace('-S', '').trim().toUpperCase();
          const prevCleanNum = previousPayment.nomorRumah.trim().toUpperCase();
          const movedSlot =
            prevCleanGroup !== cleanGroup ||
            prevCleanNum !== cleanNum.toUpperCase() ||
            previousPayment.rt !== input.rt;
          if (movedSlot) {
            const oldDefaultSlot = findDefaultBlockSlot(
              previousPayment.rt,
              previousPayment.blokGroup,
              previousPayment.nomorRumah,
            );
            if (oldDefaultSlot) {
              const oldDelId = makeDeletedSlotDocId(
                oldDefaultSlot.rt,
                oldDefaultSlot.blokGroup,
                oldDefaultSlot.nomorRumah,
              );
              const alreadyTombstoned = paymentsDoc.some((p) => p.id === oldDelId);
              const hasOtherActiveOnOldSlot = paymentsDoc.some(
                (p) =>
                  !isDeletedSlotPayment(p) &&
                  p.id !== existingId &&
                  p.rt === oldDefaultSlot.rt &&
                  p.blokGroup.replace('-S', '').trim().toUpperCase() === oldDefaultSlot.blokGroup &&
                  p.nomorRumah.trim().toUpperCase() === oldDefaultSlot.nomorRumah.toUpperCase(),
              );
              if (!alreadyTombstoned && !hasOtherActiveOnOldSlot) {
                batch.set(doc(db, colName, programId, 'payments', oldDelId), {
                  blokGroup: oldDefaultSlot.blokGroup.slice(0, 10),
                  nomorRumah: oldDefaultSlot.nomorRumah.slice(0, 10),
                  blok: formatBlokCode(oldDefaultSlot.blokGroup, oldDefaultSlot.nomorRumah).slice(0, 20),
                  rt: oldDefaultSlot.rt,
                  nama: DELETED_SLOT_SENTINEL,
                  statusBayar: 'belum',
                  totalIuran: 0,
                  sumbanganBarang: '',
                  partisipasi: [],
                  catatan: '',
                  updatedBy: user.uid,
                  updatedByName: actorName,
                  createdAt: now,
                  updatedAt: now,
                });
              }
            }
          }
        }

        await batch.commit();
      } catch (error) {
        handleFirestoreError(
          error,
          isRealExisting ? OperationType.UPDATE : OperationType.CREATE,
          `${colName}/${programId}/payments/${existingId ?? 'new'}`,
        );
      }
    },
    [user, isOfficer, isAdmin, currentOfficerName, ensureDatabaseSeeded, paymentsDoc, getProgramCollection],
  );

  const quickUpdatePaymentStatus = useCallback(
    async (programId: string, payment: ResidentPayment, nextStatus: StatusBayar, target: number) => {
      if (!user || !isOfficer) return;
      const colName = getProgramCollection(programId);
      if (colName === 'adminDraftPrograms' && !isAdmin) return;
      let nextAmount = payment.totalIuran;
      if (nextStatus === 'lunas') {
        nextAmount = target;
      } else if (nextStatus === 'belum') {
        nextAmount = 0;
      } else if (nextAmount <= 0 || nextAmount >= target) {
        nextAmount = Math.round(target / 2);
      }

      const shouldClearKeterangan = nextAmount <= 0 && isPlaceholderNama(payment.nama);
      const path = `${colName}/${programId}/payments/${payment.id}`;
      try {
        if (colName === 'programs') await ensureDatabaseSeeded();
        await updateDoc(doc(db, colName, programId, 'payments', payment.id), {
          statusBayar: nextStatus,
          totalIuran: nextAmount,
          ...(shouldClearKeterangan ? { catatan: '', partisipasi: [] } : {}),
          updatedBy: user.uid,
          updatedByName: currentOfficerName.slice(0, 80),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [user, isOfficer, isAdmin, currentOfficerName, ensureDatabaseSeeded, getProgramCollection],
  );

  const inlineUpdatePayment = useCallback(
    async (
      programId: string,
      payment: ResidentPayment,
      patch: InlinePaymentPatch,
      targetPerRumah: number,
    ) => {
      if (!user || !isOfficer) return;

      const isPlaceholder =
        Boolean(payment.isPlaceholder) || payment.id.startsWith(VIRTUAL_PAYMENT_PREFIX);

      const nextBlokGroup =
        patch.blokGroup !== undefined
          ? patch.blokGroup.replace('-S', '').trim().toUpperCase().slice(0, 10)
          : payment.blokGroup;
      const nextNomorRumah =
        patch.nomorRumah !== undefined
          ? normalizeHouseNumber(patch.nomorRumah).slice(0, 10)
          : payment.nomorRumah;
      const nextBlok = formatBlokCode(nextBlokGroup, nextNomorRumah).slice(0, 20);
      const nextRt = patch.rt !== undefined ? patch.rt : payment.rt;
      const rawNextNama =
        patch.nama !== undefined
          ? patch.nama.trim().slice(0, 80)
          : payment.nama.trim().slice(0, 80);
      const nextNama = rawNextNama || PLACEHOLDER_NAMA_SENTINEL;

      const nextIuran =
        patch.totalIuran !== undefined
          ? Math.max(
              0,
              Math.min(100000000, Math.round(Number.isFinite(patch.totalIuran) ? patch.totalIuran : 0)),
            )
          : payment.totalIuran;
      const nextBarang =
        patch.sumbanganBarang !== undefined
          ? patch.sumbanganBarang.trim().slice(0, 160)
          : (payment.sumbanganBarang || '');
      const shouldClearKeterangan = nextIuran <= 0 && isPlaceholderNama(nextNama);
      const nextCatatan = shouldClearKeterangan
        ? ''
        : patch.catatan !== undefined
          ? patch.catatan.trim().slice(0, 200)
          : payment.catatan;
      const shouldClearPartisipasi = Boolean(patch.clearPartisipasi) || shouldClearKeterangan;
      const nextPartisipasi = shouldClearPartisipasi ? [] : payment.partisipasi;
      const nextStatus = deriveStatusBayar(nextIuran, nextBarang, targetPerRumah);

      const currentNamaNormalized = payment.nama.trim() || PLACEHOLDER_NAMA_SENTINEL;
      const hasChanged =
        nextBlokGroup !== payment.blokGroup ||
        nextNomorRumah !== payment.nomorRumah ||
        nextBlok !== payment.blok ||
        nextRt !== payment.rt ||
        nextNama !== currentNamaNormalized ||
        nextIuran !== payment.totalIuran ||
        nextBarang !== (payment.sumbanganBarang || '') ||
        nextCatatan !== payment.catatan ||
        nextStatus !== payment.statusBayar ||
        (shouldClearPartisipasi && payment.partisipasi.length > 0);

      if (!hasChanged) return;

      const now = serverTimestamp();
      const actorName = currentOfficerName.slice(0, 80);

      const updateFields: Record<string, unknown> = {
        blokGroup: nextBlokGroup,
        nomorRumah: nextNomorRumah,
        blok: nextBlok,
        rt: nextRt,
        nama: nextNama,
        totalIuran: nextIuran,
        sumbanganBarang: nextBarang,
        statusBayar: nextStatus,
        catatan: nextCatatan,
        updatedBy: user.uid,
        updatedByName: actorName,
        updatedAt: now,
      };
      if (shouldClearPartisipasi || isPlaceholder) {
        updateFields.partisipasi = nextPartisipasi;
      }

      const colName = getProgramCollection(programId);
      if (colName === 'adminDraftPrograms' && !isAdmin) return;

      try {
        if (colName === 'programs') await ensureDatabaseSeeded();
        const batch = writeBatch(db);
        if (isPlaceholder) {
          const newId = makePaymentDocId(nextBlokGroup, nextNomorRumah);
          batch.set(doc(db, colName, programId, 'payments', newId), {
            ...updateFields,
            partisipasi: nextPartisipasi,
            createdAt: now,
          });
        } else {
          batch.update(doc(db, colName, programId, 'payments', payment.id), updateFields);
        }

        // Remove tombstone if moving onto a previously deleted default slot
        const targetDefaultSlot = findDefaultBlockSlot(nextRt, nextBlokGroup, nextNomorRumah);
        if (targetDefaultSlot) {
          const targetDelId = makeDeletedSlotDocId(
            targetDefaultSlot.rt,
            targetDefaultSlot.blokGroup,
            targetDefaultSlot.nomorRumah,
          );
          if (paymentsDoc.some((p) => p.id === targetDelId)) {
            batch.delete(doc(db, colName, programId, 'payments', targetDelId));
          }
        }

        // If block identity changed away from a default slot, tombstone the old slot
        const movedSlot =
          nextBlokGroup !== payment.blokGroup.replace('-S', '').trim().toUpperCase() ||
          nextNomorRumah !== payment.nomorRumah.trim().toUpperCase() ||
          nextRt !== payment.rt;
        if (movedSlot) {
          const oldDefaultSlot = findDefaultBlockSlot(
            payment.rt,
            payment.blokGroup,
            payment.nomorRumah,
          );
          if (oldDefaultSlot) {
            const oldDelId = makeDeletedSlotDocId(
              oldDefaultSlot.rt,
              oldDefaultSlot.blokGroup,
              oldDefaultSlot.nomorRumah,
            );
            const alreadyTombstoned = paymentsDoc.some((p) => p.id === oldDelId);
            const hasOtherActiveOnOldSlot = paymentsDoc.some(
              (p) =>
                !isDeletedSlotPayment(p) &&
                p.id !== payment.id &&
                p.rt === oldDefaultSlot.rt &&
                p.blokGroup.replace('-S', '').trim().toUpperCase() === oldDefaultSlot.blokGroup &&
                p.nomorRumah.trim().toUpperCase() === oldDefaultSlot.nomorRumah.toUpperCase(),
            );
            if (!alreadyTombstoned && !hasOtherActiveOnOldSlot) {
              batch.set(doc(db, colName, programId, 'payments', oldDelId), {
                blokGroup: oldDefaultSlot.blokGroup.slice(0, 10),
                nomorRumah: oldDefaultSlot.nomorRumah.slice(0, 10),
                blok: formatBlokCode(oldDefaultSlot.blokGroup, oldDefaultSlot.nomorRumah).slice(0, 20),
                rt: oldDefaultSlot.rt,
                nama: DELETED_SLOT_SENTINEL,
                statusBayar: 'belum',
                totalIuran: 0,
                sumbanganBarang: '',
                partisipasi: [],
                catatan: '',
                updatedBy: user.uid,
                updatedByName: actorName,
                createdAt: now,
                updatedAt: now,
              });
            }
          }
        }

        await batch.commit();
      } catch (error) {
        handleFirestoreError(
          error,
          isPlaceholder ? OperationType.CREATE : OperationType.UPDATE,
          `${colName}/${programId}/payments/${payment.id}`,
        );
      }
    },
    [user, isOfficer, isAdmin, currentOfficerName, ensureDatabaseSeeded, paymentsDoc, getProgramCollection],
  );

  const deletePayment = useCallback(
    async (programId: string, payment: ResidentPayment) => {
      if (!user || !isAdmin) return;
      const isPlaceholder =
        Boolean(payment.isPlaceholder) || payment.id.startsWith(VIRTUAL_PAYMENT_PREFIX);
      const colName = getProgramCollection(programId);
      const path = `${colName}/${programId}/payments/${payment.id}`;
      try {
        if (colName === 'programs') await ensureDatabaseSeeded();
        const batch = writeBatch(db);
        let hasWrite = false;

        if (!isPlaceholder) {
          batch.delete(doc(db, colName, programId, 'payments', payment.id));
          hasWrite = true;
        }

        // If this block belongs to the default site-plan catalog, write a tombstone so it stays deleted
        const defaultSlot = findDefaultBlockSlot(
          payment.rt,
          payment.blokGroup,
          payment.nomorRumah,
        );
        if (defaultSlot) {
          const delId = makeDeletedSlotDocId(
            defaultSlot.rt,
            defaultSlot.blokGroup,
            defaultSlot.nomorRumah,
          );
          const alreadyTombstoned = paymentsDoc.some((p) => p.id === delId);
          const hasOtherActiveOnSlot = paymentsDoc.some((p) => {
            if (isDeletedSlotPayment(p) || p.id === payment.id) return false;
            const otherGroup = p.blokGroup.replace('-S', '').trim().toUpperCase();
            const otherNum = normalizeHouseNumber(p.nomorRumah).toUpperCase();
            return otherGroup === defaultSlot.blokGroup && otherNum === defaultSlot.nomorRumah.toUpperCase();
          });
          if (!alreadyTombstoned && !hasOtherActiveOnSlot) {
            const now = serverTimestamp();
            batch.set(doc(db, colName, programId, 'payments', delId), {
              blokGroup: defaultSlot.blokGroup.slice(0, 10),
              nomorRumah: defaultSlot.nomorRumah.slice(0, 10),
              blok: formatBlokCode(defaultSlot.blokGroup, defaultSlot.nomorRumah).slice(0, 20),
              rt: defaultSlot.rt,
              nama: DELETED_SLOT_SENTINEL,
              statusBayar: 'belum',
              totalIuran: 0,
              sumbanganBarang: '',
              partisipasi: [],
              catatan: '',
              updatedBy: user.uid,
              updatedByName: currentOfficerName.slice(0, 80),
              createdAt: now,
              updatedAt: now,
            });
            hasWrite = true;
          }
        }

        if (hasWrite) {
          await batch.commit();
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [user, isAdmin, currentOfficerName, ensureDatabaseSeeded, paymentsDoc, getProgramCollection],
  );

  const restoreDeletedBlock = useCallback(
    async (programId: string, slot: BlockUnitSlot) => {
      if (!user || !isAdmin) return;
      const colName = getProgramCollection(programId);
      const delId = makeDeletedSlotDocId(slot.rt, slot.blokGroup, slot.nomorRumah);
      const path = `${colName}/${programId}/payments/${delId}`;
      try {
        if (colName === 'programs') await ensureDatabaseSeeded();
        await deleteDoc(doc(db, colName, programId, 'payments', delId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [user, isAdmin, ensureDatabaseSeeded, getProgramCollection],
  );

  const restoreAllDeletedBlocks = useCallback(
    async (programId: string, slots: BlockUnitSlot[]) => {
      if (!user || !isAdmin || slots.length === 0) return;
      const colName = getProgramCollection(programId);
      try {
        if (colName === 'programs') await ensureDatabaseSeeded();
        const batch = writeBatch(db);
        for (const slot of slots.slice(0, 450)) {
          const delId = makeDeletedSlotDocId(slot.rt, slot.blokGroup, slot.nomorRumah);
          batch.delete(doc(db, colName, programId, 'payments', delId));
        }
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${colName}/${programId}/payments`);
      }
    },
    [user, isAdmin, ensureDatabaseSeeded, getProgramCollection],
  );

  const saveExpense = useCallback(
    async (programId: string, existingId: string | null, input: ExpenseInput) => {
      if (!user || !isAdmin) return;
      const cleanNama = input.namaItem.trim().slice(0, 120);
      if (!cleanNama) return;
      const colName = getProgramCollection(programId);

      const baseFields = {
        namaItem: cleanNama,
        nominal: Math.max(
          0,
          Math.min(100000000, Math.round(Number.isFinite(input.nominal) ? input.nominal : 0)),
        ),
        keterangan: input.keterangan.trim().slice(0, 200),
        tanggal: input.tanggal.trim().slice(0, 40),
        updatedBy: user.uid,
        updatedByName: currentOfficerName.slice(0, 80),
        updatedAt: serverTimestamp(),
      };

      try {
        if (colName === 'programs') await ensureDatabaseSeeded();
        if (existingId) {
          await updateDoc(doc(db, colName, programId, 'expenses', existingId), baseFields);
        } else {
          const newId = makeExpenseDocId(cleanNama);
          await setDoc(doc(db, colName, programId, 'expenses', newId), {
            ...baseFields,
            createdAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(
          error,
          existingId ? OperationType.UPDATE : OperationType.CREATE,
          `${colName}/${programId}/expenses/${existingId ?? 'new'}`,
        );
      }
    },
    [user, isAdmin, currentOfficerName, ensureDatabaseSeeded, getProgramCollection],
  );

  const deleteExpense = useCallback(
    async (programId: string, expenseId: string) => {
      if (!user || !isAdmin) return;
      const colName = getProgramCollection(programId);
      const path = `${colName}/${programId}/expenses/${expenseId}`;
      try {
        if (colName === 'programs') await ensureDatabaseSeeded();
        await deleteDoc(doc(db, colName, programId, 'expenses', expenseId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [user, isAdmin, ensureDatabaseSeeded, getProgramCollection],
  );

  const updatePublicOfficerNames = useCallback(
    async (adminName: string, bendaharaName: string) => {
      if (!user || !isAdmin) return;
      try {
        await ensureDatabaseSeeded();
        await updateDoc(doc(db, 'settings', 'public'), {
          adminName: adminName.trim().slice(0, 80) || displaySettings.adminName,
          bendaharaName: bendaharaName.trim().slice(0, 80) || displaySettings.bendaharaName,
          updatedBy: user.uid,
          updatedByName: currentOfficerName.slice(0, 80),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, 'settings/public');
      }
    },
    [user, isAdmin, currentOfficerName, displaySettings, ensureDatabaseSeeded],
  );

  const addOfficer = useCallback(
    async (email: string, nama: string, officerRole: OfficerRole, jabatan: string) => {
      if (!user || !isAdmin1) return;
      const cleanEmail = email.trim().toLowerCase().slice(0, 120);
      const docId = emailToOfficerId(cleanEmail);
      const path = `officers/${docId}`;
      try {
        await setDoc(doc(db, 'officers', docId), {
          email: cleanEmail,
          nama: nama.trim().slice(0, 80),
          role: officerRole,
          jabatan: jabatan.trim().slice(0, 60),
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [user, isAdmin1],
  );

  const updateOfficer = useCallback(
    async (officerId: string, nama: string, officerRole: OfficerRole, jabatan: string) => {
      if (!user || !isAdmin1) return;
      const path = `officers/${officerId}`;
      try {
        await updateDoc(doc(db, 'officers', officerId), {
          nama: nama.trim().slice(0, 80),
          role: officerRole,
          jabatan: jabatan.trim().slice(0, 60),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [user, isAdmin1],
  );

  const deleteOfficer = useCallback(
    async (officerId: string) => {
      if (!user || !isAdmin1) return;
      const path = `officers/${officerId}`;
      try {
        await deleteDoc(doc(db, 'officers', officerId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [user, isAdmin1],
  );

  // --- Payment Methods Actions (Ketua RT / Admin Only) ---
  const savePaymentMethod = useCallback(
    async (existingId: string | null, input: PaymentMethodInput) => {
      if (!user || !isAdmin) return;
      const cleanProvider = input.provider.trim().slice(0, 60);
      const cleanNomor = input.nomorAkun.trim().slice(0, 60);
      const cleanAtasNama = input.atasNama.trim().slice(0, 80);
      if (!cleanProvider || !cleanNomor || !cleanAtasNama) return;

      const actorName = currentOfficerName.slice(0, 80);
      const now = serverTimestamp();

      const baseFields = {
        jenis: input.jenis,
        provider: cleanProvider,
        nomorAkun: cleanNomor,
        atasNama: cleanAtasNama,
        catatan: input.catatan.trim().slice(0, 160),
        updatedBy: user.uid,
        updatedByName: actorName,
        updatedAt: now,
      };

      if (existingId) {
        const path = `paymentMethods/${existingId}`;
        try {
          await updateDoc(doc(db, 'paymentMethods', existingId), baseFields);
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      } else {
        const docId = makePaymentMethodDocId(cleanProvider);
        const path = `paymentMethods/${docId}`;
        try {
          await setDoc(doc(db, 'paymentMethods', docId), {
            ...baseFields,
            createdAt: now,
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, path);
        }
      }
    },
    [user, isAdmin, currentOfficerName],
  );

  const deletePaymentMethod = useCallback(
    async (methodId: string) => {
      if (!user || !isAdmin) return;
      const path = `paymentMethods/${methodId}`;
      try {
        await deleteDoc(doc(db, 'paymentMethods', methodId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [user, isAdmin],
  );

  const isLoadingPublic =
    !settingsLoaded || (Boolean(activeProgramId) && (!programLoaded || !paymentsLoaded));

  return {
    user,
    authReady,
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

    settings: displaySettings,
    activeProgram: displayProgram,
    officialActiveProgramId: displaySettings.activeProgramId,
    isViewingOfficialActive:
      !selectedProgramId ||
      (!isViewingDraft && selectedProgramId === displaySettings.activeProgramId),
    isViewingDraft,
    selectViewedProgram,
    payments: displayPayments,
    deletedDefaultSlots,
    expenses: displayExpenses,
    allPrograms: displayAllPrograms,
    draftPrograms: displayDraftPrograms,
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
    quickUpdatePaymentStatus,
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
  };
}
