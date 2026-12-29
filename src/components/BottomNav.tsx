"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Home, CalendarDays, Mic, Wallet, User, Plus } from "lucide-react";
import CatatSheet, { ParsedTransaction } from "@/components/CatatSheet";
import CashflowDeltaFlight, {
  type CashflowDeltaPayload,
  type DeltaTxType,
} from "@/components/CashflowDeltaFlight";
import { usePersona } from "@/components/PersonaProvider";
import { getWallets, saveTransaction } from "@/lib/transactions";
import { playCatatSound } from "@/lib/catatSound";

interface BottomNavProps {
  onCatatClick?: () => void;
  onTransactionSaved?: (data: ParsedTransaction) => void;
  openCatatSignal?: number;
  streakDays?: number;
}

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

export default function BottomNav({
  onCatatClick,
  onTransactionSaved,
  openCatatSignal,
  streakDays = 0,
}: BottomNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { persona, isLocked } = usePersona();
  const [isCatatOpen, setIsCatatOpen] = useState(false);
  const [deltaFlight, setDeltaFlight] = useState<CashflowDeltaPayload | null>(
    null
  );
  const [coinBurstKey, setCoinBurstKey] = useState<number | null>(null);
  const deltaTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const burstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastHandledSignalRef = useRef<number>(0);

  useEffect(() => {
    if (
      openCatatSignal &&
      openCatatSignal > 0 &&
      openCatatSignal !== lastHandledSignalRef.current &&
      !isLocked
    ) {
      lastHandledSignalRef.current = openCatatSignal;
      playCatatSound("tap", { personaId: persona.id, streakDays });
      setIsCatatOpen(true);
    }
  }, [openCatatSignal, persona.id, streakDays, isLocked]);

  useEffect(() => {
    const handleExternalOpen = () => {
      if (isLocked) return;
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
    playCatatSound("tap", { personaId: persona.id, streakDays });
    onCatatClick?.();
    setIsCatatOpen(true);
  };

  const handleSaveToSupabase = async (data: ParsedTransaction) => {
    try {
      const wallets = await getWallets();
      if (wallets.length === 0) {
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

      await saveTransaction(data, targetWalletId);

      const amountNum = Number(data.amount ?? 0);
      const rawType = data.type;

      playCatatSound("coin_drop", { personaId: persona.id, streakDays });
      playCatatSound("save_success", { personaId: persona.id, streakDays });
      triggerCoinBurst();

      if (amountNum > 0) {
        triggerDeltaFlight(
          amountNum,
          normalizeDeltaType(rawType),
          targetWallet?.name || "Dompet"
        );
      }

      onTransactionSaved?.(data);
      router.refresh();
    } catch (err) {
      playCatatSound("error", { personaId: persona.id, streakDays });
      throw err;
    }
  };

  return (
    <>
      <CashflowDeltaFlight payload={deltaFlight} accent={persona.accent} />

      <nav
        aria-hidden={isLocked}
        className={`lg:hidden fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md z-40 ${
          isLocked ? "pointer-events-none select-none" : ""
        }`}
      >
        <div className="bg-white/95 backdrop-blur-md border-t border-slate-100 rounded-t-3xl shadow-[0_-4px_24px_rgba(30,41,59,0.06)] px-4 pb-5 pt-2.5">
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
                    style={active ? { color: persona.accent } : undefined}
                    className={`w-5 h-5 transition-colors ${
                      active
                        ? "stroke-[2.5]"
                        : "text-slate-400 group-hover:text-slate-600"
                    }`}
                  />
                  <span
                    style={active ? { color: persona.accent } : undefined}
                    className={`text-[11px] font-semibold ${
                      active ? "" : "text-slate-400"
                    }`}
                  >
                    {item.label}
                  </span>
                </Link>
              );
            })}

            <div className="relative flex flex-col items-center -mt-7">
              <motion.span
                aria-hidden="true"
                animate={{ scale: [1, 1.32, 1], opacity: [0.35, 0, 0.35] }}
                transition={{
                  duration: 2.6,
                  repeat: Infinity,
                  ease: "easeOut",
                }}
                style={{ backgroundColor: persona.accent }}
                className="pointer-events-none absolute top-0 w-14 h-14 rounded-full"
              />

              <AnimatePresence>
                {coinBurstKey && (
                  <motion.span
                    key={coinBurstKey}
                    aria-hidden="true"
                    initial={{ scale: 0.9, opacity: 0.9 }}
                    animate={{ scale: 1.75, opacity: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.65, ease: "easeOut" }}
                    style={{ borderColor: persona.heroFrom }}
                    className="pointer-events-none absolute top-0 w-14 h-14 rounded-full border-4"
                  />
                )}
              </AnimatePresence>

              <motion.button
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.88 }}
                type="button"
                disabled={isLocked}
                onClick={handleCatatPress}
                aria-label="Catat Transaksi"
                style={{ boxShadow: `0 0 0 4px ${persona.bg}` }}
                className="relative w-14 h-14 rounded-full bg-[#1E293B] text-white flex items-center justify-center shadow-[0_8px_24px_rgba(30,41,59,0.3)] disabled:opacity-50"
              >
                <div className="relative flex items-center justify-center">
                  <Mic className="w-6 h-6" />
                  <Plus
                    style={{ color: persona.heroFrom }}
                    className="w-3.5 h-3.5 absolute -top-1 -right-2 stroke-[3]"
                  />
                </div>
              </motion.button>
              <span className="text-[11px] font-bold text-[#1E293B] mt-1">
                Catat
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
                    style={active ? { color: persona.accent } : undefined}
                    className={`w-5 h-5 transition-colors ${
                      active
                        ? "stroke-[2.5]"
                        : "text-slate-400 group-hover:text-slate-600"
                    }`}
                  />
                  <span
                    style={active ? { color: persona.accent } : undefined}
                    className={`text-[11px] font-semibold ${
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