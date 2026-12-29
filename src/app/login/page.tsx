"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles,
  Mic,
  Camera,
  Flame,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase";
import { usePersona } from "@/components/PersonaProvider";

interface PersonaOption {
  id: string;
  name: string;
  mascotEmoji: string;
  mascotLabel: string;
  tagline: string;
  bg: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  heroFrom: string;
  heroVia: string;
  heroTo: string;
}

const LOGIN_PERSONAS: PersonaOption[] = [
  {
    id: "warm",
    name: "Rupi Warm",
    mascotEmoji: "👛",
    mascotLabel: "Rupi",
    tagline:
      "Hangat & playful. Cukup bicara atau foto struk, biar AI Rupi yang rapiin dompetmu.",
    bg: "#FFF8EE",
    accent: "#FF9F43",
    accentSoft: "#FFF1D6",
    accentText: "#9A5B00",
    heroFrom: "#FFC34D",
    heroVia: "#FF9F43",
    heroTo: "#FF7E36",
  },
  {
    id: "mint",
    name: "Zen Mint",
    mascotEmoji: "🌿",
    mascotLabel: "Zen",
    tagline:
      "Tenang & rapi. Pantau arus kas bulanan tanpa pusing dengan insight otomatis.",
    bg: "#F0FDF4",
    accent: "#10B981",
    accentSoft: "#D1FAE5",
    accentText: "#065F46",
    heroFrom: "#34D399",
    heroVia: "#10B981",
    heroTo: "#059669",
  },
  {
    id: "cyber",
    name: "Neon Cyber",
    mascotEmoji: "⚡",
    mascotLabel: "Cyber",
    tagline:
      "Cepat & tajam. Catat transaksi pakai suara dalam hitungan detik pakai AI.",
    bg: "#F5F3FF",
    accent: "#8B5CF6",
    accentSoft: "#EDE9FE",
    accentText: "#5B21B6",
    heroFrom: "#A78BFA",
    heroVia: "#8B5CF6",
    heroTo: "#6D28D9",
  },
  {
    id: "sakura",
    name: "Sakura Soft",
    mascotEmoji: "🌸",
    mascotLabel: "Sakura",
    tagline:
      "Lembut & suportif. Jaga streak menabung harian biar target cepat tercapai.",
    bg: "#FFF1F2",
    accent: "#F43F5E",
    accentSoft: "#FFE4E6",
    accentText: "#9F1239",
    heroFrom: "#FB7185",
    heroVia: "#F43F5E",
    heroTo: "#E11D48",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const personaCtx = usePersona() as unknown as {
    persona?: { id?: string };
    setPersona?: (id: string) => void;
    setPersonaId?: (id: string) => void;
  };

  const [activeIdx, setActiveIdx] = useState(0);
  const [userLockedPersona, setUserLockedPersona] = useState(false);
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const activePersona = LOGIN_PERSONAS[activeIdx];

  // Selaraskan persona awal dengan context jika tersedia
  useEffect(() => {
    if (userLockedPersona) return;
    const currentId = personaCtx.persona?.id;
    if (!currentId) return;
    const foundIdx = LOGIN_PERSONAS.findIndex((p) => p.id === currentId);
    if (foundIdx >= 0) {
      setActiveIdx(foundIdx);
    }
  }, [personaCtx.persona?.id, userLockedPersona]);

  // Auto-cycle 4 persona setiap 4 detik sebelum user klik manual
  useEffect(() => {
    if (userLockedPersona) return;
    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % LOGIN_PERSONAS.length);
    }, 4000);
    return () => clearInterval(timer);
  }, [userLockedPersona]);

  const handleSelectPersona = (idx: number) => {
    setUserLockedPersona(true);
    setActiveIdx(idx);
    const chosenId = LOGIN_PERSONAS[idx].id;
    try {
      if (typeof personaCtx.setPersona === "function") {
        personaCtx.setPersona(chosenId);
      } else if (typeof personaCtx.setPersonaId === "function") {
        personaCtx.setPersonaId(chosenId);
      }
    } catch {
      // Abaikan jika setter di PersonaProvider belum mendukung ID ini
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail || password.length < 6) {
      setError("Masukkan email valid & password minimal 6 karakter.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      if (mode === "login") {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (signInErr) throw new Error(signInErr.message);
        router.replace("/");
        router.refresh();
      } else {
        const emailRedirectTo = `${window.location.origin}/login`;
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            emailRedirectTo,
          },
        });
        if (signUpErr) throw new Error(signUpErr.message);

        if (data.session) {
          router.replace("/");
          router.refresh();
          return;
        }

        setInfo(
          "Akun berhasil dibuat! Cek email kamu untuk konfirmasi, lalu masuk."
        );
        setMode("login");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Autentikasi gagal.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main
      style={{ backgroundColor: activePersona.bg }}
      className="relative min-h-screen overflow-hidden px-5 pt-8 pb-8 flex flex-col justify-between text-[#1E293B] transition-colors duration-500"
    >
      {/* Animated Ambient Blobs */}
      <motion.div
        aria-hidden="true"
        animate={{ scale: [1, 1.18, 1], x: [0, 18, 0], y: [0, -14, 0] }}
        transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
        style={{ backgroundColor: activePersona.heroFrom }}
        className="pointer-events-none absolute -top-20 -right-16 w-64 h-64 rounded-full opacity-25 blur-3xl transition-colors duration-700"
      />
      <motion.div
        aria-hidden="true"
        animate={{ scale: [1, 1.15, 1], x: [0, -14, 0], y: [0, 16, 0] }}
        transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
        style={{ backgroundColor: activePersona.accent }}
        className="pointer-events-none absolute bottom-12 -left-20 w-60 h-60 rounded-full opacity-20 blur-3xl transition-colors duration-700"
      />

      {/* Top Brand + Hero */}
      <div className="relative z-10 flex flex-col items-center text-center">
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          className="inline-flex items-center gap-2 bg-white/90 backdrop-blur-md px-3.5 py-1.5 rounded-full shadow-sm mb-5"
        >
          <Sparkles
            className="w-3.5 h-3.5"
            style={{ color: activePersona.accent }}
          />
          <span className="text-xs font-extrabold tracking-tight">
            RupiTrack
          </span>
          <span
            style={{
              backgroundColor: activePersona.accentSoft,
              color: activePersona.accentText,
            }}
            className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md transition-colors duration-500"
          >
            AI
          </span>
        </motion.div>

        {/* Animated Active Persona Mascot Stage */}
        <div className="relative flex items-center justify-center mb-5 h-32 w-full">
          <motion.div
            animate={{ y: [0, -8, 0], rotate: [-6, 4, -6] }}
            transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }}
            className="absolute left-12 top-3 w-11 h-11 rounded-full bg-[#8E6CEF] text-white flex items-center justify-center shadow-lg"
          >
            <Mic className="w-5 h-5" />
          </motion.div>

          <AnimatePresence mode="wait">
            <motion.div
              key={activePersona.id}
              initial={{ opacity: 0, scale: 0.78, rotate: -8, y: 12 }}
              animate={{ opacity: 1, scale: 1, rotate: 0, y: 0 }}
              exit={{ opacity: 0, scale: 0.78, rotate: 8, y: -12 }}
              transition={{ type: "spring", stiffness: 320, damping: 24 }}
              style={{
                background: `linear-gradient(135deg, ${activePersona.heroFrom}, ${activePersona.heroVia}, ${activePersona.heroTo})`,
              }}
              className="w-28 h-28 rounded-[2rem] flex flex-col items-center justify-center shadow-xl ring-4 ring-white/80"
            >
              <motion.span
                animate={{ y: [0, -4, 0] }}
                transition={{
                  duration: 2.2,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
                className="text-5xl select-none drop-shadow-sm"
              >
                {activePersona.mascotEmoji}
              </motion.span>
              <span className="text-[10px] font-extrabold text-white/95 tracking-wide mt-0.5 uppercase">
                {activePersona.mascotLabel}
              </span>
            </motion.div>
          </AnimatePresence>

          <motion.div
            animate={{ y: [0, 7, 0], rotate: [4, -4, 4] }}
            transition={{ duration: 3.8, repeat: Infinity, ease: "easeInOut" }}
            className="absolute right-8 bottom-2 bg-white px-3 py-1.5 rounded-full shadow-lg inline-flex items-center gap-1"
          >
            <Flame className="w-3.5 h-3.5 text-[#FF7E36]" />
            <span className="text-[11px] font-extrabold text-slate-800">
              Streak!
            </span>
          </motion.div>
        </div>

        {/* 4 Persona Selector Pills */}
        <div className="w-full max-w-sm grid grid-cols-4 gap-2 mb-5">
          {LOGIN_PERSONAS.map((p, idx) => {
            const active = idx === activeIdx;
            return (
              <motion.button
                key={p.id}
                type="button"
                whileTap={{ scale: 0.92 }}
                onClick={() => handleSelectPersona(idx)}
                style={
                  active
                    ? {
                        borderColor: p.accent,
                        backgroundColor: "#FFFFFF",
                        boxShadow: `0 6px 18px ${p.accentSoft}`,
                      }
                    : undefined
                }
                className={`relative rounded-2xl py-2 px-1 flex flex-col items-center gap-1 border-2 transition-all duration-300 ${
                  active
                    ? "scale-[1.04]"
                    : "bg-white/60 border-transparent opacity-75 hover:opacity-100"
                }`}
              >
                <span className="text-xl leading-none">{p.mascotEmoji}</span>
                <span className="text-[10px] font-extrabold text-slate-700 truncate max-w-full">
                  {p.mascotLabel}
                </span>
              </motion.button>
            );
          })}
        </div>

        <motion.h1
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-2xl font-extrabold tracking-tight leading-tight text-[#1E293B]"
        >
          Catat keuangan jadi
          <br />
          <span
            style={{ color: activePersona.accent }}
            className="transition-colors duration-500"
          >
            seringan ngobrol.
          </span>
        </motion.h1>

        <AnimatePresence mode="wait">
          <motion.p
            key={activePersona.id}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.25 }}
            className="text-xs text-slate-500 mt-2 max-w-[290px] leading-relaxed"
          >
            {activePersona.tagline}
          </motion.p>
        </AnimatePresence>

        <div className="flex flex-wrap items-center justify-center gap-2 mt-4 mb-6">
          <span className="inline-flex items-center gap-1 bg-white/90 px-3 py-1.5 rounded-full text-[11px] font-bold shadow-sm">
            <Mic className="w-3 h-3 text-[#8E6CEF]" />
            Catat Suara
          </span>
          <span className="inline-flex items-center gap-1 bg-white/90 px-3 py-1.5 rounded-full text-[11px] font-bold shadow-sm">
            <Camera
              className="w-3 h-3"
              style={{ color: activePersona.accent }}
            />
            Scan Struk AI
          </span>
          <span className="inline-flex items-center gap-1 bg-white/90 px-3 py-1.5 rounded-full text-[11px] font-bold shadow-sm">
            <Flame className="w-3 h-3 text-[#FF7E36]" />
            Streak Harian
          </span>
        </div>
      </div>

      {/* Login / Signup Card */}
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 280, damping: 26 }}
        className="relative z-10 bg-white/95 backdrop-blur-md rounded-[2rem] p-5 shadow-[0_12px_36px_rgba(30,41,59,0.08)]"
      >
        <div
          style={{ backgroundColor: activePersona.bg }}
          className="grid grid-cols-2 p-1 rounded-2xl mb-4 transition-colors duration-500"
        >
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError("");
              setInfo("");
            }}
            className={`py-2 rounded-xl text-xs font-extrabold transition-all ${
              mode === "login"
                ? "bg-white text-[#1E293B] shadow-sm"
                : "text-slate-400"
            }`}
          >
            Masuk
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setError("");
              setInfo("");
            }}
            className={`py-2 rounded-xl text-xs font-extrabold transition-all ${
              mode === "signup"
                ? "bg-white text-[#1E293B] shadow-sm"
                : "text-slate-400"
            }`}
          >
            Daftar Akun
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="relative">
            <Mail className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Alamat Email"
              required
              style={{ backgroundColor: activePersona.bg }}
              className="w-full rounded-2xl pl-11 pr-4 py-3.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-300/60 transition-colors duration-500"
            />
          </div>

          <div className="relative">
            <Lock className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type={showPassword ? "text" : "password"}
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min. 6 karakter)"
              required
              style={{ backgroundColor: activePersona.bg }}
              className="w-full rounded-2xl pl-11 pr-11 py-3.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-300/60 transition-colors duration-500"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label="Tampilkan password"
              className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
          </div>

          {error && (
            <p className="text-xs font-semibold text-rose-500 bg-rose-50 px-3.5 py-2.5 rounded-xl">
              {error}
            </p>
          )}
          {info && (
            <p className="text-xs font-semibold text-emerald-600 bg-emerald-50 px-3.5 py-2.5 rounded-xl">
              {info}
            </p>
          )}

          <motion.button
            whileTap={{ scale: 0.98 }}
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-full bg-[#1E293B] text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-lg disabled:opacity-60 mt-1"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Memproses...</span>
              </>
            ) : (
              <>
                <span>
                  {mode === "login" ? "Masuk Sekarang" : "Buat Akun Baru"}
                </span>
                <ArrowRight
                  className="w-4 h-4"
                  style={{ color: activePersona.heroFrom }}
                />
              </>
            )}
          </motion.button>
        </form>
      </motion.section>

      <footer className="relative z-10 flex items-center justify-center gap-1.5 text-[11px] text-slate-400 mt-5">
        <ShieldCheck className="w-3.5 h-3.5" />
        <span>Data dompet & transaksi terenkripsi aman via Supabase.</span>
      </footer>
    </main>
  );
}