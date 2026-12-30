"use client";

import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  TrendingUp,
  TrendingDown,
  PiggyBank,
  Plus,
  Trash2,
  X,
  Check,
  Sparkles,
  Target,
  BarChart3,
  Bot,
  Loader2,
  Activity,
  CalendarClock,
  Receipt,
  CheckCircle2,
  Wifi,
  Zap,
  Tv,
  Music,
  Smartphone,
  ShieldCheck,
  Droplets,
  Wallet,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  History,
} from "lucide-react";
import BottomNav from "@/components/BottomNav";
import { usePersona } from "@/components/PersonaProvider";
import {
  DEFAULT_PERSONA,
  PERSONAS,
  type PersonaConfig,
  type PersonaId,
} from "@/lib/personas";
import { createClient } from "@/lib/supabase";
import {
  getRecentTransactions,
  getWallets,
  adjustWalletBalance,
} from "@/lib/transactions";

interface TxItem {
  id: string;
  type: "income" | "expense" | "transfer";
  amount: number;
  transaction_date: string;
  categories: { name: string } | null;
}

interface WalletItem {
  id: string;
  name: string;
  balance: number;
}

interface SavingGoal {
  id: string;
  title: string;
  target: number;
  current: number;
}

interface RecurringBill {
  id: string;
  name: string;
  amount: number;
  dueDay: number;
  lastPaidMonth: string | null;
}

interface AdvisorResult {
  summary: string;
  roast: string;
  tips: string[];
  source?: string;
}

interface CycleWindow {
  key: string; // YYYY-MM (anchor cycle key)
  label: string;
  rangeLabel: string;
  startKey: string; // YYYY-MM-DD
  endKey: string; // YYYY-MM-DD
}

interface MonthHistoryRow {
  cycle: CycleWindow;
  income: number;
  expense: number;
  net: number;
  txCount: number;
  expenseDeltaPct: number | null;
}

type BillBrandKey =
  | "spotify"
  | "netflix"
  | "youtube"
  | "disney"
  | "apple"
  | "pln"
  | "wifi"
  | "pdam"
  | "bpjs"
  | "telco"
  | "ewallet"
  | "default";

interface BillBrandMeta {
  key: BillBrandKey;
  label: string;
  bg: string;
  fg: string;
  badgeText?: string;
  icon:
    | "music"
    | "tv"
    | "wifi"
    | "zap"
    | "droplets"
    | "shield"
    | "phone"
    | "receipt";
}

const CYCLE_DAY_STORAGE_KEY = "rupitrack_cashflow_cycle_day_v1";

const resolveBillBrand = (name: string): BillBrandMeta => {
  const q = (name || "").toLowerCase().trim();

  if (q.includes("spotify")) {
    return { key: "spotify", label: "Spotify", bg: "#1DB954", fg: "#FFFFFF", icon: "music" };
  }
  if (q.includes("netflix")) {
    return { key: "netflix", label: "Netflix", bg: "#E50914", fg: "#FFFFFF", badgeText: "N", icon: "tv" };
  }
  if (q.includes("youtube") || q.includes("yt ")) {
    return { key: "youtube", label: "YouTube", bg: "#FF0000", fg: "#FFFFFF", icon: "tv" };
  }
  if (q.includes("disney") || q.includes("hotstar")) {
    return { key: "disney", label: "Disney+", bg: "#113CCF", fg: "#FFFFFF", badgeText: "D+", icon: "tv" };
  }
  if (q.includes("icloud") || q.includes("apple")) {
    return { key: "apple", label: "Apple", bg: "#111827", fg: "#FFFFFF", badgeText: "", icon: "receipt" };
  }
  if (q.includes("pln") || q.includes("listrik")) {
    return { key: "pln", label: "PLN", bg: "#F59E0B", fg: "#FFFFFF", icon: "zap" };
  }
  if (
    q.includes("wifi") ||
    q.includes("indihome") ||
    q.includes("biznet") ||
    q.includes("firstmedia") ||
    q.includes("myrepublic") ||
    q.includes("internet")
  ) {
    return { key: "wifi", label: "Internet / WiFi", bg: "#0EA5E9", fg: "#FFFFFF", icon: "wifi" };
  }
  if (q.includes("pdam") || q.includes("air")) {
    return { key: "pdam", label: "PDAM", bg: "#0284C7", fg: "#FFFFFF", icon: "droplets" };
  }
  if (q.includes("bpjs")) {
    return { key: "bpjs", label: "BPJS", bg: "#16A34A", fg: "#FFFFFF", icon: "shield" };
  }
  if (
    q.includes("telkomsel") ||
    q.includes("indosat") ||
    q.includes("xl") ||
    q.includes("smartfren") ||
    q.includes("pulsa") ||
    q.includes("kuota")
  ) {
    return { key: "telco", label: "Operator", bg: "#E11D48", fg: "#FFFFFF", icon: "phone" };
  }
  if (
    q.includes("gopay") ||
    q.includes("ovo") ||
    q.includes("dana") ||
    q.includes("shopeepay")
  ) {
    return { key: "ewallet", label: "E-Wallet", bg: "#2563EB", fg: "#FFFFFF", icon: "phone" };
  }

  return { key: "default", label: "Tagihan", bg: "#F1F5F9", fg: "#475569", icon: "receipt" };
};

function BillBrandBadge({
  name,
  isPaid = false,
  size = "md",
}: {
  name: string;
  isPaid?: boolean;
  size?: "sm" | "md";
}) {
  const brand = resolveBillBrand(name);
  const dim = size === "sm" ? "w-9 h-9 rounded-xl" : "w-11 h-11 rounded-2xl";

  const renderInnerIcon = () => {
    if (brand.badgeText) {
      return <span className="text-xs font-black tracking-tight leading-none">{brand.badgeText}</span>;
    }
    switch (brand.icon) {
      case "music":
        return <Music className="w-4 h-4 stroke-[2.5]" />;
      case "tv":
        return <Tv className="w-4 h-4 stroke-[2.5]" />;
      case "wifi":
        return <Wifi className="w-4 h-4 stroke-[2.5]" />;
      case "zap":
        return <Zap className="w-4 h-4 stroke-[2.5]" />;
      case "droplets":
        return <Droplets className="w-4 h-4 stroke-[2.5]" />;
      case "shield":
        return <ShieldCheck className="w-4 h-4 stroke-[2.5]" />;
      case "phone":
        return <Smartphone className="w-4 h-4 stroke-[2.5]" />;
      default:
        return <Receipt className="w-4 h-4 stroke-[2.25]" />;
    }
  };

  return (
    <div className="relative shrink-0">
      <div
        style={{ backgroundColor: brand.bg, color: brand.fg }}
        className={`${dim} flex items-center justify-center shadow-sm`}
      >
        {renderInnerIcon()}
      </div>
      {isPaid && (
        <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center ring-2 ring-white">
          <CheckCircle2 className="w-3 h-3 stroke-[3]" />
        </span>
      )}
    </div>
  );
}

