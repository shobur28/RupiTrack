"use client";

import React, { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Search,
  Calendar,
  ShoppingBag,
  Utensils,
  Tag,
  Wallet,
  RotateCcw,
} from "lucide-react";

export interface TransactionRowItem {
  id: string;
  type: "income" | "expense" | "transfer";
  amount: number;
  category?: string | null;
  merchant?: string | null;
  note?: string | null;
  wallet_name?: string | null;
  transaction_date?: string | null;
  created_at?: string | null;
}

interface TransactionsSheetProps {
  open: boolean;
  onClose: () => void;
  transactions: TransactionRowItem[];
  onSelectTransaction?: (tx: TransactionRowItem) => void;
}

const formatRupiah = (amount: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  })
    .format(Number.isFinite(amount) ? amount : 0)
    .replace("Rp", "Rp ");

function extractDateKey(tx: TransactionRowItem): string {
  const raw = tx.transaction_date || tx.created_at || "";
  const match = raw.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return "1970-01-01";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function formatMonthLabel(monthKey: string): string {
  if (monthKey === "1970-01") return "Tanggal Tidak Diketahui";
  const [y, m] = monthKey.split("-").map(Number);
  const d = new Date(y, (m || 1) - 1, 1);
  return new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
  }).format(d);
}

function CategoryIcon({ category }: { category?: string | null }) {
  const q = (category || "").toLowerCase();
  if (q.includes("makan") || q.includes("kopi") || q.includes("kuliner")) {
    return (
      <span className="w-10 h-10 rounded-full bg-orange-50 text-[#FF7A45] flex items-center justify-center shrink-0">
        <Utensils className="w-4 h-4" />
      </span>
    );
  }
  if (q.includes("belanja") || q.includes("minimarket") || q.includes("groceries")) {
    return (
      <span className="w-10 h-10 rounded-full bg-purple-50 text-[#8E6CEF] flex items-center justify-center shrink-0">
        <ShoppingBag className="w-4 h-4" />
      </span>
    );
  }
  if (q.includes("dompet") || q.includes("transfer") || q.includes("tabungan")) {
    return (
      <span className="w-10 h-10 rounded-full bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
        <Wallet className="w-4 h-4" />
      </span>
    );
  }
  return (
    <span className="w-10 h-10 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
      <Tag className="w-4 h-4" />
    </span>
  );
}

