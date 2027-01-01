"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import BottomNav from "@/components/BottomNav";
import ProviderLogo, { detectProvider } from "@/components/ProviderLogo";
import { usePersona } from "@/components/PersonaProvider";
import {
  DEFAULT_PERSONA,
  PERSONAS,
  type PersonaConfig,
  type PersonaId,
} from "@/lib/personas";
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
type CardIdentityKind = "bank" | "ewallet" | "cash";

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

const isPersonaId = (id: string | undefined): id is PersonaId =>
  Boolean(id && Object.prototype.hasOwnProperty.call(PERSONAS, id));

const ROLE_INFO: Record<WalletRole, { label: string; hint: string }> = {
  spend: {
    label: "Harian",
    hint: "Dipakai buat makan, kopi, & transport rutin.",
  },
  bills: {
    label: "Tagihan",
    hint: "Diamankan buat listrik, internet, & cicilan.",
  },
  vault: {
    label: "Vault",
    hint: "Pos terpisah buat target beli atau sinking fund.",
  },
  reserve: {
    label: "Darurat",
    hint: "Kas cadangan yang sebisa mungkin tidak disentuh.",
  },
};

const PERSONA_FLAVOR: Record<PersonaId, { badge: string; tagline: string }> = {
  "rupi-warm": {
    badge: "Rupi Warm",
    tagline: "Hangat, suportif, & terukur.",
  },
  "slate-pro": {
    badge: "Slate Pro",
    tagline: "Tegas, terstruktur, & fokus run-rate.",
  },
  "gold-rich": {
    badge: "Gold Rich",
    tagline: "Ambisius, tajam, & siap naik kelas.",
  },
  "eco-saver": {
    badge: "Eco Saver",
    tagline: "Hemat, sadar diri, & minim impulse.",
  },
};

interface CardIdentityStyle {
  kind: CardIdentityKind;
  badgeLabel: string;
  gradient: string;
  glow: string;
  borderColor: string;
  patternSvg: string;
}

function resolveCardIdentity(
  wallet: WalletItem,
  persona: PersonaConfig
): CardIdentityStyle {
  const lowerName = wallet.name.toLowerCase();
  const lowerType = wallet.type.toLowerCase();

  const isCash =
    lowerType === "cash" ||
    lowerName.includes("cash") ||
    lowerName.includes("tunai") ||
    lowerName.includes("fisik");

  if (isCash) {
    return {
      kind: "cash",
      badgeLabel: "Tunai",
      gradient: "linear-gradient(135deg, #B45309 0%, #D97706 60%, #78350F 100%)",
      glow: "rgba(217, 119, 6, 0.28)",
      borderColor: persona.isDark
        ? "rgba(253, 224, 71, 0.28)"
        : "rgba(180, 83, 9, 0.32)",
      patternSvg:
        "radial-gradient(circle at 88% 82%, rgba(254,240,138,0.16) 0 44px, transparent 45px)",
    };
  }

  const isEwallet =
    lowerType === "e-wallet" ||
    lowerType === "ewallet" ||
    lowerName.includes("gopay") ||
    lowerName.includes("ovo") ||
    lowerName.includes("dana") ||
    lowerName.includes("shopeepay") ||
    lowerName.includes("linkaja");

  if (isEwallet) {
    return {
      kind: "ewallet",
      badgeLabel: "E-Wallet",
      gradient: "linear-gradient(135deg, #047857 0%, #10B981 62%, #065F46 100%)",
      glow: "rgba(16, 185, 129, 0.28)",
      borderColor: persona.isDark
        ? "rgba(110, 231, 183, 0.28)"
        : "rgba(4, 120, 87, 0.32)",
      patternSvg:
        "radial-gradient(circle at 84% 22%, rgba(255,255,255,0.16) 0 42px, transparent 43px)",
    };
  }

  return {
    kind: "bank",
    badgeLabel: "Bank",
    gradient: "linear-gradient(135deg, #0B4F9C 0%, #1D6FD6 60%, #0F3A73 100%)",
    glow: "rgba(29, 111, 214, 0.3)",
    borderColor: persona.isDark
      ? "rgba(125, 211, 252, 0.3)"
      : "rgba(11, 79, 156, 0.34)",
    patternSvg:
      "radial-gradient(circle at 86% 18%, rgba(255,255,255,0.16) 0 38px, transparent 39px)",
  };
}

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

