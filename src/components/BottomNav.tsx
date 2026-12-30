"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Home,
  CalendarDays,
  Mic,
  ScanLine,
  Keyboard,
  Wallet,
  User,
  Plus,
  AlertTriangle,
  Check,
  Zap,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import CatatSheet, { ParsedTransaction } from "@/components/CatatSheet";
import CashflowDeltaFlight, {
  type CashflowDeltaPayload,
  type DeltaTxType,
} from "@/components/CashflowDeltaFlight";
import { usePersona } from "@/components/PersonaProvider";
import { getWallets, saveTransaction } from "@/lib/transactions";
import { playCatatSound } from "@/lib/catatSound";

export interface BottomNavWalletOption {
  id: string;
  name: string;
  balance: number;
}

interface BottomNavProps {
  onCatatClick?: () => void;
  onTransactionSaved?: (data: ParsedTransaction) => void;
  openCatatSignal?: number;
  streakDays?: number;
  wallets?: BottomNavWalletOption[];
  monthlyBudget?: number;
  monthlyExpense?: number;
  accentColor?: string;
}

interface CommitStampState {
  id: number;
  label: string;
  walletName: string;
  amount: number;
  budgetPct: number;
  isExpense: boolean;
}

type CatatCycleMode = "voice" | "scan" | "manual";

const CATAT_CYCLE_ORDER: CatatCycleMode[] = ["voice", "scan", "manual"];
const CATAT_CYCLE_MS = 3000;
const COMMIT_STAMP_MS = 3000;
const ORBIT_RADIUS = 32.5;
const ORBIT_CIRCUMFERENCE = Number((2 * Math.PI * ORBIT_RADIUS).toFixed(1));

const CYCLE_META: Record<
  CatatCycleMode,
  { label: string; ringColor: string; glowColor: string }
> = {
  voice: {
    label: "Suara",
    ringColor: "#F59E0B",
    glowColor: "rgba(245, 158, 11, 0.35)",
  },
  scan: {
    label: "Scan Struk",
    ringColor: "#10B981",
    glowColor: "rgba(16, 185, 129, 0.38)",
  },
  manual: {
    label: "Manual",
    ringColor: "#8B5CF6",
    glowColor: "rgba(139, 92, 246, 0.38)",
  },
};

const FLOATING_COINS = [
  { x: -64, y: -24, rotate: -22, delay: 0.05 },
  { x: 68, y: -28, rotate: 24, delay: 0.08 },
  { x: -54, y: 26, rotate: -14, delay: 0.12 },
  { x: 60, y: 24, rotate: 18, delay: 0.15 },
];

const OPEN_CATAT_EVENT = "rupitrack:open-catat";

const normalizeDeltaType = (rawType?: string): DeltaTxType => {
  const t = (rawType || "").toLowerCase();
  if (t.includes("income") || t.includes("masuk") || t.includes("topup")) {
    return "income";
  }
  if (t.includes("transfer")) {
    return "transfer";
  }
  return "expense";
};

const formatRupiahCompact = (amount: number) =>
  `Rp ${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(
    Math.max(0, Math.round(Number.isFinite(amount) ? amount : 0))
  )}`;

