"use client";

import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Wallet,
  Plus,
  Landmark,
  CreditCard,
  Banknote,
  ArrowLeftRight,
  Trash2,
  Pencil,
  X,
  Check,
  Loader2,
  Sparkles,
  AlertCircle,
  Search,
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
import { getWallets } from "@/lib/transactions";
import CashflowDeltaFlight, {
  type CashflowDeltaPayload,
} from "@/components/CashflowDeltaFlight";

type WalletCategory = "e-wallet" | "bank" | "cash";

interface WalletItem {
  id: string;
  name: string;
  type: string;
  balance: number;
}

interface WalletBrandMeta {
  key: string;
  label: string;
  category?: WalletCategory;
  bg: string;
  fg: string;
  secondaryBg?: string;
  markText: string;
  markSize?: string;
  ring?: string;
}

const WALLET_CATEGORIES: {
  id: WalletCategory;
  label: string;
  dbValue: string;
}[] = [
  { id: "e-wallet", label: "E-Wallet", dbValue: "e-wallet" },
  { id: "bank", label: "Bank", dbValue: "bank" },
  { id: "cash", label: "Tunai", dbValue: "cash" },
];

const normalizeWalletCategory = (type?: string): WalletCategory => {
  const t = (type || "").toLowerCase().replace(/[\s_-]/g, "");
  if (t.includes("bank")) return "bank";
  if (t.includes("cash") || t.includes("tunai")) return "cash";
  return "e-wallet";
};

const resolveWalletBrand = (
  name: string,
  fallbackType?: string
): WalletBrandMeta => {
  const q = (name || "").toLowerCase().trim();

  if (q.includes("ovo")) {
    return {
      key: "ovo",
      label: "OVO",
      category: "e-wallet",
      bg: "#4C3494",
      fg: "#FFFFFF",
      secondaryBg: "#F3EEFF",
      markText: "OVO",
      markSize: "text-[11px] font-black tracking-tighter",
    };
  }
  if (q.includes("gopay") || q.includes("go-pay")) {
    return {
      key: "gopay",
      label: "GoPay",
      category: "e-wallet",
      bg: "#00AED6",
      fg: "#FFFFFF",
      secondaryBg: "#E6FAFF",
      markText: "GP",
      markSize: "text-xs font-black tracking-tight",
    };
  }
  if (q.includes("dana")) {
    return {
      key: "dana",
      label: "DANA",
      category: "e-wallet",
      bg: "#108EE9",
      fg: "#FFFFFF",
      secondaryBg: "#E8F4FF",
      markText: "DANA",
      markSize: "text-[10px] font-black tracking-tighter",
    };
  }
  if (q.includes("shopeepay") || q.includes("spay")) {
    return {
      key: "shopeepay",
      label: "ShopeePay",
      category: "e-wallet",
      bg: "#EE4D2D",
      fg: "#FFFFFF",
      secondaryBg: "#FFF0EC",
      markText: "SPay",
      markSize: "text-[10px] font-black tracking-tighter",
    };
  }
  if (q.includes("bca")) {
    return {
      key: "bca",
      label: "Bank BCA",
      category: "bank",
      bg: "#00529C",
      fg: "#FFFFFF",
      secondaryBg: "#E8F1FA",
      markText: "BCA",
      markSize: "text-[11px] font-black tracking-wider",
    };
  }
  if (q.includes("permata")) {
    return {
      key: "permata",
      label: "PermataBank",
      category: "bank",
      bg: "#00A651",
      fg: "#FFFFFF",
      secondaryBg: "#E7F9EF",
      markText: "PM",
      markSize: "text-xs font-black tracking-tight",
    };
  }
  if (q.includes("mandiri") || q.includes("livin")) {
    return {
      key: "mandiri",
      label: "Bank Mandiri",
      category: "bank",
      bg: "#003D79",
      fg: "#FFBC00",
      secondaryBg: "#E8EFF7",
      markText: "MDR",
      markSize: "text-[10px] font-black tracking-tight",
    };
  }
  if (q.includes("bri") || q.includes("brimo")) {
    return {
      key: "bri",
      label: "Bank BRI",
      category: "bank",
      bg: "#00529B",
      fg: "#F37021",
      secondaryBg: "#EAF2FA",
      markText: "BRI",
      markSize: "text-[11px] font-black tracking-wider",
    };
  }
  if (q.includes("bni")) {
    return {
      key: "bni",
      label: "Bank BNI",
      category: "bank",
      bg: "#006677",
      fg: "#F15A24",
      secondaryBg: "#E6F4F6",
      markText: "BNI",
      markSize: "text-[11px] font-black tracking-wider",
    };
  }
  if (q.includes("jago")) {
    return {
      key: "jago",
      label: "Bank Jago",
      category: "bank",
      bg: "#FFB800",
      fg: "#1E293B",
      secondaryBg: "#FFF8E1",
      markText: "JAGO",
      markSize: "text-[9px] font-black tracking-tighter",
    };
  }
  if (q.includes("seabank")) {
    return {
      key: "seabank",
      label: "SeaBank",
      category: "bank",
      bg: "#FF5A1F",
      fg: "#FFFFFF",
      secondaryBg: "#FFF0EB",
      markText: "SEA",
      markSize: "text-[10px] font-black tracking-wider",
    };
  }
  if (q.includes("cash") || q.includes("tunai") || q.includes("dompet")) {
    return {
      key: "cash",
      label: "Tunai",
      category: "cash",
      bg: "#0F766E",
      fg: "#FFFFFF",
      secondaryBg: "#E6F6F5",
      markText: "IDR",
      markSize: "text-[10px] font-black tracking-wider",
    };
  }

  const cat = normalizeWalletCategory(fallbackType);
  if (cat === "bank") {
    return {
      key: "bank-generic",
      label: "Bank",
      bg: "#1E3A8A",
      fg: "#FFFFFF",
      secondaryBg: "#EFF6FF",
      markText: "BANK",
      markSize: "text-[9px] font-black tracking-tighter",
    };
  }
  if (cat === "cash") {
    return {
      key: "cash-generic",
      label: "Tunai",
      bg: "#059669",
      fg: "#FFFFFF",
      secondaryBg: "#ECFDF5",
      markText: "CASH",
      markSize: "text-[9px] font-black tracking-tighter",
    };
  }
  return {
    key: "ewallet-generic",
    label: "E-Wallet",
    bg: "#FF9F43",
    fg: "#FFFFFF",
    secondaryBg: "#FFF1D6",
    markText: "WALLET",
    markSize: "text-[8px] font-black tracking-tighter",
  };
};

