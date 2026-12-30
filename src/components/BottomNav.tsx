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
  Sparkles,
  AlertTriangle,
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
  label: string;
  walletName: string;
  amount: number;
}

type CatatCycleMode = "voice" | "scan" | "manual";

const CATAT_CYCLE_ORDER: CatatCycleMode[] = ["voice", "scan", "manual"];
const CATAT_CYCLE_MS = 3000;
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
    }, 900);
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
      }, 1250);
    },
    []
  );

  const triggerCommitStamp = useCallback((payload: CommitStampState) => {
    if (stampTimerRef.current) clearTimeout(stampTimerRef.current);
    setCommitStamp(payload);
    stampTimerRef.current = setTimeout(() => {
      setCommitStamp(null);
    }, 1150);
  }, []);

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

      const walletName = targetWallet?.name || "Dompet";
      playCatatSound("coin_drop", { personaId: persona.id, streakDays });
      playCatatSound("save_success", { personaId: persona.id, streakDays });
      triggerCoinBurst();
      triggerCommitStamp({
        label: normalizedData.note || normalizedData.merchant || "Transaksi",
        walletName,
        amount: safeAmount,
      });

      triggerDeltaFlight(
        safeAmount,
        normalizeDeltaType(normalizedData.type),
        walletName
      );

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

      {/* Live Commit Stamp Overlay saat transaksi sukses */}
      <AnimatePresence>
        {commitStamp && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setCommitStamp(null)}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/30 backdrop-blur-[2px] p-4"
          >
            <motion.div
              initial={{ scale: 0.6, rotate: -7, y: 18 }}
              animate={{ scale: 1, rotate: 0, y: 0 }}
              exit={{ scale: 0.92, opacity: 0 }}
              transition={{ type: "spring", stiffness: 420, damping: 22 }}
              className="bg-white rounded-3xl px-6 py-5 shadow-2xl border border-slate-100 max-w-xs w-full text-center space-y-2"
            >
              <div
                style={{ backgroundColor: activeAccent }}
                className="w-12 h-12 rounded-2xl text-white flex items-center justify-center mx-auto shadow-md"
              >
                <Sparkles className="w-6 h-6" />
              </div>
              <p className="text-base font-black text-slate-900">Tercatat!</p>
              <p className="text-xs font-bold text-slate-700 truncate">
                {commitStamp.label} · {formatRupiahCompact(commitStamp.amount)}
              </p>
              <span className="inline-block text-[11px] font-extrabold text-amber-700 bg-amber-50 px-3 py-1 rounded-full">
                +15 XP · Streak Aman
              </span>
              <p className="text-[11px] font-semibold text-slate-400">
                Tersimpan ke {commitStamp.walletName}
              </p>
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
                {/* Orbit progress ring 3 detik (72px) */}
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

                {/* Icon bergantian tiap 3 detik dengan 3D flip + spring pop */}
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