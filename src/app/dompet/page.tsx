"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import BottomNav from "@/components/BottomNav";
import ProviderLogo, { detectProvider } from "@/components/ProviderLogo";
import { usePersona } from "@/components/PersonaProvider";
import { DEFAULT_PERSONA, PERSONAS } from "@/lib/personas";
import { createClient } from "@/lib/supabase";
import {
  adjustWalletBalance,
  getRecentTransactions,
  getStreak,
  getWallets,
  saveTransaction,
} from "@/lib/transactions";
import { playCatatSound } from "@/lib/catatSound";

const BUDGET_LS_KEY = "rupitrack_monthly_budget";
const WALLET_META_LS_KEY = "rupitrack_wallet_meta_v1";

type WalletRole = "spend" | "bills" | "vault" | "reserve";
type AccountType = "bank" | "e-wallet" | "cash" | "investment";

interface WalletMeta {
  role: WalletRole;
  minBuffer: number;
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
  note: string | null;
  merchant: string | null;
  transaction_date: string;
  wallet_id?: string | null;
  categories: { name: string } | null;
}

const ROLE_INFO: Record<WalletRole, { label: string; hint: string; cls: string }> = {
  spend: {
    label: "Harian",
    hint: "Dipakai buat makan, kopi, & transport rutin.",
    cls: "bg-emerald-50 text-emerald-700",
  },
  bills: {
    label: "Tagihan",
    hint: "Diamankan buat listrik, internet, & cicilan.",
    cls: "bg-amber-50 text-amber-700",
  },
  vault: {
    label: "Vault",
    hint: "Pos terpisah buat target beli atau sinking fund.",
    cls: "bg-indigo-50 text-indigo-700",
  },
  reserve: {
    label: "Darurat",
    hint: "Kas cadangan yang sebisa mungkin tidak disentuh.",
    cls: "bg-sky-50 text-sky-700",
  },
};

const PERSONA_FLAVOR: Record<
  string,
  { badge: string; tagline: string; cardBorder: string; heroText: string }
> = {
  calmpaper: {
    badge: "Calm Paper",
    tagline: "Tenang, terukur, tanpa distraksi.",
    cardBorder: "rgba(30, 41, 59, 0.08)",
    heroText: "#FFFFFF",
  },
  hypearcade: {
    badge: "Hype Arcade",
    tagline: "Cepat, tajam, siap gas transaksi.",
    cardBorder: "rgba(15, 23, 42, 0.14)",
    heroText: "#FFFFFF",
  },
  minimalzen: {
    badge: "Minimal Zen",
    tagline: "Ruang lega untuk saldo yang jujur.",
    cardBorder: "rgba(15, 23, 42, 0.07)",
    heroText: "#FFFFFF",
  },
  boldvault: {
    badge: "Bold Vault",
    tagline: "Kontras tinggi, disiplin penuh.",
    cardBorder: "rgba(15, 23, 42, 0.16)",
    heroText: "#FFFFFF",
  },
};

