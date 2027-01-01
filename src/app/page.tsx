"use client";

import React, {
  useEffect,
  useState,
  useCallback,
  useMemo,
  useRef,
} from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Eye,
  EyeOff,
  ChevronRight,
  Wallet,
  BarChart3,
  ArrowRight,
  Utensils,
  Coffee,
  ShoppingBag,
  Car,
  Tag,
  Check,
  Sparkles,
  X,
  Trash2,
  Loader2,
  Search,
  Pencil,
  Copy,
  Calendar,
  RotateCcw,
  Sunrise,
  Sun,
  Sunset,
  Moon,
} from "lucide-react";
import NotificationBellDrawer from "@/components/NotificationBellDrawer";
import QuickActionsBar from "@/components/QuickActionsBar";
import BottomNav from "@/components/BottomNav";
import { usePersona } from "@/components/PersonaProvider";
import { DEFAULT_PERSONA, PERSONAS, type PersonaId } from "@/lib/personas";
import { createClient } from "@/lib/supabase";
import {
  getWallets,
  getRecentTransactions,
  getStreak,
  adjustWalletBalance,
} from "@/lib/transactions";

const BUDGET_LS_KEY = "rupitrack_monthly_budget";
const DEFAULT_BUDGET_LIMIT = 1_000_000;

const DONUT_PALETTE = [
  "#F97316",
  "#10B981",
  "#3B82F6",
  "#8B5CF6",
  "#E11D48",
  "#F59E0B",
];

type TimeSlot = "pagi" | "siang" | "sore" | "malam";

interface TimeSlotMeta {
  slot: TimeSlot;
  greeting: string;
  badge: string;
  tint: string;
  iconColor: string;
}

const TIME_SLOT_META: Record<TimeSlot, TimeSlotMeta> = {
  pagi: {
    slot: "pagi",
    greeting: "Selamat pagi",
    badge: "Pagi",
    tint: "#F59E0B",
    iconColor: "#FBBF24",
  },
  siang: {
    slot: "siang",
    greeting: "Selamat siang",
    badge: "Siang",
    tint: "#0EA5E9",
    iconColor: "#38BDF8",
  },
  sore: {
    slot: "sore",
    greeting: "Selamat sore",
    badge: "Sore",
    tint: "#F97316",
    iconColor: "#FB923C",
  },
  malam: {
    slot: "malam",
    greeting: "Selamat malam",
    badge: "Malam",
    tint: "#818CF8",
    iconColor: "#A5B4FC",
  },
};

const PERSONA_SLOT_SUBTITLE: Record<PersonaId, Record<TimeSlot, string>> = {
  "rupi-warm": {
    pagi: "Awali ritme kas · Waktunya catat sarapan & kopi",
    siang: "Jaga pacing · Tetap hangat & terukur",
    sore: "Cek bocor halus · Siap tutup hari",
    malam: "Rekap harian · Pertahankan streak kamu",
  },
  "slate-pro": {
    pagi: "Baseline pagi · Verifikasi saldo & pos aktif",
    siang: "Kontrol tengah hari · Pantau run-rate pengeluaran",
    sore: "Audit sore · Cek deviasi sebelum pulang kerja",
    malam: "Rekap harian · Waktunya audit saldo & tutup kas",
  },
  "gold-rich": {
    pagi: "Set target pagi · Amankan alokasi utama",
    siang: "Pacing surplus · Hindari leak non-prioritas",
    sore: "Cek efisiensi sore · Optimalkan sisa margin",
    malam: "Close-out malam · Evaluasi pertumbuhan aset",
  },
  "eco-saver": {
    pagi: "Mode sadar diri · Catat kebutuhan pokok dulu",
    siang: "Rem impulsif · Cek sisa kuota harian",
    sore: "Filter checkout · Tunda belanja nggak mendesak",
    malam: "Evaluasi no-spend · Sisa budget aman terkendali",
  },
};

const isPersonaId = (id: string | undefined): id is PersonaId =>
  Boolean(id && Object.prototype.hasOwnProperty.call(PERSONAS, id));

function getTimeSlot(hour: number): TimeSlot {
  if (hour >= 4 && hour < 11) return "pagi";
  if (hour >= 11 && hour < 15) return "siang";
  if (hour >= 15 && hour < 18) return "sore";
  return "malam";
}

