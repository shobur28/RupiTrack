"use client";

import React from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { ArrowDownLeft, ArrowUpRight, ArrowLeftRight } from "lucide-react";

export type DeltaTxType = "income" | "expense" | "transfer";

export interface CashflowDeltaPayload {
  id: number; // gunakan Date.now() supaya animasi bisa trigger ulang beruntun
  amount: number;
  type: DeltaTxType;
  walletName: string;
}

interface CashflowDeltaFlightProps {
  payload: CashflowDeltaPayload | null;
  accent?: string;
}

const formatRupiah = (amount: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  })
    .format(Math.abs(amount))
    .replace("Rp", "Rp ");

export default function CashflowDeltaFlight({
  payload,
  accent = "#FF6B35",
}: CashflowDeltaFlightProps) {
  const reduced = useReducedMotion();

  const config =
    payload?.type === "income"
      ? {
          sign: "+",
          pillBg: "#10B981",
          glow: "rgba(16, 185, 129, 0.35)",
          Icon: ArrowDownLeft,
        }
      : payload?.type === "transfer"
      ? {
          sign: "⇄ ",
          pillBg: accent,
          glow: "rgba(255, 107, 53, 0.35)",
          Icon: ArrowLeftRight,
        }
      : {
          sign: "-",
          pillBg: "#F43F5E",
          glow: "rgba(244, 63, 94, 0.35)",
          Icon: ArrowUpRight,
        };

  return (
    <AnimatePresence>
      {payload && (
        <div
          key={payload.id}
          className="fixed inset-0 z-[75] pointer-events-none flex justify-center overflow-hidden"
        >
          {/* Floating Delta Pill yang meluncur ke area kartu saldo atas */}
          <motion.div
            initial={
              reduced
                ? { opacity: 0, y: 120 }
                : { opacity: 0, y: 520, scale: 0.72, x: 0 }
            }
            animate={
              reduced
                ? { opacity: [0, 1, 1, 0], y: 120 }
                : {
                    opacity: [0, 1, 1, 0.95, 0],
                    y: [520, 320, 155, 108, 86],
                    x: [0, -18, 10, 0, 0],
                    scale: [0.72, 1.08, 1, 0.88, 0.65],
                  }
            }
            exit={{ opacity: 0 }}
            transition={{
              duration: reduced ? 0.9 : 1.05,
              times: [0, 0.2, 0.55, 0.82, 1],
              ease: [0.22, 1, 0.36, 1],
            }}
            style={{
              backgroundColor: config.pillBg,
              boxShadow: `0 10px 28px ${config.glow}`,
            }}
            className="h-fit px-4 py-2 rounded-full text-white flex items-center gap-2 border border-white/30"
          >
            <config.Icon className="w-4 h-4 stroke-[2.6]" />
            <span className="text-sm font-extrabold tabular-nums whitespace-nowrap">
              {config.sign}
              {formatRupiah(payload.amount)}
            </span>
            <span className="text-[11px] font-bold text-white/85 border-l border-white/25 pl-2">
              {payload.walletName}
            </span>
          </motion.div>

          {/* Soft glow ring di zona hero saldo saat pill mendarat */}
          {!reduced && (
            <motion.div
              initial={{ opacity: 0, scale: 0.7, y: 72 }}
              animate={{
                opacity: [0, 0, 0.55, 0],
                scale: [0.7, 0.85, 1.25, 1.45],
              }}
              transition={{ duration: 1.05, times: [0, 0.52, 0.76, 1] }}
              style={{
                background: `radial-gradient(circle, ${config.glow} 0%, transparent 70%)`,
              }}
              className="absolute top-20 w-56 h-20 rounded-full blur-md"
            />
          )}
        </div>
      )}
    </AnimatePresence>
  );
}