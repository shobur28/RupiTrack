"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Sparkles,
  ShieldCheck,
  Mic,
  Camera,
  Flame,
  Loader2,
  Check,
  Pause,
  Play,
} from "lucide-react";
import { createClient } from "@/lib/supabase";
import { usePersona } from "@/components/PersonaProvider";
import PinSetupModal from "@/components/PinSetupModal";
import { isPinConfigured, setAppLocked } from "@/lib/appLock";
import { hasSeenPinPrompt } from "@/lib/pinOnboarding";
import {
  DEFAULT_PERSONA,
  PERSONA_LIST,
  PERSONAS,
  type PersonaConfig,
  type PersonaId,
} from "@/lib/personas";

const AUTO_SLIDE_MS = 3200;
const RATE_LIMIT_COOLDOWN_SEC = 60;

const LOGIN_COPY: Record<
  PersonaId,
  {
    badge: string;
    headlineLead: string;
    headlineAccent: string;
    subline: string;
    ctaLogin: string;
    ctaRegister: string;
    glowSecondary: string;
  }
> = {
  "rupi-warm": {
    badge: "Streak!",
    headlineLead: "Kunci Dompetmu.",
    headlineAccent: "Gas Streak-nya!",
    subline:
      "Jangan kasih celah bocor harian. Catat kilat, jaga ritme, sikat targetmu.",
    ctaLogin: "Masuk & Gas",
    ctaRegister: "Daftar & Mulai Streak",
    glowSecondary: "#FFC34D",
  },
  "slate-pro": {
    badge: "Run-rate",
    headlineLead: "Audit Tiap Rupiah.",
    headlineAccent: "Tanpa Bocor.",
    subline: "Kontrol ketat saldo, pacing, dan arus kas tanpa basa-basi.",
    ctaLogin: "Masuk ke Console",
    ctaRegister: "Aktifkan Akun Pro",
    glowSecondary: "#38BDF8",
  },
  "gold-rich": {
    badge: "Surplus",
    headlineLead: "Amankan Surplus.",
    headlineAccent: "Naik Kelas.",
    subline:
      "Uang nganggur itu rugi. Disiplin catat, tekan leak, perbesar margin.",
    ctaLogin: "Masuk & Kejar Target",
    ctaRegister: "Buka Akun & Sikat",
    glowSecondary: "#FDE047",
  },
  "eco-saver": {
    badge: "No-Impulse",
    headlineLead: "Stop Impulsif.",
    headlineAccent: "Sikat Target.",
    subline:
      "Hajar checkout nggak penting. Sadar diri, hemat tajam, napas dompet lega.",
    ctaLogin: "Masuk Mode Hemat",
    ctaRegister: "Mulai Habit Tajam",
    glowSecondary: "#86EFAC",
  },
};

function isRateLimitError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { status?: number; message?: string; code?: string };
  if (e.status === 429 || e.code === "over_request_rate_limit") return true;
  const msg = String(e.message || "").toLowerCase();
  return (
    msg.includes("429") ||
    msg.includes("rate limit") ||
    msg.includes("too many requests") ||
    msg.includes("failed to fetch")
  );
}

function PersonaChip({
  persona,
  active,
  onClick,
}: {
  persona: PersonaConfig;
  active: boolean;
  onClick: () => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileHover={{ y: -2, scale: 1.02 }}
      whileTap={{ scale: 0.95 }}
      transition={{ type: "spring", stiffness: 450, damping: 24 }}
      style={{
        backgroundColor: active ? "#FFFFFF" : "rgba(255,255,255,0.78)",
        borderColor: active ? persona.accent : "rgba(148,163,184,0.22)",
        boxShadow: active
          ? `0 12px 26px -8px ${persona.accent}66`
          : "0 4px 12px rgba(15,23,42,0.04)",
      }}
      className="relative rounded-2xl px-2 py-2.5 border-2 flex flex-col items-center gap-1.5 transition-colors"
    >
      {active && (
        <motion.span
          layoutId="activePersonaCheck"
          style={{ backgroundColor: persona.accent }}
          className="absolute -top-2 -right-1.5 w-5 h-5 rounded-full text-white flex items-center justify-center shadow-sm z-10"
        >
          <Check className="w-3 h-3 stroke-[3]" />
        </motion.span>
      )}
      <div
        style={{
          background: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
        }}
        className="relative overflow-hidden w-10 h-10 rounded-xl flex items-center justify-center text-lg shadow-sm"
      >
        {persona.avatarSrc && !imgFailed ? (
          <img
            src={persona.avatarSrc}
            alt={persona.name}
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover scale-[1.15]"
          />
        ) : (
          <span>{persona.mascotEmoji}</span>
        )}
      </div>
      <span
        style={{ color: active ? persona.accentText : "#334155" }}
        className="text-[10px] font-extrabold leading-tight text-center truncate w-full"
      >
        {persona.name}
      </span>
    </motion.button>
  );
}

