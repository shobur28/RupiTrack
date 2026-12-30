"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  X,
  CheckCheck,
  Clock,
  PlusCircle,
  CalendarClock,
  Sparkles,
} from "lucide-react";
import {
  DEFAULT_PERSONA,
  PERSONAS,
  type PersonaConfig,
  type PersonaId,
} from "@/lib/personas";
import { usePersona } from "@/components/PersonaProvider";

export interface BellTxSummary {
  transaction_date?: string | null;
  type?: string | null;
}

interface StoredBill {
  id: string;
  name: string;
  amount: number;
  dueDay: number;
  lastPaidMonth?: string | null;
}

interface InboxItem {
  id: string;
  kind: "morning" | "bill";
  title: string;
  body: string;
  timeLabel: string;
  canSnooze?: boolean;
  canOpenCatat?: boolean;
}

interface NotificationBellDrawerProps {
  transactions?: BellTxSummary[];
  onOpenCatat?: () => void;
  className?: string;
}

const STORAGE_READ_KEY = "rupitrack_bell_read_ids_v1";
const STORAGE_SNOOZE_KEY = "rupitrack_bell_snooze_until_v1";
const STORAGE_MORNING_ENABLED_KEY = "rupitrack_morning_reminder_v1";
const STORAGE_BILLS_KEY = "rupitrack_bills";

const toLocalDateKey = (date: Date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const toLocalYearMonth = (date: Date) => toLocalDateKey(date).slice(0, 7);

const formatRupiahShort = (amount: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  })
    .format(Number(amount || 0))
    .replace("Rp", "Rp ");

