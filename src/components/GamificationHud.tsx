"use client";

import React, { useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  Flame,
  Shield,
  Trophy,
  Sparkles,
  Camera,
  ArrowLeftRight,
  Check,
  AlertTriangle,
  ChevronRight,
} from "lucide-react";

export interface GamificationTransaction {
  id?: string;
  type: "expense" | "income" | "transfer" | string;
  amount: number;
  source?: string | null;
  category?: string | null;
  created_at?: string | null;
  transaction_date?: string | null;
}

export type QuestActionType = "impulse" | "receipt" | "wallet";

export interface GamificationHudProps {
  personaId?: string;
  personaName?: string;
  mascotEmoji?: string;
  heroFrom?: string;
  heroTo?: string;
  accentColor: string;
  accentSoft: string;
  transactions: GamificationTransaction[];
  monthlyBudget: number;
  initialStreakDays?: number;
  dailyPaceLimit?: number;
  celebrationKey?: string | number | null;
  celebrationLabel?: string | null;
  onQuestAction?: (action: QuestActionType) => void;
  onOpenStreakDetail?: () => void;
}

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;
const DAY_LABELS_ID = ["Mg", "Sn", "Sl", "Rb", "Km", "Jm", "Sb"];

function toWibDayKeyFromMs(ms: number): string {
  const shifted = new Date(ms + WIB_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function toWibDayKey(dateInput?: string | null, fallbackMs?: number): string {
  if (dateInput) {
    const parsed = new Date(dateInput);
    if (!Number.isNaN(parsed.getTime())) {
      return toWibDayKeyFromMs(parsed.getTime());
    }
  }
  return toWibDayKeyFromMs(fallbackMs ?? 0);
}

function getWibMonthMeta(nowMs: number) {
  const shifted = new Date(nowMs + WIB_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const monthIndex = shifted.getUTCMonth();
  const day = shifted.getUTCDate();
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const prefix = `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
  return { year, monthIndex, day, daysInMonth, prefix };
}

function getCompanionMood(
  personaId: string | undefined,
  spendRatio: number,
  dayProgress: number,
  loggedTodayCount: number
): string {
  const isOver = spendRatio > 100;
  const isFast = !isOver && spendRatio > dayProgress + 12;

  switch (personaId) {
    case "mint":
      if (isOver)
        return "Mode tenang aktif: rem pengeluaran dulu sebelum akhir bulan.";
      if (isFast)
        return "Pace sedikit naik—cek pos jajan agar tetap seimbang.";
      return loggedTodayCount > 0
        ? "Arus kas rapi & terjaga. Pertahankan ritme ini."
        : "Hari baru, napas baru. Catat 1 transaksi pertama.";
    case "cyber":
      if (isOver)
        return "ALERT: 100% budget terlewati. Lock transaksi non-esensial.";
      if (isFast) return "Burn rate +ahead. Optimasi transfer & voucher.";
      return "Telemetry hijau. Siap eksekusi target mingguan.";
    case "sakura":
      if (isOver)
        return "Gak apa-apa, pelan-pelan kita reset batas bulan depan.";
      if (isFast)
        return "Sedikit lagi mepet—yuk jaga porsi jajan hari ini.";
      return "Streak kamu manis banget! Terus rawat tabunganmu.";
    default:
      if (isOver)
        return "Waduh, batas bulanan kepakai semua. Saatnya puasa jajan!";
      if (isFast)
        return "Agak ngebut nih—sisa pace masih ada, asal dikontrol.";
      return loggedTodayCount > 0
        ? "Mantap! Dompetmu kelihatan terurus hari ini."
        : "Aman, sisa pace hari ini masih lega buat mulai.";
  }
}

export default function GamificationHud({
  personaId = "warm",
  personaName = "Rupi Warm",
  mascotEmoji = "👛",
  heroFrom,
  heroTo,
  accentColor,
  accentSoft,
  transactions,
  monthlyBudget,
  initialStreakDays = 0,
  dailyPaceLimit = 150_000,
  celebrationKey = null,
  celebrationLabel = null,
  onQuestAction,
  onOpenStreakDetail,
}: GamificationHudProps) {
  const reducedMotion = useReducedMotion();
  const [showCelebration, setShowCelebration] = useState(false);
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!celebrationKey) return;
    setShowCelebration(true);
    const t = setTimeout(() => setShowCelebration(false), 2600);
    return () => clearTimeout(t);
  }, [celebrationKey]);

  const metrics = useMemo(() => {
    const safeNowMs = nowMs ?? 0;
    const { day, daysInMonth, prefix } = getWibMonthMeta(safeNowMs);
    const todayKey = toWibDayKeyFromMs(safeNowMs);
    const dayProgress =
      daysInMonth > 0
        ? Math.min(100, Math.round((day / daysInMonth) * 100))
        : 0;

    const activeDayKeys = new Set<string>();
    const expenseByDay = new Map<string, number>();
    let monthlySpent = 0;
    let todaySpent = 0;
    let loggedTodayCount = 0;
    let aiOrReceiptCount = 0;
    let transferCount = 0;

    for (const tx of transactions) {
      const dateStr = tx.transaction_date || tx.created_at;
      const dayKey = toWibDayKey(dateStr, safeNowMs);
      const amount = Number(tx.amount) || 0;

      if (nowMs !== null && dayKey === todayKey) {
        loggedTodayCount += 1;
        if (tx.type === "expense") todaySpent += amount;
      }

      if (nowMs !== null && dayKey.startsWith(prefix)) {
        activeDayKeys.add(dayKey);
        if (tx.type === "expense") {
          monthlySpent += amount;
          expenseByDay.set(dayKey, (expenseByDay.get(dayKey) || 0) + amount);
        }
        if (tx.type === "transfer") {
          transferCount += 1;
        }
        const src = (tx.source || "").toLowerCase();
        if (
          src.includes("receipt") ||
          src.includes("ocr") ||
          src.includes("voice") ||
          src.includes("ai")
        ) {
          aiOrReceiptCount += 1;
        }
      }
    }

    let derivedStreak = 0;
    let shieldUsed = false;

    if (nowMs !== null) {
      for (let i = 0; i < 60; i++) {
        const key = toWibDayKeyFromMs(safeNowMs - i * DAY_MS);
        if (activeDayKeys.has(key)) {
          derivedStreak += 1;
        } else if (i === 0) {
          continue;
        } else if (!shieldUsed && derivedStreak >= 3) {
          shieldUsed = true;
          continue;
        } else {
          break;
        }
      }
    }

    const streakDays = Math.max(derivedStreak, initialStreakDays);

    let noImpulseDays = 0;
    if (nowMs !== null) {
      for (let i = 0; i < Math.min(day, 7); i++) {
        const key = toWibDayKeyFromMs(safeNowMs - i * DAY_MS);
        const dayExpense = expenseByDay.get(key) || 0;
        if (dayExpense <= dailyPaceLimit) {
          noImpulseDays += 1;
        } else {
          break;
        }
      }
    }

    // 5-day rolling log strip (selaras dengan Km, Jm, Sb, Mg, Sn sebelumnya)
    const rollingDays: Array<{ key: string; label: string; done: boolean; isToday: boolean }> = [];
    if (nowMs !== null) {
      for (let offset = -4; offset <= 0; offset++) {
        const targetMs = safeNowMs + offset * DAY_MS;
        const shifted = new Date(targetMs + WIB_OFFSET_MS);
        const key = toWibDayKeyFromMs(targetMs);
        const isToday = offset === 0;
        const done = activeDayKeys.has(key) || (isToday && streakDays > 0 && loggedTodayCount > 0);
        rollingDays.push({
          key,
          label: DAY_LABELS_ID[shifted.getUTCDay()],
          done,
          isToday,
        });
      }
    } else {
      rollingDays.push(
        { key: "d-4", label: "Km", done: streakDays >= 4, isToday: false },
        { key: "d-3", label: "Jm", done: streakDays >= 3, isToday: false },
        { key: "d-2", label: "Sb", done: streakDays >= 2, isToday: false },
        { key: "d-1", label: "Mg", done: streakDays >= 1, isToday: false },
        { key: "d-0", label: "Sn", done: false, isToday: true }
      );
    }

    const effectiveBudget = monthlyBudget > 0 ? monthlyBudget : 3_000_000;
    const spendRatio = Math.min(
      140,
      Math.round((monthlySpent / effectiveBudget) * 100)
    );
    const barWidth = Math.min(100, spendRatio);
    const level = Math.max(1, Math.floor(streakDays / 7) + 1);
    const daysToNextLevel = 7 - (streakDays % 7 || 7);
    const shieldEligible = streakDays >= 3;
    const dailyRingRatio = Math.min(1, loggedTodayCount / 1);

    return {
      day,
      daysInMonth,
      dayProgress,
      monthlySpent,
      effectiveBudget,
      spendRatio,
      barWidth,
      todaySpent,
      loggedTodayCount,
      dailyRingRatio,
      streakDays,
      shieldEligible,
      hasShield: shieldEligible && !shieldUsed,
      level,
      daysToNextLevel,
      noImpulseDays,
      aiOrReceiptCount,
      transferCount,
      rollingDays,
    };
  }, [transactions, monthlyBudget, initialStreakDays, dailyPaceLimit, nowMs]);

  const moodText = getCompanionMood(
    personaId,
    metrics.spendRatio,
    metrics.dayProgress,
    metrics.loggedTodayCount
  );

  const isOver = metrics.spendRatio > 100;
  const isNearLimit = !isOver && metrics.spendRatio >= 80;
  const ringCircumference = 2 * Math.PI * 11;
  const ringOffset = ringCircumference * (1 - metrics.dailyRingRatio);

  const quests: Array<{
    id: QuestActionType;
    title: string;
    progressLabel: string;
    pct: number;
    icon: typeof Sparkles;
  }> = [
    {
      id: "impulse",
      title: "Impulse",
      progressLabel: `${Math.min(metrics.noImpulseDays, 3)}/3`,
      pct: Math.min(100, Math.round((metrics.noImpulseDays / 3) * 100)),
      icon: Sparkles,
    },
    {
      id: "receipt",
      title: "Struk AI",
      progressLabel: `${Math.min(metrics.aiOrReceiptCount, 3)}/3`,
      pct: Math.min(100, Math.round((metrics.aiOrReceiptCount / 3) * 100)),
      icon: Camera,
    },
    {
      id: "wallet",
      title: "Dompet",
      progressLabel: `${Math.min(metrics.transferCount, 2)}/2`,
      pct: Math.min(100, Math.round((metrics.transferCount / 2) * 100)),
      icon: ArrowLeftRight,
    },
  ];

  const streakGradient =
    heroFrom && heroTo
      ? `linear-gradient(90deg, ${heroFrom}, ${heroTo})`
      : accentColor;

  return (
    <section
      aria-label="Gamification HUD"
      className="rounded-[1.75rem] bg-white/95 p-3.5 shadow-[0_10px_28px_rgba(30,41,59,0.06)] space-y-3 text-[#1E293B]"
    >
      {/* 1. Companion Mood + Check-In Ring */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            style={{ backgroundColor: accentSoft }}
            className="w-9 h-9 rounded-2xl flex items-center justify-center text-lg shrink-0"
          >
            {mascotEmoji}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-extrabold truncate">
                {personaName}
              </span>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded-full shrink-0">
                <Trophy className="w-2.5 h-2.5" />
                Lv.{metrics.level}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 leading-snug line-clamp-1">
              {moodText}
            </p>
          </div>
        </div>

        <div className="flex flex-col items-center shrink-0">
          <div
            className="relative w-7 h-7 flex items-center justify-center"
            title="Check-in harian"
          >
            <svg className="w-7 h-7 -rotate-90" viewBox="0 0 28 28">
              <circle
                cx="14"
                cy="14"
                r="11"
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="2.5"
              />
              <circle
                cx="14"
                cy="14"
                r="11"
                fill="none"
                stroke={accentColor}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
              />
            </svg>
            <span className="absolute text-[9px] font-extrabold text-slate-700">
              {metrics.loggedTodayCount > 0 ? "OK" : "0"}
            </span>
          </div>
          <span className="text-[9px] font-bold text-slate-400">Hari ini</span>
        </div>
      </div>

      {/* 2. Merged Streak + 5-Day Rolling Log Strip (Tap -> Detail Modal) */}
      <button
        type="button"
        onClick={onOpenStreakDetail}
        style={{ background: streakGradient }}
        className="w-full rounded-2xl px-3 py-2.5 text-white text-left shadow-sm active:scale-[0.99] transition-transform"
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Flame className="w-4 h-4 shrink-0" />
            <span className="text-xs font-extrabold truncate">
              {metrics.streakDays > 0
                ? `${metrics.streakDays}d streak`
                : "Mulai streak"}
            </span>
            {metrics.shieldEligible ? (
              <span className="inline-flex items-center gap-0.5 bg-white/20 px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0">
                <Shield className="w-2.5 h-2.5" />
                {metrics.hasShield ? "Shield" : "Used"}
              </span>
            ) : (
              <span className="bg-white/20 px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0">
                +{metrics.daysToNextLevel}d Lv.{metrics.level + 1}
              </span>
            )}
          </div>
          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-white/90 shrink-0">
            Log <ChevronRight className="w-3 h-3" />
          </span>
        </div>

        <div className="grid grid-cols-5 gap-1">
          {metrics.rollingDays.map((d) => (
            <div
              key={d.key}
              className={`rounded-xl py-1 flex flex-col items-center gap-0.5 ${
                d.isToday ? "bg-white/20 ring-1 ring-white/50" : "bg-white/10"
              }`}
            >
              <span className="text-[10px] font-bold text-white/90">
                {d.label}
              </span>
              {d.done ? (
                <span className="w-4 h-4 rounded-full bg-white text-slate-900 flex items-center justify-center">
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                </span>
              ) : (
                <span className="w-1.5 h-1.5 rounded-full bg-white/50 my-1" />
              )}
            </div>
          ))}
        </div>
      </button>

      {/* 3. Budget Boss Bar + Inline Warning */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-bold">
          <span
            className={
              isOver
                ? "text-rose-600 inline-flex items-center gap-1"
                : isNearLimit
                  ? "text-amber-600 inline-flex items-center gap-1"
                  : "text-slate-700"
            }
          >
            {(isOver || isNearLimit) && (
              <AlertTriangle className="w-3 h-3 shrink-0" />
            )}
            {isOver
              ? "Over Pace"
              : isNearLimit
                ? "Rem dikit (≥80%)"
                : "Budget Boss Bar"}
          </span>
          <span className="text-slate-500 tabular-nums">
            {metrics.spendRatio}% / {metrics.dayProgress}% pace ·{" "}
            {nowMs === null ? "--/--" : `${metrics.day}/${metrics.daysInMonth}`}
          </span>
        </div>
        <div className="relative h-2 w-full rounded-full bg-slate-100 overflow-hidden">
          <motion.div
            initial={reducedMotion ? false : { width: 0 }}
            animate={{ width: `${metrics.barWidth}%` }}
            transition={{ type: "spring", stiffness: 220, damping: 24 }}
            style={{
              backgroundColor: isOver
                ? "#F43F5E"
                : isNearLimit
                  ? "#F59E0B"
                  : accentColor,
            }}
            className="h-full rounded-full"
          />
          <div
            aria-hidden="true"
            style={{ left: `${metrics.dayProgress}%` }}
            className="absolute top-0 bottom-0 w-0.5 bg-slate-900/55"
          />
        </div>
      </div>

      {/* 4. Compact 3-Column Quests */}
      <div className="grid grid-cols-3 gap-2">
        {quests.map((q) => {
          const Icon = q.icon;
          return (
            <button
              key={q.id}
              type="button"
              onClick={() => onQuestAction?.(q.id)}
              style={{ backgroundColor: accentSoft }}
              className="rounded-2xl p-2 text-left space-y-1.5 active:scale-[0.97] transition-transform"
            >
              <div className="flex items-center gap-1 min-w-0">
                <Icon
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: accentColor }}
                />
                <span className="text-[11px] font-extrabold text-slate-800 truncate">
                  {q.title}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="h-1.5 flex-1 rounded-full bg-white/85 overflow-hidden">
                  <div
                    style={{ width: `${q.pct}%`, backgroundColor: accentColor }}
                    className="h-full rounded-full transition-all duration-500"
                  />
                </div>
                <span className="text-[10px] font-bold text-slate-600 tabular-nums shrink-0">
                  {q.progressLabel}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* 5. Micro-Celebration Banner */}
      {showCelebration && (
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 6, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0 }}
          style={{
            borderColor: accentColor,
            backgroundColor: accentSoft,
          }}
          className="rounded-2xl border px-3 py-2 flex items-center justify-between text-[11px] font-extrabold text-slate-800"
        >
          <span>
            {celebrationLabel ||
              (metrics.todaySpent <= dailyPaceLimit
                ? "Nice! Pengeluaran hari ini masih di bawah batas."
                : "Transaksi tercatat. Cek pace bulananmu.")}
          </span>
          <Sparkles
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: accentColor }}
          />
        </motion.div>
      )}
    </section>
  );
}