const formatRupiah = (amount: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  })
    .format(amount)
    .replace("Rp", "Rp ");

const formatThousandsId = (raw: string) => {
  const digits = raw.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (!digits) return "";
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(Number(digits));
};

const parseThousandsId = (formatted: string) => {
  const digits = formatted.replace(/\D/g, "");
  return digits ? Number(digits) : 0;
};

const toLocalDateKey = (date: Date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const getTxLocalDateKey = (rawDate: string) => {
  if (!rawDate) return "";
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return rawDate.slice(0, 10);
  return toLocalDateKey(parsed);
};

const clampDayToMonth = (year: number, monthIndex0: number, day: number) => {
  const lastDay = new Date(year, monthIndex0 + 1, 0).getDate();
  return Math.min(Math.max(1, day), lastDay);
};

const formatShortDateId = (dateKey: string) => {
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return dateKey;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
};

const formatMonthTitleId = (yearMonth: string) => {
  const [y, m] = yearMonth.split("-").map(Number);
  if (!y || !m) return yearMonth;
  const dt = new Date(y, m - 1, 1);
  return dt.toLocaleDateString("id-ID", { month: "long", year: "numeric" });
};

const shiftYearMonth = (yearMonth: string, deltaMonths: number) => {
  const [y, m] = yearMonth.split("-").map(Number);
  const dt = new Date((y || 2026), (m || 1) - 1 + deltaMonths, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
};

const buildCycleWindow = (anchorYearMonth: string, startDay: number): CycleWindow => {
  const [y, m] = anchorYearMonth.split("-").map(Number);
  const year = y || 2026;
  const monthIdx = (m || 1) - 1;
  const safeStartDay = Math.min(Math.max(1, startDay), 28);

  if (safeStartDay === 1) {
    const startDate = new Date(year, monthIdx, 1);
    const endDate = new Date(year, monthIdx + 1, 0);
    const startKey = toLocalDateKey(startDate);
    const endKey = toLocalDateKey(endDate);
    return {
      key: anchorYearMonth,
      label: formatMonthTitleId(anchorYearMonth),
      rangeLabel: `${formatShortDateId(startKey)} – ${formatShortDateId(endKey)}`,
      startKey,
      endKey,
    };
  }

  const startDayClamped = clampDayToMonth(year, monthIdx - 1, safeStartDay);
  const startDate = new Date(year, monthIdx - 1, startDayClamped);

  const endDayClamped = clampDayToMonth(year, monthIdx, safeStartDay - 1);
  const endDate = new Date(year, monthIdx, endDayClamped);

  const startKey = toLocalDateKey(startDate);
  const endKey = toLocalDateKey(endDate);
  return {
    key: anchorYearMonth,
    label: `Siklus ${formatMonthTitleId(anchorYearMonth)}`,
    rangeLabel: `${formatShortDateId(startKey)} – ${formatShortDateId(endKey)}`,
    startKey,
    endKey,
  };
};

const getAnchorCycleForDate = (date: Date, startDay: number): string => {
  const safeStartDay = Math.min(Math.max(1, startDay), 28);
  if (safeStartDay === 1) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  }
  const shifted = new Date(
    date.getFullYear(),
    date.getMonth() + (date.getDate() >= safeStartDay ? 1 : 0),
    1
  );
  return `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, "0")}`;
};

const DEFAULT_GOALS: SavingGoal[] = [
  { id: "g-1", title: "Dana Darurat", target: 5000000, current: 1500000 },
  { id: "g-2", title: "Liburan Akhir Tahun", target: 2500000, current: 750000 },
];

const DEFAULT_BILLS: RecurringBill[] = [
  { id: "b-1", name: "Internet WiFi", amount: 350000, dueDay: 15, lastPaidMonth: null },
  { id: "b-2", name: "Spotify", amount: 54000, dueDay: 25, lastPaidMonth: null },
];

function PersonaBadge({ persona }: { persona: PersonaConfig }) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      style={{ backgroundColor: persona.accentSoft }}
      className="relative overflow-hidden w-9 h-9 rounded-full flex items-center justify-center text-lg shrink-0"
    >
      {persona.avatarSrc && !imgFailed ? (
        <img
          src={persona.avatarSrc}
          alt={persona.name}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span>{persona.mascotEmoji}</span>
      )}
    </div>
  );
}

