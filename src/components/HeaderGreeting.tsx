"use client";

import React, { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Sunrise, Sun, Sunset, Moon, Flame } from "lucide-react";
import { usePersona } from "@/components/PersonaProvider";
import { DEFAULT_PERSONA, PERSONAS, type PersonaId } from "@/lib/personas";
import NotificationBellDrawer, {
  type BellTxSummary,
} from "@/components/NotificationBellDrawer";

interface HeaderGreetingProps {
  name?: string;
  streakDays?: number;
  transactions?: BellTxSummary[];
  onOpenCatat?: () => void;
  fullBleedMobile?: boolean;
}

type TimeSlot = "pagi" | "siang" | "sore" | "malam";

interface TimeSlotMeta {
  slot: TimeSlot;
  greeting: string;
  badge: string;
  tint: string;
  iconColor: string;
}

const isPersonaId = (id: string | undefined): id is PersonaId =>
  Boolean(id && Object.prototype.hasOwnProperty.call(PERSONAS, id));

function getTimeSlot(hour: number): TimeSlot {
  if (hour >= 4 && hour < 11) return "pagi";
  if (hour >= 11 && hour < 15) return "siang";
  if (hour >= 15 && hour < 18) return "sore";
  return "malam";
}

const TIME_SLOT_META: Record<TimeSlot, TimeSlotMeta> = {
  pagi: {
    slot: "pagi",
    greeting: "Selamat pagi",
    badge: "Pagi",
    tint: "#F59E0B",
    iconColor: "#FBBF24",
  },
  siang: {
    slot: "siang",
    greeting: "Selamat siang",
    badge: "Siang",
    tint: "#0EA5E9",
    iconColor: "#38BDF8",
  },
  sore: {
    slot: "sore",
    greeting: "Selamat sore",
    badge: "Sore",
    tint: "#F97316",
    iconColor: "#FB923C",
  },
  malam: {
    slot: "malam",
    greeting: "Selamat malam",
    badge: "Malam",
    tint: "#818CF8",
    iconColor: "#A5B4FC",
  },
};

const PERSONA_SLOT_SUBTITLE: Record<PersonaId, Record<TimeSlot, string>> = {
  "rupi-warm": {
    pagi: "Awali ritme kas · Waktunya catat sarapan & kopi",
    siang: "Jaga pacing · Tetap hangat & terukur",
    sore: "Cek bocor halus · Siap tutup hari",
    malam: "Rekap harian · Pertahankan streak kamu",
  },
  "slate-pro": {
    pagi: "Baseline pagi · Verifikasi saldo & pos aktif",
    siang: "Kontrol tengah hari · Pantau run-rate pengeluaran",
    sore: "Audit sore · Cek deviasi sebelum pulang kerja",
    malam: "Rekap harian · Waktunya audit saldo & tutup kas",
  },
  "gold-rich": {
    pagi: "Set target pagi · Amankan alokasi utama",
    siang: "Pacing surplus · Hindari leak non-prioritas",
    sore: "Cek efisiensi sore · Optimalkan sisa margin",
    malam: "Close-out malam · Evaluasi pertumbuhan aset",
  },
  "eco-saver": {
    pagi: "Mode sadar diri · Catat kebutuhan pokok dulu",
    siang: "Rem impulsif · Cek sisa kuota harian",
    sore: "Filter checkout · Tunda belanja nggak mendesak",
    malam: "Evaluasi no-spend · Sisa budget aman terkendali",
  },
};