function TimeSlotIcon({ slot }: { slot: TimeSlot }) {
  const color = TIME_SLOT_META[slot].iconColor;
  switch (slot) {
    case "pagi":
      return (
        <motion.span
          animate={{ y: [1.5, -1.5, 1.5], scale: [0.95, 1.08, 0.95] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
          style={{ color }}
          className="inline-flex"
        >
          <Sunrise className="w-3.5 h-3.5" />
        </motion.span>
      );
    case "siang":
      return (
        <motion.span
          animate={{ rotate: 360 }}
          transition={{ duration: 14, repeat: Infinity, ease: "linear" }}
          style={{ color }}
          className="inline-flex"
        >
          <Sun className="w-3.5 h-3.5" />
        </motion.span>
      );
    case "sore":
      return (
        <motion.span
          animate={{ y: [-1.5, 1.5, -1.5], rotate: [-5, 5, -5] }}
          transition={{ duration: 3.6, repeat: Infinity, ease: "easeInOut" }}
          style={{ color }}
          className="inline-flex"
        >
          <Sunset className="w-3.5 h-3.5" />
        </motion.span>
      );
    case "malam":
      return (
        <motion.span
          animate={{
            opacity: [0.65, 1, 0.65],
            rotate: [-8, 6, -8],
            scale: [0.95, 1.06, 0.95],
          }}
          transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
          style={{ color }}
          className="inline-flex"
        >
          <Moon className="w-3.5 h-3.5" />
        </motion.span>
      );
  }
}

const formatRupiah = (amount: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  })
    .format(Number.isFinite(amount) ? amount : 0)
    .replace("Rp", "Rp ");

const formatThousandsId = (raw: string) => {
  const digits = raw.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (!digits) return "";
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(
    Number(digits)
  );
};

const parseThousandsId = (formatted: string) => {
  const digits = formatted.replace(/\D/g, "");
  if (!digits) return 0;
  const parsed = Number(digits);
  return Number.isSafeInteger(parsed) ? parsed : 0;
};

const formatUnknownError = (err: unknown): string => {
  if (err instanceof Error) return `${err.name}: ${err.message}`;
  if (err && typeof err === "object") {
    const e = err as {
      message?: string;
      code?: string;
      details?: string;
      hint?: string;
    };
    const parts = [e.code, e.message, e.details, e.hint].filter(Boolean);
    if (parts.length > 0) return parts.join(" | ");
    try {
      const json = JSON.stringify(err);
      if (json && json !== "{}") return json;
    } catch {
      // ignore
    }
  }
  return String(err ?? "Unknown error");
};

const toLocalYearMonth = (date: Date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
};

const toTxDateKey = (rawDate?: string | null, fallback?: string | null) => {
  const source = rawDate || fallback || "";
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(source.trim());
  if (match) return match[1];
  const parsed = new Date(source);
  if (Number.isNaN(parsed.getTime())) return "";
  return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(parsed.getDate()).padStart(2, "0")}`;
};

const toTxYearMonth = (rawDate?: string | null, fallback?: string | null) => {
  const key = toTxDateKey(rawDate, fallback);
  return key ? key.slice(0, 7) : "";
};

const formatMonthLabel = (ym: string, style: "short" | "long" = "short") => {
  if (!ym) return "Bulan Ini";
  const [y, m] = ym.split("-");
  const date = new Date(Number(y), Number(m) - 1, 1);
  if (Number.isNaN(date.getTime())) return ym;
  return new Intl.DateTimeFormat("id-ID", {
    month: style,
    year: "numeric",
  }).format(date);
};

function AnimatedRupiah({ value }: { value: number }) {
  const safeValue = Number.isFinite(value) ? Math.round(value) : 0;
  const [display, setDisplay] = useState(safeValue);
  const prevRef = useRef(safeValue);
  const mountedRef = useRef(false);

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      prevRef.current = safeValue;
      setDisplay(safeValue);
      return;
    }

    const start = prevRef.current;
    const end = safeValue;
    if (start === end) return;

    const duration = 450;
    const startTime = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(start + (end - start) * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        prevRef.current = end;
      }
    };

    rafId = requestAnimationFrame(step);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [safeValue]);

  return <>{formatRupiah(display)}</>;
}

interface WalletItem {
  id: string;
  name: string;
  type: string;
  balance: number;
}

interface TransactionItem {
  id: string;
  type: "income" | "expense" | "transfer";
  amount: number;
  voucher_saved: number | null;
  note: string | null;
  merchant: string | null;
  transaction_date: string;
  created_at?: string | null;
  source?: string | null;
  wallet_id?: string | null;
  categories: { name: string } | null;
}

const getCategoryVisual = (categoryName?: string, isDark = false) => {
  const name = (categoryName || "").toLowerCase();
  if (name.includes("makan"))
    return {
      icon: Utensils,
      bg: isDark
        ? "bg-orange-500/20 text-orange-300"
        : "bg-orange-50 text-orange-500",
    };
  if (name.includes("kopi") || name.includes("minum"))
    return {
      icon: Coffee,
      bg: isDark
        ? "bg-amber-500/20 text-amber-300"
        : "bg-amber-50 text-amber-700",
    };
  if (name.includes("belanja"))
    return {
      icon: ShoppingBag,
      bg: isDark
        ? "bg-purple-500/20 text-purple-300"
        : "bg-purple-50 text-purple-600",
    };
  if (name.includes("transport") || name.includes("bensin"))
    return {
      icon: Car,
      bg: isDark
        ? "bg-emerald-500/20 text-emerald-300"
        : "bg-emerald-50 text-emerald-600",
    };
  return {
    icon: Tag,
    bg: isDark ? "bg-slate-800 text-slate-300" : "bg-slate-100 text-slate-600",
  };
};

const containerVariants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.06 } },
};

const cardVariants = {
  hidden: { opacity: 0, y: 18, scale: 0.98 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { type: "spring" as const, stiffness: 320, damping: 26 },
  },
};

const extractDisplayName = (user: {
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}): string => {
  const meta = user.user_metadata ?? {};
  const rawName =
    (typeof meta.full_name === "string" && meta.full_name) ||
    (typeof meta.name === "string" && meta.name) ||
    (typeof meta.display_name === "string" && meta.display_name) ||
    "";
  const cleaned = rawName.trim();
  if (cleaned) return cleaned.split(/\s+/)[0];

  const emailPrefix = (user.email || "").split("@")[0] || "";
  if (!emailPrefix) return "Kamu";
  const token = emailPrefix.split(/[._-]/)[0] || emailPrefix;
  return token.charAt(0).toUpperCase() + token.slice(1);
};

const parseTransferTargetWallet = (
  note: string | null | undefined,
  wallets: WalletItem[],
  sourceWalletId?: string | null
): WalletItem | undefined => {
  if (!note) return undefined;
  const match = /->\s*(.+)$/.exec(note);
  if (!match) return undefined;
  const targetName = match[1].trim().toLowerCase();
  return wallets.find(
    (w) => w.id !== sourceWalletId && w.name.trim().toLowerCase() === targetName
  );
};

export default function BerandaPage() {
  const { personaId, persona: ctxPersona, isLocked } = usePersona();
  const resolvedPersonaId: PersonaId = isPersonaId(personaId)
    ? personaId
    : DEFAULT_PERSONA.id;
  const persona = PERSONAS[resolvedPersonaId] ?? ctxPersona ?? DEFAULT_PERSONA;
  const isDark = Boolean(persona.isDark);

  const [displayName, setDisplayName] = useState("Kamu");
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [timeSlot, setTimeSlot] = useState<TimeSlot>("malam");

  const [hideBalance, setHideBalance] = useState(false);
  const [wallets, setWallets] = useState<WalletItem[]>([]);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [streakDays, setStreakDays] = useState(0);
  const [loading, setLoading] = useState(true);
  const [triggerCatat, setTriggerCatat] = useState(0);
  const [currentMonthPrefix, setCurrentMonthPrefix] = useState("");
  const [selectedMonthPrefix, setSelectedMonthPrefix] = useState("");

  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [isCategorySeeAllOpen, setIsCategorySeeAllOpen] = useState(false);

  const [budgetLimit, setBudgetLimit] = useState(DEFAULT_BUDGET_LIMIT);

  // State modal Semua Transaksi + Filter Bulan & Kalender
  const [isSeeAllOpen, setIsSeeAllOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState<"all" | "expense" | "income">(
    "all"
  );
  const [txMonthFilter, setTxMonthFilter] = useState<string>("all");
  const [txDateFilter, setTxDateFilter] = useState<string>("");

  const [selectedTx, setSelectedTx] = useState<TransactionItem | null>(null);
  const [isEditingTx, setIsEditingTx] = useState(false);
  const [editAmount, setEditAmount] = useState("");
  const [editNote, setEditNote] = useState("");
  const [editType, setEditType] = useState<"income" | "expense">("expense");
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDeleteTx, setConfirmDeleteTx] = useState(false);
  const [deletingTx, setDeletingTx] = useState(false);
  const [copiedNote, setCopiedNote] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadSeqRef = useRef(0);
  const [isVoucherOpen, setIsVoucherOpen] = useState(false);

  const closeTxDetail = useCallback(() => {
    setSelectedTx(null);
    setIsEditingTx(false);
    setConfirmDeleteTx(false);
    setCopiedNote(false);
  }, []);

  useEffect(() => {
    setAvatarFailed(false);
  }, [resolvedPersonaId]);

  useEffect(() => {
    const syncSlot = () => setTimeSlot(getTimeSlot(new Date().getHours()));
    syncSlot();
    const timer = window.setInterval(syncSlot, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const nowYm = toLocalYearMonth(new Date());
    setCurrentMonthPrefix(nowYm);
    setSelectedMonthPrefix((prev) => prev || nowYm);
  }, []);

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(msg);
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    try {
      const savedBudget = localStorage.getItem(BUDGET_LS_KEY);
      const parsed = savedBudget ? Number(savedBudget) : 0;
      if (Number.isFinite(parsed) && parsed > 0) {
        setBudgetLimit(Math.round(parsed));
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const loadData = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    const nowYm = toLocalYearMonth(new Date());
    setCurrentMonthPrefix(nowYm);
    setSelectedMonthPrefix((prev) => prev || nowYm);
    try {
      const supabase = createClient();
      const [authRes, walletRes, txRes, streakRes] = await Promise.allSettled([
        supabase.auth.getUser(),
        getWallets(),
        getRecentTransactions(100),
        getStreak(),
      ]);

      if (seq !== loadSeqRef.current) return;

      if (authRes.status === "fulfilled") {
        const user = authRes.value?.data?.user;
        setDisplayName(user ? extractDisplayName(user) : "Kamu");
      }

      if (walletRes.status === "fulfilled") {
        const walletData = walletRes.value;
        const safeWallets: WalletItem[] = Array.isArray(walletData)
          ? walletData.map((w) => ({
              id: String(w.id),
              name: String(w.name),
              type: String((w as { type?: string }).type || "e-wallet"),
              balance: Number(w.balance || 0),
            }))
          : [];
        setWallets(safeWallets);
      } else {
        console.error(
          "Gagal memuat dompet Beranda:",
          formatUnknownError(walletRes.reason)
        );
      }

      if (txRes.status === "fulfilled") {
        setTransactions(
          Array.isArray(txRes.value) ? (txRes.value as TransactionItem[]) : []
        );
      } else {
        console.error(
          "Gagal memuat transaksi Beranda:",
          formatUnknownError(txRes.reason)
        );
      }

      if (streakRes.status === "fulfilled") {
        setStreakDays(streakRes.value?.current_streak ?? 0);
      }
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      console.error("Gagal memuat data Beranda:", formatUnknownError(err));
    } finally {
      if (seq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const slotMeta = useMemo(() => TIME_SLOT_META[timeSlot], [timeSlot]);
  const headerSubtitle =
    PERSONA_SLOT_SUBTITLE[resolvedPersonaId]?.[timeSlot] ?? slotMeta.badge;

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    if (currentMonthPrefix) set.add(currentMonthPrefix);
    for (const tx of transactions) {
      const ym = toTxYearMonth(tx.transaction_date, tx.created_at);
      if (ym) set.add(ym);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions, currentMonthPrefix]);

  const activeMonthPrefix = selectedMonthPrefix || currentMonthPrefix;

  const walletMap = useMemo(() => {
    const map = new Map<string, WalletItem>();
    for (const w of wallets) {
      map.set(w.id, w);
    }
    return map;
  }, [wallets]);

  const getWalletLabel = useCallback(
    (walletId?: string | null) => {
      if (walletId && walletMap.has(walletId)) {
        return walletMap.get(walletId)!;
      }
      return wallets[0] ?? null;
    },
    [walletMap, wallets]
  );

  const totalBalance = useMemo(
    () => wallets.reduce((acc, w) => acc + Number(w.balance || 0), 0),
    [wallets]
  );

  const voucherTxs = useMemo(
    () =>
      transactions.filter(
        (t) =>
          Number(t.voucher_saved ?? 0) > 0 &&
          (!activeMonthPrefix ||
            toTxYearMonth(t.transaction_date, t.created_at) ===
              activeMonthPrefix)
      ),
    [transactions, activeMonthPrefix]
  );

  const voucherSaved = useMemo(
    () =>
      voucherTxs.reduce((acc, t) => acc + Number(t.voucher_saved ?? 0), 0),
    [voucherTxs]
  );

  const monthlyExpenses = useMemo(
    () =>
      transactions.filter(
        (t) =>
          t.type === "expense" &&
          (!activeMonthPrefix ||
            toTxYearMonth(t.transaction_date, t.created_at) ===
              activeMonthPrefix)
      ),
    [transactions, activeMonthPrefix]
  );

  const monthlyExpense = useMemo(
    () => monthlyExpenses.reduce((acc, t) => acc + Number(t.amount || 0), 0),
    [monthlyExpenses]
  );

  const spendingSlices = useMemo(() => {
    const grouped = new Map<string, { amount: number; count: number }>();
    for (const tx of monthlyExpenses) {
      const catName = (tx.categories?.name || "Lain-lain").trim();
      const prev = grouped.get(catName) ?? { amount: 0, count: 0 };
      grouped.set(catName, {
        amount: prev.amount + Math.max(0, Number(tx.amount || 0)),
        count: prev.count + 1,
      });
    }

    const total = Array.from(grouped.values()).reduce(
      (acc, v) => acc + v.amount,
      0
    );

    return Array.from(grouped.entries())
      .map(([category, v], idx) => ({
        category,
        amount: v.amount,
        count: v.count,
        pct: total > 0 ? Math.round((v.amount / total) * 100) : 0,
        share: total > 0 ? v.amount / total : 0,
        color:
          idx === 0
            ? persona.accent
            : DONUT_PALETTE[idx % DONUT_PALETTE.length],
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [monthlyExpenses, persona.accent]);

  const donutSegments = useMemo(() => {
    const radius = 34;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    return spendingSlices.map((slice) => {
      const dash = Math.max(0, slice.share * circumference);
      const strokeDashoffset = -offset;
      offset += dash;
      return {
        ...slice,
        radius,
        circumference,
        dash,
        strokeDashoffset,
      };
    });
  }, [spendingSlices]);

  const activeSlice = useMemo(() => {
    if (!spendingSlices.length) return null;
    if (selectedCategory) {
      return (
        spendingSlices.find((s) => s.category === selectedCategory) ??
        spendingSlices[0]
      );
    }
    return spendingSlices[0];
  }, [spendingSlices, selectedCategory]);

  const topThreeSlices = useMemo(
    () => spendingSlices.slice(0, 3),
    [spendingSlices]
  );

  const quickTopCategories = useMemo(
    () =>
      topThreeSlices.map((s) => ({
        category: s.category,
        amount: s.amount,
        pct: s.pct,
      })),
    [topThreeSlices]
  );

  const latestFiveTx = useMemo(() => transactions.slice(0, 5), [transactions]);

  const filteredTx = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((t) => {
      const matchType = filterType === "all" || t.type === filterType;
      const dateKey = toTxDateKey(t.transaction_date, t.created_at);
      const monthKey = dateKey.slice(0, 7);

      if (txDateFilter) {
        if (dateKey !== txDateFilter) return false;
      } else if (txMonthFilter !== "all" && monthKey !== txMonthFilter) {
        return false;
      }

      const walletName = getWalletLabel(t.wallet_id)?.name || "";
      const matchQuery =
        !q ||
        (t.note || "").toLowerCase().includes(q) ||
        (t.merchant || "").toLowerCase().includes(q) ||
        (t.categories?.name || "").toLowerCase().includes(q) ||
        walletName.toLowerCase().includes(q) ||
        dateKey.includes(q);
      return matchType && matchQuery;
    });
  }, [
    transactions,
    filterType,
    searchQuery,
    txMonthFilter,
    txDateFilter,
    getWalletLabel,
  ]);

  const groupedFilteredTx = useMemo(() => {
    const map = new Map<
      string,
      {
        monthKey: string;
        label: string;
        expenseTotal: number;
        incomeTotal: number;
        items: TransactionItem[];
      }
    >();

    for (const tx of filteredTx) {
      const monthKey =
        toTxYearMonth(tx.transaction_date, tx.created_at) || "unknown";
      const amt = Math.abs(Number(tx.amount || 0));
      const existing = map.get(monthKey);
      if (!existing) {
        map.set(monthKey, {
          monthKey,
          label:
            monthKey === "unknown"
              ? "Tanggal Tidak Diketahui"
              : formatMonthLabel(monthKey, "long"),
          expenseTotal: tx.type === "expense" ? amt : 0,
          incomeTotal: tx.type === "income" ? amt : 0,
          items: [tx],
        });
      } else {
        if (tx.type === "expense") existing.expenseTotal += amt;
        if (tx.type === "income") existing.incomeTotal += amt;
        existing.items.push(tx);
      }
    }

    return Array.from(map.values()).sort((a, b) =>
      b.monthKey.localeCompare(a.monthKey)
    );
  }, [filteredTx]);

  const hasTxFilter =
    Boolean(searchQuery.trim()) ||
    filterType !== "all" ||
    txMonthFilter !== "all" ||
    Boolean(txDateFilter);

  const handleMascotTap = () => {
    const tip = persona.tips[Math.floor(Math.random() * persona.tips.length)];
    showToast(`${persona.mascotLabel}: "${tip}"`);
  };

  const openTxDetail = (tx: TransactionItem) => {
    setSelectedTx(tx);
    setIsEditingTx(false);
    setConfirmDeleteTx(false);
    setCopiedNote(false);
    setEditAmount(formatThousandsId(String(Math.round(Number(tx.amount || 0)))));
    setEditNote((tx.note || tx.merchant || "").slice(0, 120));
    setEditType(tx.type === "income" ? "income" : "expense");
  };

  const handleCopyNote = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedNote(true);
      showToast("Catatan disalin ke clipboard.");
      window.setTimeout(() => setCopiedNote(false), 1400);
    } catch {
      showToast("Gagal menyalin catatan.");
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTx) return;
    const nextAmount = parseThousandsId(editAmount);
    if (!nextAmount || nextAmount <= 0) {
      showToast("Nominal harus lebih dari 0.");
      return;
    }

    setSavingEdit(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Silakan login terlebih dahulu.");

      const cleanedNote = editNote.trim().slice(0, 120);
      const { error } = await supabase
        .from("transactions")
        .update({
          amount: nextAmount,
          note: cleanedNote || null,
          type: editType,
        })
        .eq("id", selectedTx.id)
        .eq("user_id", user.id);
      if (error) throw new Error(error.message);

      const targetWallet = selectedTx.wallet_id
        ? wallets.find((w) => w.id === selectedTx.wallet_id)
        : undefined;
      if (targetWallet && selectedTx.type !== "transfer") {
        const oldEffect =
          selectedTx.type === "income"
            ? Number(selectedTx.amount)
            : -Number(selectedTx.amount);
        const newEffect = editType === "income" ? nextAmount : -nextAmount;
        const delta = newEffect - oldEffect;
        if (delta !== 0) {
          await adjustWalletBalance(targetWallet.id, delta);
        }
      }

      closeTxDetail();
      showToast("Transaksi berhasil diperbarui!");
      await loadData();
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Gagal memperbarui transaksi."
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteTx = async (tx: TransactionItem) => {
    if (!confirmDeleteTx) {
      setConfirmDeleteTx(true);
      return;
    }
    setDeletingTx(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Silakan login terlebih dahulu.");

      const { error } = await supabase
        .from("transactions")
        .delete()
        .eq("id", tx.id)
        .eq("user_id", user.id);
      if (error) throw new Error(error.message);

      const amt = Number(tx.amount || 0);
      if (tx.type === "transfer") {
        const srcWallet = tx.wallet_id
          ? wallets.find((w) => w.id === tx.wallet_id)
          : undefined;
        const dstWallet = parseTransferTargetWallet(
          tx.note,
          wallets,
          tx.wallet_id
        );
        if (srcWallet && dstWallet && amt > 0) {
          await adjustWalletBalance(srcWallet.id, amt);
          await adjustWalletBalance(dstWallet.id, -amt);
        }
      } else {
        const targetWallet = tx.wallet_id
          ? wallets.find((w) => w.id === tx.wallet_id)
          : undefined;
        if (targetWallet) {
          const refund = tx.type === "income" ? -amt : amt;
          await adjustWalletBalance(targetWallet.id, refund);
        }
      }

      closeTxDetail();
      showToast("Transaksi dihapus & saldo disesuaikan.");
      await loadData();
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Gagal menghapus transaksi."
      );
    } finally {
      setDeletingTx(false);
    }
  };

  const selectedTxWallet = selectedTx
    ? getWalletLabel(selectedTx.wallet_id)
    : null;
  const selectedTxNote = selectedTx?.note || selectedTx?.merchant || "";
  const selectedTxItems = useMemo(() => {
    if (!selectedTxNote.includes(",")) return [];
    return selectedTxNote
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }, [selectedTxNote]);

  const cardSurfaceStyle: React.CSSProperties = {
    backgroundColor: persona.surface,
    borderColor: persona.border,
    color: persona.textPrimary,
  };

  const elevatedSurfaceStyle: React.CSSProperties = {
    backgroundColor: persona.surfaceElevated,
    borderColor: persona.border,
  };

  return (
    <motion.main
      variants={containerVariants}
      initial="hidden"
      animate="show"
      aria-hidden={isLocked}
      style={{
        backgroundColor: persona.bg,
        color: persona.textPrimary,
      }}
      className={`min-h-screen overflow-x-hidden px-4 lg:px-6 pt-5 lg:pt-7 pb-28 lg:pb-8 transition-colors duration-300 ${
        isLocked ? "pointer-events-none select-none" : ""
      }`}
    >
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -24, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 380, damping: 26 }}
            style={{
              backgroundColor: isDark ? persona.surfaceElevated : "#1E293B",
              borderColor: persona.border,
            }}
            className="fixed top-5 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] text-white text-xs font-bold px-4 py-2.5 rounded-2xl shadow-lg border flex items-center gap-2 text-center"
          >
            <Sparkles
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: persona.accent }}
            />
            <span>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header Sapaan Clean (Fungsi Dinamis Tetap Jalan, Desain Polos) */}
      <motion.header
        variants={cardVariants}
        className="flex items-center justify-between gap-3 mb-5"
      >
        <Link
          href="/profil"
          className="flex items-center gap-3 min-w-0 flex-1 group"
        >
          <div
            style={{ backgroundColor: persona.surfaceElevated }}
            className="w-11 h-11 rounded-full overflow-hidden flex items-center justify-center shrink-0"
          >
            {persona.avatarSrc && !avatarFailed ? (
              <img
                src={persona.avatarSrc}
                alt={persona.name}
                onError={() => setAvatarFailed(true)}
                className="w-full h-full object-cover scale-[1.2]"
              />
            ) : (
              <span className="text-xl">{persona.mascotEmoji}</span>
            )}
          </div>

          <div className="min-w-0">
            <AnimatePresence mode="wait">
              <motion.h1
                key={`${resolvedPersonaId}-${timeSlot}`}
                initial={{ opacity: 0, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3 }}
                transition={{ duration: 0.2 }}
                className="text-lg sm:text-xl font-extrabold tracking-tight leading-snug truncate"
              >
                {slotMeta.greeting}, {displayName}!
              </motion.h1>
            </AnimatePresence>

            <p
              style={{ color: persona.textMuted }}
              className="text-[11px] font-medium flex items-center gap-1.5 truncate mt-0.5"
            >
              <TimeSlotIcon slot={timeSlot} />
              <span className="truncate">{headerSubtitle}</span>
              {streakDays > 0 && (
                <span className="shrink-0">· {streakDays}h</span>
              )}
            </p>
          </div>
        </Link>

        <NotificationBellDrawer
          transactions={transactions}
          onOpenCatat={() => setTriggerCatat((n) => n + 1)}
          className="shrink-0"
        />
      </motion.header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
        {/* Kolom Kiri (7/12 di desktop) */}
        <div className="lg:col-span-7 space-y-4">
          {/* Hero Saldo + Maskot */}
          <motion.section
            variants={cardVariants}
            className="flex items-center justify-between mb-1"
          >
            <div className="space-y-2.5">
              <div>
                <p
                  style={{ color: persona.textMuted }}
                  className="text-[11px] font-bold mb-0.5"
                >
                  Total Saldo ({wallets.length} Dompet)
                </p>
                <div className="flex items-center gap-2.5">
                  <span className="text-3xl font-extrabold tracking-tight tabular-nums">
                    {loading ? (
                      "Rp ..."
                    ) : hideBalance ? (
                      "Rp •••••••"
                    ) : (
                      <AnimatedRupiah value={totalBalance} />
                    )}
                  </span>
                  <motion.button
                    whileTap={{ scale: 0.85 }}
                    type="button"
                    onClick={() => setHideBalance((prev) => !prev)}
                    aria-label="Sembunyikan atau tampilkan saldo"
                    style={{ color: persona.textMuted }}
                    className="hover:opacity-80 transition-opacity"
                  >
                    {hideBalance ? (
                      <EyeOff className="w-5 h-5" />
                    ) : (
                      <Eye className="w-5 h-5" />
                    )}
                  </motion.button>
                </div>
              </div>

              <motion.button
                whileTap={{ scale: 0.96 }}
                type="button"
                onClick={() => setIsVoucherOpen(true)}
                style={{
                  backgroundColor: persona.accentSoft,
                  color: persona.accentText,
                  borderColor: persona.border,
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border"
              >
                <Sparkles
                  className="w-3.5 h-3.5"
                  style={{ color: persona.accent }}
                />
                <span>
                  Hemat voucher {formatRupiah(voucherSaved)} (
                  {formatMonthLabel(activeMonthPrefix)})
                </span>
                <ChevronRight className="w-3.5 h-3.5" />
              </motion.button>

              <div className="flex items-center gap-1.5 flex-wrap pt-1">
                <Link
                  href="/dompet"
                  style={cardSurfaceStyle}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border shadow-[0_4px_16px_rgba(30,41,59,0.04)] active:scale-95 transition-transform"
                >
                  <Wallet
                    className="w-3.5 h-3.5"
                    style={{ color: persona.textSecondary }}
                  />
                  <span>Dompet ({wallets.length})</span>
                </Link>
                <Link
                  href="/rencana"
                  style={cardSurfaceStyle}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border shadow-[0_4px_16px_rgba(30,41,59,0.04)] active:scale-95 transition-transform"
                >
                  <BarChart3
                    className="w-3.5 h-3.5"
                    style={{ color: persona.textSecondary }}
                  />
                  <span>Rencana</span>
                  <ArrowRight
                    className="w-3 h-3"
                    style={{ color: persona.textMuted }}
                  />
                </Link>
              </div>
            </div>

            <motion.button
              type="button"
              onClick={handleMascotTap}
              aria-label={`Tips dari ${persona.mascotLabel}`}
              animate={{ y: [0, -6, 0], rotate: [-3, 2, -3] }}
              transition={{ duration: 3.6, repeat: Infinity, ease: "easeInOut" }}
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.88, rotate: 6 }}
              style={{
                backgroundColor: persona.heroFrom,
                backgroundImage: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
              }}
              className="relative overflow-hidden w-24 h-24 rounded-3xl flex flex-col items-center justify-center shadow-lg shrink-0 cursor-pointer"
            >
              {persona.avatarSrc && !avatarFailed ? (
                <img
                  src={persona.avatarSrc}
                  alt={persona.name}
                  onError={() => setAvatarFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-4xl select-none">{persona.mascotEmoji}</span>
              )}
              <span className="absolute inset-x-0 bottom-0 bg-slate-950/60 py-0.5 text-[10px] font-extrabold text-white tracking-wide">
                {persona.mascotLabel}
              </span>
            </motion.button>
          </motion.section>

          {/* Grid 4 Aksi Cepat */}
          <motion.section variants={cardVariants}>
            <QuickActionsBar
              wallets={wallets}
              monthlyBudget={budgetLimit}
              monthlyExpense={monthlyExpense}
              topCategories={quickTopCategories}
              onDone={(msg) => showToast(msg)}
              onRefresh={() => void loadData()}
            />
          </motion.section>

          {/* Top Kategori Pengeluaran Interaktif + Selector Bulan */}
          <motion.section
            variants={cardVariants}
            style={cardSurfaceStyle}
            className="rounded-3xl p-4 border shadow-[0_4px_20px_rgba(30,41,59,0.04)] space-y-3.5 transition-colors duration-300"
          >
            <div className="flex items-start justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  style={{
                    backgroundColor: persona.accentSoft,
                    color: persona.accent,
                  }}
                  className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                >
                  <BarChart3 className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm font-black truncate">
                    Top Kategori Pengeluaran
                  </h2>
                  <p
                    style={{ color: persona.textMuted }}
                    className="text-[10px] font-bold"
                  >
                    Rekap bulanan · {formatMonthLabel(activeMonthPrefix)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                {availableMonths.length > 1 && (
                  <select
                    aria-label="Pilih bulan pengeluaran"
                    value={activeMonthPrefix}
                    onChange={(e) => {
                      setSelectedCategory(null);
                      setSelectedMonthPrefix(e.target.value);
                    }}
                    style={{
                      backgroundColor: persona.surfaceElevated,
                      borderColor: persona.border,
                      color: persona.textSecondary,
                    }}
                    className="border rounded-full px-2.5 py-1 text-[11px] font-bold focus:outline-none"
                  >
                    {availableMonths.map((ym) => (
                      <option
                        key={ym}
                        value={ym}
                        style={{
                          backgroundColor: persona.surfaceElevated,
                          color: persona.textPrimary,
                        }}
                      >
                        {ym === currentMonthPrefix
                          ? `${formatMonthLabel(ym)} (Ini)`
                          : formatMonthLabel(ym)}
                      </option>
                    ))}
                  </select>
                )}

                <span
                  style={{ color: persona.textMuted }}
                  className="text-xs font-extrabold tabular-nums"
                >
                  Total {hideBalance ? "Rp ••••••" : formatRupiah(monthlyExpense)}
                </span>

                {spendingSlices.length > 3 && (
                  <button
                    type="button"
                    onClick={() => setIsCategorySeeAllOpen(true)}
                    style={{ color: persona.accent }}
                    className="inline-flex items-center gap-0.5 text-xs font-bold active:opacity-70 transition-opacity"
                  >
                    <span>See All ({spendingSlices.length})</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {spendingSlices.length === 0 ? (
              <div
                style={elevatedSurfaceStyle}
                className="rounded-2xl border p-4 text-center space-y-2"
              >
                <p
                  style={{ color: persona.textMuted }}
                  className="text-xs font-semibold"
                >
                  Belum ada pengeluaran tercatat di{" "}
                  {formatMonthLabel(activeMonthPrefix)}.
                </p>
                {activeMonthPrefix !== currentMonthPrefix && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory(null);
                      setSelectedMonthPrefix(currentMonthPrefix);
                    }}
                    style={{ color: persona.accent }}
                    className="text-xs font-extrabold underline"
                  >
                    Kembali ke {formatMonthLabel(currentMonthPrefix)}
                  </button>
                )}
              </div>
            ) : (
              <>
                <div
                  style={elevatedSurfaceStyle}
                  className="rounded-2xl border p-3.5 flex items-center gap-4"
                >
                  <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
                    <svg
                      viewBox="0 0 88 88"
                      className="w-24 h-24 -rotate-90"
                      role="img"
                      aria-label="Diagram proporsi kategori pengeluaran"
                    >
                      <circle
                        cx="44"
                        cy="44"
                        r={34}
                        fill="none"
                        stroke={isDark ? "#283552" : "#E2E8F0"}
                        strokeWidth="10"
                      />
                      {donutSegments.map((slice) => {
                        const isSelected =
                          activeSlice?.category === slice.category;

                        return (
                          <motion.circle
                            key={slice.category}
                            cx="44"
                            cy="44"
                            r={slice.radius}
                            fill="none"
                            stroke={slice.color}
                            strokeWidth={isSelected ? 12.5 : 9.5}
                            strokeDasharray={`${slice.dash} ${slice.circumference}`}
                            strokeDashoffset={slice.strokeDashoffset}
                            strokeLinecap="butt"
                            opacity={
                              selectedCategory && !isSelected ? 0.38 : 1
                            }
                            className="cursor-pointer transition-opacity"
                            onClick={() =>
                              setSelectedCategory((prev) =>
                                prev === slice.category ? null : slice.category
                              )
                            }
                            whileTap={{ scale: 0.96 }}
                          />
                        );
                      })}
                    </svg>

                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-1">
                      <span className="text-sm font-black tabular-nums leading-none">
                        {activeSlice?.pct ?? 0}%
                      </span>
                      <span
                        style={{ color: persona.textMuted }}
                        className="text-[9px] font-semibold line-clamp-1 mt-0.5"
                      >
                        {activeSlice?.category ?? ""}
                      </span>
                    </div>
                  </div>

                  <div className="min-w-0 flex-1">
                    <p
                      style={{ color: persona.textMuted }}
                      className="text-[10px] font-extrabold uppercase tracking-wider"
                    >
                      Kategori Terpilih
                    </p>
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={activeSlice?.category}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.16 }}
                      >
                        <p className="text-base font-black truncate">
                          {activeSlice?.category}
                        </p>
                        <p
                          style={{ color: activeSlice?.color || persona.accent }}
                          className="text-lg font-black tabular-nums leading-tight"
                        >
                          {hideBalance
                            ? "Rp ••••••"
                            : formatRupiah(activeSlice?.amount ?? 0)}
                        </p>
                        <p
                          style={{ color: persona.textMuted }}
                          className="text-[11px] font-medium mt-0.5"
                        >
                          {activeSlice?.count ?? 0} transaksi · Tap baris di
                          bawah untuk ganti fokus porsi.
                        </p>
                      </motion.div>
                    </AnimatePresence>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {topThreeSlices.map((slice) => {
                    const isSelected = activeSlice?.category === slice.category;
                    return (
                      <button
                        key={slice.category}
                        type="button"
                        onClick={() =>
                          setSelectedCategory((prev) =>
                            prev === slice.category ? null : slice.category
                          )
                        }
                        style={{
                          backgroundColor: isSelected
                            ? persona.accent
                            : persona.surfaceElevated,
                          backgroundImage: isSelected
                            ? `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`
                            : "none",
                          borderColor: isSelected
                            ? persona.accent
                            : persona.border,
                          color: isSelected ? "#FFFFFF" : persona.textPrimary,
                        }}
                        className="w-full flex items-center justify-between gap-3 rounded-2xl px-3 py-2 text-left transition-all border"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            style={{ backgroundColor: slice.color }}
                            className="w-3 h-3 rounded-full shrink-0 ring-2 ring-white/70"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold truncate">
                              {slice.category}
                            </p>
                            <div
                              className={`mt-1 h-1.5 w-28 rounded-full overflow-hidden ${
                                isSelected
                                  ? "bg-white/25"
                                  : isDark
                                    ? "bg-slate-700"
                                    : "bg-slate-200"
                              }`}
                            >
                              <div
                                style={{
                                  width: `${Math.min(
                                    100,
                                    Math.max(6, slice.pct)
                                  )}%`,
                                  backgroundColor: isSelected
                                    ? "#FFFFFF"
                                    : slice.color,
                                }}
                                className="h-full rounded-full"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <div className="text-right">
                            <p className="text-xs font-black tabular-nums">
                              {hideBalance
                                ? "Rp ••••••"
                                : formatRupiah(slice.amount)}
                            </p>
                            <p
                              className={`text-[10px] font-bold tabular-nums ${
                                isSelected ? "text-white/80" : "opacity-65"
                              }`}
                            >
                              {slice.pct}%
                            </p>
                          </div>
                          <ChevronRight
                            className={`w-3.5 h-3.5 ${
                              isSelected ? "text-white/85" : "opacity-55"
                            }`}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </motion.section>
        </div>

        {/* Kolom Kanan (5/12 di desktop) */}
        <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-7">
          {/* Card Transaksi Terakhir */}
          <motion.section
            variants={cardVariants}
            style={cardSurfaceStyle}
            className="rounded-3xl p-4 border shadow-[0_4px_20px_rgba(30,41,59,0.04)] transition-colors duration-300"
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-sm font-extrabold">Transaksi Terakhir</h3>
              {transactions.length > 5 ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setFilterType("all");
                    setTxMonthFilter("all");
                    setTxDateFilter("");
                    setIsSeeAllOpen(true);
                  }}
                  style={{ color: persona.accent }}
                  className="inline-flex items-center gap-1 text-xs font-bold active:opacity-70 transition-opacity shrink-0"
                >
                  <span>See All ({transactions.length})</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <span
                  style={{ color: persona.textMuted }}
                  className="text-xs font-semibold shrink-0"
                >
                  {transactions.length} catatan
                </span>
              )}
            </div>

            {loading ? (
              <p
                style={{ color: persona.textMuted }}
                className="text-xs py-4 text-center"
              >
                Memuat transaksi...
              </p>
            ) : latestFiveTx.length === 0 ? (
              <p
                style={{ color: persona.textMuted }}
                className="text-xs py-4 text-center"
              >
                Belum ada transaksi. Tekan tombol <b>Catat</b> untuk mulai!
              </p>
            ) : (
              <div>
                {latestFiveTx.map((trx, idx) => {
                  const visual = getCategoryVisual(
                    trx.categories?.name,
                    isDark
                  );
                  const Icon = visual.icon;
                  const isIncome = trx.type === "income";
                  const walletObj = getWalletLabel(trx.wallet_id);
                  return (
                    <button
                      key={trx.id}
                      type="button"
                      onClick={() => openTxDetail(trx)}
                      style={{
                        borderColor:
                          idx < latestFiveTx.length - 1
                            ? persona.border
                            : "transparent",
                      }}
                      className={`w-full flex items-center justify-between py-2.5 text-left active:opacity-70 transition-opacity ${
                        idx === 0 ? "pt-0" : ""
                      } ${idx === latestFiveTx.length - 1 ? "pb-0" : "border-b"}`}
                    >
                      <div className="flex items-center gap-3 min-w-0 pr-3">
                        <div
                          className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${visual.bg}`}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold leading-tight truncate">
                            {trx.note || trx.merchant || "Transaksi"}
                          </p>
                          <p
                            style={{ color: persona.textMuted }}
                            className="text-[11px] mt-0.5 truncate"
                          >
                            {trx.categories?.name || "Umum"}
                            {walletObj ? ` · ${walletObj.name}` : ""}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-sm font-extrabold tabular-nums shrink-0 ${
                          isIncome ? "text-emerald-500" : ""
                        }`}
                      >
                        {isIncome ? "+ " : "- "}
                        {formatRupiah(Math.abs(Number(trx.amount)))}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </motion.section>
        </div>
      </div>

      {/* Modal See All Kategori Pengeluaran */}
      <AnimatePresence>
        {isCategorySeeAllOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-slate-950/50 backdrop-blur-[2px] lg:p-4"
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 32 }}
              style={{
                backgroundColor: persona.bg,
                color: persona.textPrimary,
              }}
              className="w-full max-w-md max-h-[82vh] flex flex-col rounded-t-3xl lg:rounded-3xl p-5 pb-8 lg:pb-6 shadow-2xl"
            >
              <div className="w-10 h-1 bg-slate-400/40 rounded-full mx-auto mb-4 shrink-0 lg:hidden" />
              <div className="flex items-center justify-between mb-3 shrink-0">
                <div>
                  <h2 className="text-base font-extrabold">
                    Semua Kategori Pengeluaran
                  </h2>
                  <p
                    style={{ color: persona.textMuted }}
                    className="text-[11px]"
                  >
                    {formatMonthLabel(activeMonthPrefix)} ·{" "}
                    {spendingSlices.length} kategori · Total{" "}
                    {hideBalance ? "Rp ••••••" : formatRupiah(monthlyExpense)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCategorySeeAllOpen(false)}
                  style={cardSurfaceStyle}
                  className="w-8 h-8 rounded-full flex items-center justify-center border shadow-sm"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div
                style={cardSurfaceStyle}
                className="rounded-3xl p-3.5 border shadow-sm overflow-y-auto space-y-2"
              >
                {spendingSlices.map((slice) => {
                  const isSelected = activeSlice?.category === slice.category;
                  return (
                    <button
                      key={slice.category}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(slice.category);
                        setIsCategorySeeAllOpen(false);
                      }}
                      style={{
                        backgroundColor: isSelected
                          ? persona.accent
                          : persona.surfaceElevated,
                        backgroundImage: isSelected
                          ? `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`
                          : "none",
                        borderColor: isSelected
                          ? persona.accent
                          : persona.border,
                        color: isSelected ? "#FFFFFF" : persona.textPrimary,
                      }}
                      className="w-full flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left border transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          style={{ backgroundColor: slice.color }}
                          className="w-3 h-3 rounded-full shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold truncate">
                            {slice.category}
                          </p>
                          <p
                            className={`text-[10px] font-semibold ${
                              isSelected ? "text-white/80" : "opacity-65"
                            }`}
                          >
                            {slice.count} transaksi
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs font-black tabular-nums">
                          {hideBalance
                            ? "Rp ••••••"
                            : formatRupiah(slice.amount)}
                        </p>
                        <p
                          className={`text-[10px] font-bold tabular-nums ${
                            isSelected ? "text-white/80" : "opacity-65"
                          }`}
                        >
                          {slice.pct}%
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal See All + Search + Filter Bulan & Kalender + Grouping Bulan */}
      <AnimatePresence>
        {isSeeAllOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-slate-950/50 backdrop-blur-[2px] lg:p-4"
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 32 }}
              style={{
                backgroundColor: persona.bg,
                color: persona.textPrimary,
              }}
              className="w-full max-w-md lg:max-w-lg max-h-[88vh] lg:max-h-[85vh] flex flex-col rounded-t-3xl lg:rounded-3xl p-5 pb-8 lg:pb-6 shadow-2xl"
            >
              <div className="w-10 h-1 bg-slate-400/40 rounded-full mx-auto mb-4 shrink-0 lg:hidden" />
              <div className="flex items-center justify-between mb-3 shrink-0">
                <div>
                  <h2 className="text-base font-extrabold">Semua Transaksi</h2>
                  <p
                    style={{ color: persona.textMuted }}
                    className="text-[11px] tabular-nums"
                  >
                    {filteredTx.length} dari {transactions.length} catatan
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSeeAllOpen(false)}
                  style={cardSurfaceStyle}
                  className="w-8 h-8 rounded-full flex items-center justify-center border shadow-sm"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="relative mb-2.5 shrink-0">
                <Search
                  style={{ color: persona.textMuted }}
                  className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari catatan, dompet, atau kategori..."
                  style={cardSurfaceStyle}
                  className="w-full rounded-2xl pl-10 pr-4 py-2.5 text-xs font-medium border shadow-sm focus:outline-none"
                />
              </div>

              <div className="flex gap-1.5 mb-2 shrink-0">
                {(
                  [
                    { id: "all", label: "Semua" },
                    { id: "expense", label: "Pengeluaran" },
                    { id: "income", label: "Pemasukan" },
                  ] as const
                ).map((chip) => {
                  const active = filterType === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setFilterType(chip.id)}
                      style={
                        active
                          ? { backgroundColor: persona.accent, color: "#fff" }
                          : cardSurfaceStyle
                      }
                      className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition-all border ${
                        active ? "shadow-sm border-transparent" : ""
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              {/* Filter Bulan & Tanggal Spesifik */}
              <div className="grid grid-cols-2 gap-2 mb-2.5 shrink-0">
                <div
                  style={cardSurfaceStyle}
                  className="flex items-center gap-1.5 rounded-2xl px-3 py-2 border shadow-sm"
                >
                  <Calendar
                    style={{ color: persona.textMuted }}
                    className="w-3.5 h-3.5 shrink-0"
                  />
                  <select
                    aria-label="Filter bulan transaksi"
                    value={txMonthFilter}
                    onChange={(e) => {
                      setTxMonthFilter(e.target.value);
                      setTxDateFilter("");
                    }}
                    style={{
                      backgroundColor: persona.surface,
                      color: persona.textPrimary,
                    }}
                    className="w-full text-[11px] font-bold focus:outline-none"
                  >
                    <option value="all">Semua Bulan</option>
                    {availableMonths.map((ym) => (
                      <option key={ym} value={ym}>
                        {formatMonthLabel(ym, "long")}
                      </option>
                    ))}
                  </select>
                </div>

                <div
                  style={cardSurfaceStyle}
                  className="flex items-center gap-1.5 rounded-2xl px-3 py-2 border shadow-sm"
                >
                  <input
                    type="date"
                    aria-label="Filter tanggal spesifik"
                    value={txDateFilter}
                    onChange={(e) => {
                      const next = e.target.value;
                      setTxDateFilter(next);
                      if (next) setTxMonthFilter(next.slice(0, 7));
                    }}
                    className="w-full bg-transparent text-[11px] font-bold focus:outline-none"
                  />
                  {txDateFilter && (
                    <button
                      type="button"
                      onClick={() => setTxDateFilter("")}
                      aria-label="Hapus filter tanggal"
                      className="opacity-60 hover:opacity-100"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {hasTxFilter && (
                <div className="flex items-center justify-between mb-2 px-1 shrink-0">
                  <span
                    style={{ color: persona.textMuted }}
                    className="text-[10px] font-semibold"
                  >
                    {txDateFilter
                      ? `Tanggal: ${txDateFilter}`
                      : txMonthFilter !== "all"
                      ? `Bulan: ${formatMonthLabel(txMonthFilter, "long")}`
                      : "Filter aktif"}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setFilterType("all");
                      setTxMonthFilter("all");
                      setTxDateFilter("");
                    }}
                    style={{ color: persona.accent }}
                    className="inline-flex items-center gap-1 text-[10px] font-extrabold"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </div>
              )}

              <div className="overflow-y-auto space-y-3 pr-0.5">
                {groupedFilteredTx.length === 0 ? (
                  <div
                    style={cardSurfaceStyle}
                    className="rounded-3xl p-6 text-center text-xs border shadow-sm"
                  >
                    Tidak ada transaksi yang cocok.
                  </div>
                ) : (
                  groupedFilteredTx.map((group) => (
                    <section
                      key={group.monthKey}
                      style={cardSurfaceStyle}
                      className="rounded-3xl overflow-hidden border shadow-sm"
                    >
                      <div
                        style={elevatedSurfaceStyle}
                        className="sticky top-0 z-10 flex items-center justify-between px-4 py-2 border-b"
                      >
                        <span className="text-[11px] font-black">
                          {group.label}
                        </span>
                        <span
                          style={{ color: persona.textMuted }}
                          className="text-[10px] font-extrabold tabular-nums"
                        >
                          {group.expenseTotal > 0
                            ? `- ${formatRupiah(group.expenseTotal)}`
                            : `+ ${formatRupiah(group.incomeTotal)}`}
                        </span>
                      </div>

                      <div className="px-4">
                        {group.items.map((trx, idx) => {
                          const visual = getCategoryVisual(
                            trx.categories?.name,
                            isDark
                          );
                          const Icon = visual.icon;
                          const isIncome = trx.type === "income";
                          const walletObj = getWalletLabel(trx.wallet_id);
                          const dateKey = toTxDateKey(
                            trx.transaction_date,
                            trx.created_at
                          );
                          return (
                            <button
                              key={trx.id}
                              type="button"
                              onClick={() => {
                                setIsSeeAllOpen(false);
                                openTxDetail(trx);
                              }}
                              style={{
                                borderColor:
                                  idx < group.items.length - 1
                                    ? persona.border
                                    : "transparent",
                              }}
                              className={`w-full flex items-center justify-between py-2.5 text-left active:opacity-70 transition-opacity ${
                                idx < group.items.length - 1 ? "border-b" : ""
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0 pr-3">
                                <div
                                  className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${visual.bg}`}
                                >
                                  <Icon className="w-5 h-5" />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-sm font-bold leading-tight truncate">
                                    {trx.note || trx.merchant || "Transaksi"}
                                  </p>
                                  <p
                                    style={{ color: persona.textMuted }}
                                    className="text-[11px] mt-0.5 truncate"
                                  >
                                    {trx.categories?.name || "Umum"} ·{" "}
                                    {walletObj?.name || "Dompet"} ·{" "}
                                    {dateKey || "-"}
                                  </p>
                                </div>
                              </div>
                              <span
                                className={`text-sm font-extrabold tabular-nums shrink-0 ${
                                  isIncome ? "text-emerald-500" : ""
                                }`}
                              >
                                {isIncome ? "+ " : "- "}
                                {formatRupiah(Math.abs(Number(trx.amount)))}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  ))
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Detail & Edit Transaksi */}
      <AnimatePresence>
        {selectedTx && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-slate-950/50 backdrop-blur-[2px] lg:p-4"
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 32 }}
              style={{
                backgroundColor: persona.bg,
                color: persona.textPrimary,
              }}
              className="w-full max-w-md rounded-t-3xl lg:rounded-3xl p-5 pb-8 lg:pb-6 shadow-2xl"
            >
              <div className="w-10 h-1 bg-slate-400/40 rounded-full mx-auto mb-4 shrink-0 lg:hidden" />
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-extrabold">
                  {isEditingTx ? "Edit Transaksi" : "Detail Transaksi"}
                </h2>
                <button
                  type="button"
                  onClick={closeTxDetail}
                  style={cardSurfaceStyle}
                  className="w-8 h-8 rounded-full flex items-center justify-center border shadow-sm"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isEditingTx ? (
                <form onSubmit={handleSaveEdit} className="space-y-3">
                  <div
                    style={cardSurfaceStyle}
                    className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl border shadow-sm"
                  >
                    <button
                      type="button"
                      onClick={() => setEditType("expense")}
                      style={
                        editType === "expense"
                          ? { backgroundColor: persona.accent, color: "#fff" }
                          : undefined
                      }
                      className="py-2 rounded-xl text-xs font-bold"
                    >
                      Pengeluaran
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditType("income")}
                      className={`py-2 rounded-xl text-xs font-bold ${
                        editType === "income"
                          ? "bg-emerald-600 text-white"
                          : "opacity-65"
                      }`}
                    >
                      Pemasukan
                    </button>
                  </div>

                  <div>
                    <label
                      style={{ color: persona.textMuted }}
                      className="block text-[11px] font-bold mb-1 px-1"
                    >
                      Nominal (Rp)
                    </label>
                    <div
                      style={cardSurfaceStyle}
                      className="flex items-center rounded-2xl px-4 py-3 border shadow-sm"
                    >
                      <span
                        style={{ color: persona.textMuted }}
                        className="text-sm font-extrabold mr-1.5"
                      >
                        Rp
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={editAmount}
                        onChange={(e) =>
                          setEditAmount(formatThousandsId(e.target.value))
                        }
                        placeholder="0"
                        className="w-full bg-transparent text-lg font-extrabold focus:outline-none tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      style={{ color: persona.textMuted }}
                      className="block text-[11px] font-bold mb-1 px-1"
                    >
                      Catatan
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={editNote}
                      onChange={(e) => setEditNote(e.target.value)}
                      style={cardSurfaceStyle}
                      className="w-full rounded-2xl px-4 py-3 text-sm font-bold border shadow-sm focus:outline-none"
                    />
                  </div>

                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setIsEditingTx(false)}
                      style={cardSurfaceStyle}
                      className="flex-1 py-3 rounded-full text-sm font-bold border shadow-sm"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={savingEdit}
                      style={{
                        backgroundImage: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
                        color: persona.heroText,
                      }}
                      className="flex-1 py-3 rounded-full text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {savingEdit ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Check className="w-4 h-4 stroke-[3]" />
                      )}
                      <span>Simpan</span>
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div
                    style={cardSurfaceStyle}
                    className="rounded-3xl p-4 border shadow-sm space-y-3 mb-4"
                  >
                    <div
                      style={{ borderColor: persona.border }}
                      className="border-b pb-3 flex items-start justify-between gap-2"
                    >
                      <div>
                        <p
                          style={{ color: persona.textMuted }}
                          className="text-[11px] font-bold uppercase"
                        >
                          Nominal
                        </p>
                        <p className="text-2xl font-extrabold tabular-nums">
                          {formatRupiah(Number(selectedTx.amount))}
                        </p>
                      </div>
                      <span
                        style={elevatedSurfaceStyle}
                        className="rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase border"
                      >
                        {selectedTx.type === "income"
                          ? "Pemasukan"
                          : selectedTx.type === "transfer"
                            ? "Transfer"
                            : "Pengeluaran"}
                      </span>
                    </div>

                    <div
                      style={{
                        backgroundColor: persona.accentSoft,
                        borderColor: persona.border,
                      }}
                      className="rounded-2xl border p-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          style={{ backgroundColor: persona.accent }}
                          className="w-9 h-9 rounded-xl text-white flex items-center justify-center shrink-0"
                        >
                          <Wallet className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <p
                            style={{ color: persona.accentText }}
                            className="text-[10px] font-extrabold uppercase tracking-wider"
                          >
                            Sumber Dana
                          </p>
                          <p className="text-xs font-black truncate">
                            {selectedTxWallet?.name || "Dompet Utama"}
                          </p>
                          <p
                            style={{ color: persona.textMuted }}
                            className="text-[10px] font-semibold capitalize truncate"
                          >
                            {selectedTxWallet?.type || "akun"}
                          </p>
                        </div>
                      </div>
                      {selectedTxWallet && (
                        <div className="text-right shrink-0">
                          <p
                            style={{ color: persona.textMuted }}
                            className="text-[10px] font-semibold"
                          >
                            Saldo
                          </p>
                          <p className="text-xs font-extrabold tabular-nums">
                            {hideBalance
                              ? "Rp ••••••"
                              : formatRupiah(selectedTxWallet.balance)}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="flex justify-between text-xs gap-4">
                      <span
                        style={{ color: persona.textMuted }}
                        className="inline-flex items-center gap-1.5 shrink-0"
                      >
                        <span>Catatan</span>
                        {selectedTxNote && (
                          <button
                            type="button"
                            onClick={() => void handleCopyNote(selectedTxNote)}
                            aria-label="Salin catatan"
                            className="opacity-70 hover:opacity-100"
                          >
                            {copiedNote ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </span>
                      <span className="font-bold text-right break-words">
                        {selectedTxNote || "-"}
                      </span>
                    </div>

                    <div className="flex justify-between text-xs">
                      <span style={{ color: persona.textMuted }}>Kategori</span>
                      <span className="font-bold">
                        {selectedTx.categories?.name || "Umum"}
                      </span>
                    </div>

                    <div className="flex justify-between text-xs">
                      <span style={{ color: persona.textMuted }}>Tanggal</span>
                      <span className="font-bold tabular-nums">
                        {toTxDateKey(
                          selectedTx.transaction_date,
                          selectedTx.created_at
                        ) || "-"}
                      </span>
                    </div>

                    {selectedTxItems.length > 1 && (
                      <div
                        style={{ borderColor: persona.border }}
                        className="pt-2 border-t"
                      >
                        <p
                          style={{ color: persona.textMuted }}
                          className="text-[10px] font-extrabold uppercase tracking-wider mb-1.5"
                        >
                          Rincian Item ({selectedTxItems.length})
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {selectedTxItems.map((item, idx) => (
                            <span
                              key={`${item}-${idx}`}
                              style={elevatedSurfaceStyle}
                              className="rounded-xl px-2.5 py-1 text-[11px] font-semibold border"
                            >
                              {item}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteTx(false);
                        setIsEditingTx(true);
                      }}
                      style={cardSurfaceStyle}
                      className="py-3.5 rounded-full text-sm font-extrabold border shadow-sm flex items-center justify-center gap-2"
                    >
                      <Pencil className="w-4 h-4" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      disabled={deletingTx}
                      onClick={() => void handleDeleteTx(selectedTx)}
                      className={`py-3.5 rounded-full text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-50 ${
                        confirmDeleteTx
                          ? "bg-rose-600 text-white"
                          : isDark
                            ? "bg-rose-950/70 text-rose-300 border border-rose-800/60"
                            : "bg-rose-50 text-rose-600"
                      }`}
                    >
                      {deletingTx ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                      <span>{confirmDeleteTx ? "Yakin Hapus?" : "Hapus"}</span>
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Hemat Voucher */}
      <AnimatePresence>
        {isVoucherOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-slate-950/50 backdrop-blur-[2px] lg:p-4"
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 32 }}
              style={{
                backgroundColor: persona.bg,
                color: persona.textPrimary,
              }}
              className="w-full max-w-md rounded-t-3xl lg:rounded-3xl p-5 pb-8 lg:pb-6 shadow-2xl"
            >
              <div className="w-10 h-1 bg-slate-400/40 rounded-full mx-auto mb-4 shrink-0 lg:hidden" />
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-extrabold">
                  Rincian Hemat Voucher ({formatMonthLabel(activeMonthPrefix)})
                </h2>
                <button
                  type="button"
                  onClick={() => setIsVoucherOpen(false)}
                  style={cardSurfaceStyle}
                  className="w-8 h-8 rounded-full flex items-center justify-center border shadow-sm"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {voucherTxs.length === 0 ? (
                <div
                  style={cardSurfaceStyle}
                  className="rounded-2xl p-5 text-center border shadow-sm"
                >
                  <p style={{ color: persona.textMuted }} className="text-xs">
                    Belum ada penghematan voucher di{" "}
                    {formatMonthLabel(activeMonthPrefix, "long")}. Gunakan fitur{" "}
                    <b>Scan Struk AI</b> agar diskon/voucher otomatis terhitung!
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {voucherTxs.map((t) => (
                    <div
                      key={t.id}
                      style={cardSurfaceStyle}
                      className="rounded-2xl p-3.5 border shadow-sm flex items-center justify-between"
                    >
                      <p className="text-xs font-bold truncate pr-2">
                        {t.note || t.merchant || "Transaksi"}
                      </p>
                      <span className="text-xs font-extrabold text-emerald-500 shrink-0 tabular-nums">
                        +{formatRupiah(Number(t.voucher_saved ?? 0))}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <BottomNav
        openCatatSignal={triggerCatat}
        streakDays={streakDays}
        wallets={wallets.map((w) => ({
          id: w.id,
          name: w.name,
          balance: w.balance,
        }))}
        monthlyBudget={budgetLimit}
        monthlyExpense={monthlyExpense}
        accentColor={persona.accent}
        onTransactionSaved={() => {
          showToast("Transaksi baru tersimpan & saldo tersinkron!");
          void loadData();
        }}
      />
    </motion.main>
  );
}