const formatCompactRupiah = (amount: number) => {
  const abs = Math.abs(Number(amount || 0));
  const sign = amount < 0 ? "-" : "";
  if (abs >= 1_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000).toFixed(1).replace(".", ",")}M`;
  }
  return formatRupiah(amount);
};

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
  const resolvedPersonaId: PersonaId = isPersonaId(personaId)
    ? personaId
    : DEFAULT_PERSONA.id;
  const persona = PERSONAS[resolvedPersonaId] ?? ctxPersona ?? DEFAULT_PERSONA;
  const isDark = Boolean(persona.isDark);
  const flavor = PERSONA_FLAVOR[resolvedPersonaId] ?? {
    badge: persona.name ?? "RupiTrack",
    tagline: "Kelola dompet bank & e-wallet terarah.",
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

  // Edit modal
  const [editingWallet, setEditingWallet] = useState<WalletItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editType, setEditType] = useState<AccountType>("bank");
  const [editRole, setEditRole] = useState<WalletRole>("spend");
  const [editMinBuffer, setEditMinBuffer] = useState("0");
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmation state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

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

  useEffect(
    () => () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    },
    []
  );

  useEffect(() => {
    setCurrentMonthPrefix(toLocalYearMonth(new Date()));
    try {
      const savedBudget = Number(localStorage.getItem(BUDGET_LS_KEY) || 0);
      if (Number.isFinite(savedBudget) && savedBudget > 0) {
        setMonthlyBudget(Math.round(savedBudget));
      }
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
            (!currentMonthPrefix ||
              toTxYearMonth(t.transaction_date) === currentMonthPrefix)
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
    if (!newName.trim()) {
      showToast("Nama dompet wajib diisi.");
      return;
    }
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
        .insert({
          user_id: user.id,
          name: newName.trim(),
          type: newType,
          balance: initBal,
        })
        .select("id")
        .single();
      if (error) throw new Error(error.message);

      if (data?.id) {
        persistMetaMap({
          ...walletMetaMap,
          [String(data.id)]: { role: newRole, minBuffer: minBuf },
        });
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

  const openEditModal = (wallet: WalletItem) => {
    const meta = getMeta(wallet);
    const normalizedType: AccountType =
      wallet.type === "bank" ||
      wallet.type === "e-wallet" ||
      wallet.type === "cash" ||
      wallet.type === "investment"
        ? wallet.type
        : "e-wallet";
    setEditingWallet(wallet);
    setEditName(wallet.name);
    setEditType(normalizedType);
    setEditRole(meta.role);
    setEditMinBuffer(formatThousandsId(String(meta.minBuffer)));
  };

  const handleSaveEditWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWallet) return;
    if (!editName.trim()) {
      showToast("Nama dompet wajib diisi.");
      return;
    }

    setSavingEdit(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Silakan login terlebih dahulu.");

      const { error } = await supabase
        .from("wallets")
        .update({ name: editName.trim(), type: editType })
        .eq("id", editingWallet.id)
        .eq("user_id", user.id);
      if (error) throw new Error(error.message);

      persistMetaMap({
        ...walletMetaMap,
        [editingWallet.id]: {
          role: editRole,
          minBuffer: parseThousandsId(editMinBuffer),
        },
      });

      setEditingWallet(null);
      showToast("Profil dompet diperbarui.");
      await loadData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Gagal mengedit dompet.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseThousandsId(transferAmount);
    const src = wallets.find((w) => w.id === fromWalletId);
    const dst = wallets.find((w) => w.id === toWalletId);
    if (!src || !dst || src.id === dst.id) {
      showToast("Pilih dompet asal & tujuan berbeda.");
      return;
    }
    if (amt <= 0) {
      showToast("Nominal transfer harus lebih dari 0.");
      return;
    }
    if (src.balance < amt) {
      showToast("Saldo dompet asal kurang.");
      return;
    }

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
    if (amt <= 0) {
      showToast("Nominal harus lebih dari 0.");
      return;
    }

    setAdjusting(true);
    try {
      await adjustWalletBalance(
        adjustWallet.id,
        adjustMode === "add" ? amt : -amt
      );
      await saveTransaction(
        {
          type: adjustMode === "add" ? "income" : "expense",
          amount: amt,
          note:
            adjustReason.trim() ||
            (adjustMode === "add"
              ? `Top-up ${adjustWallet.name}`
              : `Koreksi ${adjustWallet.name}`),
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
    if (confirmDeleteId !== wallet.id) {
      setConfirmDeleteId(wallet.id);
      return;
    }
    setDeletingId(wallet.id);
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
      setConfirmDeleteId(null);
      showToast(`"${wallet.name}" dihapus.`);
      await loadData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Gagal menghapus dompet.");
    } finally {
      setDeletingId(null);
    }
  };

  const fromObj = wallets.find((w) => w.id === fromWalletId);
  const toObj = wallets.find((w) => w.id === toWalletId);
  const transferNum = parseThousandsId(transferAmount);
  const fromAfter = fromObj ? fromObj.balance - transferNum : 0;
  const fromMinBuf = fromObj ? getMeta(fromObj).minBuffer : 0;

  const surfaceStyle: React.CSSProperties = {
    backgroundColor: persona.surface,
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
      className={`min-h-screen overflow-x-hidden px-4 lg:px-6 pt-6 pb-32 transition-colors duration-300 ${
        isLocked ? "pointer-events-none select-none" : ""
      }`}
    >
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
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
            className="w-10 h-10 rounded-2xl border flex items-center justify-center shadow-sm shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="min-w-0">
            <span
              style={{
                backgroundColor: persona.accentSoft,
                color: persona.accentText,
              }}
              className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full inline-block"
            >
              RupiTrack · {flavor.badge}
            </span>
            <h1 className="text-lg font-black leading-tight mt-0.5">Dompet</h1>
            <p
              style={{ color: persona.textSecondary }}
              className="text-[10px] font-medium truncate"
            >
              {flavor.tagline}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setHideBalances((v) => !v)}
            aria-label="Sembunyikan saldo"
            style={surfaceStyle}
            className="w-10 h-10 rounded-2xl border flex items-center justify-center shadow-sm"
          >
            {hideBalances ? (
              <EyeOff className="w-4 h-4" />
            ) : (
              <Eye className="w-4 h-4" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setIsTransferOpen(true)}
            style={surfaceStyle}
            className="inline-flex items-center gap-1.5 border px-3 py-2.5 rounded-2xl text-xs font-extrabold shadow-sm"
          >
            <ArrowLeftRight
              className="w-3.5 h-3.5"
              style={{ color: persona.accentText }}
            />
            <span className="hidden sm:inline">Transfer</span>
          </button>
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            style={{
              backgroundImage: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
              color: persona.heroText,
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl text-xs font-extrabold shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah</span>
          </button>
        </div>
      </header>

      {/* Persona Hero Balance Banner + Search */}
      <section
        style={{
          backgroundImage: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
          color: persona.heroText,
        }}
        className="rounded-3xl p-4 lg:p-5 shadow-[0_10px_28px_rgba(15,23,42,0.16)] mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div>
          <p className="text-[10px] font-extrabold uppercase tracking-wider opacity-85">
            Total Saldo · {wallets.length} Dompet
          </p>
          <p className="text-2xl lg:text-3xl font-black tabular-nums mt-0.5">
            {loading
              ? "..."
              : hideBalances
                ? "Rp ••••••"
                : formatRupiah(totalBalance)}
          </p>
        </div>
        <div className="relative sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari Bank, E-Wallet, Cash..."
            className="w-full bg-white/95 text-slate-900 rounded-2xl pl-10 pr-3 py-2 text-xs font-semibold shadow-sm focus:outline-none"
          />
        </div>
      </section>

      {/* Compact Wallet Grid ala Profil (2 kolom mobile, 3 kolom desktop) */}
      {loading ? (
        <div
          style={surfaceStyle}
          className="rounded-3xl border p-8 text-center text-xs opacity-70"
        >
          Memuat dompet...
        </div>
      ) : (
        <section className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3.5">
          {filteredWallets.map((w) => {
            const meta = getMeta(w);
            const role = ROLE_INFO[meta.role];
            const provider = detectProvider(w.name, w.type);
            const lowBuffer = meta.minBuffer > 0 && w.balance < meta.minBuffer;
            const identity = resolveCardIdentity(w, persona);
            const isConfirmingDelete = confirmDeleteId === w.id;

            return (
              <div
                key={w.id}
                style={{
                  backgroundImage: identity.gradient,
                  borderColor: identity.borderColor,
                  boxShadow: `0 12px 24px -12px ${identity.glow}`,
                }}
                className="relative overflow-hidden rounded-3xl p-3.5 sm:p-4 border-2 text-white flex flex-col justify-between gap-3 transition-transform duration-200 hover:-translate-y-0.5"
              >
                <div
                  aria-hidden="true"
                  style={{ backgroundImage: identity.patternSvg }}
                  className="pointer-events-none absolute inset-0"
                />

                {/* Top: Logo + Edit/Delete */}
                <div className="relative flex items-start justify-between gap-1.5">
                  <div className="rounded-xl bg-white/95 p-0.5 shadow-sm shrink-0">
                    <ProviderLogo
                      name={w.name}
                      type={w.type}
                      accentColor={persona.accent}
                      size={32}
                    />
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(w)}
                      aria-label={`Edit ${w.name}`}
                      className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition-colors"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === w.id}
                      onClick={() => void handleDeleteWallet(w)}
                      onBlur={() => {
                        if (isConfirmingDelete) setConfirmDeleteId(null);
                      }}
                      aria-label={`Hapus ${w.name}`}
                      className={`px-1.5 py-1.5 rounded-lg text-[9px] font-extrabold transition-colors flex items-center gap-0.5 ${
                        isConfirmingDelete
                          ? "bg-rose-600 text-white"
                          : "bg-white/15 hover:bg-rose-500/80 text-white"
                      }`}
                    >
                      {deletingId === w.id ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Trash2 className="w-3 h-3" />
                      )}
                      {isConfirmingDelete && <span>Ya</span>}
                    </button>
                  </div>
                </div>

                {/* Middle: Name + Chip + Balance */}
                <div className="relative min-w-0">
                  <h2 className="text-xs sm:text-sm font-black truncate leading-tight">
                    {w.name}
                  </h2>
                  <div className="flex items-center gap-1 mt-1 flex-wrap">
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-black/25 text-white/95 truncate">
                      {provider?.label ?? identity.badgeLabel}
                    </span>
                    <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded-full bg-white/15 text-white/95">
                      {role.label}
                    </span>
                  </div>
                  <p className="text-sm sm:text-lg font-black tabular-nums tracking-tight mt-2 truncate">
                    {hideBalances
                      ? "Rp ••••••"
                      : formatCompactRupiah(w.balance)}
                  </p>
                  {lowBuffer && (
                    <p className="inline-flex items-center gap-1 text-[9px] font-bold text-amber-200 mt-0.5">
                      <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                      <span className="truncate">Min {formatCompactRupiah(meta.minBuffer)}</span>
                    </p>
                  )}
                </div>

                {/* Bottom: Compact Actions */}
                <div className="relative grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setAdjustWallet(w);
                      setAdjustMode("add");
                      setAdjustAmount("100.000");
                      setAdjustReason("");
                    }}
                    className="py-1.5 rounded-xl text-[10px] sm:text-xs font-extrabold bg-white text-slate-900 hover:bg-white/95 shadow-sm transition-colors truncate px-1"
                  >
                    +/- Saldo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFromWalletId(w.id);
                      const other = wallets.find((x) => x.id !== w.id);
                      if (other) setToWalletId(other.id);
                      setIsTransferOpen(true);
                    }}
                    className="py-1.5 rounded-xl text-[10px] sm:text-xs font-extrabold bg-black/25 hover:bg-black/35 text-white border border-white/20 transition-colors truncate px-1"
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
            className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-slate-950/50 backdrop-blur-[2px] lg:p-4"
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              style={{
                backgroundColor: persona.surface,
                borderColor: persona.border,
                color: persona.textPrimary,
              }}
              className="w-full max-w-md rounded-t-3xl lg:rounded-3xl border p-5 pb-8 lg:pb-6 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-extrabold">Tambah Dompet</h3>
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  style={inputStyle}
                  className="w-8 h-8 rounded-full border flex items-center justify-center"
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
                    style={inputStyle}
                    className="px-2.5 py-1 rounded-full border text-[11px] font-extrabold shadow-sm"
                  >
                    {qp.label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleCreateWallet} className="space-y-3">
                <div>
                  <label className="block text-xs font-extrabold">
                    Nama Dompet
                  </label>
                  <p
                    style={{ color: persona.textMuted }}
                    className="text-[10px] mb-1"
                  >
                    Dipakai untuk deteksi logo bank/e-wallet otomatis.
                  </p>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="mis. BCA Tahapan, Permata ME, GoPay"
                    style={inputStyle}
                    className="w-full border rounded-2xl px-4 py-2.5 text-sm font-bold shadow-sm focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-extrabold mb-1">
                      Jenis Akun
                    </label>
                    <select
                      value={newType}
                      onChange={(e) => setNewType(e.target.value as AccountType)}
                      style={inputStyle}
                      className="w-full border rounded-2xl px-3 py-2.5 text-xs font-bold shadow-sm"
                    >
                      <option value="bank">Bank</option>
                      <option value="e-wallet">E-Wallet</option>
                      <option value="cash">Tunai</option>
                      <option value="investment">Investasi</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-extrabold mb-1">
                      Fungsi Dompet
                    </label>
                    <select
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value as WalletRole)}
                      style={inputStyle}
                      className="w-full border rounded-2xl px-3 py-2.5 text-xs font-bold shadow-sm"
                    >
                      <option value="spend">Harian</option>
                      <option value="bills">Tagihan</option>
                      <option value="vault">Vault</option>
                      <option value="reserve">Darurat</option>
                    </select>
                  </div>
                </div>
                <p
                  style={{ color: persona.textSecondary }}
                  className="text-[10px] -mt-1"
                >
                  {ROLE_INFO[newRole].hint}
                </p>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-extrabold">
                      Saldo Awal (Rp)
                    </label>
                    <p
                      style={{ color: persona.textMuted }}
                      className="text-[10px] mb-1"
                    >
                      Posisi saldo saat ini.
                    </p>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={newBalance}
                      onChange={(e) =>
                        setNewBalance(formatThousandsId(e.target.value))
                      }
                      style={inputStyle}
                      className="w-full border rounded-2xl px-3.5 py-2.5 text-sm font-extrabold tabular-nums shadow-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-extrabold">
                      Batas Aman (Rp)
                    </label>
                    <p
                      style={{ color: persona.textMuted }}
                      className="text-[10px] mb-1"
                    >
                      Muncul warning jika turun.
                    </p>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={newMinBuffer}
                      onChange={(e) =>
                        setNewMinBuffer(formatThousandsId(e.target.value))
                      }
                      style={inputStyle}
                      className="w-full border rounded-2xl px-3.5 py-2.5 text-sm font-extrabold tabular-nums shadow-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={creatingWallet}
                  style={{
                    backgroundImage: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
                    color: persona.heroText,
                  }}
                  className="w-full py-3.5 rounded-full text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {creatingWallet && (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  )}
                  <span>Simpan Dompet</span>
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Edit Dompet */}
      <AnimatePresence>
        {editingWallet && (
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
              style={{
                backgroundColor: persona.surface,
                borderColor: persona.border,
                color: persona.textPrimary,
              }}
              className="w-full max-w-md rounded-t-3xl lg:rounded-3xl border p-5 pb-8 lg:pb-6 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-extrabold">Edit Dompet</h3>
                <button
                  type="button"
                  onClick={() => setEditingWallet(null)}
                  style={inputStyle}
                  className="w-8 h-8 rounded-full border flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveEditWallet} className="space-y-3">
                <div>
                  <label className="block text-xs font-extrabold mb-1">
                    Nama Dompet
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    style={inputStyle}
                    className="w-full border rounded-2xl px-4 py-2.5 text-sm font-bold shadow-sm focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-extrabold mb-1">
                      Jenis Akun
                    </label>
                    <select
                      value={editType}
                      onChange={(e) => setEditType(e.target.value as AccountType)}
                      style={inputStyle}
                      className="w-full border rounded-2xl px-3 py-2.5 text-xs font-bold shadow-sm"
                    >
                      <option value="bank">Bank</option>
                      <option value="e-wallet">E-Wallet</option>
                      <option value="cash">Tunai</option>
                      <option value="investment">Investasi</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-extrabold mb-1">
                      Fungsi Dompet
                    </label>
                    <select
                      value={editRole}
                      onChange={(e) => setEditRole(e.target.value as WalletRole)}
                      style={inputStyle}
                      className="w-full border rounded-2xl px-3 py-2.5 text-xs font-bold shadow-sm"
                    >
                      <option value="spend">Harian</option>
                      <option value="bills">Tagihan</option>
                      <option value="vault">Vault</option>
                      <option value="reserve">Darurat</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-extrabold mb-1">
                    Batas Aman (Rp)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={editMinBuffer}
                    onChange={(e) =>
                      setEditMinBuffer(formatThousandsId(e.target.value))
                    }
                    style={inputStyle}
                    className="w-full border rounded-2xl px-3.5 py-2.5 text-sm font-extrabold tabular-nums shadow-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingEdit}
                  style={{
                    backgroundImage: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
                    color: persona.heroText,
                  }}
                  className="w-full py-3.5 rounded-full text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {savingEdit ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4 stroke-[3]" />
                  )}
                  <span>Simpan Perubahan</span>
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
            className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-slate-950/50 backdrop-blur-[2px] lg:p-4"
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              style={{
                backgroundColor: persona.surface,
                borderColor: persona.border,
                color: persona.textPrimary,
              }}
              className="w-full max-w-md rounded-t-3xl lg:rounded-3xl border p-5 pb-8 lg:pb-6 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-extrabold">
                  Transfer Antar-Dompet
                </h3>
                <button
                  type="button"
                  onClick={() => setIsTransferOpen(false)}
                  style={inputStyle}
                  className="w-8 h-8 rounded-full border flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleTransfer} className="space-y-3">
                <div>
                  <label className="block text-xs font-extrabold mb-1">
                    Dari Dompet
                  </label>
                  <select
                    value={fromWalletId}
                    onChange={(e) => setFromWalletId(e.target.value)}
                    style={inputStyle}
                    className="w-full border rounded-2xl px-3 py-2.5 text-xs font-bold shadow-sm"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({formatRupiah(w.balance)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-extrabold mb-1">
                    Ke Dompet
                  </label>
                  <select
                    value={toWalletId}
                    onChange={(e) => setToWalletId(e.target.value)}
                    style={inputStyle}
                    className="w-full border rounded-2xl px-3 py-2.5 text-xs font-bold shadow-sm"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({formatRupiah(w.balance)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-extrabold">
                    Nominal Transfer (Rp)
                  </label>
                  <p
                    style={{ color: persona.textMuted }}
                    className="text-[10px] mb-1"
                  >
                    Otomatis mengurangi saldo asal & menambah tujuan.
                  </p>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={transferAmount}
                    onChange={(e) =>
                      setTransferAmount(formatThousandsId(e.target.value))
                    }
                    style={inputStyle}
                    className="w-full border rounded-2xl px-4 py-2.5 text-lg font-extrabold tabular-nums shadow-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold mb-1">
                    Catatan (Opsional)
                  </label>
                  <input
                    type="text"
                    value={transferNote}
                    onChange={(e) => setTransferNote(e.target.value)}
                    placeholder="mis. Top-up saldo harian, setoran darurat"
                    style={inputStyle}
                    className="w-full border rounded-2xl px-4 py-2.5 text-xs font-semibold shadow-sm"
                  />
                </div>

                {fromObj && toObj && fromObj.id !== toObj.id && (
                  <div
                    style={{
                      backgroundColor: isDark
                        ? persona.surfaceElevated
                        : "rgba(255,255,255,0.9)",
                      borderColor: persona.border,
                    }}
                    className="rounded-2xl border p-3 text-[11px] space-y-1"
                  >
                    <p className="font-bold tabular-nums">
                      Sisa {fromObj.name}: <b>{formatRupiah(fromAfter)}</b> ·{" "}
                      {toObj.name}:{" "}
                      <b>{formatRupiah(toObj.balance + transferNum)}</b>
                    </p>
                    {fromMinBuf > 0 && fromAfter < fromMinBuf && (
                      <p className="text-amber-500 font-semibold">
                        Catatan: saldo asal akan turun di bawah batas aman (
                        {formatRupiah(fromMinBuf)}).
                      </p>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={transferring}
                  style={{
                    backgroundImage: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
                    color: persona.heroText,
                  }}
                  className="w-full py-3.5 rounded-full text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-50"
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
            className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-slate-950/50 backdrop-blur-[2px] lg:p-4"
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              style={{
                backgroundColor: persona.surface,
                borderColor: persona.border,
                color: persona.textPrimary,
              }}
              className="w-full max-w-md rounded-t-3xl lg:rounded-3xl border p-5 pb-8 lg:pb-6 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-extrabold">
                  Saldo · {adjustWallet.name}
                </h3>
                <button
                  type="button"
                  onClick={() => setAdjustWallet(null)}
                  style={inputStyle}
                  className="w-8 h-8 rounded-full border flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleAdjustBalance} className="space-y-3">
                <div
                  style={inputStyle}
                  className="grid grid-cols-2 gap-1.5 border p-1 rounded-2xl shadow-sm"
                >
                  <button
                    type="button"
                    onClick={() => setAdjustMode("add")}
                    className={`py-2 rounded-xl text-xs font-extrabold ${
                      adjustMode === "add"
                        ? "bg-emerald-600 text-white"
                        : "opacity-70"
                    }`}
                  >
                    + Tambah
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdjustMode("sub")}
                    className={`py-2 rounded-xl text-xs font-extrabold ${
                      adjustMode === "sub"
                        ? "bg-rose-600 text-white"
                        : "opacity-70"
                    }`}
                  >
                    - Koreksi
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-extrabold">
                    Nominal (Rp)
                  </label>
                  <p
                    style={{ color: persona.textMuted }}
                    className="text-[10px] mb-1"
                  >
                    {adjustMode === "add"
                      ? "Dicatat sebagai pemasukan/top-up di riwayat."
                      : "Dicatat sebagai koreksi pengeluaran di riwayat."}
                  </p>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={adjustAmount}
                    onChange={(e) =>
                      setAdjustAmount(formatThousandsId(e.target.value))
                    }
                    style={inputStyle}
                    className="w-full border rounded-2xl px-4 py-2.5 text-lg font-extrabold tabular-nums shadow-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold mb-1">
                    Alasan / Sumber
                  </label>
                  <input
                    type="text"
                    value={adjustReason}
                    onChange={(e) => setAdjustReason(e.target.value)}
                    placeholder="mis. Gajian, Cashback, Selisih opname"
                    style={inputStyle}
                    className="w-full border rounded-2xl px-4 py-2.5 text-xs font-semibold shadow-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={adjusting}
                  style={{
                    backgroundImage: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
                    color: persona.heroText,
                  }}
                  className="w-full py-3.5 rounded-full text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-50"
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
        wallets={wallets.map((w) => ({
          id: w.id,
          name: w.name,
          balance: w.balance,
        }))}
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