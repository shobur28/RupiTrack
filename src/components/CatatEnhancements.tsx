"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Mic,
  ScanLine,
  Keyboard,
  Sparkles,
  AlertTriangle,
  Wallet,
} from "lucide-react";

export type CatatMode = "voice" | "ocr" | "manual";

const formatId = (n: number) =>
  `Rp ${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(
    Math.max(0, Math.round(Number.isFinite(n) ? n : 0))
  )}`;

export function ModeSegmentedDock({
  mode,
  onChange,
  accentColor,
  isListening,
  isScanning,
  draftFlags,
}: {
  mode: CatatMode;
  onChange: (next: CatatMode) => void;
  accentColor: string;
  isListening?: boolean;
  isScanning?: boolean;
  draftFlags?: Partial<Record<CatatMode, boolean>>;
}) {
  const items: { id: CatatMode; label: string; icon: React.ElementType }[] = [
    { id: "voice", label: "Suara", icon: Mic },
    { id: "ocr", label: "Scan Struk", icon: ScanLine },
    { id: "manual", label: "Manual", icon: Keyboard },
  ];

  return (
    <div className="relative grid grid-cols-3 gap-1 bg-white/95 p-1 rounded-2xl shadow-sm border border-slate-100">
      {items.map((item) => {
        const Icon = item.icon;
        const active = mode === item.id;
        const live =
          (item.id === "voice" && isListening) ||
          (item.id === "ocr" && isScanning);
        const hasDraft = Boolean(draftFlags?.[item.id]);

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            className="relative z-10 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-extrabold transition-colors"
            style={{ color: active ? "#FFFFFF" : "#334155" }}
          >
            {active && (
              <motion.span
                layoutId="catatModePill"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                style={{ backgroundColor: accentColor }}
                className="absolute inset-0 rounded-xl shadow-sm -z-10"
              />
            )}
            <span className="relative flex items-center justify-center">
              <Icon className="w-3.5 h-3.5" />
              {live && (
                <motion.span
                  animate={{ scale: [1, 1.85, 1], opacity: [0.85, 0, 0.85] }}
                  transition={{ duration: 1.1, repeat: Infinity }}
                  className="absolute -inset-1 rounded-full bg-rose-400/70"
                />
              )}
            </span>
            <span>{item.label}</span>
            {hasDraft && !active && (
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            )}
          </button>
        );
      })}
    </div>
  );
}

export function LiveAmountImpactStage({
  amount,
  deltaPulseKey,
  budgetLimit,
  monthlyExpense,
  walletName,
  walletBalance,
  accentColor,
  onQuickAdd,
}: {
  amount: number;
  deltaPulseKey: number;
  budgetLimit: number;
  monthlyExpense: number;
  walletName?: string;
  walletBalance: number;
  accentColor: string;
  onQuickAdd: (add: number) => void;
}) {
  const projected = Math.max(0, monthlyExpense) + Math.max(0, amount);
  const pct =
    budgetLimit > 0 ? Math.min(140, Math.round((projected / budgetLimit) * 100)) : 0;
  const overBudget = budgetLimit > 0 && projected > budgetLimit;
  const overWallet = amount > walletBalance;

  return (
    <div className="bg-white rounded-3xl p-4 shadow-sm border border-slate-100 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">
          <Wallet className="w-3 h-3" />
          <span className="truncate max-w-[160px]">
            {walletName ? `${walletName} · ${formatId(walletBalance)}` : "Dompet Aktif"}
          </span>
        </span>
        <AnimatePresence mode="popLayout">
          <motion.span
            key={deltaPulseKey}
            initial={{ opacity: 0, y: 6, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            className="text-[11px] font-extrabold text-emerald-600"
          >
            {amount > 0 ? "Siap sinkron" : "Isi nominal"}
          </motion.span>
        </AnimatePresence>
      </div>

      <motion.div
        key={amount}
        initial={{ scale: 0.97, y: 4 }}
        animate={{ scale: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 500, damping: 28 }}
        className="text-3xl font-black tracking-tight text-slate-900 tabular-nums"
      >
        {formatId(amount)}
      </motion.div>

      <div className="flex flex-wrap gap-1.5">
        {[10_000, 25_000, 50_000, 100_000].map((chip) => (
          <motion.button
            key={chip}
            whileTap={{ scale: 0.9 }}
            type="button"
            onClick={() => onQuickAdd(chip)}
            className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 hover:bg-slate-200/80 tabular-nums"
          >
            +{chip / 1000}rb
          </motion.button>
        ))}
      </div>

      <div className="space-y-1.5 pt-1">
        <div className="flex justify-between text-[11px] font-bold">
          <span className="text-slate-500">Proyeksi Budget Bulan Ini</span>
          <span
            className={
              overBudget
                ? "text-rose-600"
                : pct >= 80
                  ? "text-amber-600"
                  : "text-slate-700"
            }
          >
            {pct}%
          </span>
        </div>
        <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
          <motion.div
            initial={false}
            animate={{ width: `${Math.min(100, pct)}%` }}
            transition={{ type: "spring", stiffness: 260, damping: 26 }}
            style={{
              backgroundColor: overBudget
                ? "#E11D48"
                : pct >= 80
                  ? "#D97706"
                  : accentColor,
            }}
            className="h-full rounded-full"
          />
        </div>
        {(overBudget || overWallet) && (
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-700 bg-amber-50 px-2.5 py-1.5 rounded-xl">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>
              {overWallet
                ? "Melebihi saldo dompet terpilih."
                : "Yuk rem dikit, melewati batas budget bulanan."}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function CommitStampOverlay({
  visible,
  label,
  walletLabel,
  accentColor,
  onDismiss,
}: {
  visible: boolean;
  label: string;
  walletLabel?: string;
  accentColor: string;
  onDismiss?: () => void;
}) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onDismiss}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/30 backdrop-blur-[2px] p-4"
        >
          <motion.div
            initial={{ scale: 0.55, rotate: -8, y: 20 }}
            animate={{ scale: 1, rotate: 0, y: 0 }}
            exit={{ scale: 0.92, opacity: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 22 }}
            className="bg-white rounded-3xl px-6 py-5 shadow-2xl flex flex-col items-center gap-2 border border-slate-100 max-w-xs w-full text-center"
          >
            <div
              style={{ backgroundColor: accentColor }}
              className="w-12 h-12 rounded-2xl text-white flex items-center justify-center shadow-md"
            >
              <Sparkles className="w-6 h-6" />
            </div>
            <p className="text-base font-black text-slate-900">Tercatat!</p>
            <p className="text-xs font-semibold text-slate-600">{label}</p>
            <span className="text-[11px] font-extrabold text-amber-700 bg-amber-50 px-3 py-1 rounded-full">
              +15 XP · Streak Aman
            </span>
            {walletLabel && (
              <span className="text-[11px] font-semibold text-slate-400">
                Tersimpan ke {walletLabel}
              </span>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}