const QUICK_PROVIDERS: Array<{
  label: string;
  name: string;
  type: AccountType;
  role: WalletRole;
  minBuffer: string;
}> = [
  { label: "BCA", name: "BCA Tahapan", type: "bank", role: "bills", minBuffer: "500.000" },
  { label: "Permata", name: "Permata ME", type: "bank", role: "reserve", minBuffer: "500.000" },
  { label: "Mandiri", name: "Mandiri Livin", type: "bank", role: "bills", minBuffer: "500.000" },
  { label: "SeaBank", name: "SeaBank Vault", type: "bank", role: "vault", minBuffer: "0" },
  { label: "GoPay", name: "GoPay Harian", type: "e-wallet", role: "spend", minBuffer: "100.000" },
  { label: "OVO", name: "OVO Cash", type: "e-wallet", role: "spend", minBuffer: "100.000" },
  { label: "DANA", name: "DANA Dompet", type: "e-wallet", role: "spend", minBuffer: "100.000" },
  { label: "ShopeePay", name: "ShopeePay", type: "e-wallet", role: "spend", minBuffer: "50.000" },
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

export default function DompetPage() {
  const { personaId, persona: ctxPersona, isLocked } = usePersona();
  const persona =
    (personaId && personaId in PERSONAS ? PERSONAS[personaId] : ctxPersona) ?? DEFAULT_PERSONA;
  const flavor = PERSONA_FLAVOR[persona.id] ?? {
    badge: persona.name ?? "RupiTrack",
    tagline: "Kelola dompet bank & e-wallet terarah.",
    cardBorder: "rgba(30, 41, 59, 0.08)",
    heroText: "#FFFFFF",
  };

  const [loading, setLoading] = useState(true);
  const [hideBalances, setHideBalances] = useState(false);
  const [wallets, setWallets] = useState<WalletItem[]>([]);
  const [walletMetaMap, setWalletMetaMap] = useState<Record<string, WalletMeta>>({});
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [streakDays, setStreakDays] = useState(0);
  const [triggerCatat, setTriggerCatat] = useState(0);
  const [monthlyBudget, setMonthlyBudget] = useState(4_000_000);
  const [currentMonthPrefix, setCurrentMonthPrefix] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  // Create modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState<AccountType>("e-wallet");
  const [newRole, setNewRole] = useState<WalletRole>("spend");
  const [newBalance, setNewBalance] = useState("250.000");
  const [newMinBuffer, setNewMinBuffer] = useState("100.000");
  const [creatingWallet, setCreatingWallet] = useState(false);

  // Transfer modal
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [fromWalletId, setFromWalletId] = useState("");
  const [toWalletId, setToWalletId] = useState("");
  const [transferAmount, setTransferAmount] = useState("150.000");
  const [transferNote, setTransferNote] = useState("");
  const [transferring, setTransferring] = useState(false);

  // Adjust modal
  const [adjustWallet, setAdjustWallet] = useState<WalletItem | null>(null);
  const [adjustMode, setAdjustMode] = useState<"add" | "sub">("add");
  const [adjustAmount, setAdjustAmount] = useState("100.000");
  const [adjustReason, setAdjustReason] = useState("");
  const [adjusting, setAdjusting] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(msg);
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
  }, []);

  useEffect(() => () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
  }, []);

  useEffect(() => {
    setCurrentMonthPrefix(toLocalYearMonth(new Date()));
    try {
      const savedBudget = Number(localStorage.getItem(BUDGET_LS_KEY) || 0);
      if (Number.isFinite(savedBudget) && savedBudget > 0) setMonthlyBudget(Math.round(savedBudget));
      const rawMeta = localStorage.getItem(WALLET_META_LS_KEY);
      if (rawMeta) {
        const parsed = JSON.parse(rawMeta) as Record<string, WalletMeta>;
        if (parsed && typeof parsed === "object") setWalletMetaMap(parsed);
      }
    } catch {
      // ignore
    }
  }, []);

  const persistMetaMap = useCallback((next: Record<string, WalletMeta>) => {
    setWalletMetaMap(next);
    try {
      localStorage.setItem(WALLET_META_LS_KEY, JSON.stringify(next));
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
        getRecentTransactions(100),
        getStreak(),
      ]);

      if (walletRes.status === "fulfilled" && Array.isArray(walletRes.value)) {
        const mapped: WalletItem[] = walletRes.value.map((w) => ({
          id: String(w.id),
          name: String(w.name),
          type: String((w as { type?: string }).type || "e-wallet"),
          balance: Number(w.balance || 0),
        }));
        setWallets(mapped);
        if (mapped.length >= 2) {
          setFromWalletId((p) => p || mapped[0].id);
          setToWalletId((p) => p || mapped[1].id);
        } else if (mapped.length === 1) {
          setFromWalletId((p) => p || mapped[0].id);
          setToWalletId((p) => p || mapped[0].id);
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

  const getMeta = useCallback(
    (wallet: WalletItem): WalletMeta => {
      const existing = walletMetaMap[wallet.id];
      if (existing) return existing;
      const lower = `${wallet.name} ${wallet.type}`.toLowerCase();
      if (lower.includes("permata") || lower.includes("darurat")) {
        return { role: "reserve", minBuffer: 500_000 };
      }
      if (lower.includes("tagihan") || lower.includes("bca") || lower.includes("mandiri")) {
        return { role: "bills", minBuffer: 300_000 };
      }
      if (lower.includes("vault") || lower.includes("seabank")) {
        return { role: "vault", minBuffer: 0 };
      }
      return { role: "spend", minBuffer: 100_000 };
    },
    [walletMetaMap]
  );

  const totalBalance = useMemo(
    () => wallets.reduce((acc, w) => acc + Number(w.balance || 0), 0),
    [wallets]
  );

  const monthlyExpense = useMemo(
    () =>
      transactions
        .filter(
          (t) =>
            t.type === "expense" &&
            (!currentMonthPrefix || toTxYearMonth(t.transaction_date) === currentMonthPrefix)
        )
        .reduce((acc, t) => acc + Number(t.amount || 0), 0),
    [transactions, currentMonthPrefix]
  );

  const filteredWallets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return wallets;
    return wallets.filter((w) => {
      const provider = detectProvider(w.name, w.type)?.label ?? "";
      return (
        w.name.toLowerCase().includes(q) ||
        w.type.toLowerCase().includes(q) ||
        provider.toLowerCase().includes(q)
      );
    });
  }, [wallets, searchQuery]);

  const handleCreateWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return showToast("Nama dompet wajib diisi.");
    const initBal = parseThousandsId(newBalance);
    const minBuf = parseThousandsId(newMinBuffer);

    setCreatingWallet(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Silakan login terlebih dahulu.");

      const { data, error } = await supabase
        .from("wallets")
        .insert({ user_id: user.id, name: newName.trim(), type: newType, balance: initBal })
        .select("id")
        .single();
      if (error) throw new Error(error.message);

      if (data?.id) {
        persistMetaMap({ ...walletMetaMap, [String(data.id)]: { role: newRole, minBuffer: minBuf } });
      }
      setNewName("");
      setIsCreateOpen(false);
      playCatatSound("coin_drop", { personaId: persona.id, streakDays });
      showToast("Dompet baru tersimpan.");
      await loadData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Gagal membuat dompet.");
    } finally {
      setCreatingWallet(false);
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseThousandsId(transferAmount);
    const src = wallets.find((w) => w.id === fromWalletId);
    const dst = wallets.find((w) => w.id === toWalletId);
    if (!src || !dst || src.id === dst.id) return showToast("Pilih dompet asal & tujuan berbeda.");
    if (amt <= 0) return showToast("Nominal transfer harus lebih dari 0.");
    if (src.balance < amt) return showToast("Saldo dompet asal kurang.");

    setTransferring(true);
    try {
      await adjustWalletBalance(src.id, -amt);
      await adjustWalletBalance(dst.id, amt);
      await saveTransaction(
        {
          type: "transfer",
          amount: amt,
          note: transferNote.trim() || `Transfer ${src.name} -> ${dst.name}`,
          category: "Transfer",
          source: "manual",
          wallet_id: src.id,
        },
        src.id
      );
      setTransferNote("");
      setIsTransferOpen(false);
      playCatatSound("coin_drop", { personaId: persona.id, streakDays });
      showToast(`Transfer ${formatRupiah(amt)} ke ${dst.name} berhasil.`);
      await loadData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Transfer gagal.");
    } finally {
      setTransferring(false);
    }
  };

  const handleAdjustBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustWallet) return;
    const amt = parseThousandsId(adjustAmount);
    if (amt <= 0) return showToast("Nominal harus lebih dari 0.");

    setAdjusting(true);
    try {
      await adjustWalletBalance(adjustWallet.id, adjustMode === "add" ? amt : -amt);
      await saveTransaction(
        {
          type: adjustMode === "add" ? "income" : "expense",
          amount: amt,
          note:
            adjustReason.trim() ||
            (adjustMode === "add" ? `Top-up ${adjustWallet.name}` : `Koreksi ${adjustWallet.name}`),
          category: adjustMode === "add" ? "Top-up" : "Koreksi",
          source: "manual",
          wallet_id: adjustWallet.id,
        },
        adjustWallet.id
      );
      setAdjustWallet(null);
      setAdjustReason("");
      playCatatSound("coin_drop", { personaId: persona.id, streakDays });
      showToast("Saldo dompet diperbarui.");
      await loadData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Gagal update saldo.");
    } finally {
      setAdjusting(false);
    }
  };

  const handleDeleteWallet = async (wallet: WalletItem) => {
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Silakan login terlebih dahulu.");
      const { error } = await supabase
        .from("wallets")
        .delete()
        .eq("id", wallet.id)
        .eq("user_id", user.id);
      if (error) throw new Error(error.message);

      const nextMeta = { ...walletMetaMap };
      delete nextMeta[wallet.id];
      persistMetaMap(nextMeta);
      showToast(`"${wallet.name}" dihapus.`);
      await loadData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Gagal menghapus dompet.");
    }
  };

  const fromObj = wallets.find((w) => w.id === fromWalletId);
  const toObj = wallets.find((w) => w.id === toWalletId);
  const transferNum = parseThousandsId(transferAmount);
  const fromAfter = fromObj ? fromObj.balance - transferNum : 0;
  const fromMinBuf = fromObj ? getMeta(fromObj).minBuffer : 0;

  return (
    <motion.main
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      aria-hidden={isLocked}
      style={{ backgroundColor: persona.bg }}
      className={`min-h-screen overflow-x-hidden px-4 lg:px-6 pt-6 pb-28 text-[#1E293B] ${
        isLocked ? "pointer-events-none select-none" : ""
      }`}
    >
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="fixed top-5 left-1/2 -translate-x-1/2 z-50 bg-[#1E293B] text-white text-xs font-bold px-4 py-2.5 rounded-2xl shadow-lg flex items-center gap-2"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#FFC34D]" />
            <span>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <header className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            aria-label="Kembali ke Beranda"
            style={{ borderColor: flavor.cardBorder }}
            className="w-10 h-10 rounded-2xl bg-white border flex items-center justify-center shadow-sm"
          >
            <ArrowLeft className="w-4 h-4 text-slate-700" />
          </Link>
          <div>
            <div className="flex items-center gap-1.5">
              <span
                style={{ backgroundColor: persona.accentSoft, color: persona.accentText }}
                className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full"
              >
                RupiTrack · {flavor.badge}
              </span>
            </div>
            <h1 className="text-lg font-black leading-tight mt-0.5">Dompet</h1>
            <p className="text-[10px] font-medium text-slate-500">{flavor.tagline}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setHideBalances((v) => !v)}
            aria-label="Sembunyikan saldo"
            style={{ borderColor: flavor.cardBorder }}
            className="w-10 h-10 rounded-2xl bg-white border flex items-center justify-center shadow-sm text-slate-600"
          >
            {hideBalances ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setIsTransferOpen(true)}
            style={{ borderColor: flavor.cardBorder }}
            className="inline-flex items-center gap-1.5 bg-white border text-slate-800 px-3 py-2.5 rounded-2xl text-xs font-extrabold shadow-sm"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" style={{ color: persona.accentText }} />
            <span className="hidden sm:inline">Transfer</span>
          </button>
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            style={{ backgroundColor: persona.accent }}
            className="inline-flex items-center gap-1.5 text-white px-3.5 py-2.5 rounded-2xl text-xs font-extrabold shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah</span>
          </button>
        </div>
      </header>

      {/* Persona Hero Balance Banner + Search */}
      <section
        style={{
          background: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.accent})`,
          color: flavor.heroText,
        }}
        className="rounded-3xl p-4 lg:p-5 shadow-[0_10px_28px_rgba(15,23,42,0.12)] mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div>
          <p className="text-[10px] font-extrabold uppercase tracking-wider opacity-80">
            Total Saldo · {wallets.length} Dompet
          </p>
          <p className="text-2xl lg:text-3xl font-black tabular-nums mt-0.5">
            {loading ? "..." : hideBalances ? "Rp ••••••" : formatRupiah(totalBalance)}
          </p>
        </div>
        <div className="relative sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari BCA, Permata, GoPay..."
            className="w-full bg-white/95 text-slate-900 rounded-2xl pl-10 pr-3 py-2 text-xs font-semibold shadow-sm focus:outline-none"
          />
        </div>
      </section>

      {/* Wallet List */}
      {loading ? (
        <div className="bg-white rounded-3xl p-8 text-center text-xs text-slate-400">
          Memuat dompet...
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredWallets.map((w) => {
            const meta = getMeta(w);
            const role = ROLE_INFO[meta.role];
            const provider = detectProvider(w.name, w.type);
            const lowBuffer = meta.minBuffer > 0 && w.balance < meta.minBuffer;

            return (
              <div
                key={w.id}
                style={{ borderColor: flavor.cardBorder }}
                className="bg-white rounded-3xl p-4 border shadow-[0_4px_20px_rgba(30,41,59,0.04)] space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ProviderLogo name={w.name} type={w.type} accentColor={persona.accent} size={42} />
                    <div className="min-w-0">
                      <h2 className="text-sm font-black truncate">{w.name}</h2>
                      <p className="text-[10px] font-bold text-slate-400">
                        {provider?.label ?? w.type} ·{" "}
                        <span className={`px-1.5 py-0.5 rounded-full ${role.cls}`}>{role.label}</span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteWallet(w)}
                    aria-label={`Hapus ${w.name}`}
                    className="text-slate-300 hover:text-rose-500 p-1"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div>
                  <p className="text-xl font-black tabular-nums">
                    {hideBalances ? "Rp ••••••" : formatRupiah(w.balance)}
                  </p>
                  {lowBuffer && (
                    <p className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-600 mt-0.5">
                      <AlertTriangle className="w-3 h-3" />
                      <span>Di bawah batas aman ({formatRupiah(meta.minBuffer)})</span>
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAdjustWallet(w);
                      setAdjustMode("add");
                      setAdjustAmount("100.000");
                      setAdjustReason("");
                    }}
                    style={{ backgroundColor: persona.accent }}
                    className="py-2 rounded-xl text-white text-xs font-extrabold"
                  >
                    + / - Saldo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFromWalletId(w.id);
                      const other = wallets.find((x) => x.id !== w.id);
                      if (other) setToWalletId(other.id);
                      setIsTransferOpen(true);
                    }}
                    style={{ backgroundColor: persona.accentSoft, color: persona.accentText }}
                    className="py-2 rounded-xl text-xs font-extrabold"
                  >
                    Transfer
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Modal Tambah Dompet */}
      <AnimatePresence>
        {isCreateOpen && (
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
              style={{ backgroundColor: persona.bg }}
              className="w-full max-w-md rounded-t-3xl lg:rounded-3xl p-5 pb-8 lg:pb-6 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-extrabold">Tambah Dompet</h3>
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="w-8 h-8 rounded-full bg-white flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5 mb-3">
                {QUICK_PROVIDERS.map((qp) => (
                  <button
                    key={qp.label}
                    type="button"
                    onClick={() => {
                      setNewName(qp.name);
                      setNewType(qp.type);
                      setNewRole(qp.role);
                      setNewMinBuffer(qp.minBuffer);
                    }}
                    style={{ borderColor: flavor.cardBorder }}
                    className="px-2.5 py-1 rounded-full bg-white border text-[11px] font-extrabold text-slate-700 shadow-sm"
                  >
                    {qp.label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleCreateWallet} className="space-y-3">
                <div>
                  <label className="block text-xs font-extrabold text-slate-800">Nama Dompet</label>
                  <p className="text-[10px] text-slate-500 mb-1">
                    Dipakai untuk deteksi logo bank/e-wallet otomatis.
                  </p>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="mis. BCA Tahapan, Permata ME, GoPay"
                    className="w-full bg-white rounded-2xl px-4 py-2.5 text-sm font-bold shadow-sm focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-extrabold text-slate-800 mb-1">
                      Jenis Akun
                    </label>
                    <select
                      value={newType}
                      onChange={(e) => setNewType(e.target.value as AccountType)}
                      className="w-full bg-white rounded-2xl px-3 py-2.5 text-xs font-bold shadow-sm"
                    >
                      <option value="bank">Bank</option>
                      <option value="e-wallet">E-Wallet</option>
                      <option value="cash">Tunai</option>
                      <option value="investment">Investasi</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-extrabold text-slate-800 mb-1">
                      Fungsi Dompet
                    </label>
                    <select
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value as WalletRole)}
                      className="w-full bg-white rounded-2xl px-3 py-2.5 text-xs font-bold shadow-sm"
                    >
                      <option value="spend">Harian</option>
                      <option value="bills">Tagihan</option>
                      <option value="vault">Vault</option>
                      <option value="reserve">Darurat</option>
                    </select>
                  </div>
                </div>
                <p className="text-[10px] text-slate-500 -mt-1">{ROLE_INFO[newRole].hint}</p>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-extrabold text-slate-800">
                      Saldo Awal (Rp)
                    </label>
                    <p className="text-[10px] text-slate-500 mb-1">Posisi saldo saat ini.</p>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={newBalance}
                      onChange={(e) => setNewBalance(formatThousandsId(e.target.value))}
                      className="w-full bg-white rounded-2xl px-3.5 py-2.5 text-sm font-extrabold tabular-nums shadow-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-extrabold text-slate-800">
                      Batas Aman (Rp)
                    </label>
                    <p className="text-[10px] text-slate-500 mb-1">Muncul warning jika turun.</p>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={newMinBuffer}
                      onChange={(e) => setNewMinBuffer(formatThousandsId(e.target.value))}
                      className="w-full bg-white rounded-2xl px-3.5 py-2.5 text-sm font-extrabold tabular-nums shadow-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={creatingWallet}
                  style={{ backgroundColor: persona.accent }}
                  className="w-full py-3.5 rounded-full text-white text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {creatingWallet && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Simpan Dompet</span>
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Transfer */}
      <AnimatePresence>
        {isTransferOpen && (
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
              style={{ backgroundColor: persona.bg }}
              className="w-full max-w-md rounded-t-3xl lg:rounded-3xl p-5 pb-8 lg:pb-6 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-extrabold">Transfer Antar-Dompet</h3>
                <button
                  type="button"
                  onClick={() => setIsTransferOpen(false)}
                  className="w-8 h-8 rounded-full bg-white flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleTransfer} className="space-y-3">
                <div>
                  <label className="block text-xs font-extrabold text-slate-800 mb-1">
                    Dari Dompet
                  </label>
                  <select
                    value={fromWalletId}
                    onChange={(e) => setFromWalletId(e.target.value)}
                    className="w-full bg-white rounded-2xl px-3 py-2.5 text-xs font-bold shadow-sm"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({formatRupiah(w.balance)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-800 mb-1">
                    Ke Dompet
                  </label>
                  <select
                    value={toWalletId}
                    onChange={(e) => setToWalletId(e.target.value)}
                    className="w-full bg-white rounded-2xl px-3 py-2.5 text-xs font-bold shadow-sm"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({formatRupiah(w.balance)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-800">
                    Nominal Transfer (Rp)
                  </label>
                  <p className="text-[10px] text-slate-500 mb-1">
                    Otomatis mengurangi saldo asal & menambah tujuan.
                  </p>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={transferAmount}
                    onChange={(e) => setTransferAmount(formatThousandsId(e.target.value))}
                    className="w-full bg-white rounded-2xl px-4 py-2.5 text-lg font-extrabold tabular-nums shadow-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-800 mb-1">
                    Catatan (Opsional)
                  </label>
                  <input
                    type="text"
                    value={transferNote}
                    onChange={(e) => setTransferNote(e.target.value)}
                    placeholder="mis. Top-up saldo harian, setoran darurat"
                    className="w-full bg-white rounded-2xl px-4 py-2.5 text-xs font-semibold shadow-sm"
                  />
                </div>

                {fromObj && toObj && fromObj.id !== toObj.id && (
                  <div className="rounded-2xl bg-white/90 p-3 text-[11px] space-y-1">
                    <p className="font-bold text-slate-700 tabular-nums">
                      Sisa {fromObj.name}: <b>{formatRupiah(fromAfter)}</b> ·{" "}
                      {toObj.name}: <b>{formatRupiah(toObj.balance + transferNum)}</b>
                    </p>
                    {fromMinBuf > 0 && fromAfter < fromMinBuf && (
                      <p className="text-amber-700 font-semibold">
                        Catatan: saldo asal akan turun di bawah batas aman ({formatRupiah(fromMinBuf)}).
                      </p>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={transferring}
                  style={{ backgroundColor: persona.accent }}
                  className="w-full py-3.5 rounded-full text-white text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {transferring && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Kirim Sekarang</span>
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Adjust Saldo */}
      <AnimatePresence>
        {adjustWallet && (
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
              style={{ backgroundColor: persona.bg }}
              className="w-full max-w-md rounded-t-3xl lg:rounded-3xl p-5 pb-8 lg:pb-6 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-extrabold">Saldo · {adjustWallet.name}</h3>
                <button
                  type="button"
                  onClick={() => setAdjustWallet(null)}
                  className="w-8 h-8 rounded-full bg-white flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleAdjustBalance} className="space-y-3">
                <div className="grid grid-cols-2 gap-1.5 bg-white p-1 rounded-2xl shadow-sm">
                  <button
                    type="button"
                    onClick={() => setAdjustMode("add")}
                    className={`py-2 rounded-xl text-xs font-extrabold ${
                      adjustMode === "add" ? "bg-emerald-600 text-white" : "text-slate-500"
                    }`}
                  >
                    + Tambah
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdjustMode("sub")}
                    className={`py-2 rounded-xl text-xs font-extrabold ${
                      adjustMode === "sub" ? "bg-rose-600 text-white" : "text-slate-500"
                    }`}
                  >
                    - Koreksi
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-800">Nominal (Rp)</label>
                  <p className="text-[10px] text-slate-500 mb-1">
                    {adjustMode === "add"
                      ? "Dicatat sebagai pemasukan/top-up di riwayat."
                      : "Dicatat sebagai koreksi pengeluaran di riwayat."}
                  </p>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={adjustAmount}
                    onChange={(e) => setAdjustAmount(formatThousandsId(e.target.value))}
                    className="w-full bg-white rounded-2xl px-4 py-2.5 text-lg font-extrabold tabular-nums shadow-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-800 mb-1">
                    Alasan / Sumber
                  </label>
                  <input
                    type="text"
                    value={adjustReason}
                    onChange={(e) => setAdjustReason(e.target.value)}
                    placeholder="mis. Gajian, Cashback, Selisih opname"
                    className="w-full bg-white rounded-2xl px-4 py-2.5 text-xs font-semibold shadow-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={adjusting}
                  style={{ backgroundColor: persona.accent }}
                  className="w-full py-3.5 rounded-full text-white text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {adjusting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Simpan</span>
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
        monthlyBudget={monthlyBudget}
        monthlyExpense={monthlyExpense}
        accentColor={persona.accent}
        onTransactionSaved={() => {
          showToast("Transaksi tersimpan & saldo tersinkron.");
          void loadData();
        }}
      />
    </motion.main>
  );
}