function HeroSlideStage({
  persona,
  progressKey,
  autoSlide,
}: {
  persona: PersonaConfig;
  progressKey: number;
  autoSlide: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [persona.id]);

  const copy = LOGIN_COPY[persona.id] ?? LOGIN_COPY["rupi-warm"];

  return (
    <div className="relative flex flex-col items-center justify-center pt-1 pb-2">
      <div className="relative flex items-center justify-center w-64 h-40">
        <motion.div
          key={`blob-a-${persona.id}`}
          initial={{ opacity: 0.2, scale: 0.85 }}
          animate={{
            opacity: [0.45, 0.72, 0.45],
            scale: [0.96, 1.14, 0.96],
          }}
          transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }}
          style={{
            background: `radial-gradient(circle, ${persona.accent}70 0%, transparent 70%)`,
          }}
          className="absolute left-2 top-0 w-36 h-36 rounded-full blur-2xl pointer-events-none"
        />
        <motion.div
          key={`blob-b-${persona.id}`}
          initial={{ opacity: 0.2, scale: 0.85 }}
          animate={{
            opacity: [0.35, 0.65, 0.35],
            scale: [1.06, 0.92, 1.06],
          }}
          transition={{ duration: 4.1, repeat: Infinity, ease: "easeInOut" }}
          style={{
            background: `radial-gradient(circle, ${copy.glowSecondary}88 0%, transparent 72%)`,
          }}
          className="absolute right-2 bottom-0 w-36 h-36 rounded-full blur-2xl pointer-events-none"
        />

        <motion.div
          animate={{ y: [-5, 5, -5], rotate: [-4, 4, -4] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
          style={{
            background: `linear-gradient(135deg, ${persona.accent}, #7C3AED)`,
          }}
          className="absolute left-2 top-3 z-20 w-10 h-10 rounded-2xl text-white flex items-center justify-center shadow-lg border-2 border-white"
        >
          <Mic className="w-4 h-4" />
        </motion.div>

        <AnimatePresence mode="wait">
          <motion.div
            key={persona.id}
            initial={{ opacity: 0, x: 32, scale: 0.88, rotate: 3 }}
            animate={{ opacity: 1, x: 0, scale: 1, rotate: 0 }}
            exit={{ opacity: 0, x: -32, scale: 0.88, rotate: -3 }}
            transition={{ type: "spring", stiffness: 330, damping: 25 }}
            style={{
              background: `linear-gradient(145deg, ${persona.heroFrom}, ${persona.heroTo})`,
              boxShadow: `0 22px 44px -12px ${persona.accent}88`,
            }}
            className="relative overflow-hidden w-36 h-36 rounded-[36px] border-4 border-white flex items-center justify-center z-10"
          >
            {persona.avatarSrc && !imgFailed ? (
              <img
                src={persona.avatarSrc}
                alt={persona.name}
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover scale-[1.18] -translate-y-1.5"
              />
            ) : (
              <span className="text-6xl">{persona.mascotEmoji}</span>
            )}

            <div
              style={{
                background: `linear-gradient(90deg, ${persona.accent}E8, #0F172AE8)`,
              }}
              className="absolute inset-x-0 bottom-0 py-1.5 px-2 text-center backdrop-blur-[2px]"
            >
              <span className="text-[10px] font-extrabold tracking-wider uppercase text-white block truncate">
                {persona.name}
              </span>
            </div>
          </motion.div>
        </AnimatePresence>

        <motion.div
          animate={{ y: [5, -5, 5], rotate: [2, -2, 2] }}
          transition={{ duration: 3.6, repeat: Infinity, ease: "easeInOut" }}
          style={{ borderColor: `${persona.accent}44` }}
          className="absolute -right-2 top-1/2 -translate-y-1/2 z-20 bg-white px-3 py-1.5 rounded-full shadow-lg border flex items-center gap-1.5 whitespace-nowrap"
        >
          <Flame className="w-3.5 h-3.5" style={{ color: persona.accent }} />
          <span
            style={{ color: persona.accentText }}
            className="text-[11px] font-extrabold"
          >
            {copy.badge}
          </span>
        </motion.div>
      </div>

      <div className="w-36 h-1.5 bg-white/80 rounded-full overflow-hidden mt-2.5 shadow-inner">
        {autoSlide ? (
          <motion.div
            key={`${persona.id}-${progressKey}`}
            initial={{ width: "0%" }}
            animate={{ width: "100%" }}
            transition={{ duration: AUTO_SLIDE_MS / 1000, ease: "linear" }}
            style={{
              background: `linear-gradient(90deg, ${persona.heroFrom}, ${persona.accent})`,
            }}
            className="h-full rounded-full"
          />
        ) : (
          <div
            style={{ backgroundColor: persona.accent }}
            className="h-full w-full rounded-full opacity-60"
          />
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const { personaId, setPersona } = usePersona();

  const activeId: PersonaId =
    personaId && personaId in PERSONAS ? personaId : DEFAULT_PERSONA.id;
  const activePersona: PersonaConfig = PERSONAS[activeId] ?? DEFAULT_PERSONA;
  const activeCopy = LOGIN_COPY[activeId] ?? LOGIN_COPY["rupi-warm"];

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);

  const submitLockRef = useRef(false);

  const [autoSlide, setAutoSlide] = useState(true);
  const [progressTick, setProgressTick] = useState(0);

  // Onboarding PIN setelah login/register berhasil
  const [isPinPromptOpen, setIsPinPromptOpen] = useState(false);
  const [authedUserId, setAuthedUserId] = useState<string | null>(null);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = window.setInterval(() => {
      setCooldownSec((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [cooldownSec]);

  const applyPersonaSlide = useCallback(
    async (id: PersonaId) => {
      setErrorMsg(null);
      setProgressTick((t) => t + 1);
      await setPersona(id);
    },
    [setPersona]
  );

  useEffect(() => {
    if (!autoSlide || loading || isPinPromptOpen) return;

    const timer = window.setInterval(() => {
      const idx = PERSONA_LIST.findIndex((p) => p.id === activeId);
      const next = PERSONA_LIST[(idx + 1) % PERSONA_LIST.length];
      setProgressTick((t) => t + 1);
      void setPersona(next.id);
    }, AUTO_SLIDE_MS);

    return () => window.clearInterval(timer);
  }, [autoSlide, loading, isPinPromptOpen, activeId, setPersona]);

  const handleManualSelect = async (id: PersonaId) => {
    setAutoSlide(false);
    await applyPersonaSlide(id);
  };

  const finishAuthRedirect = useCallback(() => {
    router.push("/");
    router.refresh();
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || loading || cooldownSec > 0) return;

    setErrorMsg(null);
    setInfoMsg(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || password.length < 6) {
      setErrorMsg("Isi email valid dan password minimal 6 karakter.");
      return;
    }

    submitLockRef.current = true;
    setLoading(true);
    try {
      const supabase = createClient();
      let signedInUserId: string | null = null;

      if (mode === "login") {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) throw error;
        signedInUserId = data.user?.id ?? null;
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: { persona: activeId },
          },
        });
        if (error) throw error;
        signedInUserId = data.user?.id ?? null;

        if (!data.session) {
          setInfoMsg(
            "Akun terdaftar. Cek inbox email untuk verifikasi lalu login ulang."
          );
          setMode("login");
          return;
        }
      }

      if (typeof window !== "undefined") {
        localStorage.setItem("rupitrack_persona", activeId);
      }

      // Tawarkan buat PIN langsung jika belum diatur di perangkat ini & belum pernah di-skip
      if (!isPinConfigured() && !hasSeenPinPrompt(signedInUserId)) {
        setAuthedUserId(signedInUserId);
        setAutoSlide(false);
        setAppLocked(false);
        setIsPinPromptOpen(true);
        return;
      }

      finishAuthRedirect();
    } catch (err: unknown) {
      if (isRateLimitError(err)) {
        setCooldownSec(RATE_LIMIT_COOLDOWN_SEC);
        setErrorMsg(
          `Terlalu banyak percobaan login (429). Tunggu ${RATE_LIMIT_COOLDOWN_SEC} detik lalu coba lagi.`
        );
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : "Autentikasi gagal. Coba lagi."
        );
      }
    } finally {
      setLoading(false);
      submitLockRef.current = false;
    }
  };

  return (
    <main
      style={{
        background: `radial-gradient(circle at 50% 10%, ${activePersona.accent}28 0%, ${activePersona.bg} 42%, ${activePersona.accentSoft} 100%)`,
      }}
      className="min-h-[100dvh] px-4 py-8 flex flex-col items-center justify-center text-[#1E293B] transition-all duration-500"
    >
      <div className="w-full max-w-md space-y-5">
        <div className="flex items-center justify-between">
          <div className="w-14" />
          <div
            style={{ borderColor: `${activePersona.accent}33` }}
            className="inline-flex items-center gap-2 bg-white/95 backdrop-blur px-4 py-1.5 rounded-full shadow-sm border"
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
                background: `linear-gradient(135deg, ${activePersona.heroFrom}, ${activePersona.accent})`,
              }}
              className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md text-white"
            >
              AI
            </span>
          </div>

          <button
            type="button"
            onClick={() => setAutoSlide((v) => !v)}
            title={autoSlide ? "Jeda auto-slide" : "Jalankan auto-slide"}
            className="w-14 flex items-center justify-end gap-1 text-[11px] font-extrabold text-slate-500 hover:text-slate-800 transition-colors"
          >
            {autoSlide ? (
              <>
                <Pause
                  className="w-3 h-3"
                  style={{ color: activePersona.accent }}
                />
                <span>Auto</span>
              </>
            ) : (
              <>
                <Play
                  className="w-3 h-3"
                  style={{ color: activePersona.accent }}
                />
                <span>Play</span>
              </>
            )}
          </button>
        </div>

        <HeroSlideStage
          persona={activePersona}
          progressKey={progressTick}
          autoSlide={autoSlide && !loading && !isPinPromptOpen}
        />

        <div className="grid grid-cols-4 gap-2.5">
          {PERSONA_LIST.map((p) => (
            <PersonaChip
              key={p.id}
              persona={p}
              active={activeId === p.id}
              onClick={() => handleManualSelect(p.id)}
            />
          ))}
        </div>

        <div className="text-center space-y-2">
          <AnimatePresence mode="wait">
            <motion.div
              key={`copy-${activeId}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22 }}
            >
              <h1 className="text-[26px] font-extrabold tracking-tight leading-[1.15]">
                {activeCopy.headlineLead}{" "}
                <span
                  style={{
                    backgroundImage: `linear-gradient(135deg, ${activePersona.accent}, ${activePersona.heroTo})`,
                  }}
                  className="bg-clip-text text-transparent"
                >
                  {activeCopy.headlineAccent}
                </span>
              </h1>
              <p className="text-xs text-slate-600 mt-1.5 max-w-sm mx-auto leading-relaxed">
                {activeCopy.subline}
              </p>
            </motion.div>
          </AnimatePresence>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
            {[
              { icon: Mic, label: "Catat Suara" },
              { icon: Camera, label: "Scan Struk AI" },
              { icon: Flame, label: "Streak Harian" },
            ].map(({ icon: Icon, label }) => (
              <span
                key={label}
                style={{
                  backgroundColor: `${activePersona.accentSoft}CC`,
                  borderColor: `${activePersona.accent}2E`,
                  color: activePersona.accentText,
                }}
                className="inline-flex items-center gap-1 border px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors duration-300"
              >
                <Icon
                  className="w-3 h-3"
                  style={{ color: activePersona.accent }}
                />
                <span>{label}</span>
              </span>
            ))}
          </div>
        </div>

        <section
          style={{
            borderColor: `${activePersona.accent}29`,
            boxShadow: `0 20px 44px -14px ${activePersona.accent}38`,
          }}
          className="bg-white/95 backdrop-blur rounded-[30px] p-5 border transition-all duration-300"
        >
          <div
            style={{ backgroundColor: activePersona.accentSoft }}
            className="grid grid-cols-2 p-1 rounded-2xl mb-4 transition-colors duration-300"
          >
            {(
              [
                { id: "login", label: "Masuk" },
                { id: "register", label: "Daftar Akun" },
              ] as const
            ).map((tab) => {
              const isActive = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setMode(tab.id);
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  style={
                    isActive
                      ? { color: activePersona.accentText }
                      : undefined
                  }
                  className={`py-2.5 rounded-xl text-xs font-extrabold transition-all ${
                    isActive ? "bg-white shadow-sm" : "text-slate-500"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="relative">
              <Mail
                className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors"
                style={{ color: activePersona.accent }}
              />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Alamat Email"
                style={{
                  backgroundColor: `${activePersona.bg}`,
                  borderColor: `${activePersona.accent}26`,
                }}
                className="w-full rounded-2xl pl-10 pr-4 py-3.5 text-sm font-semibold border focus:outline-none transition-colors"
              />
            </div>

            <div className="relative">
              <Lock
                className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors"
                style={{ color: activePersona.accent }}
              />
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min. 6 karakter)"
                style={{
                  backgroundColor: `${activePersona.bg}`,
                  borderColor: `${activePersona.accent}26`,
                }}
                className="w-full rounded-2xl pl-10 pr-11 py-3.5 text-sm font-semibold border focus:outline-none transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label="Toggle password visibility"
                className="text-slate-400 hover:text-slate-600 absolute right-3.5 top-1/2 -translate-y-1/2"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>

            {infoMsg && (
              <p className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-2 rounded-xl">
                {infoMsg}
              </p>
            )}

            {errorMsg && (
              <p className="text-xs font-bold text-rose-600 bg-rose-50 px-3 py-2 rounded-xl">
                {errorMsg}
              </p>
            )}

            <motion.button
              type="submit"
              disabled={loading || cooldownSec > 0}
              whileTap={{ scale: 0.98 }}
              style={{
                background: `linear-gradient(135deg, #0F172A 0%, ${activePersona.heroTo} 145%)`,
                boxShadow: `0 12px 24px -8px ${activePersona.accent}88`,
              }}
              className="w-full py-3.5 rounded-2xl text-white text-sm font-extrabold flex items-center justify-center gap-2 hover:opacity-95 transition-all disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : cooldownSec > 0 ? (
                <span>Tunggu {cooldownSec}d (Rate Limit)</span>
              ) : (
                <>
                  <span>
                    {mode === "login"
                      ? activeCopy.ctaLogin
                      : activeCopy.ctaRegister}
                  </span>
                  <ArrowRight
                    className="w-4 h-4"
                    style={{ color: activeCopy.glowSecondary }}
                  />
                </>
              )}
            </motion.button>
          </form>
        </section>

        <footer className="pt-1 flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-500">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>Privasimu prioritas. Data tersimpan aman & terenkripsi.</span>
        </footer>
      </div>

      <PinSetupModal
        open={isPinPromptOpen}
        mode="create"
        userId={authedUserId}
        allowSkip
        accentColor={activePersona.accent}
        bgColor={activePersona.bg}
        onClose={finishAuthRedirect}
        onSuccess={finishAuthRedirect}
      />
    </main>
  );
}