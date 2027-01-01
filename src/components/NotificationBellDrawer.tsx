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
    surface: rawPersona?.surface || basePersona.surface,
    surfaceElevated: rawPersona?.surfaceElevated || basePersona.surfaceElevated,
    border: rawPersona?.border || basePersona.border,
    textPrimary: rawPersona?.textPrimary || basePersona.textPrimary,
    textSecondary: rawPersona?.textSecondary || basePersona.textSecondary,
    textMuted: rawPersona?.textMuted || basePersona.textMuted,
    heroFrom: rawPersona?.heroFrom || basePersona.heroFrom,
    heroTo: rawPersona?.heroTo || basePersona.heroTo,
    heroText: rawPersona?.heroText || basePersona.heroText,
    isDark: rawPersona?.isDark ?? basePersona.isDark,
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

  const surfaceStyle: React.CSSProperties = {
    backgroundColor: persona.surface,
    borderColor: persona.border,
    color: persona.textPrimary,
  };

  const elevatedStyle: React.CSSProperties = {
    backgroundColor: persona.surfaceElevated,
    borderColor: persona.border,
    color: persona.textSecondary,
  };

  const heroCtaStyle: React.CSSProperties = {
    backgroundImage: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
    color: persona.heroText,
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Buka notifikasi"
        style={surfaceStyle}
        className={`relative w-10 h-10 rounded-full border shadow-sm flex items-center justify-center active:scale-95 transition-all duration-300 ${className}`}
      >
        <Bell className="w-4 h-4 stroke-[2.4]" />
        {unreadCount > 0 && (
          <span
            style={{
              ...heroCtaStyle,
              borderColor: persona.surface,
            }}
            className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-black flex items-center justify-center border-2 tabular-nums"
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
            className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-slate-950/55 backdrop-blur-[2px] lg:p-4"
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 32 }}
              style={{
                backgroundColor: persona.bg,
                borderColor: persona.border,
                color: persona.textPrimary,
              }}
              className="w-full max-w-md max-h-[84vh] overflow-y-auto rounded-t-3xl lg:rounded-3xl border p-5 pb-8 lg:pb-6 shadow-2xl transition-colors duration-300"
            >
              <div
                style={{ backgroundColor: persona.border }}
                className="w-10 h-1 rounded-full mx-auto mb-4 lg:hidden"
              />

              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-black">Notifikasi</h2>
                  {unreadCount > 0 && (
                    <span
                      style={{
                        backgroundColor: persona.accentSoft,
                        color: persona.accentText,
                        borderColor: persona.border,
                      }}
                      className="px-2 py-0.5 rounded-full border text-[10px] font-extrabold"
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
                      style={surfaceStyle}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border text-[10px] font-extrabold shadow-sm active:scale-95"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>Tandai Dibaca</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Tutup notifikasi"
                    style={surfaceStyle}
                    className="w-8 h-8 rounded-full border flex items-center justify-center shadow-sm"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Toggle Pengingat Pagi 08:00 WIB */}
              <div
                style={surfaceStyle}
                className="rounded-2xl border px-3.5 py-2.5 mb-3.5 flex items-center justify-between gap-2 shadow-sm"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold">
                    Pengingat Pagi (08:00 WIB)
                  </p>
                  <p
                    style={{ color: persona.textMuted }}
                    className="text-[10px] truncate"
                  >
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
                  style={morningEnabled ? heroCtaStyle : elevatedStyle}
                  className="px-3 py-1 rounded-full border text-[10px] font-extrabold shrink-0 transition-colors"
                >
                  {morningEnabled ? "Aktif" : "Nonaktif"}
                </button>
              </div>

              {/* Daftar Notifikasi */}
              {items.length === 0 ? (
                <div
                  style={surfaceStyle}
                  className="rounded-3xl border p-6 text-center shadow-sm"
                >
                  <Sparkles
                    style={{ color: persona.textMuted }}
                    className="w-7 h-7 mx-auto mb-2"
                  />
                  <p className="text-xs font-bold">
                    Semua aman, belum ada pengingat baru.
                  </p>
                  <p
                    style={{ color: persona.textMuted }}
                    className="text-[11px] mt-1"
                  >
                    {hasTxToday
                      ? "Catatan transaksi hari ini sudah masuk."
                      : "Pengingat pagi muncul otomatis saat belum ada transaksi hari ini."}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {items.map((item) => {
                    const isRead = readIds.includes(item.id);
                    const highlightMorning = item.kind === "morning" && !isRead;
                    return (
                      <div
                        key={item.id}
                        style={
                          highlightMorning
                            ? {
                                backgroundColor: persona.accentSoft,
                                borderColor: persona.border,
                                color: persona.textPrimary,
                              }
                            : surfaceStyle
                        }
                        className="rounded-2xl border p-3.5 shadow-sm"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span
                            style={{ color: persona.textMuted }}
                            className="inline-flex items-center gap-1 text-[10px] font-extrabold"
                          >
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

                        <p className="text-xs font-black">{item.title}</p>
                        <p
                          style={{ color: persona.textSecondary }}
                          className="text-[11px] leading-relaxed mt-1"
                        >
                          {item.body}
                        </p>

                        <div className="flex items-center gap-2 mt-3">
                          {item.canOpenCatat && (
                            <button
                              type="button"
                              onClick={() => handleOpenCatatFromItem(item.id)}
                              style={heroCtaStyle}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-extrabold shadow-sm active:scale-95"
                            >
                              <PlusCircle className="w-3.5 h-3.5" />
                              <span>Catat Sekarang</span>
                            </button>
                          )}
                          {item.canSnooze && (
                            <button
                              type="button"
                              onClick={() => handleSnooze2Hours(item.id)}
                              style={elevatedStyle}
                              className="px-3 py-1.5 rounded-full border text-[11px] font-bold active:scale-95"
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