export default function NotificationBellDrawer({
  transactions = [],
  onOpenCatat,
  className = "",
}: NotificationBellDrawerProps) {
  const personaCtx = usePersona();
  const rawPersona = personaCtx?.persona as
    | (Partial<PersonaConfig> & { id?: PersonaId })
    | undefined;
  const basePersona =
    rawPersona?.id && rawPersona.id in PERSONAS
      ? PERSONAS[rawPersona.id]
      : DEFAULT_PERSONA;

  const persona: PersonaConfig = {
    ...basePersona,
    ...rawPersona,
    bg: rawPersona?.bg || basePersona.bg,
    accent: rawPersona?.accent || basePersona.accent,
    accentSoft: rawPersona?.accentSoft || basePersona.accentSoft,
    accentText: rawPersona?.accentText || basePersona.accentText,
    name: rawPersona?.name || basePersona.name,
    mascotEmoji: rawPersona?.mascotEmoji || basePersona.mascotEmoji,
  };

  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [snoozeUntil, setSnoozeUntil] = useState<number>(0);
  const [morningEnabled, setMorningEnabled] = useState<boolean>(true);
  const [bills, setBills] = useState<StoredBill[]>([]);
  const [nowMs, setNowMs] = useState<number>(0);

  const syncLocalState = useCallback(() => {
    try {
      const rawRead = localStorage.getItem(STORAGE_READ_KEY);
      if (rawRead) {
        const parsed = JSON.parse(rawRead);
        if (Array.isArray(parsed)) setReadIds(parsed.map(String));
      }

      const rawSnooze = localStorage.getItem(STORAGE_SNOOZE_KEY);
      if (rawSnooze) setSnoozeUntil(Number(rawSnooze) || 0);

      const rawEnabled = localStorage.getItem(STORAGE_MORNING_ENABLED_KEY);
      if (rawEnabled !== null) setMorningEnabled(rawEnabled === "true");

      const rawBills = localStorage.getItem(STORAGE_BILLS_KEY);
      if (rawBills) {
        const parsedBills = JSON.parse(rawBills);
        if (Array.isArray(parsedBills)) setBills(parsedBills);
      }
    } catch {
      // Abaikan error parse localStorage agar aman di SSR/PWA
    }
  }, []);

  useEffect(() => {
    syncLocalState();
    setNowMs(Date.now());
    const interval = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(interval);
  }, [syncLocalState]);

  useEffect(() => {
    if (open) {
      setNowMs(Date.now());
      syncLocalState();
    }
  }, [open, syncLocalState]);

  const nowDate = nowMs > 0 ? new Date(nowMs) : null;
  const todayKey = nowDate ? toLocalDateKey(nowDate) : "";
  const currentMonth = nowDate ? toLocalYearMonth(nowDate) : "";
  const currentDay = nowDate ? nowDate.getDate() : 0;

  const hasTxToday = useMemo(() => {
    if (!todayKey) return false;
    return transactions.some((t) => {
      if (!t?.transaction_date) return false;
      const d = new Date(t.transaction_date);
      const key = Number.isNaN(d.getTime())
        ? String(t.transaction_date).slice(0, 10)
        : toLocalDateKey(d);
      return key === todayKey;
    });
  }, [transactions, todayKey]);

  const isSnoozed = nowMs > 0 && snoozeUntil > nowMs;

  const items = useMemo<InboxItem[]>(() => {
    if (!nowDate || !todayKey || !currentMonth) return [];
    const list: InboxItem[] = [];

    if (morningEnabled && !hasTxToday && !isSnoozed) {
      list.push({
        id: `morning-${todayKey}`,
        kind: "morning",
        title: "Pagi bro! Waktunya catat",
        body: "Sempatin 10 detik catat kopi, sarapan, atau transfer hari ini biar arus kas tetap rapi.",
        timeLabel: "08:00 WIB • Harian",
        canSnooze: true,
        canOpenCatat: true,
      });
    }

    for (const bill of bills) {
      const isPaid = bill.lastPaidMonth === currentMonth;
      if (isPaid) continue;

      const diff = Number(bill.dueDay || 1) - currentDay;
      if (diff >= -1 && diff <= 2) {
        const tag =
          diff < 0
            ? "Terlewat"
            : diff === 0
            ? "Jatuh tempo hari ini"
            : `H-${diff}`;
        list.push({
          id: `bill-${currentMonth}-${bill.id}`,
          kind: "bill",
          title: `Tagihan ${tag}: ${bill.name}`,
          body: `Nominal ${formatRupiahShort(bill.amount)} (tgl ${bill.dueDay}). Cek saldo dompet sebelum bayar.`,
          timeLabel: "Rencana • Tagihan",
          canOpenCatat: true,
        });
      }
    }

    return list;
  }, [
    nowDate,
    morningEnabled,
    hasTxToday,
    isSnoozed,
    todayKey,
    bills,
    currentMonth,
    currentDay,
  ]);

  const unreadCount = useMemo(
    () => items.filter((item) => !readIds.includes(item.id)).length,
    [items, readIds]
  );

  const persistReadIds = (next: string[]) => {
    setReadIds(next);
    try {
      localStorage.setItem(STORAGE_READ_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const markAsRead = (id: string) => {
    if (readIds.includes(id)) return;
    persistReadIds([...readIds, id]);
  };

  const markAllAsRead = () => {
    const merged = Array.from(new Set([...readIds, ...items.map((i) => i.id)]));
    persistReadIds(merged);
  };

  const handleSnooze2Hours = (id: string) => {
    const target = Date.now() + 2 * 60 * 60 * 1000;
    setSnoozeUntil(target);
    setNowMs(Date.now());
    try {
      localStorage.setItem(STORAGE_SNOOZE_KEY, String(target));
    } catch {
      // ignore
    }
    markAsRead(id);
  };

  const toggleMorningReminder = () => {
    const next = !morningEnabled;
    setMorningEnabled(next);
    try {
      localStorage.setItem(STORAGE_MORNING_ENABLED_KEY, String(next));
    } catch {
      // ignore
    }
  };

  const handleOpenCatatFromItem = (id: string) => {
    markAsRead(id);
    setOpen(false);
    onOpenCatat?.();
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Buka notifikasi"
        className={`relative w-10 h-10 rounded-full bg-white text-slate-700 shadow-sm ring-1 ring-slate-900/5 flex items-center justify-center active:scale-95 transition-transform ${className}`}
      >
        <Bell className="w-4 h-4 stroke-[2.4]" />
        {unreadCount > 0 && (
          <span
            style={{ backgroundColor: persona.accent }}
            className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-white text-[10px] font-black flex items-center justify-center ring-2 ring-white tabular-nums"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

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
              transition={{ type: "spring", stiffness: 360, damping: 32 }}
              style={{ backgroundColor: persona.bg }}
              className="w-full max-w-md max-h-[84vh] overflow-y-auto rounded-t-3xl lg:rounded-3xl p-5 pb-8 lg:pb-6 shadow-2xl"
            >
              <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-4 lg:hidden" />

              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-black text-slate-900">
                    Notifikasi
                  </h2>
                  {unreadCount > 0 && (
                    <span
                      style={{
                        backgroundColor: persona.accentSoft,
                        color: persona.accentText,
                      }}
                      className="px-2 py-0.5 rounded-full text-[10px] font-extrabold"
                    >
                      {unreadCount} Baru
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {items.length > 0 && (
                    <button
                      type="button"
                      onClick={markAllAsRead}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white text-[10px] font-extrabold text-slate-600 shadow-sm active:scale-95"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>Tandai Dibaca</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Tutup notifikasi"
                    className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-slate-500 shadow-sm"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Toggle Pengingat Pagi 08:00 WIB */}
              <div className="bg-white rounded-2xl px-3.5 py-2.5 mb-3.5 flex items-center justify-between gap-2 ring-1 ring-slate-900/5">
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-slate-800">
                    Pengingat Pagi (08:00 WIB)
                  </p>
                  <p className="text-[10px] text-slate-500 truncate">
                    {isSnoozed
                      ? "Sedang ditunda 2 jam"
                      : hasTxToday
                      ? "Sudah ada catatan hari ini"
                      : "Aktif saat aplikasi dibuka"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={toggleMorningReminder}
                  style={
                    morningEnabled
                      ? { backgroundColor: persona.accent, color: "#FFFFFF" }
                      : undefined
                  }
                  className={`px-3 py-1 rounded-full text-[10px] font-extrabold shrink-0 transition-colors ${
                    morningEnabled ? "" : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {morningEnabled ? "Aktif" : "Nonaktif"}
                </button>
              </div>

              {/* Daftar Notifikasi */}
              {items.length === 0 ? (
                <div className="bg-white rounded-3xl p-6 text-center shadow-sm">
                  <Sparkles className="w-7 h-7 text-slate-300 mx-auto mb-2" />
                  <p className="text-xs font-bold text-slate-700">
                    Semua aman, belum ada pengingat baru.
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {hasTxToday
                      ? "Catatan transaksi hari ini sudah masuk."
                      : "Pengingat pagi muncul otomatis saat belum ada transaksi hari ini."}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {items.map((item) => {
                    const isRead = readIds.includes(item.id);
                    return (
                      <div
                        key={item.id}
                        style={
                          item.kind === "morning" && !isRead
                            ? { backgroundColor: persona.accentSoft }
                            : undefined
                        }
                        className={`rounded-2xl p-3.5 ring-1 ring-slate-900/5 ${
                          item.kind === "morning" && !isRead ? "" : "bg-white"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-slate-500">
                            {item.kind === "morning" ? (
                              <Clock className="w-3 h-3" />
                            ) : (
                              <CalendarClock className="w-3 h-3" />
                            )}
                            {item.timeLabel}
                          </span>
                          {!isRead && (
                            <span
                              style={{ backgroundColor: persona.accent }}
                              className="w-2 h-2 rounded-full shrink-0"
                            />
                          )}
                        </div>

                        <p className="text-xs font-black text-slate-900">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-slate-600 leading-relaxed mt-1">
                          {item.body}
                        </p>

                        <div className="flex items-center gap-2 mt-3">
                          {item.canOpenCatat && (
                            <button
                              type="button"
                              onClick={() => handleOpenCatatFromItem(item.id)}
                              style={{ backgroundColor: persona.accent }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-white text-[11px] font-extrabold shadow-sm active:scale-95"
                            >
                              <PlusCircle className="w-3.5 h-3.5" />
                              <span>Catat Sekarang</span>
                            </button>
                          )}
                          {item.canSnooze && (
                            <button
                              type="button"
                              onClick={() => handleSnooze2Hours(item.id)}
                              className="px-3 py-1.5 rounded-full bg-white text-slate-700 text-[11px] font-bold ring-1 ring-slate-900/10 active:scale-95"
                            >
                              Tunda 2 Jam
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}