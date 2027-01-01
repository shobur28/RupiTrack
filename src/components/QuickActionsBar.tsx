"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeftRight,
  Target,
  CalendarClock,
  Sparkles,
  X,
  Check,
  Loader2,
  Plus,
  Pencil,
  Trash2,
  Zap,
  Music,
  Wifi,
  Droplets,
  CreditCard,
  Tv,
  Smartphone,
  Shield,
  Receipt,
  RotateCcw,
  Coins,
} from "lucide-react";
import { createClient } from "@/lib/supabase";
import { adjustWalletBalance, saveTransaction } from "@/lib/transactions";
import { usePersona } from "@/components/PersonaProvider";
import { DEFAULT_PERSONA, PERSONAS } from "@/lib/personas";

interface WalletItem {
  id: string;
  name: string;
  balance: number;
}

interface TopCategoryItem {
  category: string;
  amount: number;
  pct: number;
}

interface QuickActionsBarProps {
  wallets: WalletItem[];
  monthlyBudget: number;
  monthlyExpense: number;
  topCategories?: TopCategoryItem[];
  onDone?: (msg: string) => void;
  onRefresh?: () => void;
}

type BillTypeKey =
  | "pln"
  | "spotify"
  | "internet"
  | "water"
  | "loan"
  | "streaming"
  | "telco"
  | "insurance"
  | "general";

interface RecurringBill {
  id: string;
  title: string;
  amount: number;
  dueDay: number;
  category: string;
  walletId: string;
  type: BillTypeKey;
  typeOverride?: boolean;
  lastPaidPeriod?: string;
}

interface SavingsGoal {
  id: string;
  title: string;
  targetAmount: number;
  savedAmount: number;
  targetDate?: string;
  walletId: string;
}

const BILLS_LS_KEY = "rupitrack_recurring_bills_v1";
const GOALS_LS_KEY = "rupitrack_goals_v1";

const BILL_TYPE_META: Record<
  BillTypeKey,
  {
    label: string;
    defaultCategory: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeLight: string;
    badgeDark: string;
  }
> = {
  pln: {
    label: "Listrik PLN",
    defaultCategory: "Tagihan",
    icon: Zap,
    badgeLight: "bg-amber-50 text-amber-600 border-amber-200/70",
    badgeDark: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  },
  spotify: {
    label: "Musik / Spotify",
    defaultCategory: "Hiburan",
    icon: Music,
    badgeLight: "bg-emerald-50 text-emerald-600 border-emerald-200/70",
    badgeDark: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  },
  internet: {
    label: "Internet & WiFi",
    defaultCategory: "Tagihan",
    icon: Wifi,
    badgeLight: "bg-sky-50 text-sky-600 border-sky-200/70",
    badgeDark: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  },
  water: {
    label: "Air / PDAM",
    defaultCategory: "Tagihan",
    icon: Droplets,
    badgeLight: "bg-cyan-50 text-cyan-600 border-cyan-200/70",
    badgeDark: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
  },
  loan: {
    label: "Cicilan",
    defaultCategory: "Cicilan",
    icon: CreditCard,
    badgeLight: "bg-rose-50 text-rose-600 border-rose-200/70",
    badgeDark: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  },
  streaming: {
    label: "Streaming / TV",
    defaultCategory: "Hiburan",
    icon: Tv,
    badgeLight: "bg-purple-50 text-purple-600 border-purple-200/70",
    badgeDark: "bg-purple-500/15 text-purple-300 border-purple-500/30",
  },
  telco: {
    label: "Pulsa & Paket",
    defaultCategory: "Komunikasi",
    icon: Smartphone,
    badgeLight: "bg-indigo-50 text-indigo-600 border-indigo-200/70",
    badgeDark: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
  },
  insurance: {
    label: "Asuransi / BPJS",
    defaultCategory: "Kesehatan",
    icon: Shield,
    badgeLight: "bg-teal-50 text-teal-600 border-teal-200/70",
    badgeDark: "bg-teal-500/15 text-teal-300 border-teal-500/30",
  },
  general: {
    label: "Tagihan Rutin",
    defaultCategory: "Tagihan",
    icon: Receipt,
    badgeLight: "bg-slate-100 text-slate-700 border-slate-200",
    badgeDark: "bg-slate-800 text-slate-300 border-slate-700",
  },
};

function detectBillType(title: string): BillTypeKey {
  const q = title.toLowerCase();
  if (/\b(pln|listrik|token|kwh)\b/.test(q)) return "pln";
  if (/\b(spotify|apple music|youtube music|joox)\b/.test(q)) return "spotify";
  if (/\b(wifi|internet|indihome|biznet|myrepublic|fiber|isp)\b/.test(q))
    return "internet";
  if (/\b(pdam|air|pam)\b/.test(q)) return "water";
  if (/\b(cicilan|kpr|kredit|angsuran|leasing|paylater|spaylater)\b/.test(q))
    return "loan";
  if (/\b(netflix|disney|vidio|viu|hbo|prime|wetv|iqiyi|streaming)\b/.test(q))
    return "streaming";
  if (/\b(pulsa|kuota|paket data|telkomsel|indosat|xl|smartfren|tri)\b/.test(q))
    return "telco";
  if (/\b(bpjs|asuransi|polis|proteksi|kesehatan)\b/.test(q)) return "insurance";
  return "general";
}

const DEFAULT_BILLS: RecurringBill[] = [
  {
    id: "bill-pln",
    title: "Tagihan PLN Pascabayar",
    amount: 350_000,
    dueDay: 20,
    category: "Tagihan",
    walletId: "",
    type: "pln",
  },
  {
    id: "bill-spotify",
    title: "Tagihan Spotify Duo",
    amount: 71_490,
    dueDay: 5,
    category: "Hiburan",
    walletId: "",
    type: "spotify",
  },
  {
    id: "bill-wifi",
    title: "Internet Rumah Fiber",
    amount: 320_000,
    dueDay: 15,
    category: "Tagihan",
    walletId: "",
    type: "internet",
  },
];

const DEFAULT_GOALS: SavingsGoal[] = [
  {
    id: "goal-emergency",
    title: "Dana Darurat",
    targetAmount: 10_000_000,
    savedAmount: 2_500_000,
    targetDate: "2027-08-01",
    walletId: "",
  },
  {
    id: "goal-gear",
    title: "Upgrade Gear & Setup",
    targetAmount: 3_500_000,
    savedAmount: 1_150_000,
    targetDate: "2027-04-01",
    walletId: "",
  },
];

const formatRupiah = (n: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  })
    .format(Number.isFinite(n) ? n : 0)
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

const toLocalYearMonth = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

const toLocalDateString = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;

