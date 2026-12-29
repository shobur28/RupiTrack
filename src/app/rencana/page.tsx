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
} from "lucide-react";
import BottomNav from "@/components/BottomNav";
import { usePersona } from "@/components/PersonaProvider";
import { createClient } from "@/lib/supabase";
import { getRecentTransactions, getWallets } from "@/lib/transactions";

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

const formatRupiah = (amount: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  })
    .format(amount)
    .replace("Rp", "Rp ");

const toLocalDateKey = (date: Date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const toLocalYearMonth = (date: Date) => toLocalDateKey(date).slice(0, 7);

const DEFAULT_GOALS: SavingGoal[] = [
  { id: "g-1", title: "Dana Darurat", target: 5000000, current: 1500000 },
  { id: "g-2", title: "Liburan Akhir Tahun", target: 2500000, current: 750000 },
];

const DEFAULT_BILLS: RecurringBill[] = [
  { id: "b-1", name: "Internet WiFi", amount: 350000, dueDay: 15, lastPaidMonth: null },
  { id: "b-2", name: "Langganan Streaming", amount: 54000, dueDay: 25, lastPaidMonth: null },
];

export default function RencanaPage() {
  const { persona } = usePersona();

  const [transactions, setTransactions] = useState<TxItem[]>([]);
  const [wallets, setWallets] = useState<WalletItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<"month" | "all">("month");
  const [currentMonth, setCurrentMonth] = useState("");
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
        getRecentTransactions(200),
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
    setCurrentMonth(toLocalYearMonth(now));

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

    const savedGoals = localStorage.getItem("rupitrack_goals");
    if (savedGoals) {
      try {
        setGoals(JSON.parse(savedGoals));
      } catch {
        setGoals(DEFAULT_GOALS);
      }
    } else {
      setGoals(DEFAULT_GOALS);
    }

    const savedBills = localStorage.getItem("rupitrack_bills");
    if (savedBills) {
      try {
        setBills(JSON.parse(savedBills));
      } catch {
        setBills(DEFAULT_BILLS);
      }
    } else {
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

  const scopedTx = useMemo(() => {
    if (period === "month") {
      return currentMonth
        ? transactions.filter((t) =>
            (t.transaction_date || "").startsWith(currentMonth)
          )
        : [];
    }
    return transactions;
  }, [period, currentMonth, transactions]);

  const totalIncome = scopedTx
    .filter((t) => t.type === "income")
    .reduce((acc, t) => acc + Number(t.amount), 0);

  const totalExpense = scopedTx
    .filter((t) => t.type === "expense")
    .reduce((acc, t) => acc + Number(t.amount), 0);

  const netCashflow = totalIncome - totalExpense;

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
      const dayTx = transactions.filter((t) =>
        (t.transaction_date || "").startsWith(d.key)
      );
      const income = dayTx
        .filter((t) => t.type === "income")
        .reduce((acc, t) => acc + Number(t.amount), 0);
      const expense = dayTx
        .filter((t) => t.type === "expense")
        .reduce((acc, t) => acc + Number(t.amount), 0);
      return { ...d, income, expense };
    });
    const maxVal = Math.max(
      1,
      ...items.map((i) => Math.max(i.income, i.expense))
    );
    return { items, maxVal };
  }, [last7Days, transactions]);

  const handleAnalyzeAI = async () => {
    setAnalyzing(true);
    try {
      const res = await fetch("/api/ai-advisor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          personaName: persona.name,
          personaTagline: persona.tagline,
          totalIncome,
          totalExpense,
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
    const targetNum = Number(goalTarget);
    const currentNum = Number(goalCurrent) || 0;
    if (!goalTitle.trim() || !targetNum || targetNum <= 0) {
      showToast("Isi nama target & nominal yang valid.");
      return;
    }
    const next: SavingGoal[] = [
      {
        id: `g-${Date.now()}`,
        title: goalTitle.trim(),
        target: targetNum,
        current: currentNum,
      },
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
    const next = goals.map((g) =>
      g.id === id ? { ...g, current: g.current + amount } : g
    );
    persistGoals(next);
    showToast(`+${formatRupiah(amount)} ditambahkan ke target!`);
  };

  const handleDeleteGoal = (id: string) => {
    persistGoals(goals.filter((g) => g.id !== id));
    showToast("Target tabungan dihapus.");
  };

  // Tagihan Rutin Handlers
  const handleAddBill = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(billAmount);
    const due = Math.min(31, Math.max(1, Number(billDueDay) || 1));
    if (!billName.trim() || !amt || amt <= 0) {
      showToast("Isi nama tagihan & nominal yang valid.");
      return;
    }
    const next: RecurringBill[] = [
      {
        id: `b-${Date.now()}`,
        name: billName.trim(),
        amount: amt,
        dueDay: due,
        lastPaidMonth: null,
      },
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

      const { error: walletErr } = await supabase
        .from("wallets")
        .update({ balance: Number(wallet.balance) - payingBill.amount })
        .eq("id", wallet.id);
      if (walletErr) throw new Error(walletErr.message);

      const nextBills = bills.map((b) =>
        b.id === payingBill.id ? { ...b, lastPaidMonth: currentMonth } : b
      );
      persistBills(nextBills);
      setPayingBill(null);
      showToast(`"${payingBill.name}" lunas & saldo dipotong!`);
      await loadData();
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Gagal membayar tagihan."
      );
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
      <header className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-2.5">
          <div
            style={{ backgroundColor: persona.accentSoft }}
            className="w-9 h-9 rounded-full flex items-center justify-center text-lg"
          >
            {persona.mascotEmoji}
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight leading-none">
              Rencana
            </h1>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Insight & tagihan • {persona.name}
            </p>
          </div>
        </div>

        <div className="flex bg-white rounded-full p-1 shadow-sm">
          {(
            [
              { id: "month", label: "Bulan Ini" },
              { id: "all", label: "Semua" },
            ] as const
          ).map((tab) => {
            const active = period === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPeriod(tab.id)}
                style={
                  active
                    ? { backgroundColor: persona.accent, color: "#FFFFFF" }
                    : undefined
                }
                className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all ${
                  active ? "shadow-sm" : "text-slate-500"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Hero Ringkasan Cashflow */}
      <section
        style={{
          background: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroVia}, ${persona.heroTo})`,
        }}
        className="rounded-3xl p-5 text-white shadow-md mb-4"
      >
        <p className="text-xs font-semibold text-white/85">
          Arus Kas Bersih ({period === "month" ? "Bulan Ini" : "Total"})
        </p>
        <p className="text-2xl font-extrabold tracking-tight tabular-nums mt-1">
          {netCashflow >= 0 ? "" : "- "}
          {formatRupiah(Math.abs(netCashflow))}
        </p>

        <div className="grid grid-cols-2 gap-2.5 mt-4">
          <div className="bg-white/20 backdrop-blur-sm rounded-2xl p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-white/90">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Pemasukan</span>
            </div>
            <p className="text-sm font-extrabold tabular-nums mt-1">
              {formatRupiah(totalIncome)}
            </p>
          </div>
          <div className="bg-white/20 backdrop-blur-sm rounded-2xl p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-white/90">
              <TrendingDown className="w-3.5 h-3.5" />
              <span>Pengeluaran</span>
            </div>
            <p className="text-sm font-extrabold tabular-nums mt-1">
              {formatRupiah(totalExpense)}
            </p>
          </div>
        </div>
      </section>

      {/* #1 AI Financial Advisor */}
      <section className="bg-white rounded-3xl p-4 shadow-[0_4px_20px_rgba(30,41,59,0.04)] mb-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div
              style={{
                backgroundColor: persona.accentSoft,
                color: persona.accent,
              }}
              className="w-8 h-8 rounded-xl flex items-center justify-center"
            >
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold leading-tight">
                AI Financial Advisor
              </h2>
              <p className="text-[10px] text-slate-400">
                Analisa & roast ala {persona.name}
              </p>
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
            <p className="text-xs text-slate-700 leading-relaxed">
              {advisor.summary}
            </p>
            {advisor.roast && (
              <div
                style={{
                  backgroundColor: persona.accentSoft,
                  color: persona.accentText,
                }}
                className="rounded-2xl p-3 text-xs font-bold"
              >
                “{advisor.roast}”
              </div>
            )}
            {advisor.tips.length > 0 && (
              <ul className="space-y-1.5 pt-1">
                {advisor.tips.map((tip, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-xs text-slate-600"
                  >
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
            Tekan <b>Analisa</b> untuk melihat evaluasi pengeluaran & tips hemat
            otomatis dari AI.
          </p>
        )}
      </section>

      {/* #3 Tagihan Rutin (Recurring Bills) */}
      <section className="bg-white rounded-3xl p-4 shadow-[0_4px_20px_rgba(30,41,59,0.04)] mb-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <CalendarClock
              className="w-4 h-4"
              style={{ color: persona.accent }}
            />
            <h2 className="text-sm font-extrabold">Tagihan Rutin</h2>
          </div>
          <button
            type="button"
            onClick={() => setIsBillModalOpen(true)}
            style={{
              backgroundColor: persona.accentSoft,
              color: persona.accentText,
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold active:scale-95 transition-transform"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah</span>
          </button>
        </div>

        {bills.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-4">
            Belum ada tagihan rutin bulanan.
          </p>
        ) : (
          <div className="space-y-2.5">
            {bills.map((bill) => {
              const isPaid = Boolean(
                currentMonth && bill.lastPaidMonth === currentMonth
              );
              return (
                <div
                  key={bill.id}
                  className="rounded-2xl bg-slate-50 p-3 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isPaid
                          ? "bg-emerald-100 text-emerald-600"
                          : "bg-white text-slate-600 shadow-sm"
                      }`}
                    >
                      {isPaid ? (
                        <CheckCircle2 className="w-5 h-5" />
                      ) : (
                        <Receipt className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-800 truncate">
                        {bill.name}
                      </p>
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

      {/* #2 Chart Trend 7 Hari Terakhir */}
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
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: persona.accent }}
              />
              Keluar
            </span>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-2 items-end h-28 pt-2">
          {chartData.items.map((item) => {
            const incPct =
              item.income > 0
                ? Math.max(8, Math.round((item.income / chartData.maxVal) * 100))
                : 4;
            const expPct =
              item.expense > 0
                ? Math.max(
                    8,
                    Math.round((item.expense / chartData.maxVal) * 100)
                  )
                : 4;
            return (
              <div
                key={item.key}
                className="flex flex-col items-center justify-end h-full gap-1.5"
              >
                <div className="flex items-end justify-center gap-1 w-full h-20">
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: `${incPct}%` }}
                    transition={{ duration: 0.45 }}
                    title={`Masuk: ${formatRupiah(item.income)}`}
                    className={`w-2 rounded-full ${
                      item.income > 0 ? "bg-emerald-500" : "bg-slate-100"
                    }`}
                  />
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: `${expPct}%` }}
                    transition={{ duration: 0.45 }}
                    title={`Keluar: ${formatRupiah(item.expense)}`}
                    style={
                      item.expense > 0
                        ? { backgroundColor: persona.accent }
                        : undefined
                    }
                    className={`w-2 rounded-full ${
                      item.expense > 0 ? "" : "bg-slate-100"
                    }`}
                  />
                </div>
                <span className="text-[10px] font-bold text-slate-400">
                  {item.label}
                </span>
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
          <p className="text-xs text-slate-400 py-4 text-center">
            Menghitung kategori...
          </p>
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
                    <span className="text-[10px] font-semibold text-slate-400">
                      ({cat.pct}%)
                    </span>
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

      {/* Target Tabungan (Goals) */}
      <section className="bg-white rounded-3xl p-4 shadow-[0_4px_20px_rgba(30,41,59,0.04)]">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4" style={{ color: persona.accent }} />
            <h2 className="text-sm font-extrabold">Target Tabungan</h2>
          </div>
          <button
            type="button"
            onClick={() => setIsGoalModalOpen(true)}
            style={{
              backgroundColor: persona.accentSoft,
              color: persona.accentText,
            }}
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
              const pct = Math.min(
                100,
                Math.round((g.current / g.target) * 100)
              );
              return (
                <div
                  key={g.id}
                  className="rounded-2xl bg-slate-50 p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div
                        style={{
                          backgroundColor: persona.accentSoft,
                          color: persona.accent,
                        }}
                        className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                      >
                        <PiggyBank className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-xs font-extrabold text-slate-800">
                          {g.title}
                        </p>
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
                      style={{
                        width: `${pct}%`,
                        backgroundColor: persona.accent,
                      }}
                      className="h-full rounded-full transition-all duration-300"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-0.5">
                    <span
                      style={{ color: persona.accentText }}
                      className="text-[11px] font-extrabold"
                    >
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

      {/* Modal Tambah Tagihan Rutin */}
      <AnimatePresence>
        {isBillModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-[2px]"
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 32 }}
              style={{ backgroundColor: persona.bg }}
              className="w-full max-w-md rounded-t-3xl p-5 pb-8 shadow-2xl"
            >
              <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-4" />
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-extrabold">
                  Tagihan Rutin Baru
                </h2>
                <button
                  type="button"
                  onClick={() => setIsBillModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-slate-500 shadow-sm"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleAddBill} className="space-y-3">
                <input
                  type="text"
                  value={billName}
                  onChange={(e) => setBillName(e.target.value)}
                  placeholder="Nama tagihan (misal: Listrik PLN)"
                  className="w-full bg-white rounded-2xl px-4 py-3 text-sm font-bold shadow-sm focus:outline-none"
                />
                <input
                  type="number"
                  inputMode="numeric"
                  value={billAmount}
                  onChange={(e) => setBillAmount(e.target.value)}
                  placeholder="Nominal (Rp)"
                  className="w-full bg-white rounded-2xl px-4 py-3 text-sm font-bold shadow-sm focus:outline-none"
                />
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={31}
                  value={billDueDay}
                  onChange={(e) => setBillDueDay(e.target.value)}
                  placeholder="Tanggal jatuh tempo (1-31)"
                  className="w-full bg-white rounded-2xl px-4 py-3 text-sm font-bold shadow-sm focus:outline-none"
                />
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
            className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-[2px]"
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 32 }}
              style={{ backgroundColor: persona.bg }}
              className="w-full max-w-md rounded-t-3xl p-5 pb-8 shadow-2xl"
            >
              <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-4" />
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
              <div className="bg-white rounded-3xl p-4 shadow-sm mb-4">
                <p className="text-xs font-bold text-slate-400">
                  {payingBill.name}
                </p>
                <p className="text-2xl font-extrabold tabular-nums mt-0.5">
                  {formatRupiah(payingBill.amount)}
                </p>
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
            className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-[2px]"
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 32 }}
              style={{ backgroundColor: persona.bg }}
              className="w-full max-w-md rounded-t-3xl p-5 pb-8 shadow-2xl"
            >
              <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-4" />
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-extrabold">
                  Target Tabungan Baru
                </h2>
                <button
                  type="button"
                  onClick={() => setIsGoalModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-slate-500 shadow-sm"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleAddGoal} className="space-y-3">
                <input
                  type="text"
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  placeholder="Nama target (misal: Beli iPhone)"
                  className="w-full bg-white rounded-2xl px-4 py-3 text-sm font-bold shadow-sm focus:outline-none"
                />
                <input
                  type="number"
                  inputMode="numeric"
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(e.target.value)}
                  placeholder="Nominal target (Rp)"
                  className="w-full bg-white rounded-2xl px-4 py-3 text-sm font-bold shadow-sm focus:outline-none"
                />
                <input
                  type="number"
                  inputMode="numeric"
                  value={goalCurrent}
                  onChange={(e) => setGoalCurrent(e.target.value)}
                  placeholder="Saldo awal terkumpul (opsional)"
                  className="w-full bg-white rounded-2xl px-4 py-3 text-sm font-bold shadow-sm focus:outline-none"
                />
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