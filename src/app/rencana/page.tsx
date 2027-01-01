"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  GitBranch,
  HelpCircle,
  Hourglass,
  Pencil,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Waves,
  Wallet,
  X,
} from "lucide-react";
import BottomNav from "@/components/BottomNav";
import { usePersona } from "@/components/PersonaProvider";
import { DEFAULT_PERSONA, PERSONAS } from "@/lib/personas";
import { createClient } from "@/lib/supabase";
import {
  getRecentTransactions,
  getStreak,
  getWallets,
  saveTransaction,
} from "@/lib/transactions";
import { playCatatSound } from "@/lib/catatSound";

const BUDGET_LS_KEY = "rupitrack_monthly_budget";
const WATERFALL_LS_KEY = "rupitrack_waterfall_v1";
const VAULT_LS_KEY = "rupitrack_cooling_vault_v1";
const LEAK_SAVED_LS_KEY = "rupitrack_leak_saved_v1";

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
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(Number(digits));
};

const parseThousandsId = (formatted: string) => {
  const digits = formatted.replace(/\D/g, "");
  if (!digits) return 0;
  const parsed = Number(digits);
  return Number.isSafeInteger(parsed) ? parsed : 0;
};

const toLocalYearMonth = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

const toTxYearMonth = (rawDate?: string | null) => {
  if (!rawDate) return "";
  const m = /^(\d{4}-\d{2})-\d{2}/.exec(rawDate.trim());
  if (m) return m[1];
  const d = new Date(rawDate);
  return Number.isNaN(d.getTime()) ? "" : toLocalYearMonth(d);
};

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
  note: string | null;
  merchant: string | null;
  transaction_date: string;
  wallet_id?: string | null;
  categories: { name: string } | null;
}

type WaterfallMode = "percent" | "fixed";
type WaterfallTier = "bills" | "buffer" | "sinking" | "surplus";

interface WaterfallRule {
  id: string;
  name: string;
  tier: WaterfallTier;
  mode: WaterfallMode;
  value: number;
  capAmount?: number;
}

interface VaultPlan {
  id: string;
  title: string;
  price: number;
  reason: string;
  walletId: string;
  cooldownHours: number;
  createdAt: number;
  status: "cooling" | "ready" | "aborted" | "bought";
}

type DeleteTarget =
  | { kind: "rule"; rule: WaterfallRule }
  | { kind: "vault"; item: VaultPlan };

type PlanTab = "waterfall" | "vault" | "stress";

const TIER_META: Record<
  WaterfallTier,
  { label: string; help: string; badgeCls: string }
> = {
  bills: {
    label: "1. Tagihan Wajib",
    help: "Dibagi paling dulu biar cicilan & tagihan aman.",
    badgeCls: "bg-rose-500/15 text-rose-500",
  },
  buffer: {
    label: "2. Uang Harian",
    help: "Buat makan, ngopi, bensin, & transport.",
    badgeCls: "bg-amber-500/15 text-amber-500",
  },
  sinking: {
    label: "3. Tabungan Target",
    help: "Dana darurat atau rencana besar (servis, liburan).",
    badgeCls: "bg-sky-500/15 text-sky-400",
  },
  surplus: {
    label: "4. Sisa & Investasi",
    help: "Uang lebih setelah pos utama terpenuhi.",
    badgeCls: "bg-emerald-500/15 text-emerald-500",
  },
};

const PERSONA_FLAVOR: Record<
  string,
  { badge: string; tagline: string }
> = {
  "rupi-warm": {
    badge: "Rupi Warm",
    tagline: "Atur pos gaji, tahan belanja impulsif, & uji skenario darurat.",
  },
  "slate-pro": {
    badge: "Slate Pro",
    tagline: "Alokasi ketat, jeda keputusan, & simulasi tekanan kas.",
  },
  "gold-rich": {
    badge: "Gold Rich",
    tagline: "Prioritas aset, rem impulsif, & skenario pertumbuhan.",
  },
  "eco-saver": {
    badge: "Eco Saver",
    tagline: "Pos hemat terukur, cooldown sadar diri, & cadangan aman.",
  },
};

const DEFAULT_WATERFALL: WaterfallRule[] = [
  { id: "wf-bills", name: "Cicilan & Tagihan Tetap", tier: "bills", mode: "percent", value: 30 },
  { id: "wf-buffer", name: "Makan, Bensin & Transport", tier: "buffer", mode: "percent", value: 35 },
  {
    id: "wf-ef",
    name: "Dana Darurat & Tabungan Tujuan",
    tier: "sinking",
    mode: "percent",
    value: 20,
    capAmount: 25_000_000,
  },
  { id: "wf-surplus", name: "Sisa Aman / Investasi", tier: "surplus", mode: "percent", value: 15 },
];

const DEFAULT_VAULT: VaultPlan[] = [
  {
    id: "vault-1",
    title: "Upgrade Keyboard / Meja Kerja",
    price: 1_350_000,
    reason: "Bukan kebutuhan mendesak; cek dulu setelah masa tunggu selesai.",
    walletId: "",
    cooldownHours: 72,
    createdAt: Date.now() - 1000 * 60 * 60 * 20,
    status: "cooling",
  },
];

