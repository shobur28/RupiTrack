"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Lock, ShieldAlert, Delete, Check, LogOut } from "lucide-react";
import {
  DEFAULT_PERSONA,
  PERSONAS,
  type PersonaConfig,
  type PersonaId,
} from "@/lib/personas";
import { createClient } from "@/lib/supabase";
import {
  clearAppPin,
  getLockoutRemainingSeconds,
  isPinConfigured,
  isSessionUnlocked,
  recordFailedPinAttempt,
  resetPinAttempts,
  setAppLocked,
  verifyAppPin,
} from "@/lib/appLock";

interface PersonaContextValue {
  personaId: PersonaId;
  persona: PersonaConfig;
  setPersona: (id: PersonaId) => Promise<void>;
  isLocked: boolean;
  lockApp: () => void;
  unlockWithPin: (pin: string) => Promise<boolean>;
}

const PersonaContext = createContext<PersonaContextValue | null>(null);

const PERSONA_STORAGE_KEY = "rupitrack_persona_id";
const BACKGROUND_GRACE_MS = 30_000;

export function PersonaProvider({ children }: { children: React.ReactNode }) {
  const [personaId, setPersonaId] = useState<PersonaId>(DEFAULT_PERSONA.id);
  const [pinEnabled, setPinEnabled] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [hiddenAt, setHiddenAt] = useState<number | null>(null);

  // PIN modal state
  const [pinDigits, setPinDigits] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [lockoutSec, setLockoutSec] = useState(0);
  const [verifying, setVerifying] = useState(false);

  const persona = useMemo(
    () => (personaId in PERSONAS ? PERSONAS[personaId] : DEFAULT_PERSONA),
    [personaId]
  );

  // Sinkronkan tema CSS variables & dark class (termasuk untuk Slate Pro)
  useEffect(() => {
    const root = document.documentElement;
    const isDark = Boolean(persona.isDark);
    root.dataset.persona = persona.id;
    root.classList.toggle("dark", isDark);
    root.style.setProperty("--rt-bg", persona.bg);
    root.style.setProperty("--rt-surface", persona.surface);
    root.style.setProperty("--rt-surface-elevated", persona.surfaceElevated);
    root.style.setProperty("--rt-border", persona.border);
    root.style.setProperty("--rt-text-primary", persona.textPrimary);
    root.style.setProperty("--rt-text-secondary", persona.textSecondary);
    root.style.setProperty("--rt-text-muted", persona.textMuted);
    root.style.setProperty("--rt-accent", persona.accent);
    root.style.setProperty("--rt-accent-soft", persona.accentSoft);
    root.style.setProperty("--rt-accent-text", persona.accentText);
    root.style.setProperty("--rt-hero-from", persona.heroFrom);
    root.style.setProperty("--rt-hero-to", persona.heroTo);
  }, [persona]);

  // Load persona & enforce cold-start / kill-app lock
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(
        PERSONA_STORAGE_KEY
      ) as PersonaId | null;
      if (saved && saved in PERSONAS) {
        setPersonaId(saved);
      }
    } catch {
      // ignore storage errors
    }

    const configured = isPinConfigured();
    setPinEnabled(configured);
    setLockoutSec(getLockoutRemainingSeconds(Date.now()));
    if (configured) {
      setAppLocked(true);
      setIsLocked(true);
    } else {
      setIsLocked(false);
    }
  }, []);

  // Re-lock setelah pindah tab/background melewati grace period (30 detik)
  useEffect(() => {
    if (!pinEnabled) return;

    const onVisibilityChange = () => {
      if (document.hidden) {
        setHiddenAt(Date.now());
        return;
      }

      if (hiddenAt && Date.now() - hiddenAt >= BACKGROUND_GRACE_MS) {
        setAppLocked(true);
        setIsLocked(true);
        setPinDigits("");
        setPinError(null);
      }
      setHiddenAt(null);
    };

    const onPageHide = () => {
      setAppLocked(true);
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [pinEnabled, hiddenAt]);

  // Countdown lockout jika salah PIN berkali-kali
  useEffect(() => {
    if (lockoutSec <= 0) return;
    const t = setInterval(() => {
      const rem = getLockoutRemainingSeconds(Date.now());
      setLockoutSec(rem);
      if (rem <= 0) {
        resetPinAttempts();
        setPinError(null);
      }
    }, 1000);
    return () => clearInterval(t);
  }, [lockoutSec]);

  const setPersona = useCallback(async (id: PersonaId) => {
    const nextId = id in PERSONAS ? id : DEFAULT_PERSONA.id;
    setPersonaId(nextId);
    try {
      window.localStorage.setItem(PERSONA_STORAGE_KEY, nextId);
    } catch {
      // ignore
    }
  }, []);

  const lockApp = useCallback(() => {
    if (!isPinConfigured()) return;
    setPinEnabled(true);
    setAppLocked(true);
    setIsLocked(true);
    setPinDigits("");
    setPinError(null);
  }, []);

  const submitPin = useCallback(async (candidate: string): Promise<boolean> => {
    if (!/^\d{6}$/.test(candidate)) {
      setPinError("Masukkan 6 digit PIN.");
      return false;
    }

    const activeLockout = getLockoutRemainingSeconds(Date.now());
    if (activeLockout > 0) {
      setLockoutSec(activeLockout);
      setPinError(`Terlalu banyak percobaan. Coba lagi ${activeLockout}d.`);
      setPinDigits("");
      return false;
    }

    setVerifying(true);
    setPinError(null);
    try {
      const ok = await verifyAppPin(candidate);
      if (ok) {
        resetPinAttempts();
        setIsLocked(false);
        setPinDigits("");
        setLockoutSec(0);
        return true;
      }

      const fail = recordFailedPinAttempt(Date.now());
      if (fail.lockoutSeconds > 0) {
        setLockoutSec(fail.lockoutSeconds);
        setPinError(
          `Terlalu banyak percobaan. Coba lagi ${fail.lockoutSeconds}d.`
        );
      } else {
        const attemptsLeft = Math.max(0, 5 - fail.attempts);
        setPinError(`PIN salah. Sisa percobaan: ${attemptsLeft}x.`);
      }
      setPinDigits("");
      return false;
    } finally {
      setVerifying(false);
    }
  }, []);

  const handleKeypadDigit = useCallback(
    (digit: string) => {
      if (verifying || lockoutSec > 0) return;
      setPinError(null);
      setPinDigits((prev) => {
        if (prev.length >= 6) return prev;
        const next = prev + digit;
        if (next.length === 6) {
          void submitPin(next);
        }
        return next;
      });
    },
    [verifying, lockoutSec, submitPin]
  );

  const handleBackspace = useCallback(() => {
    if (verifying) return;
    setPinError(null);
    setPinDigits((prev) => prev.slice(0, -1));
  }, [verifying]);

  const handleForceLogout = useCallback(async () => {
    clearAppPin();
    setPinEnabled(false);
    setIsLocked(false);
    setPinDigits("");
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      window.location.href = "/login";
    } catch {
      window.location.href = "/login";
    }
  }, []);

  // Sinkronkan status PIN jika user baru saja mengaktifkan PIN di /profil
  useEffect(() => {
    const syncLockState = () => {
      const configured = isPinConfigured();
      setPinEnabled(configured);
      setLockoutSec(getLockoutRemainingSeconds(Date.now()));
      if (!configured) {
        setIsLocked(false);
        return;
      }
      if (!isSessionUnlocked()) {
        setIsLocked(true);
      }
    };
    const interval = setInterval(syncLockState, 1200);
    return () => clearInterval(interval);
  }, []);

  const value = useMemo<PersonaContextValue>(
    () => ({
      personaId,
      persona,
      setPersona,
      isLocked,
      lockApp,
      unlockWithPin: submitPin,
    }),
    [personaId, persona, setPersona, isLocked, lockApp, submitPin]
  );

  const showGate = pinEnabled && isLocked;
  const isDark = Boolean(persona.isDark);

  return (
    <PersonaContext.Provider value={value}>
      <div className={showGate ? "blur-md scale-[0.99] transition-all" : ""}>
        {children}
      </div>

      <AnimatePresence>
        {showGate && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              backgroundColor: persona.bg,
              color: persona.textPrimary,
            }}
            className="fixed inset-0 z-[999] flex flex-col items-center justify-between px-6 py-10"
          >
            <div className="w-full max-w-sm text-center pt-4">
              <div
                style={{
                  backgroundColor: persona.heroFrom,
                  backgroundImage: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
                  color: persona.heroText,
                }}
                className="w-16 h-16 rounded-3xl mx-auto mb-4 flex items-center justify-center shadow-lg"
              >
                <Lock className="w-7 h-7" />
              </div>
              <h1 className="text-xl font-extrabold tracking-tight">
                RupiTrack Terkunci
              </h1>
              <p style={{ color: persona.textMuted }} className="text-xs mt-1">
                Masukkan 6 digit PIN keamanan untuk membuka aplikasi.
              </p>

              <div className="flex items-center justify-center gap-3 mt-7">
                {[0, 1, 2, 3, 4, 5].map((idx) => {
                  const filled = idx < pinDigits.length;
                  return (
                    <span
                      key={idx}
                      style={{
                        backgroundColor: filled
                          ? persona.accent
                          : persona.surface,
                        borderColor: filled ? persona.accent : persona.border,
                      }}
                      className="w-3.5 h-3.5 rounded-full border-2 transition-all"
                    />
                  );
                })}
              </div>

              {lockoutSec > 0 ? (
                <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-3 py-1 text-xs font-bold text-rose-700">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Terkunci sementara ({lockoutSec}s)</span>
                </div>
              ) : pinError ? (
                <p className="mt-4 text-xs font-bold text-rose-500">
                  {pinError}
                </p>
              ) : (
                <p style={{ color: persona.textMuted }} className="mt-4 text-[11px]">
                  {verifying ? "Memverifikasi PIN..." : "Proteksi layar aktif"}
                </p>
              )}
            </div>

            <div className="w-full max-w-xs space-y-3">
              <div className="grid grid-cols-3 gap-3">
                {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                  <button
                    key={d}
                    type="button"
                    disabled={verifying || lockoutSec > 0}
                    onClick={() => handleKeypadDigit(d)}
                    style={{
                      backgroundColor: persona.surface,
                      color: persona.textPrimary,
                      borderColor: persona.border,
                    }}
                    className="h-14 rounded-2xl border text-lg font-extrabold shadow-sm active:scale-95 transition-transform disabled:opacity-50"
                  >
                    {d}
                  </button>
                ))}

                <button
                  type="button"
                  onClick={handleForceLogout}
                  title="Keluar akun & reset PIN"
                  className={`h-14 rounded-2xl flex items-center justify-center active:scale-95 transition-transform ${
                    isDark
                      ? "bg-rose-950/60 text-rose-300 border border-rose-800/60"
                      : "bg-rose-50 text-rose-600"
                  }`}
                >
                  <LogOut className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  disabled={verifying || lockoutSec > 0}
                  onClick={() => handleKeypadDigit("0")}
                  style={{
                    backgroundColor: persona.surface,
                    color: persona.textPrimary,
                    borderColor: persona.border,
                  }}
                  className="h-14 rounded-2xl border text-lg font-extrabold shadow-sm active:scale-95 transition-transform disabled:opacity-50"
                >
                  0
                </button>

                <button
                  type="button"
                  disabled={verifying || pinDigits.length === 0}
                  onClick={handleBackspace}
                  aria-label="Hapus digit"
                  style={{
                    backgroundColor: persona.surface,
                    color: persona.textSecondary,
                    borderColor: persona.border,
                  }}
                  className="h-14 rounded-2xl border flex items-center justify-center shadow-sm active:scale-95 transition-transform disabled:opacity-40"
                >
                  <Delete className="w-5 h-5" />
                </button>
              </div>

              <button
                type="button"
                disabled={verifying || lockoutSec > 0 || pinDigits.length !== 6}
                onClick={() => void submitPin(pinDigits)}
                style={{
                  backgroundColor: persona.heroFrom,
                  backgroundImage: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
                  color: persona.heroText,
                }}
                className="w-full py-3.5 rounded-full text-sm font-extrabold flex items-center justify-center gap-2 shadow-md disabled:opacity-50"
              >
                <Check className="w-4 h-4 text-[#FFC34D] stroke-[3]" />
                <span>Buka RupiTrack</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </PersonaContext.Provider>
  );
}

export function usePersona() {
  const ctx = useContext(PersonaContext);
  if (!ctx) {
    throw new Error("usePersona harus digunakan di dalam PersonaProvider");
  }
  return ctx;
}