function TimeBadgeIcon({ slot }: { slot: TimeSlot }) {
  const color = TIME_SLOT_META[slot].iconColor;

  switch (slot) {
    case "pagi":
      return (
        <motion.span
          animate={{ y: [1.5, -1.5, 1.5], scale: [0.95, 1.08, 0.95] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
          style={{ color }}
          className="inline-flex"
        >
          <Sunrise className="w-3.5 h-3.5" />
        </motion.span>
      );
    case "siang":
      return (
        <motion.span
          animate={{ rotate: 360 }}
          transition={{ duration: 14, repeat: Infinity, ease: "linear" }}
          style={{ color }}
          className="inline-flex"
        >
          <Sun className="w-3.5 h-3.5" />
        </motion.span>
      );
    case "sore":
      return (
        <motion.span
          animate={{ y: [-1.5, 1.5, -1.5], rotate: [-5, 5, -5] }}
          transition={{ duration: 3.6, repeat: Infinity, ease: "easeInOut" }}
          style={{ color }}
          className="inline-flex"
        >
          <Sunset className="w-3.5 h-3.5" />
        </motion.span>
      );
    case "malam":
      return (
        <motion.span
          animate={{
            opacity: [0.65, 1, 0.65],
            rotate: [-8, 6, -8],
            scale: [0.95, 1.06, 0.95],
          }}
          transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
          style={{ color }}
          className="inline-flex"
        >
          <Moon className="w-3.5 h-3.5" />
        </motion.span>
      );
  }
}

export default function HeaderGreeting({
  name = "Shobur",
  streakDays,
  transactions = [],
  onOpenCatat,
  fullBleedMobile = false,
}: HeaderGreetingProps) {
  const { personaId, persona: ctxPersona } = usePersona();
  const resolvedId: PersonaId = isPersonaId(personaId)
    ? personaId
    : DEFAULT_PERSONA.id;
  const persona = PERSONAS[resolvedId] ?? ctxPersona ?? DEFAULT_PERSONA;
  const isDark = Boolean(persona.isDark);

  const [imgFailed, setImgFailed] = useState(false);
  const [slot, setSlot] = useState<TimeSlot>("malam");

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedId]);

  useEffect(() => {
    const syncSlot = () => setSlot(getTimeSlot(new Date().getHours()));
    syncSlot();
    const timer = window.setInterval(syncSlot, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const meta = useMemo(() => TIME_SLOT_META[slot], [slot]);
  const subtitle = PERSONA_SLOT_SUBTITLE[resolvedId]?.[slot] ?? meta.badge;

  const shapeClass = fullBleedMobile
    ? "border-b rounded-none sm:rounded-[26px] sm:border"
    : "rounded-[26px] border";

  return (
    <header
      style={{
        backgroundColor: isDark
          ? "rgba(15, 23, 42, 0.78)"
          : "rgba(255, 255, 255, 0.82)",
        borderColor: persona.border,
        backgroundImage: `linear-gradient(125deg, ${persona.accent}24 0%, ${meta.tint}16 55%, transparent 100%)`,
        boxShadow: `0 12px 30px -18px ${persona.accent}88`,
      }}
      className={`relative overflow-hidden flex items-center justify-between gap-3 px-4 py-3 ${shapeClass} backdrop-blur-md transition-all duration-300`}
    >
      {/* Subtle ambient glow di pojok kiri atas */}
      <motion.div
        aria-hidden="true"
        animate={{ opacity: [0.35, 0.65, 0.35], scale: [0.95, 1.08, 0.95] }}
        transition={{ duration: 4.6, repeat: Infinity, ease: "easeInOut" }}
        style={{
          background: `radial-gradient(circle, ${meta.tint}38 0%, transparent 72%)`,
        }}
        className="pointer-events-none -left-8 -top-8 w-28 h-28 rounded-full blur-xl absolute"
      />

      <div className="relative flex items-center gap-3 min-w-0">
        {/* Avatar Maskot + Glow Ring */}
        <div className="relative shrink-0">
          <motion.div
            animate={{ scale: [1, 1.03, 1] }}
            transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
            style={{
              backgroundImage: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
              boxShadow: `0 0 0 2px ${persona.accent}66, 0 0 18px -4px ${meta.tint}88`,
            }}
            className="w-12 h-12 rounded-full p-[2px] overflow-hidden flex items-center justify-center"
          >
            <div
              style={{ backgroundColor: persona.surfaceElevated }}
              className="w-full h-full rounded-full overflow-hidden flex items-center justify-center"
            >
              {persona.avatarSrc && !imgFailed ? (
                <img
                  src={persona.avatarSrc}
                  alt={persona.name}
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover scale-[1.22]"
                />
              ) : (
                <span className="text-xl">{persona.mascotEmoji}</span>
              )}
            </div>
          </motion.div>

          {/* Mini indicator slot waktu di pojok avatar */}
          <span
            style={{
              backgroundColor: persona.surface,
              borderColor: persona.border,
            }}
            className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full border flex items-center justify-center shadow-sm"
          >
            <TimeBadgeIcon slot={slot} />
          </span>
        </div>

        {/* Chips + Sapaan + Subtitle */}
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              style={{
                backgroundColor: persona.accentSoft,
                color: persona.accentText,
                borderColor: persona.border,
              }}
              className="text-[10px] font-extrabold tracking-wide uppercase px-2 py-0.5 rounded-full border truncate"
            >
              {persona.name}
            </span>

            <span
              style={{
                backgroundColor: persona.surfaceElevated,
                color: persona.textSecondary,
                borderColor: persona.border,
              }}
              className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full border"
            >
              <TimeBadgeIcon slot={slot} />
              <span>{meta.badge}</span>
            </span>

            {typeof streakDays === "number" && streakDays > 0 && (
              <span
                style={{
                  backgroundColor: persona.surfaceElevated,
                  color: persona.textSecondary,
                  borderColor: persona.border,
                }}
                className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full border whitespace-nowrap"
              >
                <Flame
                  className="w-3 h-3"
                  style={{ color: persona.accent }}
                />
                <span>{streakDays} Hari</span>
              </span>
            )}
          </div>

          <AnimatePresence mode="wait">
            <motion.h1
              key={`${resolvedId}-${slot}`}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.22 }}
              style={{ color: persona.textPrimary }}
              className="text-base sm:text-lg font-extrabold tracking-tight leading-snug truncate mt-0.5"
            >
              {meta.greeting}, {name}!
            </motion.h1>
          </AnimatePresence>

          <p
            style={{ color: persona.textMuted }}
            className="text-[10px] font-semibold truncate"
          >
            {subtitle}
          </p>
        </div>
      </div>

      <NotificationBellDrawer
        transactions={transactions}
        onOpenCatat={onOpenCatat}
        className="relative shrink-0"
      />
    </header>
  );
}