export default function RencanaPage() {
  const { personaId, persona: ctxPersona, isLocked } = usePersona();
  const persona =
    (personaId && personaId in PERSONAS ? PERSONAS[personaId] : ctxPersona) ?? DEFAULT_PERSONA;
  const isDark = Boolean(persona.isDark);
  const flavor = PERSONA_FLAVOR[persona.id] ?? {
    badge: persona.name ?? "RupiTrack",
    tagline: "Atur pos gaji, tahan belanja impulsif, & uji skenario darurat.",
  };

  const [tab, setTab] = useState<PlanTab>("waterfall");
  const [showGuide, setShowGuide] = useState(true);
  const [loading, setLoading] = useState(true);
  const [wallets, setWallets] = useState<WalletItem[]>([]);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [streakDays, setStreakDays] = useState(0);
  const [triggerCatat, setTriggerCatat] = useState(0);
  const [currentMonthPrefix, setCurrentMonthPrefix] = useState("");
  const [nowTick, setNowTick] = useState(() => Date.now());

  const [paycheckInput, setPaycheckInput] = useState("8.000.000");
  const [rules, setRules] = useState<WaterfallRule[]>(DEFAULT_WATERFALL);
  const [vaultItems, setVaultItems] = useState<VaultPlan[]>(DEFAULT_VAULT);
  const [leakSavedTotal, setLeakSavedTotal] = useState(0);

  const [billInflationPct, setBillInflationPct] = useState(10);
  const [extraWeekends, setExtraWeekends] = useState(1);
  const [incomeDropPct, setIncomeDropPct] = useState(0);

  // Modal Tambah / Edit Pos
  const [isRuleModalOpen, setIsRuleModalOpen] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [ruleName, setRuleName] = useState("");
  const [ruleTier, setRuleTier] = useState<WaterfallTier>("buffer");
  const [ruleMode, setRuleMode] = useState<WaterfallMode>("percent");
  const [ruleValue, setRuleValue] = useState("10");
  const [ruleCap, setRuleCap] = useState("");

  // Modal Tambah / Edit Tahan Beli
  const [isVaultModalOpen, setIsVaultModalOpen] = useState(false);
  const [editingVaultId, setEditingVaultId] = useState<string | null>(null);
  const [vaultTitle, setVaultTitle] = useState("");
  const [vaultPrice, setVaultPrice] = useState("500.000");
  const [vaultReason, setVaultReason] = useState("");
  const [vaultCooldown, setVaultCooldown] = useState<24 | 72 | 168>(72);
  const [vaultWalletId, setVaultWalletId] = useState("");
  const [resetCooldownOnEdit, setResetCooldownOnEdit] = useState(false);

  // Modal Konfirmasi Hapus
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(msg);
    toastTimerRef.current = setTimeout(() => setToast(null), 3000);
  }, []);

  useEffect(() => {
    const t = window.setInterval(() => setNowTick(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
  }, []);

  useEffect(() => {
    setCurrentMonthPrefix(toLocalYearMonth(new Date()));
    try {
      const savedBudget = Number(localStorage.getItem(BUDGET_LS_KEY) || 0);
      if (Number.isFinite(savedBudget) && savedBudget >= 1_000_000) {
        setPaycheckInput(formatThousandsId(String(Math.round(savedBudget))));
      }
      const rawWf = localStorage.getItem(WATERFALL_LS_KEY);
      if (rawWf) {
        const parsed = JSON.parse(rawWf) as WaterfallRule[];
        if (Array.isArray(parsed) && parsed.length > 0) setRules(parsed);
      }
      const rawVault = localStorage.getItem(VAULT_LS_KEY);
      if (rawVault) {
        const parsed = JSON.parse(rawVault) as VaultPlan[];
        if (Array.isArray(parsed)) setVaultItems(parsed);
      }
      const savedLeak = Number(localStorage.getItem(LEAK_SAVED_LS_KEY) || 0);
      if (Number.isFinite(savedLeak) && savedLeak > 0) setLeakSavedTotal(Math.round(savedLeak));
    } catch {
      // ignore
    }
  }, []);

  const persistRules = useCallback((next: WaterfallRule[]) => {
    setRules(next);
    try {
      localStorage.setItem(WATERFALL_LS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const persistVault = useCallback((next: VaultPlan[]) => {
    setVaultItems(next);
    try {
      localStorage.setItem(VAULT_LS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const persistLeakSaved = useCallback((next: number) => {
    const safe = Math.max(0, Math.round(next));
    setLeakSavedTotal(safe);
    try {
      localStorage.setItem(LEAK_SAVED_LS_KEY, String(safe));
    } catch {
      // ignore
    }
  }, []);

  const loadData = useCallback(async () => {
    try {
      const supabase = createClient();
      const [, walletRes, txRes, streakRes] = await Promise.allSettled([
        supabase.auth.getUser(),
        getWallets(),
        getRecentTransactions(120),
        getStreak(),
      ]);

      if (walletRes.status === "fulfilled" && Array.isArray(walletRes.value)) {
        const mapped = walletRes.value.map((w) => ({
          id: String(w.id),
          name: String(w.name),
          type: String((w as { type?: string }).type || "e-wallet"),
          balance: Number(w.balance || 0),
        }));
        setWallets(mapped);
        if (mapped.length > 0) {
          setVaultWalletId((prev) =>
            prev && mapped.some((w) => w.id === prev) ? prev : mapped[0].id
          );
        }
      }
      if (txRes.status === "fulfilled" && Array.isArray(txRes.value)) {
        setTransactions(txRes.value as TransactionItem[]);
      }
      if (streakRes.status === "fulfilled") {
        setStreakDays(streakRes.value?.current_streak ?? 0);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const walletMap = useMemo(() => {
    const map = new Map<string, WalletItem>();
    for (const w of wallets) map.set(w.id, w);
    return map;
  }, [wallets]);

  const resolveWalletId = useCallback(
    (preferredId?: string) => {
      if (preferredId && walletMap.has(preferredId)) return preferredId;
      return wallets[0]?.id || "";
    },
    [walletMap, wallets]
  );

  const paycheckAmount = useMemo(() => Math.max(0, parseThousandsId(paycheckInput)), [paycheckInput]);

  const monthlyExpenses = useMemo(
    () =>
      transactions.filter(
        (t) =>
          t.type === "expense" &&
          (!currentMonthPrefix || toTxYearMonth(t.transaction_date) === currentMonthPrefix)
      ),
    [transactions, currentMonthPrefix]
  );

  const monthlyExpense = useMemo(
    () => monthlyExpenses.reduce((acc, t) => acc + Number(t.amount || 0), 0),
    [monthlyExpenses]
  );

  const routedRules = useMemo(() => {
    let remainingPool = paycheckAmount;
    return rules.map((r) => {
      const requested =
        r.mode === "percent" ? Math.round((paycheckAmount * r.value) / 100) : Math.round(r.value);
      const capped = r.capAmount && r.capAmount > 0 ? Math.min(requested, r.capAmount) : requested;
      const funded = Math.max(0, Math.min(remainingPool, capped));
      const shortfall = Math.max(0, capped - funded);
      remainingPool = Math.max(0, remainingPool - funded);
      return { ...r, requested: capped, funded, shortfall };
    });
  }, [rules, paycheckAmount]);

  const totalPercentShare = useMemo(
    () => rules.filter((r) => r.mode === "percent").reduce((acc, r) => acc + r.value, 0),
    [rules]
  );

  const unroutedCash = useMemo(() => {
    const totalFunded = routedRules.reduce((acc, r) => acc + r.funded, 0);
    return Math.max(0, paycheckAmount - totalFunded);
  }, [routedRules, paycheckAmount]);

  const now = useMemo(() => new Date(), []);
  const daysInMonth = useMemo(
    () => new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate(),
    [now]
  );
  const remainingDays = Math.max(1, daysInMonth - now.getDate() + 1);
  const safeDailySpend = useMemo(
    () => Math.max(0, Math.round((paycheckAmount - monthlyExpense) / remainingDays)),
    [paycheckAmount, monthlyExpense, remainingDays]
  );
  const dailySpendPace = useMemo(
    () => Math.max(1, Math.round(monthlyExpense / Math.max(1, now.getDate()))),
    [monthlyExpense, now]
  );

  const stressResult = useMemo(() => {
    const effectiveIncome = Math.round(paycheckAmount * (1 - incomeDropPct / 100));
    const billsBase = routedRules.filter((r) => r.tier === "bills").reduce((a, r) => a + r.requested, 0);
    const bufferBase = routedRules.filter((r) => r.tier === "buffer").reduce((a, r) => a + r.requested, 0);
    const stressedBills = Math.round(billsBase * (1 + billInflationPct / 100));
    const weekendAddon = extraWeekends * Math.round(dailySpendPace * 1.45);
    const totalNeeded = stressedBills + bufferBase + weekendAddon;
    return { effectiveIncome, totalNeeded, gap: effectiveIncome - totalNeeded };
  }, [paycheckAmount, incomeDropPct, routedRules, billInflationPct, extraWeekends, dailySpendPace]);

  const openAddRuleModal = () => {
    setEditingRuleId(null);
    setRuleName("");
    setRuleTier("buffer");
    setRuleMode("percent");
    setRuleValue("10");
    setRuleCap("");
    setIsRuleModalOpen(true);
  };

  const openEditRuleModal = (rule: WaterfallRule) => {
    setEditingRuleId(rule.id);
    setRuleName(rule.name);
    setRuleTier(rule.tier);
    setRuleMode(rule.mode);
    setRuleValue(
      rule.mode === "percent" ? String(rule.value) : formatThousandsId(String(Math.round(rule.value)))
    );
    setRuleCap(rule.capAmount ? formatThousandsId(String(Math.round(rule.capAmount))) : "");
    setIsRuleModalOpen(true);
  };

  const handleSaveRule = (e: React.FormEvent) => {
    e.preventDefault();
    const val =
      ruleMode === "percent"
        ? Math.max(0, Number(ruleValue) || 0)
        : parseThousandsId(ruleValue);
    if (!ruleName.trim() || val <= 0) return showToast("Isi nama pos & jumlahnya dulu.");
    const cap = ruleCap ? parseThousandsId(ruleCap) : undefined;
    const normalizedValue = ruleMode === "percent" ? Math.min(100, val) : val;

    if (editingRuleId) {
      persistRules(
        rules.map((r) =>
          r.id === editingRuleId
            ? {
                ...r,
                name: ruleName.trim(),
                tier: ruleTier,
                mode: ruleMode,
                value: normalizedValue,
                capAmount: cap && cap > 0 ? cap : undefined,
              }
            : r
        )
      );
      showToast("Pos gaji diperbarui.");
    } else {
      persistRules([
        ...rules,
        {
          id: `wf-${Date.now()}`,
          name: ruleName.trim(),
          tier: ruleTier,
          mode: ruleMode,
          value: normalizedValue,
          capAmount: cap && cap > 0 ? cap : undefined,
        },
      ]);
      showToast("Pos gaji baru ditambahkan.");
    }

    setEditingRuleId(null);
    setRuleName("");
    setRuleCap("");
    setIsRuleModalOpen(false);
  };

  const openAddVaultModal = () => {
    setEditingVaultId(null);
    setVaultTitle("");
    setVaultPrice("500.000");
    setVaultReason("");
    setVaultCooldown(72);
    setVaultWalletId(resolveWalletId());
    setResetCooldownOnEdit(false);
    setIsVaultModalOpen(true);
  };

  const openEditVaultModal = (item: VaultPlan) => {
    setEditingVaultId(item.id);
    setVaultTitle(item.title);
    setVaultPrice(formatThousandsId(String(Math.round(item.price))));
    setVaultReason(item.reason);
    const validCooldown: 24 | 72 | 168 =
      item.cooldownHours === 24 || item.cooldownHours === 168 ? item.cooldownHours : 72;
    setVaultCooldown(validCooldown);
    setVaultWalletId(resolveWalletId(item.walletId));
    setResetCooldownOnEdit(false);
    setIsVaultModalOpen(true);
  };

  const handleSaveVaultPlan = (e: React.FormEvent) => {
    e.preventDefault();
    const price = parseThousandsId(vaultPrice);
    if (!vaultTitle.trim() || price <= 0) return showToast("Isi nama barang & perkiraan harga.");
    const resolvedWalletId = resolveWalletId(vaultWalletId);

    if (editingVaultId) {
      persistVault(
        vaultItems.map((v) =>
          v.id === editingVaultId
            ? {
                ...v,
                title: vaultTitle.trim(),
                price,
                reason: vaultReason.trim() || "Cek lagi setelah masa tunggu selesai.",
                walletId: resolvedWalletId,
                cooldownHours: vaultCooldown,
                createdAt: resetCooldownOnEdit ? Date.now() : v.createdAt,
                status: resetCooldownOnEdit ? "cooling" : v.status,
              }
            : v
        )
      );
      showToast("Item Tahan Beli diperbarui.");
    } else {
      persistVault([
        {
          id: `vault-${Date.now()}`,
          title: vaultTitle.trim(),
          price,
          reason: vaultReason.trim() || "Cek lagi setelah masa tunggu selesai.",
          walletId: resolvedWalletId,
          cooldownHours: vaultCooldown,
          createdAt: Date.now(),
          status: "cooling",
        },
        ...vaultItems,
      ]);
      showToast(`Masuk daftar Tahan Beli (${vaultCooldown} jam).`);
    }

    setEditingVaultId(null);
    setVaultTitle("");
    setVaultReason("");
    setResetCooldownOnEdit(false);
    setIsVaultModalOpen(false);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;

    if (deleteTarget.kind === "rule") {
      const targetRule = deleteTarget.rule;
      persistRules(rules.filter((r) => r.id !== targetRule.id));
      showToast(`Pos "${targetRule.name}" dihapus.`);
    } else {
      const targetVault = deleteTarget.item;
      persistVault(vaultItems.filter((v) => v.id !== targetVault.id));
      if (targetVault.status === "aborted") {
        persistLeakSaved(leakSavedTotal - targetVault.price);
      }
      showToast(`"${targetVault.title}" dihapus dari Tahan Beli.`);
    }

    setDeleteTarget(null);
  };

  const handleResetLeakSaved = () => {
    persistLeakSaved(0);
    showToast("Nominal Terselamat direset ke Rp 0.");
  };

  const handleAbortVault = (item: VaultPlan) => {
    persistVault(vaultItems.map((v) => (v.id === item.id ? { ...v, status: "aborted" } : v)));
    persistLeakSaved(leakSavedTotal + item.price);
    playCatatSound("coin_drop", { personaId: persona.id, streakDays });
    showToast(`Batal beli! ${formatRupiah(item.price)} berhasil diselamatkan.`);
  };

  const handleExecuteVaultBuy = async (item: VaultPlan) => {
    const walletId = resolveWalletId(item.walletId);
    if (!walletId) return showToast("Tambahkan dompet dulu di menu Dompet.");
    try {
      await saveTransaction(
        {
          type: "expense",
          amount: item.price,
          note: `Tahan Beli: ${item.title}`,
          category: "Belanja",
          source: "manual",
          wallet_id: walletId,
        },
        walletId
      );
      persistVault(
        vaultItems.map((v) => (v.id === item.id ? { ...v, walletId, status: "bought" } : v))
      );
      playCatatSound("coin_drop", { personaId: persona.id, streakDays });
      showToast(`Pembelian "${item.title}" dicatat.`);
      await loadData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Gagal mencatat pembelian.");
    }
  };

  const surfaceStyle: React.CSSProperties = {
    backgroundColor: persona.surface,
    borderColor: persona.border,
    color: persona.textPrimary,
  };

  const elevatedStyle: React.CSSProperties = {
    backgroundColor: persona.surfaceElevated,
    borderColor: persona.border,
    color: persona.textPrimary,
  };

  const inputStyle: React.CSSProperties = {
    backgroundColor: isDark ? persona.surfaceElevated : "#FFFFFF",
    borderColor: persona.border,
    color: persona.textPrimary,
  };

  return (
    <motion.main
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      aria-hidden={isLocked}
      style={{
        backgroundColor: persona.bg,
        color: persona.textPrimary,
      }}
      className={`min-h-screen overflow-x-hidden px-4 lg:px-6 pt-6 lg:pt-7 pb-28 lg:pb-8 transition-colors duration-300 ${
        isLocked ? "pointer-events-none select-none" : ""
      }`}
    >
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            style={{
              backgroundColor: isDark ? persona.surfaceElevated : "#1E293B",
              borderColor: persona.border,
              color: "#FFFFFF",
            }}
            className="fixed top-5 left-1/2 -translate-x-1/2 z-50 border text-xs font-bold px-4 py-2.5 rounded-2xl shadow-lg flex items-center gap-2"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#FFC34D]" />
            <span>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <header className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/"
            aria-label="Kembali ke Beranda"
            style={surfaceStyle}
            className="w-10 h-10 rounded-2xl border flex items-center justify-center shadow-sm active:scale-95 shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="min-w-0">
            <span
              style={{ backgroundColor: persona.accentSoft, color: persona.accentText }}
              className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full inline-block"
            >
              RupiTrack · {flavor.badge}
            </span>
            <h1 className="text-lg font-black tracking-tight leading-tight mt-0.5">
              Rencana
            </h1>
            <p style={{ color: persona.textSecondary }} className="text-[10px] font-medium truncate">
              {flavor.tagline}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setTriggerCatat((n) => n + 1)}
          style={{
            backgroundImage: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
            color: persona.heroText,
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-extrabold shadow-sm active:scale-95 shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Catat</span>
        </button>
      </header>

      {/* Hero Uang Bulanan */}
      <section
        style={{
          backgroundImage: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
          color: persona.heroText,
        }}
        className="rounded-3xl p-4 lg:p-5 shadow-[0_10px_28px_rgba(15,23,42,0.16)] mb-4"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          <div className="lg:col-span-5 space-y-1.5">
            <label htmlFor="paycheck-base-input" className="block text-xs font-black opacity-95">
              Uang Bulanan / Gaji (Rp)
            </label>
            <div className="flex items-center rounded-2xl bg-white/95 text-slate-900 px-3.5 py-2.5 shadow-sm">
              <span className="text-xs font-extrabold text-slate-400 mr-1.5">Rp</span>
              <input
                id="paycheck-base-input"
                type="text"
                inputMode="numeric"
                value={paycheckInput}
                onChange={(e) => setPaycheckInput(formatThousandsId(e.target.value))}
                className="w-full bg-transparent text-base font-black tabular-nums focus:outline-none"
              />
            </div>
            <p className="text-[10px] opacity-85">
              Isi perkiraan uang masuk bulan ini buat patokan pembagian pos.
            </p>
          </div>

          <div className="lg:col-span-7 grid grid-cols-3 gap-2">
            <div className="rounded-2xl bg-white/15 backdrop-blur-[2px] p-3 min-w-0">
              <p className="text-[10px] font-extrabold uppercase opacity-80 truncate">Aman / Hari</p>
              <p className="text-sm lg:text-base font-black tabular-nums whitespace-nowrap mt-0.5">
                {loading ? "..." : formatRupiah(safeDailySpend)}
              </p>
              <p className="text-[10px] opacity-75 truncate">Sisa {remainingDays} hr bulan ini</p>
            </div>
            <div className="rounded-2xl bg-white/15 backdrop-blur-[2px] p-3 min-w-0">
              <p className="text-[10px] font-extrabold uppercase opacity-80 truncate">Belum Terbagi</p>
              <p className="text-sm lg:text-base font-black tabular-nums whitespace-nowrap mt-0.5">
                {loading ? "..." : formatRupiah(unroutedCash)}
              </p>
              <p className="text-[10px] opacity-75 truncate">
                {totalPercentShare === 100 ? "Pas 100% pos" : `${totalPercentShare}% terbagi`}
              </p>
            </div>
            <div className="rounded-2xl bg-white/15 backdrop-blur-[2px] p-3 min-w-0">
              <p className="text-[10px] font-extrabold uppercase opacity-80 truncate">Terselamat</p>
              <p className="text-sm lg:text-base font-black tabular-nums whitespace-nowrap mt-0.5">
                {formatRupiah(leakSavedTotal)}
              </p>
              <p className="text-[10px] opacity-75 truncate">Dari batal beli</p>
            </div>
          </div>
        </div>
      </section>

      {/* Petunjuk Singkat Cara Pakai */}
      {showGuide && (
        <section
          style={surfaceStyle}
          className="border rounded-3xl p-3.5 mb-4 shadow-sm"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-black">
              <HelpCircle className="w-4 h-4 shrink-0" style={{ color: persona.accentText }} />
              <span>Cara pakai halaman Rencana (3 langkah)</span>
            </div>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              style={{ color: persona.textMuted }}
              className="text-[10px] font-bold hover:opacity-80"
            >
              Tutup
            </button>
          </div>
          <ol
            style={{ color: persona.textSecondary }}
            className="mt-2 space-y-1 text-[11px] list-decimal pl-4"
          >
            <li>
              <b>Pembagian Pos:</b> isi gaji di atas, lalu atur persentase pos sampai pas 100%.
            </li>
            <li>
              <b>Tahan Beli:</b> masukkan barang yang bikin kepengin biar ada jeda sebelum checkout.
            </li>
            <li>
              <b>Uji Darurat:</b> geser simulasi buat cek apakah gaji masih cukup kalau ada pengeluaran dadakan.
            </li>
          </ol>
        </section>
      )}

      {/* Tabs */}
      <nav
        style={surfaceStyle}
        className="grid grid-cols-3 gap-1.5 border p-1.5 rounded-2xl shadow-sm mb-4"
      >
        {(
          [
            { id: "waterfall", label: "Pembagian Pos", icon: GitBranch },
            { id: "vault", label: "Tahan Beli", icon: Hourglass },
            { id: "stress", label: "Uji Darurat", icon: ShieldAlert },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              style={
                active
                  ? { backgroundColor: persona.accent, color: "#FFFFFF" }
                  : { color: persona.textSecondary }
              }
              className="py-2.5 px-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all"
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Tab 1: Pembagian Pos */}
      {tab === "waterfall" && (
        <section
          style={surfaceStyle}
          className="border rounded-3xl p-4 lg:p-5 shadow-[0_4px_20px_rgba(15,23,42,0.06)] space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black">Pembagian Gaji per Pos</h2>
              <p style={{ color: persona.textSecondary }} className="text-[11px]">
                Terbagi: <b>{totalPercentShare}%</b> · Belum dibagi:{" "}
                <b>{formatRupiah(unroutedCash)}</b>
              </p>
            </div>
            <button
              type="button"
              onClick={openAddRuleModal}
              style={{ backgroundColor: persona.accent, color: "#FFFFFF" }}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full text-xs font-extrabold"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Pos</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {routedRules.map((r, index) => {
              const meta = TIER_META[r.tier];
              const fillPct =
                r.requested > 0 ? Math.min(100, Math.round((r.funded / r.requested) * 100)) : 0;
              return (
                <div
                  key={r.id}
                  style={elevatedStyle}
                  className="rounded-2xl border p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span style={{ color: persona.textMuted }} className="text-[10px] font-black">
                          #{index + 1}
                        </span>
                        <span
                          className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${meta.badgeCls}`}
                        >
                          {meta.label}
                        </span>
                        <span style={{ color: persona.textSecondary }} className="text-[10px] font-bold">
                          {r.mode === "percent" ? `${r.value}%` : formatRupiah(r.value)}
                          {r.capAmount ? ` · Maks ${formatRupiah(r.capAmount)}` : ""}
                        </span>
                      </div>
                      <p className="text-sm font-black mt-1">{r.name}</p>
                      <p style={{ color: persona.textMuted }} className="text-[10px]">
                        {meta.help}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="text-right mr-1">
                        <p className="text-sm font-black tabular-nums whitespace-nowrap">
                          {formatRupiah(r.funded)}
                        </p>
                        {r.shortfall > 0 && (
                          <p className="text-[10px] font-bold text-rose-500 tabular-nums">
                            Kurang {formatRupiah(r.shortfall)}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => openEditRuleModal(r)}
                        aria-label={`Edit ${r.name}`}
                        style={{ color: persona.textSecondary }}
                        className="hover:opacity-100 opacity-75 p-1.5 rounded-lg transition-opacity"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ kind: "rule", rule: r })}
                        aria-label={`Hapus ${r.name}`}
                        style={{ color: persona.textMuted }}
                        className="hover:text-rose-500 p-1.5 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div
                    style={{ backgroundColor: isDark ? "rgba(255,255,255,0.1)" : "#E2E8F0" }}
                    className="h-2 rounded-full overflow-hidden"
                  >
                    <div
                      style={{
                        width: `${fillPct}%`,
                        backgroundColor: r.shortfall > 0 ? "#F59E0B" : persona.accent,
                      }}
                      className="h-full rounded-full transition-all"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Tab 2: Tahan Beli */}
      {tab === "vault" && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black">Daftar Tahan Beli</h2>
              <p style={{ color: persona.textSecondary }} className="text-[11px]">
                Simpan keinginan belanja di sini dulu. Kalau habis masa tunggu masih perlu, baru beli.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {leakSavedTotal > 0 && (
                <button
                  type="button"
                  onClick={handleResetLeakSaved}
                  style={surfaceStyle}
                  className="inline-flex items-center gap-1 border px-3 py-2 rounded-full text-xs font-bold shadow-sm active:scale-95"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Terselamat</span>
                </button>
              )}
              <button
                type="button"
                onClick={openAddVaultModal}
                style={{ backgroundColor: persona.accent, color: "#FFFFFF" }}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full text-xs font-extrabold"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tahan Barang</span>
              </button>
            </div>
          </div>

          {vaultItems.length === 0 ? (
            <div
              style={surfaceStyle}
              className="border rounded-3xl p-6 text-center text-xs opacity-80"
            >
              Belum ada barang di daftar Tahan Beli. Klik <b>+ Tahan Barang</b> untuk mulai.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {vaultItems.map((item) => {
                const elapsedHours = (nowTick - item.createdAt) / (1000 * 60 * 60);
                const leftHours = Math.max(0, Math.ceil(item.cooldownHours - elapsedHours));
                const isUnlocked = leftHours === 0 && item.status === "cooling";
                const matchedWallet = item.walletId ? walletMap.get(item.walletId) : undefined;
                const walletLabel = matchedWallet
                  ? `${matchedWallet.name} (${formatRupiah(matchedWallet.balance)})`
                  : wallets[0]
                    ? `Fallback: ${wallets[0].name}`
                    : "Belum ada dompet";

                return (
                  <div
                    key={item.id}
                    style={surfaceStyle}
                    className="border rounded-3xl p-4 shadow-[0_4px_20px_rgba(15,23,42,0.06)] space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span
                          className={`text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full ${
                            item.status === "aborted"
                              ? "bg-emerald-500/15 text-emerald-500"
                              : item.status === "bought"
                                ? "bg-slate-500/15 text-slate-400"
                                : isUnlocked
                                  ? "bg-amber-500/20 text-amber-400"
                                  : "bg-indigo-500/15 text-indigo-400"
                          }`}
                        >
                          {item.status === "aborted"
                            ? "Batal Beli (Aman)"
                            : item.status === "bought"
                              ? "Sudah Dibeli"
                              : isUnlocked
                                ? "Boleh Diputuskan"
                                : `Tunggu ${leftHours} jam lagi`}
                        </span>
                        <h3 className="text-sm font-black mt-1.5">{item.title}</h3>
                        <p style={{ color: persona.textSecondary }} className="text-[11px] mt-0.5">
                          {item.reason}
                        </p>
                        <p
                          style={{ color: persona.textMuted }}
                          className="inline-flex items-center gap-1 text-[10px] font-bold mt-1.5"
                        >
                          <Wallet className="w-3 h-3 shrink-0" />
                          <span>{walletLabel}</span>
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-sm font-black tabular-nums whitespace-nowrap mr-1">
                          {formatRupiah(item.price)}
                        </span>
                        <button
                          type="button"
                          onClick={() => openEditVaultModal(item)}
                          aria-label={`Edit ${item.title}`}
                          style={{ color: persona.textSecondary }}
                          className="hover:opacity-100 opacity-75 p-1.5 rounded-lg transition-opacity"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ kind: "vault", item })}
                          aria-label={`Hapus ${item.title}`}
                          style={{ color: persona.textMuted }}
                          className="hover:text-rose-500 p-1.5 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {item.status === "cooling" && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleAbortVault(item)}
                          className="flex-1 py-2.5 rounded-full bg-emerald-600 text-white text-xs font-extrabold active:scale-95"
                        >
                          Batal Beli
                        </button>
                        <button
                          type="button"
                          disabled={!isUnlocked}
                          onClick={() => void handleExecuteVaultBuy(item)}
                          style={{ backgroundColor: persona.accent, color: "#FFFFFF" }}
                          className="flex-1 py-2.5 rounded-full text-xs font-extrabold disabled:opacity-40"
                        >
                          {isUnlocked ? "Jadi Beli" : "Masih Ditahan"}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Tab 3: Uji Darurat */}
      {tab === "stress" && (
        <section
          style={surfaceStyle}
          className="border rounded-3xl p-4 lg:p-5 shadow-[0_4px_20px_rgba(15,23,42,0.06)] space-y-4"
        >
          <div>
            <div className="flex items-center gap-2">
              <Waves className="w-4 h-4" style={{ color: persona.accentText }} />
              <h2 className="text-sm font-black">Uji Ketahanan Bulan Ini</h2>
            </div>
            <p style={{ color: persona.textSecondary }} className="text-[11px] mt-0.5">
              Geser slider di bawah buat lihat apakah uang bulanan tetap cukup kalau ada kondisi berat.
            </p>
          </div>

          <div
            style={elevatedStyle}
            className="space-y-4 rounded-2xl border p-4"
          >
            <div>
              <div className="flex justify-between text-xs font-bold mb-1">
                <span>Tagihan / Harga Naik</span>
                <span className="tabular-nums">+{billInflationPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={40}
                step={5}
                value={billInflationPct}
                onChange={(e) => setBillInflationPct(Number(e.target.value))}
                className="w-full"
                style={{ accentColor: persona.accent }}
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-bold mb-1">
                <span>Akhir Pekan Ramai (Kondangan / Jalan)</span>
                <span className="tabular-nums">+{extraWeekends}x</span>
              </div>
              <input
                type="range"
                min={0}
                max={4}
                step={1}
                value={extraWeekends}
                onChange={(e) => setExtraWeekends(Number(e.target.value))}
                className="w-full"
                style={{ accentColor: persona.accent }}
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-bold mb-1">
                <span>Gaji / Pemasukan Tertunda</span>
                <span className="tabular-nums">-{incomeDropPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={50}
                step={5}
                value={incomeDropPct}
                onChange={(e) => setIncomeDropPct(Number(e.target.value))}
                className="w-full"
                style={{ accentColor: persona.accent }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div style={elevatedStyle} className="rounded-2xl border p-3.5">
              <p style={{ color: persona.textMuted }} className="text-[10px] font-extrabold uppercase">
                Uang Masuk
              </p>
              <p className="text-base font-black tabular-nums mt-0.5">
                {formatRupiah(stressResult.effectiveIncome)}
              </p>
            </div>
            <div style={elevatedStyle} className="rounded-2xl border p-3.5">
              <p style={{ color: persona.textMuted }} className="text-[10px] font-extrabold uppercase">
                Perkiraan Butuh
              </p>
              <p className="text-base font-black tabular-nums mt-0.5">
                {formatRupiah(stressResult.totalNeeded)}
              </p>
            </div>
            <div
              className={`rounded-2xl p-3.5 ${
                stressResult.gap < 0 ? "bg-rose-500/15" : "bg-emerald-500/15"
              }`}
            >
              <p style={{ color: persona.textSecondary }} className="text-[10px] font-extrabold uppercase">
                {stressResult.gap < 0 ? "Kurang / Minus" : "Masih Sisa"}
              </p>
              <p
                className={`text-base font-black tabular-nums mt-0.5 ${
                  stressResult.gap < 0 ? "text-rose-500" : "text-emerald-500"
                }`}
              >
                {stressResult.gap < 0 ? "-" : "+"}
                {formatRupiah(Math.abs(stressResult.gap))}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Modal Konfirmasi Hapus */}
      <AnimatePresence>
        {deleteTarget && (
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
              style={surfaceStyle}
              className="w-full max-w-sm rounded-t-3xl lg:rounded-3xl border p-5 pb-8 lg:pb-6 shadow-2xl space-y-4"
            >
              <div className="space-y-1">
                <h3 className="text-base font-extrabold">Konfirmasi Hapus</h3>
                <p style={{ color: persona.textSecondary }} className="text-xs leading-relaxed">
                  {deleteTarget.kind === "rule" ? (
                    <>
                      Hapus pos <b>{deleteTarget.rule.name}</b> dari pembagian gaji?
                    </>
                  ) : (
                    <>
                      Hapus <b>{deleteTarget.item.title}</b> ({formatRupiah(deleteTarget.item.price)})
                      dari Tahan Beli?
                      {deleteTarget.item.status === "aborted" && (
                        <span className="block text-[11px] font-bold text-emerald-500 mt-1">
                          Nominal Terselamat juga akan dikurangi {formatRupiah(deleteTarget.item.price)}.
                        </span>
                      )}
                    </>
                  )}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  style={inputStyle}
                  className="py-3 rounded-full border text-xs font-extrabold shadow-sm"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="py-3 rounded-full bg-rose-600 text-white text-xs font-extrabold shadow-sm"
                >
                  Ya, Hapus
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Tambah / Edit Pos */}
      <AnimatePresence>
        {isRuleModalOpen && (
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
              style={surfaceStyle}
              className="w-full max-w-md rounded-t-3xl lg:rounded-3xl border p-5 pb-8 lg:pb-6 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="text-base font-extrabold">
                    {editingRuleId ? "Edit Pos Gaji" : "Tambah Pos Gaji"}
                  </h3>
                  <p style={{ color: persona.textSecondary }} className="text-[11px]">
                    Pos di atas akan diprioritaskan lebih dulu saat gaji masuk.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsRuleModalOpen(false)}
                  style={inputStyle}
                  className="w-8 h-8 rounded-full border flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSaveRule} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-extrabold mb-1">Nama Pos</label>
                  <input
                    type="text"
                    required
                    value={ruleName}
                    onChange={(e) => setRuleName(e.target.value)}
                    placeholder="mis. Cicilan Motor, Makan Siang, Dana Darurat"
                    style={inputStyle}
                    className="w-full border rounded-2xl px-4 py-3 text-sm font-bold shadow-sm focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-extrabold mb-1">Jenis Pos</label>
                    <select
                      value={ruleTier}
                      onChange={(e) => setRuleTier(e.target.value as WaterfallTier)}
                      style={inputStyle}
                      className="w-full border rounded-2xl px-3 py-3 text-xs font-bold shadow-sm"
                    >
                      <option value="bills">1. Tagihan Wajib</option>
                      <option value="buffer">2. Uang Harian</option>
                      <option value="sinking">3. Tabungan Target</option>
                      <option value="surplus">4. Sisa & Investasi</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-extrabold mb-1">Cara Hitung</label>
                    <select
                      value={ruleMode}
                      onChange={(e) => {
                        const nextMode = e.target.value as WaterfallMode;
                        setRuleMode(nextMode);
                        setRuleValue(nextMode === "percent" ? "10" : "500.000");
                      }}
                      style={inputStyle}
                      className="w-full border rounded-2xl px-3 py-3 text-xs font-bold shadow-sm"
                    >
                      <option value="percent">Persen gaji (%)</option>
                      <option value="fixed">Nominal tetap (Rp)</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-extrabold mb-1">
                      Jumlah ({ruleMode === "percent" ? "%" : "Rp"})
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={ruleValue}
                      onChange={(e) =>
                        setRuleValue(
                          ruleMode === "percent"
                            ? e.target.value.replace(/\D/g, "")
                            : formatThousandsId(e.target.value)
                        )
                      }
                      style={inputStyle}
                      className="w-full border rounded-2xl px-4 py-3 text-sm font-extrabold tabular-nums shadow-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-extrabold mb-1">
                      Batas Maksimal (Opsional)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={ruleCap}
                      onChange={(e) => setRuleCap(formatThousandsId(e.target.value))}
                      placeholder="mis. 25.000.000"
                      style={inputStyle}
                      className="w-full border rounded-2xl px-4 py-3 text-sm font-extrabold tabular-nums shadow-sm"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  style={{
                    backgroundImage: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
                    color: persona.heroText,
                  }}
                  className="w-full py-3.5 rounded-full text-sm font-extrabold"
                >
                  {editingRuleId ? "Simpan Perubahan" : "Simpan Pos"}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Tambah / Edit Tahan Barang */}
      <AnimatePresence>
        {isVaultModalOpen && (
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
              style={surfaceStyle}
              className="w-full max-w-md rounded-t-3xl lg:rounded-3xl border p-5 pb-8 lg:pb-6 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="text-base font-extrabold">
                    {editingVaultId ? "Edit Rencana Beli" : "Tahan Rencana Beli"}
                  </h3>
                  <p style={{ color: persona.textSecondary }} className="text-[11px]">
                    Beri jeda waktu biar nggak impulsif checkout.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsVaultModalOpen(false)}
                  style={inputStyle}
                  className="w-8 h-8 rounded-full border flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSaveVaultPlan} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-extrabold mb-1">
                    Nama Barang / Keinginan
                  </label>
                  <input
                    type="text"
                    required
                    value={vaultTitle}
                    onChange={(e) => setVaultTitle(e.target.value)}
                    placeholder="mis. Headphone, Sepatu Lari, Gadget"
                    style={inputStyle}
                    className="w-full border rounded-2xl px-4 py-3 text-sm font-bold shadow-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-extrabold mb-1">
                      Perkiraan Harga (Rp)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={vaultPrice}
                      onChange={(e) => setVaultPrice(formatThousandsId(e.target.value))}
                      style={inputStyle}
                      className="w-full border rounded-2xl px-4 py-3 text-sm font-extrabold tabular-nums shadow-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-extrabold mb-1">Lama Menunggu</label>
                    <select
                      value={vaultCooldown}
                      onChange={(e) => setVaultCooldown(Number(e.target.value) as 24 | 72 | 168)}
                      style={inputStyle}
                      className="w-full border rounded-2xl px-3 py-3 text-xs font-bold shadow-sm"
                    >
                      <option value={24}>1 Hari (24 jam)</option>
                      <option value={72}>3 Hari (72 jam)</option>
                      <option value={168}>7 Hari (1 minggu)</option>
                    </select>
                  </div>
                </div>
                {wallets.length > 0 && (
                  <div>
                    <label className="block text-[11px] font-extrabold mb-1">
                      Pakai Saldo Dompet Mana (Jika Jadi Beli)
                    </label>
                    <select
                      value={vaultWalletId}
                      onChange={(e) => setVaultWalletId(e.target.value)}
                      style={inputStyle}
                      className="w-full border rounded-2xl px-3 py-3 text-xs font-bold shadow-sm"
                    >
                      {wallets.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name} ({formatRupiah(w.balance)})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-[11px] font-extrabold mb-1">
                    Alasan Beli (Pengingat Diri)
                  </label>
                  <input
                    type="text"
                    value={vaultReason}
                    onChange={(e) => setVaultReason(e.target.value)}
                    placeholder="mis. Yang lama sudah rusak / cuma lagi diskon"
                    style={inputStyle}
                    className="w-full border rounded-2xl px-4 py-3 text-xs font-semibold shadow-sm"
                  />
                </div>
                {editingVaultId && (
                  <label
                    style={inputStyle}
                    className="flex items-center gap-2 border rounded-2xl px-3.5 py-2.5 text-xs font-bold shadow-sm cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={resetCooldownOnEdit}
                      onChange={(e) => setResetCooldownOnEdit(e.target.checked)}
                      className="rounded"
                    />
                    <RotateCcw className="w-3.5 h-3.5 opacity-70" />
                    <span>Mulai ulang timer tunggu dari sekarang</span>
                  </label>
                )}
                <button
                  type="submit"
                  style={{
                    backgroundImage: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
                    color: persona.heroText,
                  }}
                  className="w-full py-3.5 rounded-full text-sm font-extrabold"
                >
                  {editingVaultId ? "Simpan Perubahan" : "Simpan ke Tahan Beli"}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <BottomNav
        openCatatSignal={triggerCatat}
        streakDays={streakDays}
        wallets={wallets.map((w) => ({ id: w.id, name: w.name, balance: w.balance }))}
        monthlyBudget={paycheckAmount || 1_000_000}
        monthlyExpense={monthlyExpense}
        accentColor={persona.accent}
        onTransactionSaved={() => {
          showToast("Transaksi tersimpan & hitungan diperbarui.");
          void loadData();
        }}
      />
    </motion.main>
  );
}