export default function RencanaPage() {
  const personaCtx = usePersona();
  const rawPersona = personaCtx?.persona as
    | (Partial<PersonaConfig> & { id?: PersonaId })
    | undefined;
  const basePersona =
    rawPersona?.id && rawPersona.id in PERSONAS
      ? PERSONAS[rawPersona.id]
      : DEFAULT_PERSONA;

  const persona: PersonaConfig = {
    ...basePersona,
    ...rawPersona,
    bg: rawPersona?.bg || basePersona.bg,
    accent: rawPersona?.accent || basePersona.accent,
    accentSoft: rawPersona?.accentSoft || basePersona.accentSoft,
    accentText: rawPersona?.accentText || basePersona.accentText,
    heroFrom: rawPersona?.heroFrom || basePersona.heroFrom,
    heroTo: rawPersona?.heroTo || basePersona.heroTo,
    name: rawPersona?.name || basePersona.name,
    mascotLabel: rawPersona?.mascotLabel || basePersona.mascotLabel,
    mascotEmoji: rawPersona?.mascotEmoji || basePersona.mascotEmoji,
    avatarSrc: rawPersona?.avatarSrc || basePersona.avatarSrc,
  };

  const [transactions, setTransactions] = useState<TxItem[]>([]);
  const [wallets, setWallets] = useState<WalletItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [referenceCycleKey, setReferenceCycleKey] = useState("2026-12");
  const [referenceDateKey, setReferenceDateKey] = useState("2026-12-30");

  const [period, setPeriod] = useState<"cycle" | "all">("cycle");
  const [cycleStartDay, setCycleStartDay] = useState<number>(1);
  const [selectedCycleKey, setSelectedCycleKey] = useState<string>("");
  const [isCycleModalOpen, setIsCycleModalOpen] = useState(false);
  const [draftCycleDay, setDraftCycleDay] = useState<number>(1);

  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [expandedCycleKey, setExpandedCycleKey] = useState<string | null>(null);

  const [last7Days, setLast7Days] = useState<{ key: string; label: string }[]>([]);

  // AI Advisor state
  const [advisor, setAdvisor] = useState<AdvisorResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);

  // Target Tabungan (Goals)
  const [goals, setGoals] = useState<SavingGoal[]>([]);
  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
  const [goalTitle, setGoalTitle] = useState("");
  const [goalTarget, setGoalTarget] = useState("");
  const [goalCurrent, setGoalCurrent] = useState("");

  // Tagihan Rutin (Recurring Bills)
  const [bills, setBills] = useState<RecurringBill[]>([]);
  const [isBillModalOpen, setIsBillModalOpen] = useState(false);
  const [billName, setBillName] = useState("");
  const [billAmount, setBillAmount] = useState("");
  const [billDueDay, setBillDueDay] = useState("15");
  const [payingBill, setPayingBill] = useState<RecurringBill | null>(null);
  const [selectedWalletId, setSelectedWalletId] = useState("");
  const [isPaying, setIsPaying] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const loadData = useCallback(async () => {
    try {
      const [tx, walletList] = await Promise.all([
        getRecentTransactions(400),
        getWallets(),
      ]);
      setTransactions((tx as TxItem[]) || []);
      const mappedWallets = (walletList as WalletItem[]) || [];
      setWallets(mappedWallets);
      if (mappedWallets.length > 0) {
        setSelectedWalletId((prev) => prev || mappedWallets[0].id);
      }
    } catch (err) {
      console.error("Gagal memuat data rencana:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const now = new Date();
    let savedDay = 1;
    try {
      const raw = Number(localStorage.getItem(CYCLE_DAY_STORAGE_KEY) || "1");
      if (raw >= 1 && raw <= 28) savedDay = raw;
    } catch {
      savedDay = 1;
    }

    const currentAnchor = getAnchorCycleForDate(now, savedDay);
    setReferenceDateKey(toLocalDateKey(now));
    setReferenceCycleKey(currentAnchor);
    setCycleStartDay(savedDay);
    setDraftCycleDay(savedDay);
    setSelectedCycleKey(currentAnchor);

    const dayNames = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
    const days: { key: string; label: string }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      days.push({
        key: toLocalDateKey(d),
        label: i === 0 ? "Hari" : dayNames[d.getDay()],
      });
    }
    setLast7Days(days);

    loadData();

    try {
      const savedGoals = localStorage.getItem("rupitrack_goals");
      setGoals(savedGoals ? JSON.parse(savedGoals) : DEFAULT_GOALS);
    } catch {
      setGoals(DEFAULT_GOALS);
    }

    try {
      const savedBills = localStorage.getItem("rupitrack_bills");
      setBills(savedBills ? JSON.parse(savedBills) : DEFAULT_BILLS);
    } catch {
      setBills(DEFAULT_BILLS);
    }
  }, [loadData]);

  const persistGoals = (next: SavingGoal[]) => {
    setGoals(next);
    localStorage.setItem("rupitrack_goals", JSON.stringify(next));
  };

  const persistBills = (next: RecurringBill[]) => {
    setBills(next);
    localStorage.setItem("rupitrack_bills", JSON.stringify(next));
  };

  const activeCycle = useMemo(() => {
    const anchor = selectedCycleKey || referenceCycleKey;
    return buildCycleWindow(anchor, cycleStartDay);
  }, [selectedCycleKey, referenceCycleKey, cycleStartDay]);

  const scopedTx = useMemo(() => {
    if (period === "all") return transactions;
    return transactions.filter((t) => {
      const k = getTxLocalDateKey(t.transaction_date || "");
      return k >= activeCycle.startKey && k <= activeCycle.endKey;
    });
  }, [period, activeCycle, transactions]);

  const walletBalanceTotal = useMemo(
    () => wallets.reduce((acc, w) => acc + Number(w.balance || 0), 0),
    [wallets]
  );

  const totalIncome = useMemo(
    () =>
      scopedTx
        .filter((t) => t.type === "income")
        .reduce((acc, t) => acc + Number(t.amount), 0),
    [scopedTx]
  );

  const totalExpense = useMemo(
    () =>
      scopedTx
        .filter((t) => t.type === "expense")
        .reduce((acc, t) => acc + Number(t.amount), 0),
    [scopedTx]
  );

  const netCashflow = totalIncome - totalExpense;

  const savingsRatePct = useMemo(() => {
    if (totalIncome <= 0) return null;
    return Math.round(((totalIncome - totalExpense) / totalIncome) * 100);
  }, [totalIncome, totalExpense]);

  const monthHistory = useMemo<MonthHistoryRow[]>(() => {
    const anchorNow = selectedCycleKey || referenceCycleKey;
    const keys = Array.from({ length: 6 }, (_, i) => shiftYearMonth(anchorNow, -i));

    const rows = keys.map((key) => {
      const cycle = buildCycleWindow(key, cycleStartDay);
      const txs = transactions.filter((t) => {
        const dk = getTxLocalDateKey(t.transaction_date || "");
        return dk >= cycle.startKey && dk <= cycle.endKey;
      });
      const income = txs
        .filter((t) => t.type === "income")
        .reduce((a, t) => a + Number(t.amount), 0);
      const expense = txs
        .filter((t) => t.type === "expense")
        .reduce((a, t) => a + Number(t.amount), 0);
      return {
        cycle,
        income,
        expense,
        net: income - expense,
        txCount: txs.filter((t) => t.type !== "transfer").length,
        expenseDeltaPct: null as number | null,
      };
    });

    return rows.map((row, idx) => {
      const prev = rows[idx + 1];
      if (!prev || prev.expense <= 0) return row;
      const pct = Math.round(((row.expense - prev.expense) / prev.expense) * 100);
      return { ...row, expenseDeltaPct: pct };
    });
  }, [transactions, cycleStartDay, selectedCycleKey, referenceCycleKey]);

  const previewAnchor = useMemo(() => {
    const refDate = new Date(`${referenceDateKey}T12:00:00`);
    return selectedCycleKey || getAnchorCycleForDate(refDate, draftCycleDay);
  }, [selectedCycleKey, referenceDateKey, draftCycleDay]);

  const detectedBillBrand = useMemo(() => resolveBillBrand(billName), [billName]);

  const topCategories = useMemo(() => {
    const categoryMap = new Map<string, number>();
    scopedTx
      .filter((t) => t.type === "expense")
      .forEach((t) => {
        const name = t.categories?.name || "Umum";
        categoryMap.set(name, (categoryMap.get(name) || 0) + Number(t.amount));
      });
    return Array.from(categoryMap.entries())
      .map(([name, amount]) => ({
        name,
        amount,
        pct: totalExpense > 0 ? Math.round((amount / totalExpense) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);
  }, [scopedTx, totalExpense]);

  const chartData = useMemo(() => {
    const items = last7Days.map((d) => {
      const dayTx = transactions.filter(
        (t) => getTxLocalDateKey(t.transaction_date || "") === d.key
      );
      const income = dayTx
        .filter((t) => t.type === "income")
        .reduce((acc, t) => acc + Number(t.amount), 0);
      const expense = dayTx
        .filter((t) => t.type === "expense")
        .reduce((acc, t) => acc + Number(t.amount), 0);
      return { ...d, income, expense };
    });

    const maxVal = Math.max(1, ...items.map((i) => Math.max(i.income, i.expense)));
    return { items, maxVal };
  }, [last7Days, transactions]);

  const handleSaveCycleDay = (e: React.FormEvent) => {
    e.preventDefault();
    const safeDay = Math.min(Math.max(1, Number(draftCycleDay) || 1), 28);
    setCycleStartDay(safeDay);
    localStorage.setItem(CYCLE_DAY_STORAGE_KEY, String(safeDay));
    const refDate = new Date(`${referenceDateKey}T12:00:00`);
    const nextAnchor = getAnchorCycleForDate(refDate, safeDay);
    setReferenceCycleKey(nextAnchor);
    setSelectedCycleKey(nextAnchor);
    setExpandedCycleKey(nextAnchor);
    setPeriod("cycle");
    setIsCycleModalOpen(false);
    showToast(`Reset arus kas diatur tiap tanggal ${safeDay}.`);
  };

  const handleAnalyzeAI = async () => {
    setAnalyzing(true);
    try {
      const res = await fetch("/api/ai-advisor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          personaName: persona.name,
          personaTagline: persona.tagline,
          periodLabel:
            period === "all"
              ? "Semua Waktu"
              : `${activeCycle.label} (${activeCycle.rangeLabel})`,
          totalIncome,
          totalExpense,
          walletBalanceTotal,
          txIncome: totalIncome,
          topCategories,
          txCount: scopedTx.length,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal analisa");
      setAdvisor(data as AdvisorResult);
      showToast("Analisa AI selesai!");
    } catch {
      showToast("Gagal menghubungi AI Advisor.");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const targetNum = parseThousandsId(goalTarget);
    const currentNum = parseThousandsId(goalCurrent);
    if (!goalTitle.trim() || !targetNum || targetNum <= 0) {
      showToast("Isi nama target & nominal yang valid.");
      return;
    }
    const next: SavingGoal[] = [
      { id: `g-${Date.now()}`, title: goalTitle.trim(), target: targetNum, current: currentNum },
      ...goals,
    ];
    persistGoals(next);
    setGoalTitle("");
    setGoalTarget("");
    setGoalCurrent("");
    setIsGoalModalOpen(false);
    showToast("Target tabungan ditambahkan!");
  };

  const handleTopUpGoal = (id: string, amount: number) => {
    persistGoals(goals.map((g) => (g.id === id ? { ...g, current: g.current + amount } : g)));
    showToast(`+${formatRupiah(amount)} ditambahkan ke target!`);
  };

  const handleDeleteGoal = (id: string) => {
    persistGoals(goals.filter((g) => g.id !== id));
    showToast("Target tabungan dihapus.");
  };

  const handleAddBill = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseThousandsId(billAmount);
    const due = Math.min(31, Math.max(1, Number(billDueDay) || 1));
    if (!billName.trim() || !amt || amt <= 0) {
      showToast("Isi nama tagihan & nominal yang valid.");
      return;
    }
    const next: RecurringBill[] = [
      { id: `b-${Date.now()}`, name: billName.trim(), amount: amt, dueDay: due, lastPaidMonth: null },
      ...bills,
    ];
    persistBills(next);
    setBillName("");
    setBillAmount("");
    setBillDueDay("15");
    setIsBillModalOpen(false);
    showToast("Tagihan rutin ditambahkan!");
  };

  const handleDeleteBill = (id: string) => {
    persistBills(bills.filter((b) => b.id !== id));
    showToast("Tagihan rutin dihapus.");
  };

  const handleConfirmPayBill = async () => {
    if (!payingBill) return;
    const wallet = wallets.find((w) => w.id === selectedWalletId) || wallets[0];
    if (!wallet) {
      showToast("Tambahkan dompet dulu di tab Dompet.");
      return;
    }

    setIsPaying(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Silakan login terlebih dahulu.");

      const { error: txErr } = await supabase.from("transactions").insert({
        user_id: user.id,
        wallet_id: wallet.id,
        type: "expense",
        amount: payingBill.amount,
        note: `Bayar Tagihan: ${payingBill.name}`,
        source: "manual",
        transaction_date: new Date().toISOString(),
      });
      if (txErr) throw new Error(txErr.message);

      await adjustWalletBalance(wallet.id, -payingBill.amount);

      const nextBills = bills.map((b) =>
        b.id === payingBill.id ? { ...b, lastPaidMonth: activeCycle.key } : b
      );
      persistBills(nextBills);
      setPayingBill(null);
      showToast(`"${payingBill.name}" lunas & saldo dipotong!`);
      await loadData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Gagal membayar tagihan.");
    } finally {
      setIsPaying(false);
    }
  };

  return (
    <main
      style={{ backgroundColor: persona.bg }}
      className="min-h-screen px-4 pt-6 pb-28 text-[#1E293B] transition-colors duration-300"
    >
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="fixed top-5 left-1/2 -translate-x-1/2 z-50 bg-[#1E293B] text-white text-xs font-bold px-4 py-2.5 rounded-full shadow-lg flex items-center gap-2 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#FFC34D]" />
            <span>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header + Filter Periode */}
      <header className="flex items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <PersonaBadge persona={persona} />
          <div className="min-w-0">
            <h1 className="text-xl font-extrabold tracking-tight leading-none">Rencana</h1>
            <p className="text-[11px] text-slate-500 mt-0.5 truncate">
              {period === "all"
                ? "Semua riwayat arus kas"
                : `${activeCycle.label} • ${activeCycle.rangeLabel}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setDraftCycleDay(cycleStartDay);
              setIsCycleModalOpen(true);
            }}
            aria-label="Atur tanggal reset siklus"
            className="inline-flex items-center gap-1 bg-white px-2.5 py-1.5 rounded-full text-[11px] font-bold text-slate-600 shadow-sm active:scale-95"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Tgl {cycleStartDay}</span>
          </button>

          <div className="flex bg-white rounded-full p-1 shadow-sm">
            {(
              [
                { id: "cycle", label: "Siklus" },
                { id: "all", label: "Semua" },
              ] as const
            ).map((tab) => {
              const active = period === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPeriod(tab.id)}
                  style={active ? { backgroundColor: persona.accent, color: "#FFFFFF" } : undefined}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all ${
                    active ? "shadow-sm" : "text-slate-500"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Switcher Bulan / Siklus */}
      {period === "cycle" && (
        <div className="flex items-center justify-between bg-white/90 rounded-2xl px-3 py-2 mb-4 shadow-[0_2px_12px_rgba(30,41,59,0.03)]">
          <button
            type="button"
            onClick={() => setSelectedCycleKey((prev) => shiftYearMonth(prev, -1))}
            className="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center text-slate-700 active:scale-95"
            aria-label="Siklus sebelumnya"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="text-center">
            <p className="text-xs font-extrabold text-slate-800">{activeCycle.label}</p>
            <p className="text-[10px] text-slate-400">
              Periode {activeCycle.rangeLabel} • Reset tiap tgl {cycleStartDay}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSelectedCycleKey((prev) => shiftYearMonth(prev, 1))}
            className="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center text-slate-700 active:scale-95"
            aria-label="Siklus berikutnya"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Hero Ringkasan Cashflow */}
      <section
        style={{
          background: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
        }}
        className="rounded-3xl p-5 text-white shadow-md mb-4"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <p className="text-xs font-semibold text-white/90">
            Arus Kas Bersih • {period === "all" ? "Semua Waktu" : activeCycle.rangeLabel}
          </p>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-bold text-white/95 tabular-nums">
            <Wallet className="w-3 h-3" />
            Saldo Dompet: {formatRupiah(walletBalanceTotal)}
          </span>
        </div>

        <p className="text-2xl font-extrabold tracking-tight tabular-nums mt-1">
          {netCashflow >= 0 ? "+ " : "- "}
          {formatRupiah(Math.abs(netCashflow))}
        </p>

        {savingsRatePct !== null && (
          <p className="text-[11px] text-white/85 mt-1">
            Savings rate: <b>{savingsRatePct}%</b> dari uang masuk periode ini
          </p>
        )}

        <div className="grid grid-cols-2 gap-2.5 mt-4">
          <div className="bg-white/20 backdrop-blur-sm rounded-2xl p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-white/90">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Uang Masuk</span>
            </div>
            <p className="text-sm font-extrabold tabular-nums mt-1">
              {formatRupiah(totalIncome)}
            </p>
            <p className="text-[10px] text-white/80 mt-0.5">
              Transaksi income (excl. transfer)
            </p>
          </div>
          <div className="bg-white/20 backdrop-blur-sm rounded-2xl p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-white/90">
              <TrendingDown className="w-3.5 h-3.5" />
              <span>Uang Keluar</span>
            </div>
            <p className="text-sm font-extrabold tabular-nums mt-1">
              {formatRupiah(totalExpense)}
            </p>
            <p className="text-[10px] text-white/80 mt-0.5">
              Transaksi expense (excl. transfer)
            </p>
          </div>
        </div>

        {totalIncome === 0 && totalExpense > 0 && walletBalanceTotal > 0 && (
          <p className="text-[10px] text-white/85 mt-3 bg-slate-950/20 rounded-xl px-3 py-2">
            Belum ada catatan <b>income</b> di periode ini, sehingga arus kas bersih minus walau saldo dompet masih ada (mis. saldo awal / top-up di luar arus kas).
          </p>
        )}
      </section>

      {/* History Bulanan (1 Button di Kontainer + Detail Expand) */}
      <section className="bg-white rounded-3xl p-4 shadow-[0_4px_20px_rgba(30,41,59,0.04)] mb-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <History className="w-4 h-4 shrink-0" style={{ color: persona.accent }} />
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold leading-tight">History Bulan</h2>
              <p className="text-[10px] text-slate-400 truncate">
                {period === "all"
                  ? `${monthHistory.length} siklus tersedia`
                  : `Aktif: ${formatMonthTitleId(activeCycle.key)}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setIsHistoryOpen((prev) => {
                const next = !prev;
                if (next && !expandedCycleKey) {
                  setExpandedCycleKey(activeCycle.key);
                }
                return next;
              });
            }}
            style={{
              backgroundColor: persona.accentSoft,
              color: persona.accentText,
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold shrink-0 active:scale-95 transition-transform"
          >
            <span>{isHistoryOpen ? "Sembunyikan" : `Lihat (${monthHistory.length})`}</span>
            <ChevronRight
              className={`w-3.5 h-3.5 transition-transform duration-200 ${
                isHistoryOpen ? "rotate-90" : ""
              }`}
            />
          </button>
        </div>

        <AnimatePresence initial={false}>
          {isHistoryOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22 }}
              className="overflow-hidden"
            >
              <div className="space-y-2 pt-3">
                {monthHistory.map((row) => {
                  const isSelected =
                    period === "cycle" && row.cycle.key === activeCycle.key;
                  const isExpanded = expandedCycleKey === row.cycle.key;
                  const savingsRate =
                    row.income > 0
                      ? Math.round(((row.income - row.expense) / row.income) * 100)
                      : null;

                  return (
                    <div
                      key={row.cycle.key}
                      style={
                        isSelected
                          ? {
                              borderColor: persona.accent,
                              backgroundColor: persona.accentSoft,
                            }
                          : undefined
                      }
                      className={`rounded-2xl border transition-all overflow-hidden ${
                        isSelected ? "" : "bg-slate-50 border-slate-100"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedCycleKey((prev) =>
                            prev === row.cycle.key ? null : row.cycle.key
                          )
                        }
                        className="w-full text-left p-3 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-xs font-extrabold text-slate-800 truncate">
                              {formatMonthTitleId(row.cycle.key)}
                            </p>
                            {isSelected && (
                              <span
                                style={{ backgroundColor: persona.accent }}
                                className="text-[9px] font-extrabold text-white px-1.5 py-0.5 rounded-full"
                              >
                                Aktif
                              </span>
                            )}
                            {row.expenseDeltaPct !== null && (
                              <span
                                className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-full ${
                                  row.expenseDeltaPct <= 0
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-rose-100 text-rose-700"
                                }`}
                              >
                                {row.expenseDeltaPct > 0 ? "+" : ""}
                                {row.expenseDeltaPct}% keluar
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
                            {row.cycle.rangeLabel} • Net{" "}
                            <span
                              className={
                                row.net >= 0
                                  ? "text-emerald-600 font-bold"
                                  : "text-rose-600 font-bold"
                              }
                            >
                              {row.net >= 0 ? "+" : "-"}
                              {formatRupiah(Math.abs(row.net))}
                            </span>
                          </p>
                        </div>

                        <ChevronRight
                          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                            isExpanded ? "rotate-90" : ""
                          }`}
                        />
                      </button>

                      {isExpanded && (
                        <div className="px-3 pb-3 pt-1 border-t border-slate-200/60 space-y-2.5 text-[11px]">
                          <div className="grid grid-cols-2 gap-2">
                            <div className="bg-white/90 rounded-xl p-2">
                              <p className="text-[10px] text-slate-400">Uang Masuk</p>
                              <p className="font-extrabold text-emerald-600 tabular-nums">
                                {formatRupiah(row.income)}
                              </p>
                            </div>
                            <div className="bg-white/90 rounded-xl p-2">
                              <p className="text-[10px] text-slate-400">Uang Keluar</p>
                              <p className="font-extrabold text-slate-800 tabular-nums">
                                {formatRupiah(row.expense)}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center justify-between text-[10px] text-slate-500 px-0.5">
                            <span>{row.txCount} transaksi tercatat</span>
                            <span>
                              {savingsRate !== null
                                ? `Savings rate: ${savingsRate}%`
                                : "Belum ada income"}
                            </span>
                          </div>

                          {!isSelected && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCycleKey(row.cycle.key);
                                setPeriod("cycle");
                                showToast(
                                  `Fokus ke ${formatMonthTitleId(row.cycle.key)}`
                                );
                              }}
                              style={{ backgroundColor: persona.accent }}
                              className="w-full py-2 rounded-xl text-white text-[11px] font-bold active:scale-[0.99] transition-transform"
                            >
                              Gunakan Siklus Ini
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* AI Financial Advisor */}
      <section className="bg-white rounded-3xl p-4 shadow-[0_4px_20px_rgba(30,41,59,0.04)] mb-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div
              style={{ backgroundColor: persona.accentSoft, color: persona.accent }}
              className="w-8 h-8 rounded-xl flex items-center justify-center"
            >
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold leading-tight">AI Financial Advisor</h2>
              <p className="text-[10px] text-slate-400">Analisa & roast ala {persona.name}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAnalyzeAI}
            disabled={analyzing}
            style={{ backgroundColor: persona.accent }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-white text-[11px] font-bold shadow-sm active:scale-95 transition-transform disabled:opacity-60"
          >
            {analyzing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>{analyzing ? "Menganalisa..." : "Analisa"}</span>
          </button>
        </div>

        {advisor ? (
          <div className="space-y-2.5">
            <p className="text-xs text-slate-700 leading-relaxed">{advisor.summary}</p>
            {advisor.roast && (
              <div
                style={{ backgroundColor: persona.accentSoft, color: persona.accentText }}
                className="rounded-2xl p-3 text-xs font-bold"
              >
                “{advisor.roast}”
              </div>
            )}
            {advisor.tips.length > 0 && (
              <ul className="space-y-1.5 pt-1">
                {advisor.tips.map((tip, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-xs text-slate-600">
                    <Check
                      className="w-3.5 h-3.5 shrink-0 mt-0.5 stroke-[3]"
                      style={{ color: persona.accent }}
                    />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <p className="text-xs text-slate-400 text-center py-2">
            Tekan <b>Analisa</b> untuk melihat evaluasi pengeluaran & tips hemat otomatis dari AI.
          </p>
        )}
      </section>

      {/* Tagihan Rutin */}
      <section className="bg-white rounded-3xl p-4 shadow-[0_4px_20px_rgba(30,41,59,0.04)] mb-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <CalendarClock className="w-4 h-4" style={{ color: persona.accent }} />
            <h2 className="text-sm font-extrabold">Tagihan Rutin</h2>
          </div>
          <button
            type="button"
            onClick={() => setIsBillModalOpen(true)}
            style={{ backgroundColor: persona.accentSoft, color: persona.accentText }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold active:scale-95 transition-transform"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah</span>
          </button>
        </div>

        {bills.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-4">Belum ada tagihan rutin bulanan.</p>
        ) : (
          <div className="space-y-2.5">
            {bills.map((bill) => {
              const isPaid = Boolean(activeCycle.key && bill.lastPaidMonth === activeCycle.key);
              return (
                <div
                  key={bill.id}
                  className="rounded-2xl bg-slate-50 p-3 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <BillBrandBadge name={bill.name} isPaid={isPaid} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-800 truncate">{bill.name}</p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {formatRupiah(bill.amount)} • Tgl {bill.dueDay}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isPaid ? (
                      <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-600 text-[10px] font-extrabold">
                        Lunas
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPayingBill(bill)}
                        style={{ backgroundColor: persona.accent }}
                        className="px-3 py-1.5 rounded-full text-white text-[11px] font-bold shadow-sm active:scale-95 transition-transform"
                      >
                        Bayar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteBill(bill.id)}
                      className="text-slate-300 hover:text-rose-500 p-1"
                      aria-label="Hapus tagihan"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Chart Trend 7 Hari Terakhir */}
      <section className="bg-white rounded-3xl p-4 shadow-[0_4px_20px_rgba(30,41,59,0.04)] mb-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4" style={{ color: persona.accent }} />
            <h2 className="text-sm font-extrabold">Trend 7 Hari Terakhir</h2>
          </div>
          <div className="flex items-center gap-2.5 text-[10px] font-bold text-slate-500">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              Masuk
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: persona.accent }} />
              Keluar
            </span>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-2 items-end h-28 pt-2">
          {chartData.items.map((item) => {
            const incPct =
              item.income > 0 ? Math.max(12, Math.round((item.income / chartData.maxVal) * 100)) : 4;
            const expPct =
              item.expense > 0 ? Math.max(12, Math.round((item.expense / chartData.maxVal) * 100)) : 4;
            return (
              <div key={item.key} className="flex flex-col items-center justify-end h-full gap-1.5">
                <div className="flex items-end justify-center gap-1 w-full h-20">
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: `${incPct}%` }}
                    transition={{ duration: 0.45 }}
                    title={`Masuk: ${formatRupiah(item.income)}`}
                    className={`w-2 rounded-full ${item.income > 0 ? "bg-emerald-500" : "bg-slate-100"}`}
                  />
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: `${expPct}%` }}
                    transition={{ duration: 0.45 }}
                    title={`Keluar: ${formatRupiah(item.expense)}`}
                    style={item.expense > 0 ? { backgroundColor: persona.accent } : undefined}
                    className={`w-2 rounded-full ${item.expense > 0 ? "" : "bg-slate-100"}`}
                  />
                </div>
                <span className="text-[10px] font-bold text-slate-400">{item.label}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Top Kategori Pengeluaran */}
      <section className="bg-white rounded-3xl p-4 shadow-[0_4px_20px_rgba(30,41,59,0.04)] mb-4">
        <div className="flex items-center gap-2 mb-3">
          <BarChart3 className="w-4 h-4" style={{ color: persona.accent }} />
          <h2 className="text-sm font-extrabold">Top Kategori Pengeluaran</h2>
        </div>

        {loading ? (
          <p className="text-xs text-slate-400 py-4 text-center">Menghitung kategori...</p>
        ) : topCategories.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">
            Belum ada pengeluaran pada periode ini.
          </p>
        ) : (
          <div className="space-y-3">
            {topCategories.map((cat) => (
              <div key={cat.name}>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-bold text-slate-700">{cat.name}</span>
                  <span className="font-extrabold tabular-nums text-slate-800">
                    {formatRupiah(cat.amount)}{" "}
                    <span className="text-[10px] font-semibold text-slate-400">({cat.pct}%)</span>
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(cat.pct, 4)}%` }}
                    transition={{ duration: 0.5 }}
                    style={{ backgroundColor: persona.accent }}
                    className="h-full rounded-full"
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Target Tabungan */}
      <section className="bg-white rounded-3xl p-4 shadow-[0_4px_20px_rgba(30,41,59,0.04)]">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4" style={{ color: persona.accent }} />
            <h2 className="text-sm font-extrabold">Target Tabungan</h2>
          </div>
          <button
            type="button"
            onClick={() => setIsGoalModalOpen(true)}
            style={{ backgroundColor: persona.accentSoft, color: persona.accentText }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold active:scale-95 transition-transform"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah</span>
          </button>
        </div>

        {goals.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-4">
            Belum ada target. Yuk bikin target tabungan pertamamu!
          </p>
        ) : (
          <div className="space-y-3">
            {goals.map((g) => {
              const pct = Math.min(100, Math.round((g.current / g.target) * 100));
              return (
                <div key={g.id} className="rounded-2xl bg-slate-50 p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div
                        style={{ backgroundColor: persona.accentSoft, color: persona.accent }}
                        className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                      >
                        <PiggyBank className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-xs font-extrabold text-slate-800">{g.title}</p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {formatRupiah(g.current)} / {formatRupiah(g.target)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteGoal(g.id)}
                      className="text-slate-300 hover:text-rose-500 transition-colors p-1"
                      aria-label="Hapus target"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="w-full h-2 bg-white rounded-full overflow-hidden">
                    <div
                      style={{ width: `${pct}%`, backgroundColor: persona.accent }}
                      className="h-full rounded-full transition-all duration-300"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-0.5">
                    <span style={{ color: persona.accentText }} className="text-[11px] font-extrabold">
                      {pct}% tercapai
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleTopUpGoal(g.id, 50000)}
                        className="px-2 py-0.5 rounded-full bg-white text-[10px] font-bold text-slate-700 shadow-sm active:scale-95"
                      >
                        +50rb
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTopUpGoal(g.id, 100000)}
                        className="px-2 py-0.5 rounded-full bg-white text-[10px] font-bold text-slate-700 shadow-sm active:scale-95"
                      >
                        +100rb
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Modal Pengaturan Tanggal Reset Siklus */}
      <AnimatePresence>
        {isCycleModalOpen && (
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
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-extrabold">Reset Siklus Arus Kas</h2>
                <button
                  type="button"
                  onClick={() => setIsCycleModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-slate-500 shadow-sm"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSaveCycleDay} className="space-y-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1.5 px-1">
                    Mulai siklus baru setiap tanggal (1–28)
                  </label>
                  <select
                    value={draftCycleDay}
                    onChange={(e) => setDraftCycleDay(Number(e.target.value))}
                    className="w-full bg-white rounded-2xl px-4 py-3 text-sm font-bold shadow-sm focus:outline-none"
                  >
                    {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>
                        Tanggal {d} {d === 1 ? "(Awal bulan kalender)" : "(Siklus gajian/custom)"}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-500 mt-2 px-1">
                    Preview siklus aktif:{" "}
                    <b>{buildCycleWindow(previewAnchor, draftCycleDay).rangeLabel}</b>
                  </p>
                </div>

                <button
                  type="submit"
                  className="w-full py-3.5 rounded-full bg-[#1E293B] text-white text-sm font-extrabold flex items-center justify-center gap-2"
                >
                  <Check className="w-4 h-4 text-[#FFC34D] stroke-[3]" />
                  <span>Simpan Siklus</span>
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Tambah Tagihan Rutin */}
      <AnimatePresence>
        {isBillModalOpen && (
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
                <h2 className="text-base font-extrabold">Tagihan Rutin Baru</h2>
                <button
                  type="button"
                  onClick={() => setIsBillModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-slate-500 shadow-sm"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleAddBill} className="space-y-3.5">
                <div className="flex items-center gap-3 bg-white/80 rounded-2xl px-3.5 py-2.5 border border-slate-100">
                  <BillBrandBadge name={billName} size="md" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-slate-400 uppercase">Logo Terdeteksi</p>
                    <p className="text-xs font-extrabold text-slate-800 truncate">
                      {billName.trim() ? detectedBillBrand.label : "Ketik nama layanan (mis. Spotify)"}
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1 px-1">
                    Nama Tagihan / Layanan
                  </label>
                  <input
                    type="text"
                    value={billName}
                    onChange={(e) => setBillName(e.target.value)}
                    placeholder="Contoh: Spotify, Netflix, PLN, IndiHome"
                    className="w-full bg-white rounded-2xl px-4 py-3 text-sm font-bold shadow-sm focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1 px-1">
                    Nominal Tagihan (Rp)
                  </label>
                  <div className="flex items-center bg-white rounded-2xl px-4 py-3 shadow-sm">
                    <span className="text-sm font-extrabold text-slate-400 mr-1.5">Rp</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={billAmount}
                      onChange={(e) => setBillAmount(formatThousandsId(e.target.value))}
                      placeholder="0"
                      className="w-full text-sm font-bold text-slate-800 focus:outline-none tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1 px-1">
                    Tanggal Jatuh Tempo (1–31)
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={31}
                    value={billDueDay}
                    onChange={(e) => setBillDueDay(e.target.value)}
                    placeholder="15"
                    className="w-full bg-white rounded-2xl px-4 py-3 text-sm font-bold shadow-sm focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-3.5 rounded-full bg-[#1E293B] text-white text-sm font-extrabold flex items-center justify-center gap-2"
                >
                  <Check className="w-4 h-4 text-[#FFC34D] stroke-[3]" />
                  <span>Simpan Tagihan</span>
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Konfirmasi Bayar Tagihan */}
      <AnimatePresence>
        {payingBill && (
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
                <h2 className="text-base font-extrabold">Bayar Tagihan</h2>
                <button
                  type="button"
                  onClick={() => setPayingBill(null)}
                  className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-slate-500 shadow-sm"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="bg-white rounded-3xl p-4 shadow-sm mb-4 flex items-center gap-3">
                <BillBrandBadge name={payingBill.name} size="md" />
                <div>
                  <p className="text-xs font-bold text-slate-400">{payingBill.name}</p>
                  <p className="text-2xl font-extrabold tabular-nums mt-0.5">
                    {formatRupiah(payingBill.amount)}
                  </p>
                </div>
              </div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1.5 px-1">
                Pilih Dompet Pembayaran
              </label>
              <select
                value={selectedWalletId}
                onChange={(e) => setSelectedWalletId(e.target.value)}
                className="w-full bg-white rounded-2xl px-4 py-3 text-sm font-bold shadow-sm focus:outline-none mb-4"
              >
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({formatRupiah(Number(w.balance))})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={isPaying}
                onClick={handleConfirmPayBill}
                className="w-full py-3.5 rounded-full bg-[#1E293B] text-white text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {isPaying ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4 text-[#FFC34D] stroke-[3]" />
                )}
                <span>Konfirmasi & Catat</span>
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Tambah Target */}
      <AnimatePresence>
        {isGoalModalOpen && (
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
                <h2 className="text-base font-extrabold">Target Tabungan Baru</h2>
                <button
                  type="button"
                  onClick={() => setIsGoalModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-slate-500 shadow-sm"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleAddGoal} className="space-y-3.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1 px-1">
                    Nama Target Tabungan
                  </label>
                  <input
                    type="text"
                    value={goalTitle}
                    onChange={(e) => setGoalTitle(e.target.value)}
                    placeholder="Contoh: Dana Darurat, Beli iPhone"
                    className="w-full bg-white rounded-2xl px-4 py-3 text-sm font-bold shadow-sm focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1 px-1">
                    Nominal Target (Rp)
                  </label>
                  <div className="flex items-center bg-white rounded-2xl px-4 py-3 shadow-sm">
                    <span className="text-sm font-extrabold text-slate-400 mr-1.5">Rp</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={goalTarget}
                      onChange={(e) => setGoalTarget(formatThousandsId(e.target.value))}
                      placeholder="0"
                      className="w-full text-sm font-bold text-slate-800 focus:outline-none tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1 px-1">
                    Saldo Awal Terkumpul (Opsional)
                  </label>
                  <div className="flex items-center bg-white rounded-2xl px-4 py-3 shadow-sm">
                    <span className="text-sm font-extrabold text-slate-400 mr-1.5">Rp</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={goalCurrent}
                      onChange={(e) => setGoalCurrent(formatThousandsId(e.target.value))}
                      placeholder="0"
                      className="w-full text-sm font-bold text-slate-800 focus:outline-none tabular-nums"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full py-3.5 rounded-full bg-[#1E293B] text-white text-sm font-extrabold flex items-center justify-center gap-2"
                >
                  <Check className="w-4 h-4 text-[#FFC34D] stroke-[3]" />
                  <span>Simpan Target</span>
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <BottomNav onTransactionSaved={() => loadData()} />
    </main>
  );
}