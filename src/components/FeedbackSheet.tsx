"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  X,
  Send,
  Star,
  Info,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { usePersona } from "@/components/PersonaProvider";
import {
  DEFAULT_PERSONA,
  PERSONAS,
  type PersonaConfig,
  type PersonaId,
} from "@/lib/personas";
import { createClient } from "@/lib/supabase";

type FeedbackCategory = "bug" | "feature" | "ui" | "other";

interface FeedbackSheetProps {
  open: boolean;
  onClose: () => void;
  onSubmitted?: (message: string) => void;
}

const CATEGORIES: { id: FeedbackCategory; label: string; emoji: string }[] = [
  { id: "bug", label: "Bug", emoji: "🐛" },
  { id: "feature", label: "Ide Fitur", emoji: "💡" },
  { id: "ui", label: "UI/Tampilan", emoji: "🎨" },
  { id: "other", label: "Lainnya", emoji: "💬" },
];

const RATING_LABELS: Record<number, string> = {
  1: "Kurang",
  2: "Lumayan",
  3: "Oke",
  4: "Suka!",
  5: "Sangat Suka!",
};

const COOLDOWN_KEY = "rupitrack_feedback_last_sent_v1";
const COOLDOWN_MS = 30_000;
const APP_VERSION = "v0.1.0";

export default function FeedbackSheet({
  open,
  onClose,
  onSubmitted,
}: FeedbackSheetProps) {
  const pathname = usePathname() || "/profil";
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
  };

  const [category, setCategory] = useState<FeedbackCategory>("feature");
  const [message, setMessage] = useState("");
  const [rating, setRating] = useState<number>(5);
  const [deviceLabel, setDeviceLabel] = useState("Perangkat terdeteksi otomatis");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setSent(false);

    try {
      const isStandalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true;
      const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
      const kind = isMobile ? "Mobile" : "Desktop";
      const mode = isStandalone ? "PWA" : "Browser";
      setDeviceLabel(`Perangkat ${kind} (${mode})`);
    } catch {
      setDeviceLabel("Perangkat terdeteksi otomatis");
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmed = message.trim();
    if (trimmed.length < 5) {
      setErrorMsg("Tulis masukan minimal 5 karakter ya.");
      return;
    }

    try {
      const lastSent = Number(localStorage.getItem(COOLDOWN_KEY) || "0");
      const now = Date.now();
      if (lastSent > 0 && now - lastSent < COOLDOWN_MS) {
        const waitSec = Math.ceil((COOLDOWN_MS - (now - lastSent)) / 1000);
        setErrorMsg(`Tunggu ${waitSec} detik sebelum kirim masukan lagi.`);
        return;
      }
    } catch {
      // Abaikan jika localStorage tidak tersedia
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
        error: authErr,
      } = await supabase.auth.getUser();

      if (authErr || !user) {
        throw new Error("Silakan login terlebih dahulu untuk mengirim masukan.");
      }

      const { error } = await supabase.from("user_feedback").insert({
        user_id: user.id,
        category,
        message: trimmed,
        rating,
        page_path: pathname,
        device_info: `${deviceLabel} • ${window.innerWidth}x${window.innerHeight}`,
        app_version: APP_VERSION.replace(/^v/, ""),
      });

      if (error) {
        throw new Error(error.message || "Gagal mengirim masukan.");
      }

      try {
        localStorage.setItem(COOLDOWN_KEY, String(Date.now()));
      } catch {
        // ignore
      }

      setSent(true);
      setMessage("");
      onSubmitted?.("Makasih bro! Masukan kamu sudah masuk.");
      setTimeout(() => {
        setSent(false);
        onClose();
      }, 900);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal mengirim masukan."
      );
    } finally {
      setSubmitting(false);
    }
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
            transition={{ type: "spring", stiffness: 360, damping: 32 }}
            style={{ backgroundColor: persona.bg }}
            className="w-full max-w-md rounded-t-3xl lg:rounded-3xl p-5 pb-8 lg:pb-6 shadow-2xl"
          >
            <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-4 lg:hidden" />

            <div className="flex items-start justify-between mb-4">
              <div>
                <h2 className="text-base font-black text-slate-900">
                  Kirim Masukan 💬
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Bantu RupiTrack jadi makin mantap!
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup form masukan"
                className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-slate-500 shadow-sm"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {sent ? (
              <div className="bg-white rounded-3xl p-6 text-center shadow-sm">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
                <p className="text-sm font-black text-slate-900">
                  Masukan Terkirim!
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Terima kasih sudah ikut bantu kembangin RupiTrack.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3.5">
                {errorMsg && (
                  <div className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-bold text-rose-600 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1.5 px-1">
                    Kategori Masukan
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {CATEGORIES.map((cat) => {
                      const active = category === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setCategory(cat.id)}
                          style={
                            active
                              ? { backgroundColor: persona.accent, color: "#fff" }
                              : undefined
                          }
                          className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all active:scale-95 ${
                            active
                              ? "shadow-sm"
                              : "bg-white text-slate-600 ring-1 ring-slate-900/5"
                          }`}
                        >
                          <span className="mr-1">{cat.emoji}</span>
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1 px-1">
                    Saran &amp; Masukan Kamu
                  </label>
                  <textarea
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Ceritain bug yang ditemui atau fitur yang kamu butuhin..."
                    className="w-full bg-white rounded-2xl px-4 py-3 text-xs font-medium text-slate-800 placeholder:text-slate-400 shadow-sm ring-1 ring-slate-900/5 focus:outline-none resize-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1.5 px-1">
                    Seberapa suka kamu pakai RupiTrack?
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((star) => {
                        const filled = star <= rating;
                        return (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setRating(star)}
                            aria-label={`Beri rating ${star} bintang`}
                            className="p-0.5 active:scale-90 transition-transform"
                          >
                            <Star
                              className={`w-6 h-6 ${
                                filled
                                  ? "fill-[#FFC34D] text-[#F59E0B]"
                                  : "text-slate-300"
                              }`}
                            />
                          </button>
                        );
                      })}
                    </div>
                    <span
                      style={{
                        backgroundColor: persona.accentSoft,
                        color: persona.accentText,
                      }}
                      className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold"
                    >
                      {RATING_LABELS[rating]}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 rounded-xl bg-white/80 px-3 py-2 text-[10px] font-semibold text-slate-500 ring-1 ring-slate-900/5">
                  <Info className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                  <span className="truncate">
                    Konteks: {pathname} • {deviceLabel} • {APP_VERSION}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-full bg-[#1E293B] text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-md active:scale-[0.98] transition-transform disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4 text-[#FFC34D]" />
                  )}
                  <span>{submitting ? "Mengirim..." : "Kirim Masukan"}</span>
                </button>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}