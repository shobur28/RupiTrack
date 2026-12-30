"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Activity, BarChart3 } from "lucide-react";
import type { PersonaConfig } from "@/lib/personas";

export interface TrendDayItem {
  key: string;
  label: string;
  income: number;
  expense: number;
}

export interface TopCategoryItem {
  name: string;
  amount: number;
  pct: number;
}

interface CashflowAnalyticsSectionsProps {
  persona: PersonaConfig;
  loading: boolean;
  trendItems: TrendDayItem[];
  topCategories: TopCategoryItem[];
  formatRupiah: (amount: number) => string;
}

const RING_RADIUS = 34;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export default function CashflowAnalyticsSections({
  persona,
  loading,
  trendItems,
  topCategories,
  formatRupiah,
}: CashflowAnalyticsSectionsProps) {
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  const trendStats = useMemo(() => {
    const maxVal = Math.max(
      1,
      ...trendItems.map((d) => Math.max(d.income, d.expense))
    );
    const totalIncome = trendItems.reduce((acc, d) => acc + d.income, 0);
    const totalExpense = trendItems.reduce((acc, d) => acc + d.expense, 0);
    const peakDay = trendItems.reduce<TrendDayItem | null>((best, cur) => {
      if (cur.expense <= 0) return best;
      if (!best || cur.expense > best.expense) return cur;
      return best;
    }, null);

    return { maxVal, totalIncome, totalExpense, peakDay };
  }, [trendItems]);

  const categoryPalette = useMemo(
    () => [
      persona.accent,
      "#10B981",
      "#3B82F6",
      "#8B5CF6",
      "#F59E0B",
    ],
    [persona.accent]
  );

  const ringSegments = useMemo(() => {
    const total = topCategories.reduce((acc, c) => acc + c.amount, 0);
    if (total <= 0) return [];

    let offsetAcc = 0;
    return topCategories.map((cat, idx) => {
      const ratio = cat.amount / total;
      const length = ratio * RING_CIRCUMFERENCE;
      const segment = {
        name: cat.name,
        amount: cat.amount,
        pct: cat.pct,
        color: categoryPalette[idx % categoryPalette.length],
        length,
        dashOffset: -offsetAcc,
      };
      offsetAcc += length;
      return segment;
    });
  }, [topCategories, categoryPalette]);

  const activeCategory = useMemo(() => {
    if (!topCategories.length) return null;
    if (!selectedCategory) return topCategories[0];
    return (
      topCategories.find((c) => c.name === selectedCategory) || topCategories[0]
    );
  }, [topCategories, selectedCategory]);

  const totalExpenseTop = useMemo(
    () => topCategories.reduce((acc, c) => acc + c.amount, 0),
    [topCategories]
  );

  return (
    <div className="space-y-4 mb-4">
      {/* 1. Trend 7 Hari Terakhir (Simple Grouped Bar + Grid + Peak Pill) */}
      <section className="bg-white rounded-3xl p-4 shadow-[0_4px_20px_rgba(30,41,59,0.04)]">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 min-w-0">
            <Activity
              className="w-4 h-4 shrink-0"
              style={{ color: persona.accent }}
            />
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold leading-tight">
                Trend 7 Hari Terakhir
              </h2>
              <p className="text-[10px] text-slate-400 truncate">
                {trendStats.peakDay
                  ? `Puncak keluar: ${trendStats.peakDay.label} (${formatRupiah(
                      trendStats.peakDay.expense
                    )})`
                  : "Belum ada puncak pengeluaran"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 text-[10px] font-bold text-slate-500 shrink-0">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              Masuk
            </span>
            <span className="inline-flex items-center gap-1">
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: persona.accent }}
              />
              Keluar
            </span>
          </div>
        </div>

        <div className="relative rounded-2xl bg-[#FFFDF9] border border-slate-100 px-2.5 pt-4 pb-2.5">
          {/* Garis referensi tipis ala dashboard */}
          <div className="pointer-events-none absolute inset-x-2.5 top-4 bottom-8 flex flex-col justify-between">
            <div className="border-t border-dashed border-slate-200/80" />
            <div className="border-t border-dashed border-slate-200/60" />
            <div className="border-t border-slate-200/80" />
          </div>

          <div className="relative z-10 grid grid-cols-7 gap-1.5 items-end">
            {trendItems.map((item) => {
              const incPct =
                item.income > 0
                  ? Math.max(10, Math.round((item.income / trendStats.maxVal) * 100))
                  : 0;
              const expPct =
                item.expense > 0
                  ? Math.max(10, Math.round((item.expense / trendStats.maxVal) * 100))
                  : 0;
              const isPeak = trendStats.peakDay?.key === item.key;

              return (
                <div
                  key={item.key}
                  className="flex flex-col items-center gap-1.5"
                >
                  <div className="h-24 w-full flex items-end justify-center gap-1">
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: incPct > 0 ? `${incPct}%` : "4px" }}
                      transition={{ duration: 0.4 }}
                      title={`${item.label} • Masuk: ${formatRupiah(item.income)}`}
                      className={`w-2 rounded-t-md ${
                        item.income > 0 ? "bg-emerald-500" : "bg-slate-200/80"
                      }`}
                    />
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: expPct > 0 ? `${expPct}%` : "4px" }}
                      transition={{ duration: 0.4 }}
                      title={`${item.label} • Keluar: ${formatRupiah(item.expense)}`}
                      style={
                        item.expense > 0
                          ? { backgroundColor: persona.accent }
                          : undefined
                      }
                      className={`w-2 rounded-t-md ${
                        item.expense > 0
                          ? isPeak
                            ? "ring-2 ring-amber-200"
                            : ""
                          : "bg-slate-200/80"
                      }`}
                    />
                  </div>
                  <span
                    style={
                      isPeak
                        ? {
                            backgroundColor: persona.accentSoft,
                            color: persona.accentText,
                          }
                        : undefined
                    }
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                      isPeak ? "" : "text-slate-400"
                    }`}
                  >
                    {item.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 mt-2.5 text-[11px]">
          <div className="rounded-xl bg-emerald-50/70 px-3 py-2 flex items-center justify-between">
            <span className="text-emerald-700 font-semibold">Masuk 7h</span>
            <span className="font-extrabold text-emerald-700 tabular-nums">
              {formatRupiah(trendStats.totalIncome)}
            </span>
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2 flex items-center justify-between">
            <span className="text-slate-500 font-semibold">Keluar 7h</span>
            <span className="font-extrabold text-slate-800 tabular-nums">
              {formatRupiah(trendStats.totalExpense)}
            </span>
          </div>
        </div>
      </section>

      {/* 2. Top Kategori Pengeluaran (Donut Ring + Compact Breakdown) */}
      <section className="bg-white rounded-3xl p-4 shadow-[0_4px_20px_rgba(30,41,59,0.04)]">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <BarChart3
              className="w-4 h-4"
              style={{ color: persona.accent }}
            />
            <h2 className="text-sm font-extrabold">Top Kategori Pengeluaran</h2>
          </div>
          {activeCategory && !loading && (
            <span className="text-[10px] font-bold text-slate-400 tabular-nums">
              Total {formatRupiah(totalExpenseTop)}
            </span>
          )}
        </div>

        {loading ? (
          <p className="text-xs text-slate-400 py-4 text-center">
            Menghitung kategori...
          </p>
        ) : topCategories.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">
            Belum ada pengeluaran pada periode ini.
          </p>
        ) : (
          <div className="space-y-3">
            {/* Ring Summary ala referensi */}
            <div className="flex items-center gap-4 rounded-2xl bg-[#FFFDF9] border border-slate-100 p-3">
              <div className="relative w-22 h-22 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 88 88" className="w-22 h-22 -rotate-90">
                  <circle
                    cx="44"
                    cy="44"
                    r={RING_RADIUS}
                    fill="none"
                    stroke="#F1F5F9"
                    strokeWidth="9"
                  />
                  {ringSegments.map((seg) => (
                    <circle
                      key={seg.name}
                      cx="44"
                      cy="44"
                      r={RING_RADIUS}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth={
                        activeCategory?.name === seg.name ? "11" : "9"
                      }
                      strokeDasharray={`${Math.max(
                        0,
                        seg.length - 2
                      )} ${RING_CIRCUMFERENCE}`}
                      strokeDashoffset={seg.dashOffset}
                      strokeLinecap="round"
                      className="transition-all duration-300"
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                  <span className="text-sm font-extrabold text-slate-800 tabular-nums leading-none">
                    {activeCategory?.pct ?? 0}%
                  </span>
                  <span className="text-[9px] font-semibold text-slate-400 mt-0.5 max-w-[54px] truncate">
                    {activeCategory?.name ?? ""}
                  </span>
                </div>
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                  Kategori Terpilih
                </p>
                <p className="text-sm font-extrabold text-slate-800 truncate mt-0.5">
                  {activeCategory?.name}
                </p>
                <p className="text-base font-extrabold tabular-nums mt-0.5" style={{ color: persona.accent }}>
                  {activeCategory ? formatRupiah(activeCategory.amount) : "-"}
                </p>
                <p className="text-[10px] text-slate-500 mt-1">
                  Tap baris di bawah untuk ganti fokus porsi.
                </p>
              </div>
            </div>

            {/* Compact List */}
            <div className="space-y-1.5">
              {topCategories.map((cat, idx) => {
                const color = categoryPalette[idx % categoryPalette.length];
                const isSelected = activeCategory?.name === cat.name;

                return (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => setSelectedCategory(cat.name)}
                    className={`w-full text-left rounded-2xl px-3 py-2 border transition-all ${
                      isSelected
                        ? "bg-slate-50 border-slate-200"
                        : "bg-white border-transparent hover:bg-slate-50/70"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          style={{ backgroundColor: color }}
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                        />
                        <span className="font-bold text-slate-700 truncate">
                          {cat.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                        <span className="font-extrabold text-slate-800">
                          {formatRupiah(cat.amount)}
                        </span>
                        <span className="text-[10px] font-bold text-slate-400 w-9 text-right">
                          {cat.pct}%
                        </span>
                      </div>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1.5">
                      <div
                        style={{
                          width: `${Math.max(cat.pct, 4)}%`,
                          backgroundColor: color,
                        }}
                        className="h-full rounded-full transition-all duration-300"
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}