export default function BottomNav({
  onCatatClick,
  onTransactionSaved,
  openCatatSignal,
  streakDays = 0,
  wallets: propWallets,
  monthlyBudget = 1_000_000,
  monthlyExpense = 0,
  accentColor,
}: BottomNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { persona, isLocked } = usePersona();
  const activeAccent = accentColor || persona.accent;

  const [isCatatOpen, setIsCatatOpen] = useState(false);
  const [deltaFlight, setDeltaFlight] = useState<CashflowDeltaPayload | null>(
    null
  );
  const [coinBurstKey, setCoinBurstKey] = useState<number | null>(null);
  const [commitStamp, setCommitStamp] = useState<CommitStampState | null>(null);
  const [stampMuted, setStampMuted] = useState(false);
  const [lastSaveError, setLastSaveError] = useState<string | null>(null);
  const [isSavingTx, setIsSavingTx] = useState(false);

  // Siklus ikon tombol Catat tiap 3 detik (voice -> scan -> manual)
  const [cycleIndex, setCycleIndex] = useState(0);
  const [tabVisible, setTabVisible] = useState(true);

  const deltaTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const burstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stampTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastHandledSignalRef = useRef<number>(0);
  const saveGuardRef = useRef(false);
  const lastDraftBySourceRef = useRef<Record<string, ParsedTransaction>>({});

  useEffect(() => {
    const onVisibilityChange = () => {
      setTabVisible(document.visibilityState === "visible");
    };
    onVisibilityChange();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  useEffect(() => {
    if (isLocked || isCatatOpen || isSavingTx || !tabVisible) return;
    const intervalId = window.setInterval(() => {
      setCycleIndex((prev) => (prev + 1) % CATAT_CYCLE_ORDER.length);
    }, CATAT_CYCLE_MS);
    return () => window.clearInterval(intervalId);
  }, [isLocked, isCatatOpen, isSavingTx, tabVisible]);

  useEffect(() => {
    if (
      openCatatSignal &&
      openCatatSignal > 0 &&
      openCatatSignal !== lastHandledSignalRef.current &&
      !isLocked
    ) {
      lastHandledSignalRef.current = openCatatSignal;
      setLastSaveError(null);
      playCatatSound("tap", { personaId: persona.id, streakDays });
      setIsCatatOpen(true);
    }
  }, [openCatatSignal, persona.id, streakDays, isLocked]);

  useEffect(() => {
    const handleExternalOpen = () => {
      if (isLocked) return;
      setLastSaveError(null);
      playCatatSound("tap", { personaId: persona.id, streakDays });
      onCatatClick?.();
      setIsCatatOpen(true);
    };

    window.addEventListener(OPEN_CATAT_EVENT, handleExternalOpen);
    return () => window.removeEventListener(OPEN_CATAT_EVENT, handleExternalOpen);
  }, [isLocked, onCatatClick, persona.id, streakDays]);

  useEffect(() => {
    if (isLocked && isCatatOpen) {
      setIsCatatOpen(false);
    }
  }, [isLocked, isCatatOpen]);

  useEffect(() => {
    return () => {
      if (deltaTimerRef.current) clearTimeout(deltaTimerRef.current);
      if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
      if (stampTimerRef.current) clearTimeout(stampTimerRef.current);
    };
  }, []);

  const triggerCoinBurst = useCallback(() => {
    if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
    const id = Date.now();
    setCoinBurstKey(id);
    burstTimerRef.current = setTimeout(() => {
      setCoinBurstKey(null);
    }, 950);
  }, []);

  const triggerDeltaFlight = useCallback(
    (amount: number, type: DeltaTxType, walletName: string) => {
      if (deltaTimerRef.current) clearTimeout(deltaTimerRef.current);
      setDeltaFlight({
        id: Date.now(),
        amount: Number(amount) || 0,
        type,
        walletName,
      });
      deltaTimerRef.current = setTimeout(() => {
        setDeltaFlight(null);
      }, 1500);
    },
    []
  );

  const triggerCommitStamp = useCallback(
    (payload: Omit<CommitStampState, "id">) => {
      if (stampTimerRef.current) clearTimeout(stampTimerRef.current);
      setCommitStamp({ ...payload, id: Date.now() });
      stampTimerRef.current = setTimeout(() => {
        setCommitStamp(null);
      }, COMMIT_STAMP_MS);
    },
    []
  );

  const navItems = [
    { label: "Beranda", href: "/", icon: Home },
    { label: "Rencana", href: "/rencana", icon: CalendarDays },
  ];

  const rightItems = [
    { label: "Dompet", href: "/dompet", icon: Wallet },
    { label: "Profil", href: "/profil", icon: User },
  ];

  const handleCatatPress = () => {
    if (isLocked) return;
    setLastSaveError(null);
    playCatatSound("tap", { personaId: persona.id, streakDays });
    onCatatClick?.();
    setIsCatatOpen(true);
  };

  const handleSaveToSupabase = async (data: ParsedTransaction) => {
    if (saveGuardRef.current) return;
    saveGuardRef.current = true;
    setIsSavingTx(true);
    setLastSaveError(null);

    const sourceKey = String(data.source || data.type || "manual");
    lastDraftBySourceRef.current[sourceKey] = data;

    try {
      const safeAmount = Math.round(Number(data.amount ?? 0));
      if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
        playCatatSound("error", { personaId: persona.id, streakDays });
        throw new Error("Nominal transaksi harus lebih dari 0.");
      }

      const wallets =
        propWallets && propWallets.length > 0
          ? propWallets
          : await getWallets();

      if (!wallets || wallets.length === 0) {
        playCatatSound("error", { personaId: persona.id, streakDays });
        throw new Error(
          "Belum ada dompet! Tambahkan minimal 1 akun di tab Dompet dulu."
        );
      }

      const targetWalletId = data.wallet_id || wallets[0].id;
      const targetWallet =
        wallets.find(
          (w: { id: string; name?: string }) => w.id === targetWalletId
        ) || wallets[0];

      const normalizedData: ParsedTransaction = {
        ...data,
        amount: safeAmount,
      };

      await saveTransaction(normalizedData, targetWalletId);

      const walletName = targetWallet?.name || "Dompet Utama";
      const deltaType = normalizeDeltaType(normalizedData.type);
      const isExpense = deltaType === "expense";
      const nextExpense = isExpense
        ? Math.max(0, monthlyExpense) + safeAmount
        : Math.max(0, monthlyExpense);
      const computedPct =
        monthlyBudget > 0
          ? Math.max(1, Math.round((nextExpense / monthlyBudget) * 100))
          : 0;

      if (!stampMuted) {
        playCatatSound("coin_drop", { personaId: persona.id, streakDays });
        playCatatSound("save_success", { personaId: persona.id, streakDays });
      }
      triggerCoinBurst();
      triggerCommitStamp({
        label: normalizedData.note || normalizedData.merchant || "Transaksi",
        walletName,
        amount: safeAmount,
        budgetPct: computedPct,
        isExpense,
      });

      triggerDeltaFlight(safeAmount, deltaType, walletName);

      delete lastDraftBySourceRef.current[sourceKey];
      onTransactionSaved?.(normalizedData);
      router.refresh();
    } catch (err) {
      playCatatSound("error", { personaId: persona.id, streakDays });
      const msg =
        err instanceof Error ? err.message : "Gagal menyimpan transaksi.";
      setLastSaveError(msg);
      throw err;
    } finally {
      setIsSavingTx(false);
      saveGuardRef.current = false;
    }
  };

  const activeCycleMode = CATAT_CYCLE_ORDER[cycleIndex];
  const activeCycleMeta = CYCLE_META[activeCycleMode];
  const isCycleAnimating = !isLocked && !isCatatOpen && !isSavingTx && tabVisible;

  const projectedExpense = Math.max(0, monthlyExpense);
  const budgetPct =
    monthlyBudget > 0
      ? Math.round((projectedExpense / monthlyBudget) * 100)
      : 0;

  const renderCycleIcon = (mode: CatatCycleMode) => {
    switch (mode) {
      case "voice":
        return <Mic className="w-7 h-7" />;
      case "scan":
        return <ScanLine className="w-7 h-7" />;
      case "manual":
        return <Keyboard className="w-7 h-7" />;
    }
  };

  return (
    <>
      <CashflowDeltaFlight payload={deltaFlight} accent={activeAccent} />

      {/* Warm Cream Commit Sheet (sesuai referensi Tercatat! - durasi 3 detik) */}
      <AnimatePresence>
        {commitStamp && (
          <motion.div
            key={commitStamp.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => {
              if (stampTimerRef.current) clearTimeout(stampTimerRef.current);
              setCommitStamp(null);
            }}
            className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/35 backdrop-blur-[2px]"
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 320, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              style={{ backgroundColor: persona.bg || "#FAF5E8" }}
              className="relative w-full max-w-md rounded-t-[32px] px-5 pt-3 pb-6 shadow-[0_-14px_48px_rgba(15,23,42,0.22)] border-t border-white/80"
            >
              {/* Grab handle */}
              <div className="w-10 h-1 rounded-full bg-amber-900/20 mx-auto mb-3" />

              {/* Top audio & close pills */}
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setStampMuted((m) => !m)}
                  aria-label="Toggle suara notifikasi"
                  className="w-9 h-9 rounded-full bg-white/85 border border-amber-900/10 text-slate-600 flex items-center justify-center shadow-sm"
                >
                  {stampMuted ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (stampTimerRef.current) clearTimeout(stampTimerRef.current);
                    setCommitStamp(null);
                  }}
                  aria-label="Tutup"
                  className="w-9 h-9 rounded-full bg-white/85 border border-amber-900/10 text-slate-600 flex items-center justify-center shadow-sm"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Hero badge uang + check hijau */}
              <div className="relative mx-auto mt-1 mb-3 w-36 h-24 flex items-center justify-center">
                <motion.div
                  aria-hidden="true"
                  animate={{ scale: [1, 1.16, 1], opacity: [0.55, 0.2, 0.55] }}
                  transition={{ duration: 2.2, repeat: Infinity }}
                  className="absolute inset-3 rounded-full bg-amber-300/45 blur-md"
                />

                {FLOATING_COINS.map((coin, idx) => (
                  <motion.span
                    key={idx}
                    aria-hidden="true"
                    initial={{ x: 0, y: 8, scale: 0.4, opacity: 0 }}
                    animate={{
                      x: coin.x,
                      y: coin.y,
                      scale: 1,
                      opacity: 1,
                      rotate: coin.rotate,
                    }}
                    transition={{
                      type: "spring",
                      stiffness: 260,
                      damping: 18,
                      delay: coin.delay,
                    }}
                    className="absolute w-6 h-6 rounded-full bg-gradient-to-br from-amber-300 to-amber-500 border-2 border-amber-100 shadow-sm flex items-center justify-center text-[10px] font-black text-amber-950"
                  >
                    Rp
                  </motion.span>
                ))}

                <motion.div
                  initial={{ scale: 0.5, rotate: -14 }}
                  animate={{ scale: 1, rotate: -6 }}
                  transition={{ type: "spring", stiffness: 380, damping: 20 }}
                  className="relative w-16 h-20 rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-700 border-2 border-amber-300 shadow-lg flex items-center justify-center"
                >
                  <div className="w-10 h-12 rounded-lg border border-emerald-200/70 flex items-center justify-center">
                    <span className="w-6 h-6 rounded-full bg-amber-300/90 text-emerald-900 text-[10px] font-black flex items-center justify-center">
                      Rp
                    </span>
                  </div>
                </motion.div>

                <motion.div
                  initial={{ scale: 0.3, y: 12 }}
                  animate={{ scale: 1, y: 0 }}
                  transition={{
                    type: "spring",
                    stiffness: 440,
                    damping: 18,
                    delay: 0.08,
                  }}
                  className="relative -ml-5 mt-5 w-14 h-14 rounded-[20px] bg-gradient-to-br from-emerald-400 to-emerald-600 border-[3px] border-amber-200 shadow-xl flex items-center justify-center text-white"
                >
                  <Check className="w-7 h-7 stroke-[3.5]" />
                </motion.div>
              </div>

              {/* Judul & nominal */}
              <div className="text-center">
                <p className="text-3xl font-black tracking-tight text-emerald-600">
                  Tercatat!
                </p>
                <p className="text-sm font-semibold text-slate-700 mt-1 truncate">
                  {commitStamp.label} · {formatRupiahCompact(commitStamp.amount)}
                </p>
              </div>

              {/* XP & Streak pill dengan bar emas */}
              <div className="mt-4 mx-auto max-w-[260px] rounded-2xl bg-white/90 border border-amber-300/70 px-4 py-2.5 shadow-sm">
                <div className="text-center text-xs font-extrabold text-amber-600">
                  +15 XP · Streak Aman 🔥
                </div>
                <div className="mt-2 h-2 w-full rounded-full bg-amber-100 overflow-hidden">
                  <motion.div
                    initial={{ width: "20%" }}
                    animate={{ width: "78%" }}
                    transition={{ duration: 0.85, ease: "easeOut" }}
                    className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500"
                  />
                </div>
              </div>

              <div className="my-4 border-t border-amber-900/10" />

              {/* Wallet pill */}
              <div className="flex justify-center">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 border border-slate-200/80 px-3.5 py-1.5 text-xs font-bold text-slate-700 shadow-sm">
                  <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                  <span>Tersimpan ke {commitStamp.walletName}</span>
                </span>
              </div>

              {/* Budget bar + countdown 3 detik */}
              {monthlyBudget > 0 && (
                <div className="mt-3.5">
                  <div className="h-1.5 w-full rounded-full bg-slate-200/80 overflow-hidden">
                    <motion.div
                      initial={{ width: "0%" }}
                      animate={{ width: `${Math.min(100, commitStamp.budgetPct)}%` }}
                      transition={{ duration: 0.7, ease: "easeOut" }}
                      className="h-full rounded-full bg-emerald-500"
                    />
                  </div>
                  <p className="mt-1.5 text-center text-xs font-medium text-slate-500">
                    Budget Bulan Ini:{" "}
                    <span className="font-extrabold text-emerald-600">
                      {commitStamp.budgetPct}%
                    </span>{" "}
                    ({commitStamp.isExpense ? "+" : ""}
                    {formatRupiahCompact(commitStamp.amount)})
                  </p>
                </div>
              )}

              {/* Bottom mode dock mirror */}
              <div className="mt-4 rounded-2xl bg-white p-1.5 shadow-sm border border-slate-100 grid grid-cols-3 gap-1 text-xs font-bold">
                <div className="flex items-center justify-center gap-1.5 py-2 rounded-xl text-slate-500">
                  <Mic className="w-3.5 h-3.5" />
                  <span>Suara</span>
                </div>
                <div className="flex items-center justify-center gap-1.5 py-2 rounded-xl text-slate-500">
                  <ScanLine className="w-3.5 h-3.5" />
                  <span>Scan Struk</span>
                </div>
                <div className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#1E293B] text-white shadow-sm">
                  <Keyboard className="w-3.5 h-3.5" />
                  <span>Manual</span>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Banner error non-blokir bila gagal simpan */}
      <AnimatePresence>
        {lastSaveError && !isCatatOpen && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="lg:hidden fixed bottom-24 left-1/2 -translate-x-1/2 z-50 w-[92vw] max-w-md bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl px-3.5 py-2.5 shadow-lg flex items-center justify-between gap-2 text-xs font-bold"
          >
            <span className="flex items-center gap-1.5 min-w-0 truncate">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="truncate">{lastSaveError}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setLastSaveError(null);
                setIsCatatOpen(true);
              }}
              className="px-2.5 py-1 rounded-full bg-rose-600 text-white text-[11px] shrink-0"
            >
              Buka Lagi
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <nav
        aria-hidden={isLocked}
        className={`lg:hidden fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md z-40 ${
          isLocked ? "pointer-events-none select-none" : ""
        }`}
      >
        <div className="bg-white/95 backdrop-blur-md border-t border-slate-100 rounded-t-3xl shadow-[0_-4px_24px_rgba(30,41,59,0.06)] px-2.5 pb-5 pt-2.5">
          {monthlyBudget > 0 && budgetPct >= 80 && (
            <div className="mb-2 flex items-center justify-between rounded-2xl bg-amber-50/90 border border-amber-200/80 px-3 py-1 text-[10px] font-extrabold text-amber-800">
              <span>Budget bulan ini: {budgetPct}%</span>
              <span>{formatRupiahCompact(monthlyBudget)}</span>
            </div>
          )}

          <div className="grid grid-cols-5 items-end">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() =>
                    playCatatSound("tap", { personaId: persona.id, streakDays })
                  }
                  className="flex flex-col items-center gap-1 group"
                >
                  <Icon
                    style={active ? { color: activeAccent } : undefined}
                    className={`w-5 h-5 transition-colors ${
                      active
                        ? "stroke-[2.5]"
                        : "text-slate-400 group-hover:text-slate-600"
                    }`}
                  />
                  <span
                    style={active ? { color: activeAccent } : undefined}
                    className={`text-[10.5px] font-semibold ${
                      active ? "" : "text-slate-400"
                    }`}
                  >
                    {item.label}
                  </span>
                </Link>
              );
            })}

            <div className="relative flex flex-col items-center -mt-9">
              <motion.span
                aria-hidden="true"
                animate={{ scale: [1, 1.24, 1], opacity: [0.28, 0, 0.28] }}
                transition={{
                  duration: 2.6,
                  repeat: Infinity,
                  ease: "easeOut",
                }}
                style={{ backgroundColor: activeCycleMeta.ringColor }}
                className="pointer-events-none absolute top-0 w-[72px] h-[72px] rounded-full transition-colors duration-500"
              />

              <AnimatePresence>
                {coinBurstKey && (
                  <motion.span
                    key={coinBurstKey}
                    aria-hidden="true"
                    initial={{ scale: 0.92, opacity: 0.9 }}
                    animate={{ scale: 1.65, opacity: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.65, ease: "easeOut" }}
                    style={{ borderColor: persona.heroFrom }}
                    className="pointer-events-none absolute top-0 w-[72px] h-[72px] rounded-full border-4"
                  />
                )}
              </AnimatePresence>

              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.9 }}
                type="button"
                disabled={isLocked || isSavingTx}
                onClick={handleCatatPress}
                aria-label={`Catat Transaksi (${activeCycleMeta.label})`}
                style={{
                  boxShadow: `0 0 0 5px ${persona.bg}, 0 10px 26px rgba(15, 23, 42, 0.28), 0 0 22px ${activeCycleMeta.glowColor}`,
                }}
                className="relative w-[72px] h-[72px] rounded-full bg-[#1E293B] text-white flex items-center justify-center disabled:opacity-50 overflow-hidden transition-shadow duration-500"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 72 72"
                  className="pointer-events-none absolute inset-0 w-full h-full -rotate-90"
                >
                  <circle
                    cx="36"
                    cy="36"
                    r={ORBIT_RADIUS}
                    fill="none"
                    stroke="rgba(255,255,255,0.14)"
                    strokeWidth="2.5"
                  />
                  <motion.circle
                    key={`${cycleIndex}-${isCycleAnimating ? "run" : "pause"}`}
                    cx="36"
                    cy="36"
                    r={ORBIT_RADIUS}
                    fill="none"
                    stroke={activeCycleMeta.ringColor}
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeDasharray={ORBIT_CIRCUMFERENCE}
                    initial={{ strokeDashoffset: ORBIT_CIRCUMFERENCE }}
                    animate={{
                      strokeDashoffset: isCycleAnimating
                        ? 0
                        : ORBIT_CIRCUMFERENCE,
                    }}
                    transition={{
                      duration: CATAT_CYCLE_MS / 1000,
                      ease: "linear",
                    }}
                  />
                </svg>

                <div className="relative flex items-center justify-center [perspective:260px]">
                  <AnimatePresence mode="wait">
                    <motion.span
                      key={activeCycleMode}
                      initial={{ opacity: 0, rotateY: -90, scale: 0.72 }}
                      animate={{ opacity: 1, rotateY: 0, scale: 1 }}
                      exit={{ opacity: 0, rotateY: 90, scale: 0.72 }}
                      transition={{
                        type: "spring",
                        stiffness: 420,
                        damping: 26,
                      }}
                      className="flex items-center justify-center"
                    >
                      {renderCycleIcon(activeCycleMode)}
                    </motion.span>
                  </AnimatePresence>

                  <motion.span
                    animate={{ scale: [1, 1.15, 1] }}
                    transition={{
                      duration: 1.5,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                    style={{ backgroundColor: activeCycleMeta.ringColor }}
                    className="absolute -top-2 -right-3 w-5 h-5 rounded-full border-2 border-[#1E293B] text-white flex items-center justify-center shadow-sm transition-colors duration-500"
                  >
                    <Plus className="w-3 h-3 stroke-[3.2]" />
                  </motion.span>
                </div>
              </motion.button>

              <span className="text-[11px] font-bold text-[#1E293B] mt-1.5">
                {isSavingTx ? "Simpan..." : "Catat"}
              </span>
            </div>

            {rightItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() =>
                    playCatatSound("tap", { personaId: persona.id, streakDays })
                  }
                  className="flex flex-col items-center gap-1 group"
                >
                  <Icon
                    style={active ? { color: activeAccent } : undefined}
                    className={`w-5 h-5 transition-colors ${
                      active
                        ? "stroke-[2.5]"
                        : "text-slate-400 group-hover:text-slate-600"
                    }`}
                  />
                  <span
                    style={active ? { color: activeAccent } : undefined}
                    className={`text-[10.5px] font-semibold ${
                      active ? "" : "text-slate-400"
                    }`}
                  >
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </nav>

      <CatatSheet
        open={isCatatOpen && !isLocked}
        onClose={() => setIsCatatOpen(false)}
        onSaved={handleSaveToSupabase}
      />
    </>
  );
}