export default function QuickActionsBar({
  wallets,
  monthlyBudget,
  monthlyExpense,
  topCategories = [],
  onDone,
  onRefresh,
}: QuickActionsBarProps) {
  const { personaId, persona: ctxPersona } = usePersona();
  const persona =
    (personaId && personaId in PERSONAS ? PERSONAS[personaId] : ctxPersona) ??
    DEFAULT_PERSONA;
  const isDark = Boolean(persona.isDark);

  const [activeModal, setActiveModal] = useState<
    null | "transfer" | "goals" | "ai" | "bills"
  >(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Transfer state
  const [fromWalletId, setFromWalletId] = useState("");
  const [toWalletId, setToWalletId] = useState("");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferNote, setTransferNote] = useState("");

  // Target Impian state
  const [goals, setGoals] = useState<SavingsGoal[]>(DEFAULT_GOALS);
  const [isGoalFormOpen, setIsGoalFormOpen] = useState(false);
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [goalTitle, setGoalTitle] = useState("");
  const [goalTargetAmount, setGoalTargetAmount] = useState("");
  const [goalSavedAmount, setGoalSavedAmount] = useState("");
  const [goalTargetDate, setGoalTargetDate] = useState("");
  const [goalWalletId, setGoalWalletId] = useState("");
  const [confirmDeleteGoalId, setConfirmDeleteGoalId] = useState<string | null>(
    null
  );
  const [contributingGoalId, setContributingGoalId] = useState<string | null>(
    null
  );
  const [customTopupGoalId, setCustomTopupGoalId] = useState<string | null>(null);
  const [customTopupAmount, setCustomTopupAmount] = useState("");

  // AI Advice state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiAdvice, setAiAdvice] = useState<{
    headline: string;
    summary: string;
    tips: string[];
    actionItem: string;
  } | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);

  // Pembayaran Rutin state
  const [bills, setBills] = useState<RecurringBill[]>(DEFAULT_BILLS);
  const [isBillFormOpen, setIsBillFormOpen] = useState(false);
  const [editingBillId, setEditingBillId] = useState<string | null>(null);
  const [billTitle, setBillTitle] = useState("");
  const [billAmount, setBillAmount] = useState("");
  const [billDueDay, setBillDueDay] = useState("10");
  const [billCategory, setBillCategory] = useState("Tagihan");
  const [billWalletId, setBillWalletId] = useState("");
  const [billTypeMode, setBillTypeMode] = useState<"auto" | BillTypeKey>("auto");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [payingBillId, setPayingBillId] = useState<string | null>(null);

  const [currentPeriod, setCurrentPeriod] = useState("");
  const [todayDay, setTodayDay] = useState(1);

  useEffect(() => {
    const now = new Date();
    setCurrentPeriod(toLocalYearMonth(now));
    setTodayDay(now.getDate());
  }, []);

  useEffect(() => {
    try {
      const rawBills = localStorage.getItem(BILLS_LS_KEY);
      if (rawBills) {
        const parsed = JSON.parse(rawBills) as RecurringBill[];
        if (Array.isArray(parsed) && parsed.length > 0) setBills(parsed);
      }
      const rawGoals = localStorage.getItem(GOALS_LS_KEY);
      if (rawGoals) {
        const parsed = JSON.parse(rawGoals) as SavingsGoal[];
        if (Array.isArray(parsed) && parsed.length > 0) setGoals(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const persistBills = useCallback((next: RecurringBill[]) => {
    setBills(next);
    try {
      localStorage.setItem(BILLS_LS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, []);

  const persistGoals = useCallback((next: SavingsGoal[]) => {
    setGoals(next);
    try {
      localStorage.setItem(GOALS_LS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, []);

  const walletMap = useMemo(() => {
    const map = new Map<string, WalletItem>();
    for (const w of wallets) map.set(w.id, w);
    return map;
  }, [wallets]);

  const detectedPreviewType = useMemo<BillTypeKey>(() => {
    if (billTypeMode !== "auto") return billTypeMode;
    return detectBillType(billTitle);
  }, [billTitle, billTypeMode]);

  const remainingBudget = Math.max(0, monthlyBudget - monthlyExpense);
  const budgetRatio =
    monthlyBudget > 0
      ? Math.min(100, Math.round((monthlyExpense / monthlyBudget) * 100))
      : 0;

  const totalGoalSaved = useMemo(
    () => goals.reduce((acc, g) => acc + Number(g.savedAmount || 0), 0),
    [goals]
  );

  const totalGoalTarget = useMemo(
    () => goals.reduce((acc, g) => acc + Number(g.targetAmount || 0), 0),
    [goals]
  );

  const sortedBills = useMemo(() => {
    return [...bills].sort((a, b) => {
      const aPaid = currentPeriod && a.lastPaidPeriod === currentPeriod ? 1 : 0;
      const bPaid = currentPeriod && b.lastPaidPeriod === currentPeriod ? 1 : 0;
      if (aPaid !== bPaid) return aPaid - bPaid;
      const aDist =
        a.dueDay >= todayDay ? a.dueDay - todayDay : a.dueDay + 31 - todayDay;
      const bDist =
        b.dueDay >= todayDay ? b.dueDay - todayDay : b.dueDay + 31 - todayDay;
      return aDist - bDist;
    });
  }, [bills, currentPeriod, todayDay]);

  const unpaidTotal = useMemo(
    () =>
      bills
        .filter((b) => !currentPeriod || b.lastPaidPeriod !== currentPeriod)
        .reduce((acc, b) => acc + Number(b.amount || 0), 0),
    [bills, currentPeriod]
  );

  const surfaceStyle: React.CSSProperties = useMemo(
    () => ({
      backgroundColor: persona.surface,
      borderColor: persona.border,
      color: persona.textPrimary,
    }),
    [persona.border, persona.surface, persona.textPrimary]
  );

  const elevatedStyle: React.CSSProperties = useMemo(
    () => ({
      backgroundColor: persona.surfaceElevated,
      borderColor: persona.border,
      color: persona.textPrimary,
    }),
    [persona.border, persona.surfaceElevated, persona.textPrimary]
  );

  const heroCtaStyle: React.CSSProperties = useMemo(
    () => ({
      backgroundImage: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
      color: persona.heroText,
    }),
    [persona.heroFrom, persona.heroText, persona.heroTo]
  );

  const errorBannerClass = isDark
    ? "text-xs font-bold text-rose-300 bg-rose-950/60 border border-rose-800/60 rounded-2xl px-3 py-2"
    : "text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-2xl px-3 py-2";

  const openTransfer = () => {
    setErrorMsg(null);
    const first = wallets[0]?.id ?? "";
    const second = wallets[1]?.id ?? wallets[0]?.id ?? "";
    setFromWalletId(first);
    setToWalletId(second);
    setTransferAmount("");
    setTransferNote("");
    setActiveModal("transfer");
  };

  const openGoals = () => {
    setErrorMsg(null);
    setConfirmDeleteGoalId(null);
    setCustomTopupGoalId(null);
    setIsGoalFormOpen(false);
    setEditingGoalId(null);
    setActiveModal("goals");
  };

  const openAddGoalForm = () => {
    setErrorMsg(null);
    setEditingGoalId(null);
    setGoalTitle("");
    setGoalTargetAmount("");
    setGoalSavedAmount("0");
    setGoalTargetDate("");
    setGoalWalletId(wallets[0]?.id ?? "");
    setIsGoalFormOpen(true);
  };

  const openEditGoalForm = (goal: SavingsGoal) => {
    setErrorMsg(null);
    setEditingGoalId(goal.id);
    setGoalTitle(goal.title);
    setGoalTargetAmount(
      formatThousandsId(String(Math.round(goal.targetAmount)))
    );
    setGoalSavedAmount(formatThousandsId(String(Math.round(goal.savedAmount))));
    setGoalTargetDate(goal.targetDate || "");
    setGoalWalletId(
      goal.walletId && walletMap.has(goal.walletId)
        ? goal.walletId
        : wallets[0]?.id ?? ""
    );
    setIsGoalFormOpen(true);
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const title = goalTitle.trim();
    const targetAmount = parseThousandsId(goalTargetAmount);
    const savedAmount = parseThousandsId(goalSavedAmount);
    const resolvedWalletId =
      goalWalletId && walletMap.has(goalWalletId)
        ? goalWalletId
        : wallets[0]?.id ?? "";

    if (!title) {
      setErrorMsg("Isi nama target impian dulu, misal: Dana Darurat.");
      return;
    }
    if (targetAmount <= 0) {
      setErrorMsg("Nominal target harus lebih dari 0.");
      return;
    }

    if (editingGoalId) {
      persistGoals(
        goals.map((g) =>
          g.id === editingGoalId
            ? {
                ...g,
                title,
                targetAmount,
                savedAmount,
                targetDate: goalTargetDate || undefined,
                walletId: resolvedWalletId,
              }
            : g
        )
      );
      onDone?.(`Target "${title}" diperbarui.`);
    } else {
      const nextGoal: SavingsGoal = {
        id: `goal-${Date.now()}`,
        title,
        targetAmount,
        savedAmount,
        targetDate: goalTargetDate || undefined,
        walletId: resolvedWalletId,
      };
      persistGoals([nextGoal, ...goals]);
      onDone?.(`Target impian "${title}" ditambahkan.`);
    }

    setIsGoalFormOpen(false);
    setEditingGoalId(null);
  };

  const handleDeleteGoal = (id: string) => {
    const target = goals.find((g) => g.id === id);
    persistGoals(goals.filter((g) => g.id !== id));
    setConfirmDeleteGoalId(null);
    onDone?.(`Target "${target?.title || "Impian"}" dihapus.`);
  };

  const handleContributeGoal = async (goal: SavingsGoal, amount: number) => {
    if (!amount || amount <= 0) {
      setErrorMsg("Nominal nabung harus lebih dari 0.");
      return;
    }
    const walletId =
      goal.walletId && walletMap.has(goal.walletId)
        ? goal.walletId
        : wallets[0]?.id;
    if (!walletId) {
      setErrorMsg("Tambahkan dompet dulu di menu Dompet sebelum nabung.");
      return;
    }

    const wallet = walletMap.get(walletId);
    if (wallet && Number(wallet.balance) < amount) {
      setErrorMsg(`Saldo ${wallet.name} tidak mencukupi.`);
      return;
    }

    setContributingGoalId(goal.id);
    setErrorMsg(null);
    try {
      const now = new Date();
      await adjustWalletBalance(walletId, -amount);
      await saveTransaction(
        {
          type: "transfer",
          amount,
          category: "Tabungan",
          merchant: goal.title,
          note: `Target Impian: ${goal.title}`,
          source: "manual",
          voucher_saved: 0,
          transaction_date: toLocalDateString(now),
        },
        walletId
      );

      persistGoals(
        goals.map((g) =>
          g.id === goal.id
            ? { ...g, walletId, savedAmount: Number(g.savedAmount || 0) + amount }
            : g
        )
      );

      setCustomTopupGoalId(null);
      setCustomTopupAmount("");
      onDone?.(
        `Nabung ${formatRupiah(amount)} untuk "${goal.title}" tercatat!`
      );
      onRefresh?.();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal mencatat tabungan target."
      );
    } finally {
      setContributingGoalId(null);
    }
  };

  const openBills = () => {
    setErrorMsg(null);
    setConfirmDeleteId(null);
    setIsBillFormOpen(false);
    setEditingBillId(null);
    setActiveModal("bills");
  };

  const openAddBillForm = () => {
    setErrorMsg(null);
    setEditingBillId(null);
    setBillTitle("");
    setBillAmount("");
    setBillDueDay("10");
    setBillCategory("Tagihan");
    setBillWalletId(wallets[0]?.id ?? "");
    setBillTypeMode("auto");
    setIsBillFormOpen(true);
  };

  const openEditBillForm = (bill: RecurringBill) => {
    setErrorMsg(null);
    setEditingBillId(bill.id);
    setBillTitle(bill.title);
    setBillAmount(formatThousandsId(String(Math.round(bill.amount))));
    setBillDueDay(String(bill.dueDay));
    setBillCategory(bill.category || BILL_TYPE_META[bill.type].defaultCategory);
    setBillWalletId(
      bill.walletId && walletMap.has(bill.walletId)
        ? bill.walletId
        : wallets[0]?.id ?? ""
    );
    setBillTypeMode(bill.typeOverride ? bill.type : "auto");
    setIsBillFormOpen(true);
  };

  const handleSaveBill = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const title = billTitle.trim();
    const amount = parseThousandsId(billAmount);
    const dueDay = Math.min(31, Math.max(1, Number(billDueDay) || 1));

    if (!title) {
      setErrorMsg("Isi judul tagihan dulu, misal: Tagihan Spotify.");
      return;
    }
    if (amount <= 0) {
      setErrorMsg("Nominal tagihan harus lebih dari 0.");
      return;
    }

    const resolvedType =
      billTypeMode === "auto" ? detectBillType(title) : billTypeMode;
    const resolvedWalletId =
      billWalletId && walletMap.has(billWalletId)
        ? billWalletId
        : wallets[0]?.id ?? "";

    if (editingBillId) {
      persistBills(
        bills.map((b) =>
          b.id === editingBillId
            ? {
                ...b,
                title,
                amount,
                dueDay,
                category:
                  billCategory.trim() ||
                  BILL_TYPE_META[resolvedType].defaultCategory,
                walletId: resolvedWalletId,
                type: resolvedType,
                typeOverride: billTypeMode !== "auto",
              }
            : b
        )
      );
      onDone?.(`Tagihan "${title}" diperbarui.`);
    } else {
      const nextBill: RecurringBill = {
        id: `bill-${Date.now()}`,
        title,
        amount,
        dueDay,
        category:
          billCategory.trim() || BILL_TYPE_META[resolvedType].defaultCategory,
        walletId: resolvedWalletId,
        type: resolvedType,
        typeOverride: billTypeMode !== "auto",
      };
      persistBills([nextBill, ...bills]);
      onDone?.(`Pembayaran rutin "${title}" ditambahkan.`);
    }

    setIsBillFormOpen(false);
    setEditingBillId(null);
  };

  const handleDeleteBill = (id: string) => {
    const target = bills.find((b) => b.id === id);
    persistBills(bills.filter((b) => b.id !== id));
    setConfirmDeleteId(null);
    onDone?.(`Tagihan "${target?.title || "Rutin"}" dihapus.`);
  };

  const handlePayBill = async (bill: RecurringBill) => {
    const walletId =
      bill.walletId && walletMap.has(bill.walletId)
        ? bill.walletId
        : wallets[0]?.id;
    if (!walletId) {
      setErrorMsg("Tambahkan dompet dulu di menu Dompet sebelum bayar tagihan.");
      return;
    }

    setPayingBillId(bill.id);
    setErrorMsg(null);
    try {
      const now = new Date();
      const paidPeriod = toLocalYearMonth(now);
      const walletName = walletMap.get(walletId)?.name || "Dompet";
      await saveTransaction(
        {
          type: "expense",
          amount: bill.amount,
          category: bill.category || BILL_TYPE_META[bill.type].defaultCategory,
          merchant: BILL_TYPE_META[bill.type].label,
          note: `${bill.title} (Rutin tgl ${bill.dueDay})`,
          source: "manual",
          voucher_saved: 0,
          transaction_date: toLocalDateString(now),
        },
        walletId
      );

      setCurrentPeriod(paidPeriod);
      persistBills(
        bills.map((b) =>
          b.id === bill.id ? { ...b, walletId, lastPaidPeriod: paidPeriod } : b
        )
      );

      onDone?.(
        `Tagihan "${bill.title}" (${formatRupiah(bill.amount)}) tercatat dari ${walletName}!`
      );
      onRefresh?.();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal mencatat pembayaran tagihan."
      );
    } finally {
      setPayingBillId(null);
    }
  };

  const handleToggleBillPaidStatus = (bill: RecurringBill) => {
    const period = currentPeriod || toLocalYearMonth(new Date());
    const isPaid = bill.lastPaidPeriod === period;
    persistBills(
      bills.map((b) =>
        b.id === bill.id
          ? { ...b, lastPaidPeriod: isPaid ? undefined : period }
          : b
      )
    );
    onDone?.(
      isPaid
        ? `Status bayar "${bill.title}" direset ke belum bayar.`
        : `"${bill.title}" ditandai sudah bayar bulan ini.`
    );
  };

  const requestAiAdvice = useCallback(async () => {
    aiAbortRef.current?.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;
    setAiLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/ai-advice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          personaName: persona.name,
          monthlyBudget,
          monthlyExpense,
          remainingBudget,
          budgetRatio,
          totalBalance: wallets.reduce((a, w) => a + Number(w.balance || 0), 0),
          walletCount: wallets.length,
          topCategories,
          unpaidRecurringBills: unpaidTotal,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Gagal memuat AI Advice.");
      setAiAdvice(data);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      const fallbackTip =
        budgetRatio >= 85
          ? "Pengeluaran sudah menyentuh batas aman. Pakai mode hemat & tunda belanja non-primer."
          : "Arus kas masih sehat. Alokasikan sisa budget ke target impian atau pos rutin.";
      setAiAdvice({
        headline:
          budgetRatio >= 85 ? "Rem Pengeluaran Dulu" : "Ritme Kas Terjaga",
        summary: `Terpakai ${budgetRatio}% dari budget (${formatRupiah(
          monthlyExpense
        )} / ${formatRupiah(monthlyBudget)}). Tagihan rutin belum bayar: ${formatRupiah(
          unpaidTotal
        )}.`,
        tips: [
          fallbackTip,
          topCategories[0]
            ? `Kategori terbesar: ${topCategories[0].category} (${topCategories[0].pct}%).`
            : "Catat transaksi harian agar pola pengeluaran terbaca.",
        ],
        actionItem: "Cek Pembayaran Rutin sebelum belanja impulsif.",
      });
    } finally {
      setAiLoading(false);
    }
  }, [
    persona.name,
    monthlyBudget,
    monthlyExpense,
    remainingBudget,
    budgetRatio,
    wallets,
    topCategories,
    unpaidTotal,
  ]);

  const openAiAdvice = () => {
    setErrorMsg(null);
    setActiveModal("ai");
    void requestAiAdvice();
  };

  useEffect(() => {
    return () => aiAbortRef.current?.abort();
  }, []);

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const amount = parseThousandsId(transferAmount);
    if (!fromWalletId || !toWalletId) {
      setErrorMsg("Pilih dompet asal dan tujuan.");
      return;
    }
    if (fromWalletId === toWalletId) {
      setErrorMsg("Dompet asal dan tujuan tidak boleh sama.");
      return;
    }
    if (amount <= 0) {
      setErrorMsg("Nominal transfer harus lebih dari 0.");
      return;
    }
    const srcWallet = wallets.find((w) => w.id === fromWalletId);
    const dstWallet = wallets.find((w) => w.id === toWalletId);
    if (!srcWallet || !dstWallet) return;
    if (Number(srcWallet.balance) < amount) {
      setErrorMsg(`Saldo ${srcWallet.name} tidak mencukupi.`);
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Silakan login terlebih dahulu.");

      await adjustWalletBalance(srcWallet.id, -amount);
      await adjustWalletBalance(dstWallet.id, amount);

      const note =
        transferNote.trim() ||
        `Pindah Kas: ${srcWallet.name} -> ${dstWallet.name}`;
      await saveTransaction(
        {
          type: "transfer",
          amount,
          category: "Transfer",
          merchant: dstWallet.name,
          note,
          source: "manual",
          voucher_saved: 0,
          transaction_date: toLocalDateString(new Date()),
        },
        srcWallet.id
      );

      setActiveModal(null);
      onDone?.(
        `Berhasil pindah kas ${formatRupiah(amount)} ke ${dstWallet.name}!`
      );
      onRefresh?.();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal pindah kas.");
    } finally {
      setSubmitting(false);
    }
  };

  const actions = [
    {
      key: "transfer",
      label: "Pindah Kas",
      icon: ArrowLeftRight,
      bg: "bg-[#FF7A45] text-white",
      onClick: openTransfer,
    },
    {
      key: "goals",
      label: "Target Impian",
      icon: Target,
      bg: "bg-[#8E6CEF] text-white",
      onClick: openGoals,
    },
    {
      key: "ai",
      label: "AI Advice",
      icon: Sparkles,
      bg: "bg-[#0EA5E9] text-white",
      onClick: openAiAdvice,
    },
    {
      key: "bills",
      label: "Pembayaran Rutin",
      icon: CalendarClock,
      bg: "bg-[#F59E0B] text-white",
      onClick: openBills,
    },
  ];

  const PreviewIcon = BILL_TYPE_META[detectedPreviewType].icon;

  return (
    <>
      <div
        style={surfaceStyle}
        className="grid grid-cols-4 gap-2 border rounded-3xl p-3 shadow-[0_4px_20px_rgba(30,41,59,0.04)] transition-colors duration-300"
      >
        {actions.map((act) => {
          const Icon = act.icon;
          return (
            <motion.button
              key={act.key}
              whileTap={{ scale: 0.92 }}
              type="button"
              onClick={act.onClick}
              className="relative flex flex-col items-center justify-center gap-1.5 py-2 px-1 rounded-2xl hover:opacity-90 transition-opacity"
            >
              {act.key === "bills" && unpaidTotal > 0 && (
                <span
                  style={{ borderColor: persona.surface }}
                  className="absolute top-1.5 right-2.5 w-2 h-2 rounded-full bg-rose-500 ring-2"
                />
              )}
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shadow-sm ${act.bg}`}
              >
                <Icon className="w-4 h-4" />
              </div>
              <span
                style={{ color: persona.textSecondary }}
                className="text-[10px] font-bold leading-tight text-center line-clamp-1"
              >
                {act.label}
              </span>
            </motion.button>
          );
        })}
      </div>

      <AnimatePresence>
        {activeModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-slate-950/55 backdrop-blur-[2px] lg:p-4"
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 32 }}
              style={{
                backgroundColor: persona.bg,
                borderColor: persona.border,
                color: persona.textPrimary,
              }}
              className="w-full max-w-md lg:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl lg:rounded-3xl border p-5 pb-8 lg:pb-6 shadow-2xl transition-colors duration-300"
            >
              <div
                style={{ backgroundColor: persona.border }}
                className="w-10 h-1 rounded-full mx-auto mb-4 lg:hidden"
              />

              {/* Modal Transfer */}
              {activeModal === "transfer" && (
                <>
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <span
                        style={{
                          backgroundColor: persona.accentSoft,
                          color: persona.accent,
                        }}
                        className="w-8 h-8 rounded-xl flex items-center justify-center"
                      >
                        <ArrowLeftRight className="w-4 h-4" />
                      </span>
                      <div>
                        <h3 className="text-base font-extrabold">Pindah Kas</h3>
                        <p
                          style={{ color: persona.textMuted }}
                          className="text-[11px]"
                        >
                          Transfer saldo antar dompet tanpa mengurangi total aset.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      style={surfaceStyle}
                      className="w-8 h-8 rounded-full border flex items-center justify-center shadow-sm"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <form onSubmit={handleTransferSubmit} className="space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label
                          style={{ color: persona.textMuted }}
                          className="block text-[11px] font-bold mb-1"
                        >
                          Dari Dompet
                        </label>
                        <select
                          value={fromWalletId}
                          onChange={(e) => setFromWalletId(e.target.value)}
                          style={surfaceStyle}
                          className="w-full rounded-2xl border px-3 py-2.5 text-xs font-bold shadow-sm focus:outline-none"
                        >
                          {wallets.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.name} ({formatRupiah(w.balance)})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label
                          style={{ color: persona.textMuted }}
                          className="block text-[11px] font-bold mb-1"
                        >
                          Ke Dompet
                        </label>
                        <select
                          value={toWalletId}
                          onChange={(e) => setToWalletId(e.target.value)}
                          style={surfaceStyle}
                          className="w-full rounded-2xl border px-3 py-2.5 text-xs font-bold shadow-sm focus:outline-none"
                        >
                          {wallets.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.name} ({formatRupiah(w.balance)})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label
                        style={{ color: persona.textMuted }}
                        className="block text-[11px] font-bold mb-1"
                      >
                        Nominal (Rp)
                      </label>
                      <div
                        style={surfaceStyle}
                        className="flex items-center rounded-2xl border px-4 py-3 shadow-sm"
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
                          value={transferAmount}
                          onChange={(e) =>
                            setTransferAmount(formatThousandsId(e.target.value))
                          }
                          placeholder="0"
                          className="w-full bg-transparent text-base font-extrabold tabular-nums focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        style={{ color: persona.textMuted }}
                        className="block text-[11px] font-bold mb-1"
                      >
                        Catatan (Opsional)
                      </label>
                      <input
                        type="text"
                        value={transferNote}
                        onChange={(e) => setTransferNote(e.target.value)}
                        placeholder="mis. Top up e-wallet harian"
                        style={surfaceStyle}
                        className="w-full rounded-2xl border px-4 py-2.5 text-xs font-semibold shadow-sm focus:outline-none"
                      />
                    </div>

                    {errorMsg && <p className={errorBannerClass}>{errorMsg}</p>}

                    <button
                      type="submit"
                      disabled={submitting}
                      style={heroCtaStyle}
                      className="w-full py-3.5 rounded-full text-sm font-extrabold flex items-center justify-center gap-2 shadow-md disabled:opacity-50"
                    >
                      {submitting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Check className="w-4 h-4 text-[#FFC34D]" />
                      )}
                      <span>Konfirmasi Pindah Kas</span>
                    </button>
                  </form>
                </>
              )}

              {/* Modal Target Impian */}
              {activeModal === "goals" && (
                <>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span
                        style={{
                          backgroundColor: persona.accentSoft,
                          color: persona.accent,
                        }}
                        className="w-8 h-8 rounded-xl flex items-center justify-center"
                      >
                        <Target className="w-4 h-4" />
                      </span>
                      <div>
                        <h3 className="text-base font-extrabold">Target Impian</h3>
                        <p
                          style={{ color: persona.textMuted }}
                          className="text-[11px]"
                        >
                          Terkumpul <b>{formatRupiah(totalGoalSaved)}</b> /{" "}
                          {formatRupiah(totalGoalTarget)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={openAddGoalForm}
                        style={heroCtaStyle}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-extrabold shadow-sm active:scale-95"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Target</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveModal(null)}
                        style={surfaceStyle}
                        className="w-8 h-8 rounded-full border flex items-center justify-center shadow-sm"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {errorMsg && (
                    <p className={`${errorBannerClass} mb-3`}>{errorMsg}</p>
                  )}

                  {isGoalFormOpen && (
                    <form
                      onSubmit={handleSaveGoal}
                      style={surfaceStyle}
                      className="rounded-3xl border p-4 shadow-sm space-y-3 mb-3"
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-black">
                          {editingGoalId
                            ? "Edit Target Impian"
                            : "Tambah Target Impian"}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setIsGoalFormOpen(false);
                            setEditingGoalId(null);
                          }}
                          style={{ color: persona.textMuted }}
                          className="text-[11px] font-bold hover:opacity-80"
                        >
                          Batal
                        </button>
                      </div>

                      <div>
                        <label
                          style={{ color: persona.textMuted }}
                          className="block text-[11px] font-bold mb-1"
                        >
                          Nama Target
                        </label>
                        <input
                          type="text"
                          required
                          value={goalTitle}
                          onChange={(e) => setGoalTitle(e.target.value)}
                          placeholder="mis. Dana Darurat, Liburan Bali, Ban Mobil"
                          style={elevatedStyle}
                          className="w-full border rounded-2xl px-3.5 py-2.5 text-xs font-bold focus:outline-none"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label
                            style={{ color: persona.textMuted }}
                            className="block text-[11px] font-bold mb-1"
                          >
                            Target Nominal (Rp)
                          </label>
                          <div
                            style={elevatedStyle}
                            className="flex items-center border rounded-2xl px-3 py-2.5"
                          >
                            <span
                              style={{ color: persona.textMuted }}
                              className="text-xs font-extrabold mr-1"
                            >
                              Rp
                            </span>
                            <input
                              type="text"
                              required
                              inputMode="numeric"
                              value={goalTargetAmount}
                              onChange={(e) =>
                                setGoalTargetAmount(
                                  formatThousandsId(e.target.value)
                                )
                              }
                              placeholder="5.000.000"
                              className="w-full bg-transparent text-xs font-extrabold tabular-nums focus:outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            style={{ color: persona.textMuted }}
                            className="block text-[11px] font-bold mb-1"
                          >
                            Sudah Terkumpul (Rp)
                          </label>
                          <div
                            style={elevatedStyle}
                            className="flex items-center border rounded-2xl px-3 py-2.5"
                          >
                            <span
                              style={{ color: persona.textMuted }}
                              className="text-xs font-extrabold mr-1"
                            >
                              Rp
                            </span>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={goalSavedAmount}
                              onChange={(e) =>
                                setGoalSavedAmount(
                                  formatThousandsId(e.target.value)
                                )
                              }
                              placeholder="0"
                              className="w-full bg-transparent text-xs font-extrabold tabular-nums focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label
                            style={{ color: persona.textMuted }}
                            className="block text-[11px] font-bold mb-1"
                          >
                            Dompet Sumber
                          </label>
                          <select
                            value={goalWalletId}
                            onChange={(e) => setGoalWalletId(e.target.value)}
                            style={elevatedStyle}
                            className="w-full border rounded-2xl px-3 py-2.5 text-xs font-bold"
                          >
                            {wallets.length === 0 ? (
                              <option value="">Dompet Utama</option>
                            ) : (
                              wallets.map((w) => (
                                <option key={w.id} value={w.id}>
                                  {w.name}
                                </option>
                              ))
                            )}
                          </select>
                        </div>

                        <div>
                          <label
                            style={{ color: persona.textMuted }}
                            className="block text-[11px] font-bold mb-1"
                          >
                            Target Tanggal (Opsional)
                          </label>
                          <input
                            type="date"
                            value={goalTargetDate}
                            onChange={(e) => setGoalTargetDate(e.target.value)}
                            style={elevatedStyle}
                            className="w-full border rounded-2xl px-3 py-2.5 text-xs font-bold"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        style={heroCtaStyle}
                        className="w-full py-3 rounded-full text-xs font-extrabold shadow-sm active:scale-95"
                      >
                        {editingGoalId ? "Simpan Target" : "Buat Target Impian"}
                      </button>
                    </form>
                  )}

                  <div className="space-y-2.5">
                    {goals.length === 0 ? (
                      <div
                        style={surfaceStyle}
                        className="rounded-2xl border p-5 text-center text-xs shadow-sm"
                      >
                        Belum ada target impian. Klik <b>+ Target</b> untuk mulai
                        nabung.
                      </div>
                    ) : (
                      goals.map((goal) => {
                        const pct =
                          goal.targetAmount > 0
                            ? Math.min(
                                100,
                                Math.round(
                                  (Number(goal.savedAmount || 0) /
                                    Number(goal.targetAmount)) *
                                    100
                                )
                              )
                            : 0;
                        const walletName =
                          (goal.walletId && walletMap.get(goal.walletId)?.name) ||
                          wallets[0]?.name ||
                          "Dompet";
                        const isDeleting = confirmDeleteGoalId === goal.id;
                        const isBusy = contributingGoalId === goal.id;
                        const isCustomOpen = customTopupGoalId === goal.id;

                        return (
                          <div
                            key={goal.id}
                            style={surfaceStyle}
                            className="rounded-2xl border p-3.5 shadow-sm space-y-2.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span
                                    style={{
                                      backgroundColor: persona.accentSoft,
                                      color: persona.accentText,
                                    }}
                                    className="text-[10px] font-extrabold px-2 py-0.5 rounded-full"
                                  >
                                    {pct}% Tercapai
                                  </span>
                                  {goal.targetDate && (
                                    <span
                                      style={{ color: persona.textMuted }}
                                      className="text-[10px] font-semibold"
                                    >
                                      Target {goal.targetDate}
                                    </span>
                                  )}
                                </div>
                                <p className="text-sm font-black mt-0.5 truncate">
                                  {goal.title}
                                </p>
                                <p
                                  style={{ color: persona.textMuted }}
                                  className="text-[11px] font-semibold tabular-nums"
                                >
                                  {formatRupiah(goal.savedAmount)} /{" "}
                                  {formatRupiah(goal.targetAmount)} ·{" "}
                                  <span>{walletName}</span>
                                </p>
                              </div>

                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openEditGoalForm(goal)}
                                  aria-label={`Edit ${goal.title}`}
                                  style={{ color: persona.textMuted }}
                                  className="p-1.5 rounded-lg hover:opacity-80"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmDeleteGoalId(
                                      isDeleting ? null : goal.id
                                    )
                                  }
                                  aria-label={`Hapus ${goal.title}`}
                                  className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            <div
                              style={{ backgroundColor: persona.surfaceElevated }}
                              className="h-2 w-full rounded-full overflow-hidden"
                            >
                              <div
                                style={{
                                  width: `${pct}%`,
                                  backgroundColor: persona.accent,
                                }}
                                className="h-full rounded-full transition-all duration-300"
                              />
                            </div>

                            {isDeleting ? (
                              <div
                                className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 ${
                                  isDark ? "bg-rose-950/60" : "bg-rose-50"
                                }`}
                              >
                                <span
                                  className={`text-[11px] font-bold ${
                                    isDark ? "text-rose-300" : "text-rose-700"
                                  }`}
                                >
                                  Hapus target ini?
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteGoalId(null)}
                                    style={surfaceStyle}
                                    className="px-2.5 py-1 rounded-lg border text-[11px] font-bold"
                                  >
                                    Batal
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteGoal(goal.id)}
                                    className="px-2.5 py-1 rounded-lg bg-rose-600 text-[11px] font-extrabold text-white"
                                  >
                                    Hapus
                                  </button>
                                </div>
                              </div>
                            ) : isCustomOpen ? (
                              <div className="flex items-center gap-1.5">
                                <div
                                  style={elevatedStyle}
                                  className="flex-1 flex items-center border rounded-xl px-2.5 py-1.5"
                                >
                                  <span
                                    style={{ color: persona.textMuted }}
                                    className="text-[11px] font-extrabold mr-1"
                                  >
                                    Rp
                                  </span>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={customTopupAmount}
                                    onChange={(e) =>
                                      setCustomTopupAmount(
                                        formatThousandsId(e.target.value)
                                      )
                                    }
                                    placeholder="Nominal"
                                    className="w-full bg-transparent text-xs font-extrabold tabular-nums focus:outline-none"
                                  />
                                </div>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleContributeGoal(
                                      goal,
                                      parseThousandsId(customTopupAmount)
                                    )
                                  }
                                  style={{
                                    backgroundColor: persona.accent,
                                    color: "#FFFFFF",
                                  }}
                                  className="px-3 py-1.5 rounded-xl text-xs font-extrabold disabled:opacity-50"
                                >
                                  {isBusy ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    "Simpan"
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCustomTopupGoalId(null);
                                    setCustomTopupAmount("");
                                  }}
                                  style={elevatedStyle}
                                  className="px-2.5 py-1.5 rounded-xl border text-xs font-bold"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {[50_000, 100_000].map((preset) => (
                                  <button
                                    key={preset}
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleContributeGoal(goal, preset)
                                    }
                                    style={{
                                      backgroundColor: persona.accentSoft,
                                      color: persona.accentText,
                                    }}
                                    className="px-2.5 py-1 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1 hover:opacity-85 disabled:opacity-50 active:scale-95"
                                  >
                                    {isBusy ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Coins className="w-3 h-3" />
                                    )}
                                    <span>+{formatRupiah(preset)}</span>
                                  </button>
                                ))}
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setCustomTopupGoalId(goal.id);
                                    setCustomTopupAmount("");
                                  }}
                                  style={elevatedStyle}
                                  className="px-2.5 py-1 rounded-full border text-[11px] font-extrabold hover:opacity-85 disabled:opacity-50"
                                >
                                  Nominal Lain
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </>
              )}

              {/* Modal AI Advice */}
              {activeModal === "ai" && (
                <>
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <span
                        style={{
                          backgroundColor: persona.accentSoft,
                          color: persona.accent,
                        }}
                        className="w-8 h-8 rounded-xl flex items-center justify-center"
                      >
                        <Sparkles className="w-4 h-4" />
                      </span>
                      <div>
                        <h3 className="text-base font-extrabold">AI Advice</h3>
                        <p
                          style={{ color: persona.textMuted }}
                          className="text-[11px]"
                        >
                          Evaluasi cepat arus kas & tagihan rutin kamu.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      style={surfaceStyle}
                      className="w-8 h-8 rounded-full border flex items-center justify-center shadow-sm"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {aiLoading ? (
                    <div
                      style={surfaceStyle}
                      className="rounded-3xl border p-6 flex flex-col items-center justify-center gap-2 text-xs font-bold"
                    >
                      <Loader2
                        className="w-5 h-5 animate-spin"
                        style={{ color: persona.accent }}
                      />
                      <span>Menganalisis kondisi keuangan...</span>
                    </div>
                  ) : (
                    <div
                      style={surfaceStyle}
                      className="rounded-3xl border p-4 shadow-sm space-y-3"
                    >
                      <p className="text-sm font-black">{aiAdvice?.headline}</p>
                      <p
                        style={{ color: persona.textSecondary }}
                        className="text-xs leading-relaxed"
                      >
                        {aiAdvice?.summary}
                      </p>
                      <ul
                        style={{ color: persona.textPrimary }}
                        className="space-y-1.5 text-xs list-disc pl-4"
                      >
                        {(aiAdvice?.tips ?? []).map((tip, i) => (
                          <li key={i}>{tip}</li>
                        ))}
                      </ul>
                      {aiAdvice?.actionItem && (
                        <div
                          style={{
                            backgroundColor: persona.accentSoft,
                            color: persona.accentText,
                            borderColor: persona.border,
                          }}
                          className="rounded-2xl border px-3 py-2.5 text-[11px] font-bold"
                        >
                          Langkah berikutnya: {aiAdvice.actionItem}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}

              {/* Modal Pembayaran Rutin */}
              {activeModal === "bills" && (
                <>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span
                        style={{
                          backgroundColor: persona.accentSoft,
                          color: persona.accent,
                        }}
                        className="w-8 h-8 rounded-xl flex items-center justify-center"
                      >
                        <CalendarClock className="w-4 h-4" />
                      </span>
                      <div>
                        <h3 className="text-base font-extrabold">
                          Pembayaran Rutin
                        </h3>
                        <p
                          style={{ color: persona.textMuted }}
                          className="text-[11px]"
                        >
                          Belum bayar bulan ini: <b>{formatRupiah(unpaidTotal)}</b>
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={openAddBillForm}
                        style={heroCtaStyle}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-extrabold shadow-sm active:scale-95"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Tambah</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveModal(null)}
                        style={surfaceStyle}
                        className="w-8 h-8 rounded-full border flex items-center justify-center shadow-sm"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {errorMsg && (
                    <p className={`${errorBannerClass} mb-3`}>{errorMsg}</p>
                  )}

                  {isBillFormOpen ? (
                    <form
                      onSubmit={handleSaveBill}
                      style={surfaceStyle}
                      className="rounded-3xl border p-4 shadow-sm space-y-3 mb-3"
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-black">
                          {editingBillId
                            ? "Edit Pembayaran Rutin"
                            : "Tambah Pembayaran Rutin"}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setIsBillFormOpen(false);
                            setEditingBillId(null);
                          }}
                          style={{ color: persona.textMuted }}
                          className="text-[11px] font-bold hover:opacity-80"
                        >
                          Batal
                        </button>
                      </div>

                      <div
                        style={elevatedStyle}
                        className="flex items-center justify-between rounded-2xl border px-3 py-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                              isDark
                                ? BILL_TYPE_META[detectedPreviewType].badgeDark
                                : BILL_TYPE_META[detectedPreviewType].badgeLight
                            }`}
                          >
                            <PreviewIcon className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <p
                              style={{ color: persona.textMuted }}
                              className="text-[10px] font-extrabold uppercase tracking-wider"
                            >
                              {billTypeMode === "auto"
                                ? "Auto-Detect Tipe Tagihan"
                                : "Tipe Dipilih Manual"}
                            </p>
                            <p className="text-xs font-black truncate">
                              {BILL_TYPE_META[detectedPreviewType].label}
                            </p>
                          </div>
                        </div>
                        <select
                          aria-label="Pilih tipe tagihan"
                          value={billTypeMode}
                          onChange={(e) => {
                            const val = e.target.value as "auto" | BillTypeKey;
                            setBillTypeMode(val);
                            if (val !== "auto") {
                              setBillCategory(
                                BILL_TYPE_META[val].defaultCategory
                              );
                            }
                          }}
                          style={surfaceStyle}
                          className="border rounded-xl px-2 py-1 text-[11px] font-bold"
                        >
                          <option value="auto">Otomatis</option>
                          {(Object.keys(BILL_TYPE_META) as BillTypeKey[]).map(
                            (k) => (
                              <option key={k} value={k}>
                                {BILL_TYPE_META[k].label}
                              </option>
                            )
                          )}
                        </select>
                      </div>

                      <div>
                        <label
                          style={{ color: persona.textMuted }}
                          className="block text-[11px] font-bold mb-1"
                        >
                          Judul Tagihan
                        </label>
                        <input
                          type="text"
                          required
                          value={billTitle}
                          onChange={(e) => {
                            const nextTitle = e.target.value;
                            setBillTitle(nextTitle);
                            if (billTypeMode === "auto" && !editingBillId) {
                              const detected = detectBillType(nextTitle);
                              setBillCategory(
                                BILL_TYPE_META[detected].defaultCategory
                              );
                            }
                          }}
                          placeholder="mis. Tagihan Spotify, Listrik PLN, WiFi Rumah"
                          style={elevatedStyle}
                          className="w-full border rounded-2xl px-3.5 py-2.5 text-xs font-bold focus:outline-none"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label
                            style={{ color: persona.textMuted }}
                            className="block text-[11px] font-bold mb-1"
                          >
                            Nominal (Rp)
                          </label>
                          <div
                            style={elevatedStyle}
                            className="flex items-center border rounded-2xl px-3 py-2.5"
                          >
                            <span
                              style={{ color: persona.textMuted }}
                              className="text-xs font-extrabold mr-1"
                            >
                              Rp
                            </span>
                            <input
                              type="text"
                              required
                              inputMode="numeric"
                              value={billAmount}
                              onChange={(e) =>
                                setBillAmount(formatThousandsId(e.target.value))
                              }
                              placeholder="71.490"
                              className="w-full bg-transparent text-xs font-extrabold tabular-nums focus:outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            style={{ color: persona.textMuted }}
                            className="block text-[11px] font-bold mb-1"
                          >
                            Setiap Tanggal
                          </label>
                          <select
                            value={billDueDay}
                            onChange={(e) => setBillDueDay(e.target.value)}
                            style={elevatedStyle}
                            className="w-full border rounded-2xl px-3 py-2.5 text-xs font-bold"
                          >
                            {Array.from({ length: 31 }, (_, i) => i + 1).map(
                              (d) => (
                                <option key={d} value={String(d)}>
                                  Tanggal {d}
                                </option>
                              )
                            )}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label
                            style={{ color: persona.textMuted }}
                            className="block text-[11px] font-bold mb-1"
                          >
                            Dompet Bayar
                          </label>
                          <select
                            value={billWalletId}
                            onChange={(e) => setBillWalletId(e.target.value)}
                            style={elevatedStyle}
                            className="w-full border rounded-2xl px-3 py-2.5 text-xs font-bold"
                          >
                            {wallets.length === 0 ? (
                              <option value="">Dompet Utama</option>
                            ) : (
                              wallets.map((w) => (
                                <option key={w.id} value={w.id}>
                                  {w.name}
                                </option>
                              ))
                            )}
                          </select>
                        </div>

                        <div>
                          <label
                            style={{ color: persona.textMuted }}
                            className="block text-[11px] font-bold mb-1"
                          >
                            Kategori Catatan
                          </label>
                          <input
                            type="text"
                            value={billCategory}
                            onChange={(e) => setBillCategory(e.target.value)}
                            placeholder="Tagihan / Hiburan"
                            style={elevatedStyle}
                            className="w-full border rounded-2xl px-3 py-2.5 text-xs font-bold"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        style={heroCtaStyle}
                        className="w-full py-3 rounded-full text-xs font-extrabold shadow-sm active:scale-95"
                      >
                        {editingBillId
                          ? "Simpan Perubahan"
                          : "Simpan Tagihan Rutin"}
                      </button>
                    </form>
                  ) : null}

                  <div className="space-y-2">
                    {sortedBills.length === 0 ? (
                      <div
                        style={surfaceStyle}
                        className="rounded-2xl border p-5 text-center text-xs shadow-sm"
                      >
                        Belum ada pembayaran rutin. Klik <b>+ Tambah</b> untuk
                        mulai.
                      </div>
                    ) : (
                      sortedBills.map((bill) => {
                        const meta =
                          BILL_TYPE_META[bill.type] ?? BILL_TYPE_META.general;
                        const Icon = meta.icon;
                        const isPaid =
                          Boolean(currentPeriod) &&
                          bill.lastPaidPeriod === currentPeriod;
                        const walletName =
                          (bill.walletId && walletMap.get(bill.walletId)?.name) ||
                          wallets[0]?.name ||
                          "Dompet";
                        const isDeleting = confirmDeleteId === bill.id;

                        return (
                          <div
                            key={bill.id}
                            style={surfaceStyle}
                            className="rounded-2xl border p-3 shadow-sm space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2.5">
                              <div className="flex items-start gap-2.5 min-w-0">
                                <div
                                  className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                                    isDark ? meta.badgeDark : meta.badgeLight
                                  }`}
                                >
                                  <Icon className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span
                                      style={elevatedStyle}
                                      className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border"
                                    >
                                      {meta.label}
                                    </span>
                                    <span
                                      className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                                        isPaid
                                          ? isDark
                                            ? "bg-emerald-500/20 text-emerald-300"
                                            : "bg-emerald-50 text-emerald-700"
                                          : isDark
                                            ? "bg-amber-500/20 text-amber-300"
                                            : "bg-amber-50 text-amber-700"
                                      }`}
                                    >
                                      {isPaid ? "Sudah Bayar" : `Tgl ${bill.dueDay}`}
                                    </span>
                                  </div>
                                  <p className="text-sm font-black mt-0.5 truncate">
                                    {bill.title}
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-col items-end shrink-0">
                                <p className="text-sm font-black tabular-nums whitespace-nowrap">
                                  {formatRupiah(bill.amount)}
                                </p>
                                <div className="flex items-center gap-0.5 mt-0.5">
                                  <button
                                    type="button"
                                    onClick={() => openEditBillForm(bill)}
                                    aria-label={`Edit ${bill.title}`}
                                    style={{ color: persona.textMuted }}
                                    className="p-1 rounded-lg hover:opacity-80"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmDeleteId(
                                        isDeleting ? null : bill.id
                                      )
                                    }
                                    aria-label={`Hapus ${bill.title}`}
                                    className="p-1 rounded-lg text-rose-500 hover:bg-rose-500/10"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>

                            {isDeleting ? (
                              <div
                                className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 ${
                                  isDark ? "bg-rose-950/60" : "bg-rose-50"
                                }`}
                              >
                                <span
                                  className={`text-[11px] font-bold ${
                                    isDark ? "text-rose-300" : "text-rose-700"
                                  }`}
                                >
                                  Hapus tagihan ini?
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    style={surfaceStyle}
                                    className="px-2 py-0.5 rounded-md border text-[11px] font-bold"
                                  >
                                    Batal
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteBill(bill.id)}
                                    className="px-2 py-0.5 rounded-md bg-rose-600 text-[11px] font-extrabold text-white"
                                  >
                                    Hapus
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center justify-between gap-2 pt-0.5">
                                <span
                                  style={{ color: persona.textMuted }}
                                  className="text-[10px] font-semibold truncate"
                                >
                                  {bill.category} · {walletName}
                                </span>
                                {isPaid ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleToggleBillPaidStatus(bill)
                                    }
                                    style={elevatedStyle}
                                    className="px-2.5 py-1 rounded-full border text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>Reset</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={payingBillId === bill.id}
                                    onClick={() => void handlePayBill(bill)}
                                    style={heroCtaStyle}
                                    className="px-3 py-1 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 disabled:opacity-50 active:scale-95"
                                  >
                                    {payingBillId === bill.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Check className="w-3 h-3 stroke-[3]" />
                                    )}
                                    <span>Bayar</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}