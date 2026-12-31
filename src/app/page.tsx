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
} from "lucide-react";
import NotificationBellDrawer from "@/components/NotificationBellDrawer";
import QuickActionsBar from "@/components/QuickActionsBar";
import BottomNav from "@/components/BottomNav";
import { usePersona } from "@/components/PersonaProvider";
import { DEFAULT_PERSONA, PERSONAS } from "@/lib/personas";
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
  "#16A34A",
  "#10B981",
  "#3B82F6",
  "#8B5CF6",
  "#F59E0B",
  "#EC4899",
];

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

const toTxYearMonth = (rawDate?: string | null) => {
  if (!rawDate) return "";
  const dateOnlyMatch = /^(\d{4}-\d{2})-\d{2}/.exec(rawDate.trim());
  if (dateOnlyMatch) return dateOnlyMatch[1];
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return "";
  return toLocalYearMonth(parsed);
};

const formatMonthLabel = (ym: string) => {
  if (!ym) return "Bulan Ini";
  const [y, m] = ym.split("-");
  const date = new Date(Number(y), Number(m) - 1, 1);
  if (Number.isNaN(date.getTime())) return ym;
  return new Intl.DateTimeFormat("id-ID", {
    month: "short",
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

const getCategoryVisual = (categoryName?: string) => {
  const name = (categoryName || "").toLowerCase();
  if (name.includes("makan"))
    return { icon: Utensils, bg: "bg-orange-50 text-orange-500" };
  if (name.includes("kopi") || name.includes("minum"))
    return { icon: Coffee, bg: "bg-amber-50 text-amber-700" };
  if (name.includes("belanja"))
    return { icon: ShoppingBag, bg: "bg-purple-50 text-purple-600" };
  if (name.includes("transport") || name.includes("bensin"))
    return { icon: Car, bg: "bg-emerald-50 text-emerald-600" };
  return { icon: Tag, bg: "bg-slate-100 text-slate-600" };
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
  const persona =
    (personaId && personaId in PERSONAS ? PERSONAS[personaId] : ctxPersona) ??
    DEFAULT_PERSONA;

  const [displayName, setDisplayName] = useState("Kamu");
  const [avatarFailed, setAvatarFailed] = useState(false);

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

  const [isSeeAllOpen, setIsSeeAllOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState<"all" | "expense" | "income">(
    "all"
  );

  const [selectedTx, setSelectedTx] = useState<TransactionItem | null>(null);
  const [isEditingTx, setIsEditingTx] = useState(false);
  const [editAmount, setEditAmount] = useState("");
  const [editNote, setEditNote] = useState("");
  const [editType, setEditType] = useState<"income" | "expense">("expense");
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingTx, setDeletingTx] = useState(false);
  const [copiedNote, setCopiedNote] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isVoucherOpen, setIsVoucherOpen] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [persona.id]);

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
      console.error("Gagal memuat data Beranda:", formatUnknownError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    if (currentMonthPrefix) set.add(currentMonthPrefix);
    for (const tx of transactions) {
      const ym = toTxYearMonth(tx.transaction_date);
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
    () => transactions.filter((t) => Number(t.voucher_saved ?? 0) > 0),
    [transactions]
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
            toTxYearMonth(t.transaction_date) === activeMonthPrefix)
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
        color: DONUT_PALETTE[idx % DONUT_PALETTE.length],
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [monthlyExpenses]);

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
      const walletName = getWalletLabel(t.wallet_id)?.name || "";
      const matchQuery =
        !q ||
        (t.note || "").toLowerCase().includes(q) ||
        (t.merchant || "").toLowerCase().includes(q) ||
        (t.categories?.name || "").toLowerCase().includes(q) ||
        walletName.toLowerCase().includes(q);
      return matchType && matchQuery;
    });
  }, [transactions, filterType, searchQuery, getWalletLabel]);

  const handleMascotTap = () => {
    const tip = persona.tips[Math.floor(Math.random() * persona.tips.length)];
    showToast(`${persona.mascotLabel}: "${tip}"`);
  };

  const openTxDetail = (tx: TransactionItem) => {
    setSelectedTx(tx);
    setIsEditingTx(false);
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

      setSelectedTx(null);
      setIsEditingTx(false);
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

      setSelectedTx(null);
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

  return (
    <motion.main
      variants={containerVariants}
      initial="hidden"
      animate="show"
      aria-hidden={isLocked}
      style={{ backgroundColor: persona.bg }}
      className={`min-h-screen overflow-x-hidden px-4 lg:px-6 pt-6 lg:pt-7 pb-28 lg:pb-8 text-[#1E293B] transition-colors duration-300 ${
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
            className="fixed top-5 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] bg-[#1E293B] text-white text-xs font-bold px-4 py-2.5 rounded-2xl shadow-lg flex items-center gap-2 text-center"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#FFC34D] shrink-0" />
            <span>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header Sapaan */}
      <motion.header
        variants={cardVariants}
        className="flex items-center justify-between mb-5"
      >
        <Link href="/profil" className="flex items-center gap-3">
          <div
            style={{ backgroundColor: persona.accentSoft }}
            className="relative overflow-hidden w-10 h-10 rounded-full flex items-center justify-center text-lg shadow-sm"
          >
            {persona.avatarSrc && !avatarFailed ? (
              <img
                src={persona.avatarSrc}
                alt={persona.name}
                onError={() => setAvatarFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <span>{persona.mascotEmoji}</span>
            )}
          </div>
          <h1 className="text-lg font-bold tracking-tight">
            {persona.greetingPrefix}, {displayName}!
          </h1>
        </Link>

        <NotificationBellDrawer
          transactions={transactions}
          onOpenCatat={() => setTriggerCatat((n) => n + 1)}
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
                <p className="text-[11px] font-bold text-slate-500 mb-0.5">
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
                    className="text-slate-500 hover:text-slate-800 transition-colors"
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
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold"
              >
                <Sparkles
                  className="w-3.5 h-3.5"
                  style={{ color: persona.accent }}
                />
                <span>Hemat voucher {formatRupiah(voucherSaved)} bulan ini</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </motion.button>

              <div className="flex items-center gap-1.5 flex-wrap pt-1">
                <Link
                  href="/dompet"
                  className="inline-flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-full text-xs font-semibold shadow-[0_4px_16px_rgba(30,41,59,0.04)] active:scale-95 transition-transform"
                >
                  <Wallet className="w-3.5 h-3.5 text-slate-600" />
                  <span>Dompet ({wallets.length})</span>
                </Link>
                <Link
                  href="/rencana"
                  className="inline-flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-full text-xs font-semibold shadow-[0_4px_16px_rgba(30,41,59,0.04)] active:scale-95 transition-transform"
                >
                  <BarChart3 className="w-3.5 h-3.5 text-slate-600" />
                  <span>Rencana</span>
                  <ArrowRight className="w-3 h-3 text-slate-500" />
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
                background: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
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
              <span className="absolute inset-x-0 bottom-0 bg-slate-950/55 py-0.5 text-[10px] font-extrabold text-white tracking-wide">
                {persona.mascotLabel}
              </span>
            </motion.button>
          </motion.section>

          {/* Grid 4 Aksi Cepat — Opsi 2 + AI Advice */}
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
            className="bg-white rounded-3xl p-4 shadow-[0_4px_20px_rgba(30,41,59,0.04)] space-y-3.5"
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
                  <h2 className="text-sm font-black text-slate-900 truncate">
                    Top Kategori Pengeluaran
                  </h2>
                  <p className="text-[10px] font-bold text-slate-400">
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
                    className="bg-slate-50 border border-slate-200 rounded-full px-2.5 py-1 text-[11px] font-bold text-slate-700 focus:outline-none"
                  >
                    {availableMonths.map((ym) => (
                      <option key={ym} value={ym}>
                        {ym === currentMonthPrefix
                          ? `${formatMonthLabel(ym)} (Ini)`
                          : formatMonthLabel(ym)}
                      </option>
                    ))}
                  </select>
                )}

                <span className="text-xs font-extrabold text-slate-500 tabular-nums">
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
              <div className="rounded-2xl bg-[#FAF7EF] border border-amber-900/10 p-4 text-center space-y-2">
                <p className="text-xs font-semibold text-slate-500">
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
                <div className="rounded-2xl bg-[#FAF7EF] border border-amber-900/10 p-3.5 flex items-center gap-4">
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
                        stroke="#E2E8F0"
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
                      <span className="text-sm font-black text-slate-900 tabular-nums leading-none">
                        {activeSlice?.pct ?? 0}%
                      </span>
                      <span className="text-[9px] font-semibold text-slate-500 line-clamp-1 mt-0.5">
                        {activeSlice?.category ?? ""}
                      </span>
                    </div>
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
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
                        <p className="text-base font-black text-slate-900 truncate">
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
                        <p className="text-[11px] font-medium text-slate-500 mt-0.5">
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
                        className={`w-full flex items-center justify-between gap-3 rounded-2xl px-3 py-2 text-left transition-colors border ${
                          isSelected
                            ? "bg-[#1E293B] text-white border-[#1E293B]"
                            : "bg-slate-50/80 hover:bg-slate-100 text-slate-800 border-slate-100"
                        }`}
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
                                isSelected ? "bg-white/20" : "bg-slate-200"
                              }`}
                            >
                              <div
                                style={{
                                  width: `${Math.min(
                                    100,
                                    Math.max(6, slice.pct)
                                  )}%`,
                                  backgroundColor: slice.color,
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
                                isSelected ? "text-slate-300" : "text-slate-400"
                              }`}
                            >
                              {slice.pct}%
                            </p>
                          </div>
                          <ChevronRight
                            className={`w-3.5 h-3.5 ${
                              isSelected ? "text-white/80" : "text-slate-400"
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
            className="bg-white rounded-3xl p-4 shadow-[0_4px_20px_rgba(30,41,59,0.04)]"
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-sm font-extrabold">Transaksi Terakhir</h3>
              {transactions.length > 5 ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setFilterType("all");
                    setIsSeeAllOpen(true);
                  }}
                  style={{ color: persona.accent }}
                  className="inline-flex items-center gap-1 text-xs font-bold active:opacity-70 transition-opacity shrink-0"
                >
                  <span>See All ({transactions.length})</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <span className="text-xs font-semibold text-slate-400 shrink-0">
                  {transactions.length} catatan
                </span>
              )}
            </div>

            {loading ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                Memuat transaksi...
              </p>
            ) : latestFiveTx.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                Belum ada transaksi. Tekan tombol <b>Catat</b> untuk mulai!
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {latestFiveTx.map((trx) => {
                  const visual = getCategoryVisual(trx.categories?.name);
                  const Icon = visual.icon;
                  const isIncome = trx.type === "income";
                  const walletObj = getWalletLabel(trx.wallet_id);
                  return (
                    <button
                      key={trx.id}
                      type="button"
                      onClick={() => openTxDetail(trx)}
                      className="w-full flex items-center justify-between py-2.5 first:pt-0 last:pb-0 text-left active:opacity-70 transition-opacity"
                    >
                      <div className="flex items-center gap-3 min-w-0 pr-3">
                        <div
                          className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${visual.bg}`}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-800 leading-tight truncate">
                            {trx.note || trx.merchant || "Transaksi"}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                            {trx.categories?.name || "Umum"}
                            {walletObj ? ` · ${walletObj.name}` : ""}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-sm font-extrabold tabular-nums shrink-0 ${
                          isIncome ? "text-[#16A34A]" : "text-slate-800"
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
            className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-slate-900/40 backdrop-blur-[2px] lg:p-4"
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 32 }}
              style={{ backgroundColor: persona.bg }}
              className="w-full max-w-md max-h-[82vh] flex flex-col rounded-t-3xl lg:rounded-3xl p-5 pb-8 lg:pb-6 shadow-2xl"
            >
              <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-4 shrink-0 lg:hidden" />
              <div className="flex items-center justify-between mb-3 shrink-0">
                <div>
                  <h2 className="text-base font-extrabold">
                    Semua Kategori Pengeluaran
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    {formatMonthLabel(activeMonthPrefix)} ·{" "}
                    {spendingSlices.length} kategori · Total{" "}
                    {hideBalance ? "Rp ••••••" : formatRupiah(monthlyExpense)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCategorySeeAllOpen(false)}
                  className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-slate-500 shadow-sm"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="bg-white rounded-3xl p-3.5 shadow-sm overflow-y-auto space-y-2">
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
                      className={`w-full flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left border transition-colors ${
                        isSelected
                          ? "bg-[#1E293B] text-white border-[#1E293B]"
                          : "bg-slate-50/80 hover:bg-slate-100 text-slate-800 border-slate-100"
                      }`}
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
                              isSelected ? "text-slate-300" : "text-slate-400"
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
                            isSelected ? "text-slate-300" : "text-slate-400"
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

      {/* Modal See All + Search & Filter */}
      <AnimatePresence>
        {isSeeAllOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-slate-900/40 backdrop-blur-[2px] lg:p-4"
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 32 }}
              style={{ backgroundColor: persona.bg }}
              className="w-full max-w-md lg:max-w-lg max-h-[88vh] lg:max-h-[85vh] flex flex-col rounded-t-3xl lg:rounded-3xl p-5 pb-8 lg:pb-6 shadow-2xl"
            >
              <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-4 shrink-0 lg:hidden" />
              <div className="flex items-center justify-between mb-3 shrink-0">
                <div>
                  <h2 className="text-base font-extrabold">Semua Transaksi</h2>
                  <p className="text-[11px] text-slate-500">
                    {filteredTx.length} dari {transactions.length} catatan
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSeeAllOpen(false)}
                  className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-slate-500 shadow-sm"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="relative mb-2.5 shrink-0">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari catatan, dompet, atau kategori..."
                  className="w-full bg-white rounded-2xl pl-10 pr-4 py-2.5 text-xs font-medium shadow-sm focus:outline-none"
                />
              </div>

              <div className="flex gap-1.5 mb-3 shrink-0">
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
                          : undefined
                      }
                      className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition-all ${
                        active ? "shadow-sm" : "bg-white text-slate-500"
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              <div className="bg-white rounded-3xl p-4 shadow-sm overflow-y-auto divide-y divide-slate-100">
                {filteredTx.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">
                    Tidak ada transaksi yang cocok.
                  </p>
                ) : (
                  filteredTx.map((trx) => {
                    const visual = getCategoryVisual(trx.categories?.name);
                    const Icon = visual.icon;
                    const isIncome = trx.type === "income";
                    const walletObj = getWalletLabel(trx.wallet_id);
                    return (
                      <button
                        key={trx.id}
                        type="button"
                        onClick={() => {
                          setIsSeeAllOpen(false);
                          openTxDetail(trx);
                        }}
                        className="w-full flex items-center justify-between py-2.5 first:pt-0 last:pb-0 text-left active:opacity-70 transition-opacity"
                      >
                        <div className="flex items-center gap-3 min-w-0 pr-3">
                          <div
                            className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${visual.bg}`}
                          >
                            <Icon className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-800 leading-tight truncate">
                              {trx.note || trx.merchant || "Transaksi"}
                            </p>
                            <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                              {trx.categories?.name || "Umum"} ·{" "}
                              {walletObj?.name || "Dompet"} ·{" "}
                              {trx.transaction_date?.slice(0, 10) || "-"}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`text-sm font-extrabold tabular-nums shrink-0 ${
                            isIncome ? "text-[#16A34A]" : "text-slate-800"
                          }`}
                        >
                          {isIncome ? "+ " : "- "}
                          {formatRupiah(Math.abs(Number(trx.amount)))}
                        </span>
                      </button>
                    );
                  })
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
            className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-slate-900/40 backdrop-blur-[2px] lg:p-4"
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 32 }}
              style={{ backgroundColor: persona.bg }}
              className="w-full max-w-md rounded-t-3xl lg:rounded-3xl p-5 pb-8 lg:pb-6 shadow-2xl"
            >
              <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-4 shrink-0 lg:hidden" />
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-extrabold">
                  {isEditingTx ? "Edit Transaksi" : "Detail Transaksi"}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTx(null);
                    setIsEditingTx(false);
                  }}
                  className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-slate-500 shadow-sm"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isEditingTx ? (
                <form onSubmit={handleSaveEdit} className="space-y-3">
                  <div className="grid grid-cols-2 gap-1.5 bg-white p-1 rounded-2xl shadow-sm">
                    <button
                      type="button"
                      onClick={() => setEditType("expense")}
                      className={`py-2 rounded-xl text-xs font-bold ${
                        editType === "expense"
                          ? "bg-[#1E293B] text-white"
                          : "text-slate-500"
                      }`}
                    >
                      Pengeluaran
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditType("income")}
                      className={`py-2 rounded-xl text-xs font-bold ${
                        editType === "income"
                          ? "bg-emerald-600 text-white"
                          : "text-slate-500"
                      }`}
                    >
                      Pemasukan
                    </button>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1 px-1">
                      Nominal (Rp)
                    </label>
                    <div className="flex items-center bg-white rounded-2xl px-4 py-3 shadow-sm">
                      <span className="text-sm font-extrabold text-slate-400 mr-1.5">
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
                        className="w-full text-lg font-extrabold text-slate-800 focus:outline-none tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1 px-1">
                      Catatan
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={editNote}
                      onChange={(e) => setEditNote(e.target.value)}
                      className="w-full bg-white rounded-2xl px-4 py-3 text-sm font-bold shadow-sm focus:outline-none"
                    />
                  </div>

                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setIsEditingTx(false)}
                      className="flex-1 py-3 rounded-full bg-white text-slate-600 text-sm font-bold shadow-sm"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={savingEdit}
                      className="flex-1 py-3 rounded-full bg-[#1E293B] text-white text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {savingEdit ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Check className="w-4 h-4 text-[#FFC34D] stroke-[3]" />
                      )}
                      <span>Simpan</span>
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="bg-white rounded-3xl p-4 shadow-sm space-y-3 mb-4">
                    <div className="border-b border-slate-100 pb-3 flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-bold text-slate-400 uppercase">
                          Nominal
                        </p>
                        <p className="text-2xl font-extrabold tabular-nums">
                          {formatRupiah(Number(selectedTx.amount))}
                        </p>
                      </div>
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-extrabold uppercase text-slate-600">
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
                        borderColor: `${persona.accent}33`,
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
                          <p className="text-xs font-black text-slate-900 truncate">
                            {selectedTxWallet?.name || "Dompet Utama"}
                          </p>
                          <p className="text-[10px] font-semibold text-slate-500 capitalize truncate">
                            {selectedTxWallet?.type || "akun"}
                          </p>
                        </div>
                      </div>
                      {selectedTxWallet && (
                        <div className="text-right shrink-0">
                          <p className="text-[10px] font-semibold text-slate-400">
                            Saldo
                          </p>
                          <p className="text-xs font-extrabold text-slate-700 tabular-nums">
                            {hideBalance
                              ? "Rp ••••••"
                              : formatRupiah(selectedTxWallet.balance)}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="flex justify-between text-xs gap-4">
                      <span className="text-slate-400 inline-flex items-center gap-1.5 shrink-0">
                        <span>Catatan</span>
                        {selectedTxNote && (
                          <button
                            type="button"
                            onClick={() => void handleCopyNote(selectedTxNote)}
                            aria-label="Salin catatan"
                            className="text-slate-400 hover:text-slate-700"
                          >
                            {copiedNote ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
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
                      <span className="text-slate-400">Kategori</span>
                      <span className="font-bold">
                        {selectedTx.categories?.name || "Umum"}
                      </span>
                    </div>

                    <div className="flex justify-between text-xs">
                      <span className="text-slate-400">Tanggal</span>
                      <span className="font-bold tabular-nums">
                        {selectedTx.transaction_date?.slice(0, 10) || "-"}
                      </span>
                    </div>

                    {selectedTxItems.length > 1 && (
                      <div className="pt-2 border-t border-slate-100">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
                          Rincian Item ({selectedTxItems.length})
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {selectedTxItems.map((item, idx) => (
                            <span
                              key={`${item}-${idx}`}
                              className="rounded-xl bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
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
                      onClick={() => setIsEditingTx(true)}
                      className="py-3.5 rounded-full bg-white text-[#1E293B] text-sm font-extrabold shadow-sm flex items-center justify-center gap-2"
                    >
                      <Pencil className="w-4 h-4" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      disabled={deletingTx}
                      onClick={() => void handleDeleteTx(selectedTx)}
                      className="py-3.5 rounded-full bg-rose-50 text-rose-600 text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {deletingTx ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                      <span>Hapus</span>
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
            className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-slate-900/40 backdrop-blur-[2px] lg:p-4"
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 32 }}
              style={{ backgroundColor: persona.bg }}
              className="w-full max-w-md rounded-t-3xl lg:rounded-3xl p-5 pb-8 lg:pb-6 shadow-2xl"
            >
              <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-4 shrink-0 lg:hidden" />
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-extrabold">
                  Rincian Hemat Voucher
                </h2>
                <button
                  type="button"
                  onClick={() => setIsVoucherOpen(false)}
                  className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-slate-500 shadow-sm"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {voucherTxs.length === 0 ? (
                <div className="bg-white rounded-2xl p-5 text-center shadow-sm">
                  <p className="text-xs text-slate-500">
                    Belum ada penghematan voucher bulan ini. Gunakan fitur{" "}
                    <b>Scan Struk AI</b> agar diskon/voucher otomatis terhitung!
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {voucherTxs.map((t) => (
                    <div
                      key={t.id}
                      className="bg-white rounded-2xl p-3.5 shadow-sm flex items-center justify-between"
                    >
                      <p className="text-xs font-bold truncate pr-2">
                        {t.note || t.merchant || "Transaksi"}
                      </p>
                      <span className="text-xs font-extrabold text-[#16A34A] shrink-0 tabular-nums">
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