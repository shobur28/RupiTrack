"use client";

import React, { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { BarChart3, RotateCcw, ChevronRight } from "lucide-react";

export interface SpendingSlice {
  category: string;
  amount: number;
  count: number;
  color: string;
}

interface TopSpendingCardProps {
  items: SpendingSlice[];
  totalAmount: number;
  selectedCategory: string | null;
  onSelectCategory: (category: string | null) => void;
  accentColor?: string;
}

const formatIdr = (value: number) =>
  `Rp ${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(
    Math.max(0, Math.round(Number.isFinite(value) ? value : 0))
  )}`;

export default function TopSpendingCard({
  items,
  totalAmount,
  selectedCategory,
  onSelectCategory,
  accentColor = "#16A34A",
}: TopSpendingCardProps) {
  const [showAllRows, setShowAllRows] = useState(false);

  const normalized = useMemo(() => {
    const safeTotal =
      totalAmount > 0
        ? totalAmount
        : items.reduce((acc, cur) => acc + Math.max(0, cur.amount), 0);

    return items
      .filter((it) => it.amount > 0)
      .map((it) => ({
        ...it,
        pct: safeTotal > 0 ? Math.round((it.amount / safeTotal) * 100) : 0,
        share: safeTotal > 0 ? it.amount / safeTotal : 0,
      }));
  }, [items, totalAmount]);

  const activeSlice = useMemo(() => {
    if (!normalized.length) return null;
    if (selectedCategory) {
      return (
        normalized.find((s) => s.category === selectedCategory) ?? normalized[0]
      );
    }
    return normalized[0];
  }, [normalized, selectedCategory]);

  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  let cumulativeOffset = 0;

  const visibleRows = showAllRows ? normalized : normalized.slice(0, 4);

  return (
    <section className="rounded-3xl bg-white p-4 shadow-sm border border-emerald-950/5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            style={{ backgroundColor: `${accentColor}18`, color: accentColor }}
            className="w-8 h-8 rounded-xl flex items-center justify-center"
          >
            <BarChart3 className="w-4 h-4" />
          </span>
          <h2 className="text-sm font-black text-slate-900">
            Top Kategori Pengeluaran
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-extrabold text-slate-500 tabular-nums">
            Total {formatIdr(totalAmount)}
          </span>
          {selectedCategory && (
            <button
              type="button"
              onClick={() => onSelectCategory(null)}
              className="inline-flex items-center gap-1 rounded-full bg-slate-100 hover:bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              Reset
            </button>
          )}
        </div>
      </div>

      {normalized.length === 0 ? (
        <div className="rounded-2xl bg-amber-50/50 border border-amber-900/10 p-4 text-center text-xs font-semibold text-slate-500">
          Belum ada pengeluaran tercatat bulan ini.
        </div>
      ) : (
        <>
          {/* Interactive Donut + Selected Summary */}
          <div className="rounded-2xl bg-[#FAF7EF] border border-amber-900/10 p-3.5 flex items-center gap-4">
            <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
              <svg
                viewBox="0 0 88 88"
                className="w-24 h-24 -rotate-90"
                role="img"
                aria-label="Diagram proporsi kategori pengeluaran"
              >
                <circle
                  cx="44"
                  cy="44"
                  r={radius}
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="10"
                />
                {normalized.map((slice) => {
                  const dash = Math.max(0, slice.share * circumference);
                  const strokeDashoffset = -cumulativeOffset;
                  cumulativeOffset += dash;
                  const isSelected = activeSlice?.category === slice.category;

                  return (
                    <motion.circle
                      key={slice.category}
                      cx="44"
                      cy="44"
                      r={radius}
                      fill="none"
                      stroke={slice.color}
                      strokeWidth={isSelected ? 12.5 : 9.5}
                      strokeDasharray={`${dash} ${circumference}`}
                      strokeDashoffset={strokeDashoffset}
                      strokeLinecap="butt"
                      opacity={selectedCategory && !isSelected ? 0.42 : 1}
                      className="cursor-pointer transition-opacity"
                      onClick={() =>
                        onSelectCategory(
                          selectedCategory === slice.category
                            ? null
                            : slice.category
                        )
                      }
                      whileTap={{ scale: 0.96 }}
                    />
                  );
                })}
              </svg>

              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-1">
                <span className="text-sm font-black text-slate-900 tabular-nums leading-none">
                  {activeSlice?.pct ?? 0}%
                </span>
                <span className="text-[9px] font-semibold text-slate-500 line-clamp-1 mt-0.5">
                  {activeSlice?.category ?? ""}
                </span>
              </div>
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                Kategori Terpilih
              </p>
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeSlice?.category}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16 }}
                >
                  <p className="text-base font-black text-slate-900 truncate">
                    {activeSlice?.category}
                  </p>
                  <p
                    style={{ color: activeSlice?.color || accentColor }}
                    className="text-lg font-black tabular-nums leading-tight"
                  >
                    {formatIdr(activeSlice?.amount ?? 0)}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500 mt-0.5">
                    {activeSlice?.count ?? 0} transaksi · Tap baris di bawah
                    untuk ganti fokus porsi.
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* Clickable Category Rows */}
          <div className="space-y-1.5">
            {visibleRows.map((slice) => {
              const isSelected = selectedCategory === slice.category;
              return (
                <button
                  key={slice.category}
                  type="button"
                  onClick={() =>
                    onSelectCategory(isSelected ? null : slice.category)
                  }
                  className={`w-full flex items-center justify-between gap-3 rounded-2xl px-3 py-2 text-left transition-colors border ${
                    isSelected
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-slate-50/80 hover:bg-slate-100 text-slate-800 border-slate-100"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      style={{ backgroundColor: slice.color }}
                      className="w-3 h-3 rounded-full shrink-0 ring-2 ring-white/70"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold truncate">
                        {slice.category}
                      </p>
                      <div
                        className={`mt-1 h-1.5 w-28 rounded-full overflow-hidden ${
                          isSelected ? "bg-white/20" : "bg-slate-200"
                        }`}
                      >
                        <div
                          style={{
                            width: `${Math.min(100, Math.max(6, slice.pct))}%`,
                            backgroundColor: slice.color,
                          }}
                          className="h-full rounded-full"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="text-right">
                      <p className="text-xs font-black tabular-nums">
                        {formatIdr(slice.amount)}
                      </p>
                      <p
                        className={`text-[10px] font-bold tabular-nums ${
                          isSelected ? "text-slate-300" : "text-slate-400"
                        }`}
                      >
                        {slice.pct}%
                      </p>
                    </div>
                    <ChevronRight
                      className={`w-3.5 h-3.5 ${
                        isSelected ? "text-white/80" : "text-slate-400"
                      }`}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          {normalized.length > 4 && (
            <button
              type="button"
              onClick={() => setShowAllRows((v) => !v)}
              className="w-full py-1.5 text-[11px] font-extrabold text-slate-600 hover:text-slate-900"
            >
              {showAllRows
                ? "Sembunyikan kategori lainnya"
                : `Lihat semua (${normalized.length} kategori)`}
            </button>
          )}
        </>
      )}
    </section>
  );
}