export default function TransactionsSheet({
  open,
  onClose,
  transactions,
  onSelectTransaction,
}: TransactionsSheetProps) {
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "expense" | "income">("all");
  const [selectedMonth, setSelectedMonth] = useState<string>("all");
  const [selectedDate, setSelectedDate] = useState<string>("");

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setTypeFilter("all");
    setSelectedMonth("all");
    setSelectedDate("");
  }, [open]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const tx of transactions) {
      const key = extractDateKey(tx).slice(0, 7);
      if (key) set.add(key);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (typeFilter !== "all" && tx.type !== typeFilter) return false;

      const dateKey = extractDateKey(tx);
      const monthKey = dateKey.slice(0, 7);

      if (selectedDate) {
        if (dateKey !== selectedDate) return false;
      } else if (selectedMonth !== "all" && monthKey !== selectedMonth) {
        return false;
      }

      if (!q) return true;
      const haystack = [
        tx.note,
        tx.merchant,
        tx.category,
        tx.wallet_name,
        dateKey,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [transactions, query, typeFilter, selectedMonth, selectedDate]);

  const groupedByMonth = useMemo(() => {
    const map = new Map<
      string,
      {
        monthKey: string;
        label: string;
        expenseTotal: number;
        incomeTotal: number;
        items: TransactionRowItem[];
      }
    >();

    for (const tx of filteredTransactions) {
      const dateKey = extractDateKey(tx);
      const monthKey = dateKey.slice(0, 7);
      const existing = map.get(monthKey);
      const amt = Number(tx.amount || 0);

      if (!existing) {
        map.set(monthKey, {
          monthKey,
          label: formatMonthLabel(monthKey),
          expenseTotal: tx.type === "expense" ? amt : 0,
          incomeTotal: tx.type === "income" ? amt : 0,
          items: [tx],
        });
      } else {
        if (tx.type === "expense") existing.expenseTotal += amt;
        if (tx.type === "income") existing.incomeTotal += amt;
        existing.items.push(tx);
      }
    }

    return Array.from(map.values()).sort((a, b) =>
      b.monthKey.localeCompare(a.monthKey)
    );
  }, [filteredTransactions]);

  const hasActiveFilter =
    Boolean(query.trim()) ||
    typeFilter !== "all" ||
    selectedMonth !== "all" ||
    Boolean(selectedDate);

  const resetFilters = () => {
    setQuery("");
    setTypeFilter("all");
    setSelectedMonth("all");
    setSelectedDate("");
  };

  return (
    <AnimatePresence>
      {open && (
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
            transition={{ type: "spring", stiffness: 350, damping: 32 }}
            className="w-full max-w-md lg:max-w-lg max-h-[90dvh] flex flex-col bg-[#FFF8EE] rounded-t-3xl lg:rounded-3xl p-5 pb-6 shadow-2xl text-[#1E293B]"
          >
            <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-3 shrink-0 lg:hidden" />

            {/* Header */}
            <div className="flex items-center justify-between mb-3 shrink-0">
              <div>
                <h2 className="text-lg font-extrabold tracking-tight">
                  Semua Transaksi
                </h2>
                <p className="text-xs font-semibold text-slate-500 tabular-nums">
                  {filteredTransactions.length} dari {transactions.length} catatan
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup daftar transaksi"
                className="w-9 h-9 rounded-full bg-white flex items-center justify-center text-slate-500 shadow-sm"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search */}
            <div className="relative mb-2.5 shrink-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari catatan, dompet, atau kategori..."
                className="w-full bg-white rounded-full pl-10 pr-4 py-2.5 text-xs font-semibold text-slate-800 placeholder:text-slate-400 shadow-sm focus:outline-none focus:ring-2 focus:ring-[#FF7A45]/30"
              />
            </div>

            {/* Type Pills */}
            <div className="flex items-center gap-2 mb-2.5 shrink-0">
              {(
                [
                  { key: "all", label: "Semua" },
                  { key: "expense", label: "Pengeluaran" },
                  { key: "income", label: "Pemasukan" },
                ] as const
              ).map((pill) => {
                const active = typeFilter === pill.key;
                return (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => setTypeFilter(pill.key)}
                    className={`px-4 py-1.5 rounded-full text-xs font-extrabold transition-all ${
                      active
                        ? "bg-[#FF7A45] text-white shadow-sm"
                        : "bg-white text-slate-600 shadow-sm"
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>

            {/* Filter Bulan & Tanggal Spesifik */}
            <div className="grid grid-cols-2 gap-2 mb-3 shrink-0">
              <div className="flex items-center gap-1.5 bg-white rounded-2xl px-3 py-2 shadow-sm">
                <Calendar className="w-3.5 h-3.5 text-[#8E6CEF] shrink-0" />
                <select
                  aria-label="Filter bulan transaksi"
                  value={selectedMonth}
                  onChange={(e) => {
                    setSelectedMonth(e.target.value);
                    setSelectedDate("");
                  }}
                  className="w-full bg-transparent text-xs font-bold text-slate-700 focus:outline-none"
                >
                  <option value="all">Semua Bulan</option>
                  {availableMonths.map((m) => (
                    <option key={m} value={m}>
                      {formatMonthLabel(m)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5 bg-white rounded-2xl px-3 py-2 shadow-sm">
                <input
                  type="date"
                  aria-label="Filter tanggal spesifik"
                  value={selectedDate}
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    setSelectedDate(nextDate);
                    if (nextDate) {
                      setSelectedMonth(nextDate.slice(0, 7));
                    }
                  }}
                  className="w-full bg-transparent text-xs font-bold text-slate-700 focus:outline-none"
                />
                {selectedDate && (
                  <button
                    type="button"
                    onClick={() => setSelectedDate("")}
                    aria-label="Hapus filter tanggal"
                    className="text-[10px] font-extrabold text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {hasActiveFilter && (
              <div className="flex items-center justify-between mb-2.5 px-1 shrink-0">
                <span className="text-[11px] font-semibold text-slate-500">
                  {selectedDate
                    ? `Tanggal: ${selectedDate}`
                    : selectedMonth !== "all"
                    ? `Bulan: ${formatMonthLabel(selectedMonth)}`
                    : "Filter aktif"}
                </span>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#FF7A45]"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Filter</span>
                </button>
              </div>
            )}

            {/* List Transaksi dengan Pemisah Bulan */}
            <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-0.5">
              {groupedByMonth.length === 0 ? (
                <div className="bg-white rounded-3xl p-6 text-center text-xs font-semibold text-slate-500 shadow-sm">
                  Tidak ada transaksi yang cocok dengan filter ini.
                </div>
              ) : (
                groupedByMonth.map((group) => (
                  <section
                    key={group.monthKey}
                    className="bg-white rounded-3xl overflow-hidden shadow-sm"
                  >
                    {/* Pemisah Bulan */}
                    <div className="sticky top-0 z-10 flex items-center justify-between px-4 py-2.5 bg-[#FFF3E4] border-b border-orange-100/80">
                      <span className="text-xs font-black text-[#1E293B] tracking-tight">
                        {group.label}
                      </span>
                      <span className="text-[11px] font-extrabold text-slate-600 tabular-nums">
                        {group.expenseTotal > 0
                          ? `- ${formatRupiah(group.expenseTotal)}`
                          : `+ ${formatRupiah(group.incomeTotal)}`}
                      </span>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {group.items.map((tx) => {
                        const dateKey = extractDateKey(tx);
                        const isIncome = tx.type === "income";
                        const title =
                          tx.note?.trim() || tx.merchant?.trim() || tx.category || "Transaksi";

                        return (
                          <button
                            key={tx.id}
                            type="button"
                            onClick={() => onSelectTransaction?.(tx)}
                            className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50/80 transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <CategoryIcon category={tx.category} />
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-[#1E293B] truncate">
                                  {title}
                                </p>
                                <p className="text-[11px] font-medium text-slate-400 truncate">
                                  {tx.category || "Lainnya"} ·{" "}
                                  {tx.wallet_name || "Dompet"} · {dateKey}
                                </p>
                              </div>
                            </div>

                            <span
                              className={`text-sm font-extrabold tabular-nums whitespace-nowrap shrink-0 ${
                                isIncome ? "text-emerald-600" : "text-[#1E293B]"
                              }`}
                            >
                              {isIncome ? "+ " : "- "}
                              {formatRupiah(Number(tx.amount || 0))}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                ))
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}