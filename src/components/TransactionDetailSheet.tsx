"use client";

import React, { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Pencil,
  Trash2,
  Wallet,
  Copy,
  Check,
  Tag,
  Calendar,
} from "lucide-react";

export interface TransactionDetailItem {
  id: string;
  amount: number;
  note?: string | null;
  category?: string | null;
  date: string;
  type?: "expense" | "income" | "transfer" | string;
  walletId?: string | null;
  walletName?: string | null;
  walletProvider?: string | null;
  walletBalance?: number | null;
}

interface TransactionDetailSheetProps {
  transaction: TransactionDetailItem | null;
  onClose: () => void;
  onEdit: (tx: TransactionDetailItem) => void;
  onDelete: (tx: TransactionDetailItem) => void;
}

const formatIdr = (value: number) =>
  `Rp ${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(
    Math.max(0, Math.round(Number.isFinite(value) ? value : 0))
  )}`;

export default function TransactionDetailSheet({
  transaction,
  onClose,
  onEdit,
  onDelete,
}: TransactionDetailSheetProps) {
  const [copied, setCopied] = useState(false);

  const parsedItems = useMemo(() => {
    const raw = (transaction?.note || "").trim();
    if (!raw.includes(",")) return [];
    return raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }, [transaction?.note]);

  const handleCopyNote = async () => {
    if (!transaction?.note) return;
    try {
      await navigator.clipboard.writeText(transaction.note);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      setCopied(false);
    }
  };

  return (
    <AnimatePresence>
      {transaction && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 backdrop-blur-[2px]"
        >
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 340, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-[32px] bg-[#F7F9F7] px-5 pt-3 pb-7 shadow-2xl border-t border-white"
          >
            <div className="w-10 h-1 rounded-full bg-slate-300 mx-auto mb-3" />

            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-black text-slate-900">
                Detail Transaksi
              </h3>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup detail transaksi"
                className="w-9 h-9 rounded-full bg-white border border-slate-200 text-slate-600 flex items-center justify-center shadow-sm"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-3xl bg-white p-4 shadow-sm border border-slate-100 space-y-3.5">
              <div className="pb-3 border-b border-slate-100 flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Nominal
                  </p>
                  <p className="text-3xl font-black text-slate-900 tabular-nums mt-0.5">
                    {formatIdr(transaction.amount)}
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-extrabold uppercase text-slate-600">
                  {transaction.type === "income"
                    ? "Pemasukan"
                    : transaction.type === "transfer"
                      ? "Transfer"
                      : "Pengeluaran"}
                </span>
              </div>

              {/* Sumber Dana */}
              <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200/70 p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <Wallet className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
                      Sumber Dana
                    </p>
                    <p className="text-xs font-black text-slate-900 truncate">
                      {transaction.walletName || "Dompet Utama"}
                    </p>
                    {transaction.walletProvider && (
                      <p className="text-[10px] font-semibold text-slate-500 truncate">
                        {transaction.walletProvider}
                      </p>
                    )}
                  </div>
                </div>
                {typeof transaction.walletBalance === "number" && (
                  <div className="text-right shrink-0">
                    <p className="text-[10px] font-semibold text-slate-400">
                      Saldo
                    </p>
                    <p className="text-xs font-extrabold text-slate-700 tabular-nums">
                      {formatIdr(transaction.walletBalance)}
                    </p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-[88px_1fr] gap-y-2.5 text-xs items-start">
                <span className="text-slate-400 font-semibold flex items-center justify-between pr-2">
                  Catatan
                  {transaction.note && (
                    <button
                      type="button"
                      onClick={() => void handleCopyNote()}
                      aria-label="Salin catatan"
                      className="text-slate-400 hover:text-slate-700"
                    >
                      {copied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </span>
                <p className="text-right font-extrabold text-slate-900 break-words">
                  {transaction.note || "-"}
                </p>

                <span className="text-slate-400 font-semibold flex items-center gap-1">
                  <Tag className="w-3.5 h-3.5" />
                  Kategori
                </span>
                <p className="text-right font-extrabold text-slate-900">
                  {transaction.category || "Lain-lain"}
                </p>

                <span className="text-slate-400 font-semibold flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  Tanggal
                </span>
                <p className="text-right font-extrabold text-slate-900 tabular-nums">
                  {transaction.date}
                </p>
              </div>

              {parsedItems.length > 1 && (
                <div className="pt-2 border-t border-slate-100">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
                    Rincian Item ({parsedItems.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {parsedItems.map((item, idx) => (
                      <span
                        key={`${item}-${idx}`}
                        className="rounded-xl bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onEdit(transaction)}
                className="flex items-center justify-center gap-2 rounded-2xl bg-white border border-slate-200 py-3 text-sm font-extrabold text-slate-900 shadow-sm hover:bg-slate-50"
              >
                <Pencil className="w-4 h-4" />
                Edit
              </button>
              <button
                type="button"
                onClick={() => onDelete(transaction)}
                className="flex items-center justify-center gap-2 rounded-2xl bg-rose-50 border border-rose-200 py-3 text-sm font-extrabold text-rose-600 shadow-sm hover:bg-rose-100"
              >
                <Trash2 className="w-4 h-4" />
                Hapus
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}