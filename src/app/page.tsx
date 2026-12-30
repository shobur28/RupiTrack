"use client";

import React, {
  useEffect,
  useState,
  useCallback,
  useMemo,
  useRef,
} from "react";
import NotificationBellDrawer from "@/components/NotificationBellDrawer";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Eye,
  EyeOff,
  ChevronRight,
  Wallet,
  BarChart3,
  ArrowRight,
  Mic,
  PiggyBank,
  MoreHorizontal,
  PlusCircle,
  Utensils,
  Coffee,
  ShoppingBag,
  Car,
  Tag,
  Check,
  Sparkles,
  Landmark,
  CreditCard,
  X,
  Trash2,
  Loader2,
  Search,
  Pencil,
  AlertTriangle,
  Receipt,
} from "lucide-react";
import BottomNav from "@/components/BottomNav";
import { usePersona } from "@/components/PersonaProvider";
import { DEFAULT_PERSONA, PERSONAS } from "@/lib/personas";
import { createClient } from "@/lib/supabase";
import {
  getWallets,
  getRecentTransactions,
  getStreak,
  saveTransaction,
  adjustWalletBalance,
} from "@/lib/transactions";
import GamificationHud from "@/components/GamificationHud";
import SplitBillSheet from "@/components/SplitBillSheet";
import { playCatatSound } from "@/lib/catatSound";

const BUDGET_LS_KEY = "rupitrack_monthly_budget";
const DEFAULT_BUDGET_LIMIT = 1_000_000;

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