function WalletBrandBadge({
  name,
  type,
  size = "md",
}: {
  name: string;
  type?: string;
  size?: "sm" | "md";
}) {
  const brand = resolveWalletBrand(name, type);
  const dim = size === "sm" ? "w-9 h-9 rounded-xl" : "w-12 h-12 rounded-2xl";
  const hasExplicitBrand = !brand.key.endsWith("-generic");

  return (
    <div
      style={{ backgroundColor: brand.bg, color: brand.fg }}
      className={`${dim} flex items-center justify-center shrink-0 shadow-sm ring-1 ring-black/5 select-none`}
      title={brand.label}
    >
      {hasExplicitBrand ? (
        <span className={brand.markSize || "text-xs font-black"}>
          {brand.markText}
        </span>
      ) : normalizeWalletCategory(type) === "bank" ? (
        <Landmark className="w-5 h-5" />
      ) : normalizeWalletCategory(type) === "cash" ? (
        <Banknote className="w-5 h-5" />
      ) : (
        <CreditCard className="w-5 h-5" />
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

const formatThousandsId = (raw: string, allowNegative = false) => {
  const isNegative = allowNegative && raw.trim().startsWith("-");
  const digits = raw.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (!digits) return isNegative ? "-" : "";
  const formatted = new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 0,
  }).format(Number(digits));
  return isNegative ? `-${formatted}` : formatted;
};

const parseThousandsId = (formatted: string) => {
  const trimmed = formatted.trim();
  const isNegative = trimmed.startsWith("-");
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return 0;
  const num = Number(digits);
  return isNegative ? -num : num;
};

const formatSupabaseWalletError = (err: unknown, fallback: string) => {
  const raw =
    err && typeof err === "object" && "message" in err
      ? String((err as { message?: string }).message || "")
      : err instanceof Error
      ? err.message
      : "";

  const lower = raw.toLowerCase();
  if (
    lower.includes("invalid input value for enum") ||
    lower.includes("check constraint")
  ) {
    return "Nilai kategori/tipe dompet tidak sesuai constraint di Supabase (cek enum/check kolom `type`).";
  }
  if (lower.includes("column") && lower.includes("does not exist")) {
    return "Nama kolom tabel `wallets` di Supabase tidak cocok dengan payload.";
  }
  if (lower.includes("violates foreign key")) {
    return "Dompet masih dipakai transaksi/relasi lain, hapus transaksi terkait dulu.";
  }
  return raw || fallback;
};

function PersonaBadge({ persona }: { persona: PersonaConfig }) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      style={{ backgroundColor: persona.accentSoft }}
      className="relative overflow-hidden w-9 h-9 rounded-full flex items-center justify-center text-lg shrink-0 ring-2 ring-white shadow-sm"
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

export default function DompetPage() {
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

  const [wallets, setWallets] = useState<WalletItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<
    "all" | WalletCategory
  >("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deltaTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  // Cashflow Delta Flight state
  const [deltaFlight, setDeltaFlight] =
    useState<CashflowDeltaPayload | null>(null);
  const [heroPulse, setHeroPulse] = useState(false);

  const triggerDeltaFlight = useCallback(
    (
      amount: number,
      type: "income" | "expense" | "transfer",
      walletName: string
    ) => {
      deltaTimersRef.current.forEach((t) => clearTimeout(t));
      deltaTimersRef.current = [];

      setDeltaFlight({ id: Date.now(), amount, type, walletName });
      deltaTimersRef.current.push(
        setTimeout(() => setHeroPulse(true), 550),
        setTimeout(() => setHeroPulse(false), 1150),
        setTimeout(() => setDeltaFlight(null), 1250)
      );
    },
    []
  );

  // Add / Edit Wallet modal
  const [isWalletModalOpen, setIsWalletModalOpen] = useState(false);
  const [editingWallet, setEditingWallet] = useState<WalletItem | null>(null);
  const [wName, setWName] = useState("");
  const [wType, setWType] = useState<WalletCategory>("e-wallet");
  const [wBalance, setWBalance] = useState("");
  const [saving, setSaving] = useState(false);

  // Transfer modal
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [fromId, setFromId] = useState("");
  const [toId, setToId] = useState("");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferring, setTransferring] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      deltaTimersRef.current.forEach((t) => clearTimeout(t));
    };
  }, []);

  const loadWallets = useCallback(async () => {
    try {
      const list = await getWallets();
      const safeList: WalletItem[] = Array.isArray(list)
        ? list.map((w) => ({
            id: String(w.id),
            name: String(w.name),
            type: String((w as { type?: string }).type || "e-wallet"),
            balance: Number(w.balance || 0),
          }))
        : [];
      setWallets(safeList);
      if (safeList.length >= 2) {
        setFromId((prev) =>
          safeList.some((w) => w.id === prev) ? prev : safeList[0].id
        );
        setToId((prev) => {
          if (
            prev &&
            prev !== safeList[0].id &&
            safeList.some((w) => w.id === prev)
          ) {
            return prev;
          }
          return safeList[1].id;
        });
      }
    } catch (err) {
      console.error("Gagal memuat dompet:", err);
      showToast("Gagal memuat daftar dompet.");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadWallets();
  }, [loadWallets]);

  const totalBalance = useMemo(
    () => wallets.reduce((acc, w) => acc + Number(w.balance || 0), 0),
    [wallets]
  );

  const categoryTotals = useMemo(() => {
    const totals: Record<WalletCategory, number> = {
      "e-wallet": 0,
      bank: 0,
      cash: 0,
    };
    for (const w of wallets) {
      const cat = normalizeWalletCategory(w.type);
      totals[cat] += Number(w.balance || 0);
    }
    return totals;
  }, [wallets]);

  const filteredWallets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return wallets
      .filter((w) => {
        const matchCat =
          activeCategory === "all" ||
          normalizeWalletCategory(w.type) === activeCategory;
        const matchQuery = !q || w.name.toLowerCase().includes(q);
        return matchCat && matchQuery;
      })
      .sort((a, b) => Number(b.balance || 0) - Number(a.balance || 0));
  }, [wallets, activeCategory, searchQuery]);

  const detectedModalBrand = useMemo(
    () => resolveWalletBrand(wName, wType),
    [wName, wType]
  );

  const handleWalletNameChange = (val: string) => {
    setWName(val);
    if (!editingWallet) {
      const brand = resolveWalletBrand(val, wType);
      if (brand.category) {
        setWType(brand.category);
      }
    }
  };

  const openAddModal = () => {
    setEditingWallet(null);
    setFormError(null);
    setWName("");
    setWType(activeCategory === "all" ? "e-wallet" : activeCategory);
    setWBalance("");
    setIsWalletModalOpen(true);
  };

  const openEditModal = (w: WalletItem) => {
    setEditingWallet(w);
    setFormError(null);
    setWName(w.name);
    setWType(normalizeWalletCategory(w.type));
    setWBalance(
      formatThousandsId(String(Math.trunc(Number(w.balance || 0))), true)
    );
    setIsWalletModalOpen(true);
  };

  const handleSaveWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = wName.trim();
    if (!trimmedName) {
      setFormError("Nama dompet wajib diisi.");
      return;
    }

    const balanceNum = parseThousandsId(wBalance);
    if (Number.isNaN(balanceNum) || !Number.isFinite(balanceNum)) {
      setFormError("Saldo awal tidak valid.");
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
        error: authErr,
      } = await supabase.auth.getUser();
      if (authErr || !user) {
        throw new Error("Silakan login terlebih dahulu.");
      }

      const payload = {
        name: trimmedName,
        type: wType,
        balance: Math.trunc(balanceNum),
      };

      if (editingWallet) {
        const { error } = await supabase
          .from("wallets")
          .update(payload)
          .eq("id", editingWallet.id)
          .eq("user_id", user.id);
        if (error) {
          throw new Error(
            formatSupabaseWalletError(error, "Gagal memperbarui dompet.")
          );
        }
        showToast("Dompet berhasil diperbarui!");
      } else {
        const { error } = await supabase.from("wallets").insert({
          user_id: user.id,
          ...payload,
        });
        if (error) {
          throw new Error(
            formatSupabaseWalletError(error, "Gagal menambah dompet.")
          );
        }
        showToast("Dompet baru ditambahkan!");
      }

      setIsWalletModalOpen(false);
      await loadWallets();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal menyimpan dompet.";
      setFormError(msg);
      showToast(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteWallet = async (w: WalletItem) => {
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Silakan login terlebih dahulu.");

      const { error } = await supabase
        .from("wallets")
        .delete()
        .eq("id", w.id)
        .eq("user_id", user.id);
      if (error) {
        throw new Error(
          formatSupabaseWalletError(error, "Gagal menghapus dompet.")
        );
      }
      showToast(`Dompet "${w.name}" dihapus.`);
      await loadWallets();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Gagal menghapus dompet.");
    }
  };

  const handleQuickTopUp = async (w: WalletItem, add: number) => {
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Silakan login terlebih dahulu.");

      const nextBalance = Number(w.balance || 0) + add;
      const { error } = await supabase
        .from("wallets")
        .update({ balance: nextBalance })
        .eq("id", w.id)
        .eq("user_id", user.id);
      if (error) {
        throw new Error(
          formatSupabaseWalletError(error, "Gagal top-up saldo.")
        );
      }
      triggerDeltaFlight(add, "income", w.name);
      showToast(`+${formatRupiah(add)} ke ${w.name}!`);
      await loadWallets();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Gagal top-up saldo.");
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const amountNum = parseThousandsId(transferAmount);
    if (!fromId || !toId || fromId === toId) {
      setFormError("Pilih dua dompet yang berbeda.");
      return;
    }
    if (!amountNum || amountNum <= 0) {
      setFormError("Nominal transfer harus lebih dari 0.");
      return;
    }

    const source = wallets.find((w) => w.id === fromId);
    const dest = wallets.find((w) => w.id === toId);
    if (!source || !dest) return;

    if (Number(source.balance || 0) < amountNum) {
      setFormError(`Saldo ${source.name} tidak mencukupi.`);
      return;
    }

    setTransferring(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Silakan login terlebih dahulu.");

      const { error: rpcErr } = await supabase.rpc("transfer_wallet_balance", {
        p_source_wallet_id: source.id,
        p_dest_wallet_id: dest.id,
        p_amount: Math.trunc(amountNum),
        p_note: `Transfer ${source.name} → ${dest.name}`,
      });
      if (rpcErr) {
        throw new Error(formatSupabaseWalletError(rpcErr, "Transfer gagal."));
      }

      setIsTransferOpen(false);
      setTransferAmount("");
      triggerDeltaFlight(
        amountNum,
        "transfer",
        `${source.name} → ${dest.name}`
      );
      showToast(`Berhasil transfer ${formatRupiah(amountNum)}!`);
      await loadWallets();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Transfer gagal.";
      setFormError(msg);
      showToast(msg);
    } finally {
      setTransferring(false);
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

      {/* Header */}
      <header className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-2.5">
          <PersonaBadge persona={persona} />
          <div>
            <h1 className="text-xl font-extrabold tracking-tight leading-none">
              Dompet
            </h1>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {wallets.length} akun aktif • {persona.name}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          style={{ backgroundColor: persona.accent }}
          className="inline-flex items-center gap-1 px-4 py-2 rounded-full text-white text-xs font-extrabold shadow-md active:scale-95 transition-transform"
        >
          <Plus className="w-4 h-4 stroke-[2.75]" />
          <span>Tambah</span>
        </button>
      </header>

      {/* Hero Total Saldo + Ringkasan Kategori */}
      <motion.section
        animate={heroPulse ? { scale: [1, 1.025, 1] } : { scale: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        style={{
          background: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
        }}
        className="relative overflow-hidden rounded-3xl p-5 text-white shadow-[0_14px_34px_rgba(30,41,59,0.16)] ring-1 ring-white/25 mb-4"
      >
        <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-white/15 blur-xl" />
        <div className="relative flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-white/85">
              Total Saldo Semua Dompet
            </p>
            <p className="text-3xl font-black tracking-tight tabular-nums mt-1">
              {loading ? "Rp ..." : formatRupiah(totalBalance)}
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-black/15 text-[10px] font-extrabold uppercase tracking-wide">
            {wallets.length} Akun
          </span>
        </div>

        <div className="relative grid grid-cols-3 gap-2 mt-4">
          {WALLET_CATEGORIES.map((cat) => {
            const pct =
              totalBalance > 0
                ? Math.round((categoryTotals[cat.id] / totalBalance) * 100)
                : 0;
            return (
              <div
                key={cat.id}
                className="bg-white/15 backdrop-blur-sm rounded-2xl px-2.5 py-2 ring-1 ring-white/15"
              >
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[10px] font-extrabold text-white/85 uppercase">
                    {cat.label}
                  </p>
                  <span className="text-[9px] font-bold text-white/75 tabular-nums">
                    {pct}%
                  </span>
                </div>
                <p className="text-[11px] font-black tabular-nums truncate mt-0.5">
                  {formatRupiah(categoryTotals[cat.id])}
                </p>
              </div>
            );
          })}
        </div>

        <div className="relative flex items-center gap-2 mt-4">
          <button
            type="button"
            disabled={wallets.length < 2}
            onClick={() => {
              setFormError(null);
              setIsTransferOpen(true);
            }}
            className="inline-flex items-center gap-1.5 bg-[#1E293B] text-white px-4 py-2 rounded-full text-xs font-extrabold shadow-sm disabled:opacity-50 active:scale-95 transition-transform"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-[#FFC34D]" />
            <span>Transfer Antar Dompet</span>
          </button>
        </div>
      </motion.section>

      {/* Search + Filter Kategori Dompet */}
      <div className="space-y-2.5 mb-3.5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari OVO, GoPay, BCA, Permata..."
            className="w-full bg-white rounded-2xl pl-9 pr-4 py-2.5 text-xs font-bold text-slate-800 placeholder:text-slate-400 shadow-sm ring-1 ring-slate-900/5 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {(
            [
              { id: "all", label: "Semua" },
              ...WALLET_CATEGORIES.map((c) => ({ id: c.id, label: c.label })),
            ] as const
          ).map((tab) => {
            const active = activeCategory === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveCategory(tab.id)}
                style={
                  active
                    ? { backgroundColor: "#1E293B", color: "#FFFFFF" }
                    : undefined
                }
                className={`px-3.5 py-1.5 rounded-full text-[11px] font-extrabold shrink-0 transition-all ${
                  active
                    ? "shadow-sm"
                    : "bg-white text-slate-600 ring-1 ring-slate-900/5"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* List Dompet */}
      <section className="space-y-3">
        {loading ? (
          <p className="text-xs text-slate-400 text-center py-6">
            Memuat dompet...
          </p>
        ) : filteredWallets.length === 0 ? (
          <div className="bg-white rounded-3xl p-6 text-center shadow-sm">
            <Wallet className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-xs text-slate-500">
              {wallets.length === 0
                ? "Belum ada dompet. Tekan + Tambah untuk menambahkan akun pertamamu!"
                : "Tidak ada dompet yang cocok dengan filter/pencarian."}
            </p>
          </div>
        ) : (
          filteredWallets.map((w) => {
            const brand = resolveWalletBrand(w.name, w.type);
            const cat = normalizeWalletCategory(w.type);
            const catLabel =
              WALLET_CATEGORIES.find((c) => c.id === cat)?.label || w.type;

            return (
              <div
                key={w.id}
                style={{ borderLeftColor: brand.bg }}
                className="bg-white rounded-3xl p-4 border-l-4 shadow-[0_8px_24px_rgba(30,41,59,0.06)] ring-1 ring-slate-900/5"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <WalletBrandBadge name={w.name} type={w.type} size="md" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-black text-slate-900 truncate">
                          {w.name}
                        </p>
                        <span
                          style={{
                            backgroundColor: brand.secondaryBg || persona.accentSoft,
                            color: brand.bg,
                          }}
                          className="px-1.5 py-0.5 rounded-md text-[9px] font-extrabold uppercase shrink-0"
                        >
                          {brand.label}
                        </span>
                      </div>
                      <p className="text-[11px] font-semibold text-slate-400 uppercase mt-0.5">
                        {catLabel}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(w)}
                      className="w-8 h-8 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center active:scale-90"
                      aria-label="Edit dompet"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteWallet(w)}
                      className="w-8 h-8 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center active:scale-90"
                      aria-label="Hapus dompet"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2.5 border-t border-slate-100 gap-2">
                  <p className="text-lg font-black tabular-nums text-slate-900">
                    {formatRupiah(Number(w.balance || 0))}
                  </p>
                  <div className="flex gap-1.5 shrink-0">
                    {[50000, 100000, 500000].map((nom) => (
                      <button
                        key={nom}
                        type="button"
                        onClick={() => handleQuickTopUp(w, nom)}
                        style={{
                          backgroundColor: persona.accentSoft,
                          color: persona.accentText,
                        }}
                        className="px-2.5 py-1 rounded-full text-[10px] font-extrabold active:scale-95 transition-transform"
                      >
                        +{nom >= 1000 ? `${nom / 1000}rb` : nom}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </section>

      {/* Modal Tambah / Edit Dompet */}
      <AnimatePresence>
        {isWalletModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-slate-900/45 backdrop-blur-[2px] lg:p-4"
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
                <h2 className="text-base font-black">
                  {editingWallet ? "Edit Dompet" : "Tambah Dompet Baru"}
                </h2>
                <button
                  type="button"
                  onClick={() => setIsWalletModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-slate-500 shadow-sm"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSaveWallet} className="space-y-3.5">
                {formError && (
                  <div className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-bold text-rose-600 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* Live Brand Preview */}
                <div className="flex items-center gap-3 bg-white/90 rounded-2xl px-3.5 py-2.5 ring-1 ring-slate-900/5">
                  <WalletBrandBadge name={wName} type={wType} size="md" />
                  <div className="min-w-0">
                    <p className="text-[10px] font-extrabold text-slate-400 uppercase">
                      Logo Terdeteksi Otomatis
                    </p>
                    <p className="text-xs font-black text-slate-800 truncate">
                      {wName.trim()
                        ? detectedModalBrand.label
                        : "Ketik OVO, GoPay, BCA, Permata..."}
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1 px-1">
                    Nama Dompet / Brand
                  </label>
                  <input
                    type="text"
                    value={wName}
                    onChange={(e) => handleWalletNameChange(e.target.value)}
                    placeholder="Contoh: OVO, GoPay, BCA, Permata"
                    className="w-full bg-white rounded-2xl px-4 py-3 text-sm font-bold shadow-sm focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1 px-1">
                    Kategori Dompet
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {WALLET_CATEGORIES.map((cat) => {
                      const selected = wType === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setWType(cat.id)}
                          style={
                            selected
                              ? { backgroundColor: persona.accent, color: "#fff" }
                              : undefined
                          }
                          className={`py-2.5 rounded-xl text-xs font-extrabold uppercase ${
                            selected
                              ? "shadow-sm"
                              : "bg-white text-slate-500 ring-1 ring-slate-900/5"
                          }`}
                        >
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1 px-1">
                    Saldo Awal / Saat Ini (Rp)
                  </label>
                  <div className="flex items-center bg-white rounded-2xl px-4 py-3 shadow-sm">
                    <span className="text-sm font-extrabold text-slate-400 mr-1.5">
                      Rp
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={wBalance}
                      onChange={(e) =>
                        setWBalance(formatThousandsId(e.target.value, true))
                      }
                      placeholder="0"
                      className="w-full text-sm font-bold text-slate-800 focus:outline-none tabular-nums"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-3.5 rounded-full bg-[#1E293B] text-white text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4 text-[#FFC34D] stroke-[3]" />
                  )}
                  <span>Simpan Dompet</span>
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Transfer Antar Dompet */}
      <AnimatePresence>
        {isTransferOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-slate-900/45 backdrop-blur-[2px] lg:p-4"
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
                <h2 className="text-base font-black">
                  Transfer Antar Dompet
                </h2>
                <button
                  type="button"
                  onClick={() => setIsTransferOpen(false)}
                  className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-slate-500 shadow-sm"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleTransfer} className="space-y-3.5">
                {formError && (
                  <div className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-bold text-rose-600 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1 px-1">
                    Dari Dompet
                  </label>
                  <div className="flex items-center gap-2.5">
                    <WalletBrandBadge
                      name={wallets.find((w) => w.id === fromId)?.name || ""}
                      type={wallets.find((w) => w.id === fromId)?.type}
                      size="sm"
                    />
                    <select
                      value={fromId}
                      onChange={(e) => setFromId(e.target.value)}
                      className="w-full bg-white rounded-2xl px-4 py-3 text-sm font-bold shadow-sm focus:outline-none"
                    >
                      {wallets.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name} ({formatRupiah(Number(w.balance || 0))})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1 px-1">
                    Ke Dompet
                  </label>
                  <div className="flex items-center gap-2.5">
                    <WalletBrandBadge
                      name={wallets.find((w) => w.id === toId)?.name || ""}
                      type={wallets.find((w) => w.id === toId)?.type}
                      size="sm"
                    />
                    <select
                      value={toId}
                      onChange={(e) => setToId(e.target.value)}
                      className="w-full bg-white rounded-2xl px-4 py-3 text-sm font-bold shadow-sm focus:outline-none"
                    >
                      {wallets.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name} ({formatRupiah(Number(w.balance || 0))})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1 px-1">
                    Nominal Transfer (Rp)
                  </label>
                  <div className="flex items-center bg-white rounded-2xl px-4 py-3 shadow-sm">
                    <span className="text-sm font-extrabold text-slate-400 mr-1.5">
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
                      className="w-full text-sm font-bold text-slate-800 focus:outline-none tabular-nums"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={transferring}
                  className="w-full py-3.5 rounded-full bg-[#1E293B] text-white text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {transferring ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ArrowLeftRight className="w-4 h-4 text-[#FFC34D]" />
                  )}
                  <span>Kirim Transfer</span>
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <CashflowDeltaFlight payload={deltaFlight} accent={persona.accent} />
      <BottomNav onTransactionSaved={() => loadWallets()} />
    </main>
  );
}