export default function BerandaPage() {
  const router = useRouter();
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
  const [isSplitOpen, setIsSplitOpen] = useState(false);
  const [currentMonthPrefix, setCurrentMonthPrefix] = useState("");

  // Gamification micro-celebration state
  const [celebrationKey, setCelebrationKey] = useState<string | number | null>(
    null
  );
  const [celebrationLabel, setCelebrationLabel] = useState<string | null>(null);

  // Smart Budget Alert state (terformat ribuan)
  const [budgetLimit, setBudgetLimit] = useState(DEFAULT_BUDGET_LIMIT);
  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);
  const [budgetInput, setBudgetInput] = useState(
    formatThousandsId(String(DEFAULT_BUDGET_LIMIT))
  );

  // Search & Filter state (See All)
  const [isSeeAllOpen, setIsSeeAllOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState<"all" | "expense" | "income">(
    "all"
  );

  // Edit Transaksi state (terformat ribuan)
  const [selectedTx, setSelectedTx] = useState<TransactionItem | null>(null);
  const [isEditingTx, setIsEditingTx] = useState(false);
  const [editAmount, setEditAmount] = useState("");
  const [editNote, setEditNote] = useState("");
  const [editType, setEditType] = useState<"income" | "expense">("expense");
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingTx, setDeletingTx] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isVoucherOpen, setIsVoucherOpen] = useState(false);
  const [isStreakOpen, setIsStreakOpen] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [persona.id]);

  useEffect(() => {
    setCurrentMonthPrefix(toLocalYearMonth(new Date()));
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

  const triggerCelebration = useCallback((label: string) => {
    setCelebrationLabel(label);
    setCelebrationKey(Date.now());
  }, []);

  useEffect(() => {
    try {
      const savedBudget = localStorage.getItem(BUDGET_LS_KEY);
      const parsed = savedBudget ? Number(savedBudget) : 0;
      if (Number.isFinite(parsed) && parsed > 0) {
        const rounded = Math.round(parsed);
        setBudgetLimit(rounded);
        setBudgetInput(formatThousandsId(String(rounded)));
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const loadData = useCallback(async () => {
    setCurrentMonthPrefix(toLocalYearMonth(new Date()));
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

  const monthlyExpense = useMemo(
    () =>
      transactions
        .filter(
          (t) =>
            t.type === "expense" &&
            (!currentMonthPrefix ||
              toTxYearMonth(t.transaction_date) === currentMonthPrefix)
        )
        .reduce((acc, t) => acc + Number(t.amount || 0), 0),
    [transactions, currentMonthPrefix]
  );

  const budgetPct = useMemo(
    () =>
      budgetLimit > 0 ? Math.round((monthlyExpense / budgetLimit) * 100) : 0,
    [monthlyExpense, budgetLimit]
  );

  const latestFiveTx = useMemo(() => transactions.slice(0, 5), [transactions]);

  const filteredTx = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((t) => {
      const matchType = filterType === "all" || t.type === filterType;
      const matchQuery =
        !q ||
        (t.note || "").toLowerCase().includes(q) ||
        (t.merchant || "").toLowerCase().includes(q) ||
        (t.categories?.name || "").toLowerCase().includes(q);
      return matchType && matchQuery;
    });
  }, [transactions, filterType, searchQuery]);

  const handleMascotTap = () => {
    const tip = persona.tips[Math.floor(Math.random() * persona.tips.length)];
    showToast(`${persona.mascotLabel}: "${tip}"`);
  };

  const openTxDetail = (tx: TransactionItem) => {
    setSelectedTx(tx);
    setIsEditingTx(false);
    setEditAmount(formatThousandsId(String(Math.round(Number(tx.amount || 0)))));
    setEditNote((tx.note || tx.merchant || "").slice(0, 120));
    setEditType(tx.type === "income" ? "income" : "expense");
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
      triggerCelebration("Transaksi diupdate & saldo sinkron.");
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

      const targetWallet = tx.wallet_id
        ? wallets.find((w) => w.id === tx.wallet_id)
        : undefined;
      if (targetWallet && tx.type !== "transfer") {
        const refund =
          tx.type === "income" ? -Number(tx.amount) : Number(tx.amount);
        await adjustWalletBalance(targetWallet.id, refund);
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

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseThousandsId(budgetInput);
    if (!val || val <= 0) {
      showToast("Masukkan batas budget yang valid.");
      return;
    }
    setBudgetLimit(val);
    setBudgetInput(formatThousandsId(String(val)));
    try {
      localStorage.setItem(BUDGET_LS_KEY, String(val));
    } catch {
      // ignore storage errors
    }
    setIsBudgetModalOpen(false);
    showToast("Batas budget bulanan diperbarui!");
  };

  const handleRecordSplitShare = async (payload: {
    title: string;
    amount: number;
    merchant?: string;
  }) => {
    if (wallets.length === 0) {
      playCatatSound("error", { personaId: persona.id, streakDays });
      showToast("Tambahkan minimal 1 dompet dulu di tab Dompet.");
      return;
    }

    const safeAmount = Math.round(Number(payload.amount));
    if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
      playCatatSound("error", { personaId: persona.id, streakDays });
      showToast("Nominal split bill tidak valid.");
      return;
    }

    try {
      await saveTransaction(
        {
          type: "expense",
          amount: safeAmount,
          note: payload.title.trim().slice(0, 120) || "Split Bill",
          merchant: payload.merchant?.trim().slice(0, 80),
          category: "Makanan & Minuman",
          source: "manual",
          wallet_id: wallets[0].id,
        },
        wallets[0].id
      );
      playCatatSound("coin_drop", { personaId: persona.id, streakDays });
      showToast(`Porsi split bill ${formatRupiah(safeAmount)} tercatat!`);
      triggerCelebration("Split bill tercatat & saldo tersinkron.");
      setIsSplitOpen(false);
      await loadData();
    } catch (err: unknown) {
      playCatatSound("error", { personaId: persona.id, streakDays });
      showToast(
        err instanceof Error ? err.message : "Gagal mencatat porsi split bill."
      );
    }
  };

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
                  <span>Insight</span>
                  <ArrowRight className="w-3 h-3 text-slate-500" />
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    playCatatSound("tap", { personaId: persona.id, streakDays });
                    setIsSplitOpen(true);
                  }}
                  className="inline-flex items-center gap-1 bg-white px-3 py-1.5 rounded-full text-xs font-semibold shadow-[0_4px_16px_rgba(30,41,59,0.04)] active:scale-95 transition-transform"
                >
                  <Receipt className="w-3.5 h-3.5 text-slate-600" />
                  <span>Split Bill</span>
                </button>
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

          {/* Grid 4 Aksi Cepat */}
          <motion.section
            variants={cardVariants}
            className="bg-white rounded-3xl p-4 shadow-[0_4px_20px_rgba(30,41,59,0.04)]"
          >
            <div className="grid grid-cols-4 gap-2">
              <Link
                href="/dompet"
                className="flex flex-col items-center gap-2 active:scale-90 transition-transform"
              >
                <div className="w-12 h-12 rounded-2xl bg-[#2ECC71] text-white flex items-center justify-center shadow-sm">
                  <PlusCircle className="w-6 h-6" />
                </div>
                <span className="text-[11px] font-semibold text-slate-700 text-center leading-tight">
                  Isi Saldo
                </span>
              </Link>

              <motion.button
                whileTap={{ scale: 0.88 }}
                type="button"
                onClick={() => setTriggerCatat((n) => n + 1)}
                className="flex flex-col items-center gap-2"
              >
                <div className="w-12 h-12 rounded-2xl bg-[#8E6CEF] text-white flex items-center justify-center shadow-sm">
                  <Mic className="w-6 h-6" />
                </div>
                <span className="text-[11px] font-semibold text-slate-700 text-center leading-tight">
                  Catat Suara
                </span>
              </motion.button>

              <Link
                href="/rencana"
                className="flex flex-col items-center gap-2 active:scale-90 transition-transform"
              >
                <div
                  style={{ backgroundColor: persona.accent }}
                  className="w-12 h-12 rounded-2xl text-white flex items-center justify-center shadow-sm"
                >
                  <PiggyBank className="w-6 h-6" />
                </div>
                <span className="text-[11px] font-semibold text-slate-700 text-center leading-tight">
                  Nabung
                </span>
              </Link>

              <Link
                href="/profil"
                className="flex flex-col items-center gap-2 active:scale-90 transition-transform"
              >
                <div className="w-12 h-12 rounded-2xl bg-[#FFC34D] text-white flex items-center justify-center shadow-sm">
                  <MoreHorizontal className="w-6 h-6" />
                </div>
                <span className="text-[11px] font-semibold text-slate-700 text-center leading-tight">
                  Lainnya
                </span>
              </Link>
            </div>
          </motion.section>

          {/* Merged Gamification HUD */}
          <motion.div variants={cardVariants}>
            <GamificationHud
              personaId={persona.id}
              personaName={persona.name}
              mascotEmoji={persona.mascotEmoji}
              heroFrom={persona.heroFrom}
              heroTo={persona.heroTo}
              accentColor={persona.accent}
              accentSoft={persona.accentSoft}
              transactions={transactions}
              monthlyBudget={budgetLimit}
              initialStreakDays={streakDays}
              celebrationKey={celebrationKey}
              celebrationLabel={celebrationLabel}
              onOpenStreakDetail={() => setIsStreakOpen(true)}
              onQuestAction={(action) => {
                if (action === "wallet") {
                  router.push("/dompet");
                  return;
                }
                if (action === "receipt") {
                  setTriggerCatat((n) => n + 1);
                  return;
                }
                setSearchQuery("");
                setFilterType("expense");
                setIsSeeAllOpen(true);
              }}
            />
          </motion.div>
        </div>

        {/* Kolom Kanan (5/12 di desktop) */}
        <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-7">
          {/* Card Smart Budget Alert & Pengeluaran */}
          <motion.div variants={cardVariants}>
            <button
              type="button"
              onClick={() => {
                setBudgetInput(formatThousandsId(String(budgetLimit)));
                setIsBudgetModalOpen(true);
              }}
              className={`w-full text-left rounded-3xl p-4 shadow-[0_4px_20px_rgba(30,41,59,0.04)] active:scale-[0.98] transition-all ${
                budgetPct >= 100
                  ? "bg-rose-50 border border-rose-200"
                  : budgetPct >= 80
                    ? "bg-amber-50 border border-amber-200"
                    : "bg-white"
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div
                    style={
                      budgetPct < 80
                        ? {
                            borderColor: persona.accentSoft,
                            borderTopColor: persona.accent,
                            color: persona.accent,
                          }
                        : undefined
                    }
                    className={`w-11 h-11 rounded-full border-4 flex items-center justify-center text-xs font-extrabold tabular-nums ${
                      budgetPct >= 100
                        ? "border-rose-200 border-t-rose-500 text-rose-600"
                        : budgetPct >= 80
                          ? "border-amber-200 border-t-amber-500 text-amber-600"
                          : ""
                    }`}
                  >
                    {budgetPct}%
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      Pengeluaran bulan ini:
                    </p>
                    <p className="text-lg font-extrabold tabular-nums">
                      {hideBalance ? (
                        "Rp ••••••"
                      ) : (
                        <AnimatedRupiah value={monthlyExpense} />
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Landmark className="w-4 h-4" />
                  </div>
                  <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                    <CreditCard className="w-4 h-4" />
                  </div>
                </div>
              </div>

              {budgetPct >= 80 && (
                <div
                  className={`mt-3 pt-2.5 border-t flex items-center gap-2 text-[11px] font-bold ${
                    budgetPct >= 100
                      ? "border-rose-200 text-rose-600"
                      : "border-amber-200 text-amber-700"
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {budgetPct >= 100
                      ? `Pengeluaran sudah melewati budget ${formatRupiah(budgetLimit)}!`
                      : `Sudah ${budgetPct}% dari budget ${formatRupiah(budgetLimit)}. Yuk rem dikit!`}
                  </span>
                </div>
              )}
            </button>
          </motion.div>

          {/* Card Transaksi Terakhir (maks 5) */}
          <motion.section
            variants={cardVariants}
            className="bg-white rounded-3xl p-4 shadow-[0_4px_20px_rgba(30,41,59,0.04)]"
          >
            <div className="flex items-center justify-between mb-3">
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
                  className="inline-flex items-center gap-1 text-xs font-bold active:opacity-70 transition-opacity"
                >
                  <span>See All ({transactions.length})</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <span className="text-xs font-semibold text-slate-400">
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
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            {trx.categories?.name || "Umum"}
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
                  placeholder="Cari catatan, merchant, atau kategori..."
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
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              {trx.categories?.name || "Umum"} •{" "}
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
              <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-4 lg:hidden" />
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
                    <div className="border-b border-slate-100 pb-3">
                      <p className="text-[11px] font-bold text-slate-400 uppercase">
                        Nominal
                      </p>
                      <p className="text-2xl font-extrabold tabular-nums">
                        {formatRupiah(Number(selectedTx.amount))}
                      </p>
                    </div>
                    <div className="flex justify-between text-xs gap-4">
                      <span className="text-slate-400">Catatan</span>
                      <span className="font-bold text-right">
                        {selectedTx.note || selectedTx.merchant || "-"}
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
                      <span className="font-bold">
                        {selectedTx.transaction_date?.slice(0, 10) || "-"}
                      </span>
                    </div>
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

      {/* Modal Atur Budget Bulanan */}
      <AnimatePresence>
        {isBudgetModalOpen && (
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
              <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-4 lg:hidden" />
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-extrabold">
                  Atur Batas Budget Bulanan
                </h2>
                <button
                  type="button"
                  onClick={() => setIsBudgetModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-slate-500 shadow-sm"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSaveBudget} className="space-y-3">
                <div className="flex items-center bg-white rounded-2xl px-4 py-3.5 shadow-sm">
                  <span className="text-sm font-extrabold text-slate-400 mr-1.5">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={budgetInput}
                    onChange={(e) =>
                      setBudgetInput(formatThousandsId(e.target.value))
                    }
                    placeholder="0"
                    className="w-full text-xl font-extrabold text-slate-800 focus:outline-none tabular-nums"
                  />
                </div>
                <p className="text-[11px] text-slate-500 px-1">
                  Peringatan otomatis muncul di Beranda saat pengeluaran
                  mencapai <b>80%</b> dan <b>100%</b>.
                </p>
                <button
                  type="submit"
                  className="w-full py-3.5 rounded-full bg-[#1E293B] text-white text-sm font-extrabold"
                >
                  Simpan Budget
                </button>
              </form>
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
              <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-4 lg:hidden" />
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

      {/* Modal Info Streak */}
      <AnimatePresence>
        {isStreakOpen && (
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
              className="w-full max-w-md rounded-t-3xl lg:rounded-3xl p-5 pb-8 lg:pb-6 shadow-2xl text-center"
            >
              <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-4 lg:hidden" />
              <motion.div
                animate={{ scale: [1, 1.12, 1], rotate: [-5, 5, -5] }}
                transition={{ duration: 1.6, repeat: Infinity }}
                style={{
                  background: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
                }}
                className="w-16 h-16 rounded-3xl flex items-center justify-center text-3xl mx-auto mb-3 shadow-md"
              >
                🔥
              </motion.div>
              <h2 className="text-xl font-extrabold">
                {streakDays} Hari Streak!
              </h2>
              <p className="text-xs text-slate-500 mt-1 mb-5">
                {persona.streakDoneText}
              </p>
              <button
                type="button"
                onClick={() => setIsStreakOpen(false)}
                className="w-full py-3 rounded-full bg-[#1E293B] text-white text-sm font-extrabold"
              >
                Oke, Lanjut!
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <SplitBillSheet
        open={isSplitOpen}
        onClose={() => setIsSplitOpen(false)}
        personaId={persona.id}
        accentColor={persona.accent}
        accentSoft={persona.accentSoft}
        streakDays={streakDays}
        onRecordMyShare={handleRecordSplitShare}
      />

      <BottomNav
        openCatatSignal={triggerCatat}
        streakDays={streakDays}
        onTransactionSaved={() => {
          triggerCelebration("Transaksi baru tersimpan! Cek pace & quest.");
          void loadData();
        }}
      />
    </motion.main>
  );
}