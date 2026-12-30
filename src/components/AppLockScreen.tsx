"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Lock,
  Delete,
  ShieldCheck,
  AlertCircle,
  LogOut,
  KeyRound,
} from "lucide-react";
import { usePersona } from "@/components/PersonaProvider";
import PinRecoveryModal from "@/components/PinRecoveryModal";
import { createClient } from "@/lib/supabase";
import {
  APP_LOCK_EVENT,
  isPinConfigured,
  verifyAppPin,
  setAppLocked,
  clearAppPin,
  getLockoutRemainingSeconds,
  recordFailedPinAttempt,
  resetPinAttempts,
} from "@/lib/appLock";

interface AppLockScreenProps {
  locked: boolean;
  onUnlocked: () => void;
  loginPath?: string;
}

const PIN_LENGTH = 6;
const KEYPAD_ROWS = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
  ["empty", "0", "backspace"],
] as const;

export default function AppLockScreen({
  locked,
  onUnlocked,
  loginPath = "/login",
}: AppLockScreenProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { persona } = usePersona();

  const [pinEnabled, setPinEnabled] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [verifying, setVerifying] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [isRecoveryOpen, setIsRecoveryOpen] = useState(false);

  const syncLockState = useCallback(() => {
    const enabled = isPinConfigured();
    const remaining = getLockoutRemainingSeconds(Date.now());
    setPinEnabled(enabled);
    setCooldownSec(remaining);
    if (remaining <= 0) {
      setErrorMsg((prev) =>
        prev && prev.includes("percobaan gagal") ? null : prev
      );
    }
  }, []);

  useEffect(() => {
    if (!locked) return;
    syncLockState();
    setPinInput("");
    setErrorMsg(null);

    const onSync = () => syncLockState();
    window.addEventListener(APP_LOCK_EVENT, onSync);
    window.addEventListener("storage", onSync);
    return () => {
      window.removeEventListener(APP_LOCK_EVENT, onSync);
      window.removeEventListener("storage", onSync);
    };
  }, [locked, syncLockState]);

  useEffect(() => {
    if (!locked) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [locked]);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      const remaining = getLockoutRemainingSeconds(Date.now());
      setCooldownSec(remaining);
      if (remaining <= 0) {
        resetPinAttempts();
        setErrorMsg(null);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSec]);

  const handleSignOutToLogin = useCallback(async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      clearAppPin();
      setAppLocked(false);
      const supabase = createClient();
      await supabase.auth.signOut();
      onUnlocked();
      const nextUrl = encodeURIComponent(pathname || "/");
      router.replace(`${loginPath}?next=${nextUrl}`);
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }, [loginPath, onUnlocked, pathname, router, signingOut]);

  const submitPin = useCallback(
    async (candidate: string) => {
      if (verifying) return;
      const remaining = getLockoutRemainingSeconds(Date.now());
      if (remaining > 0) {
        setCooldownSec(remaining);
        setErrorMsg(
          `Terlalu banyak percobaan gagal. Coba lagi dalam ${remaining} detik.`
        );
        setPinInput("");
        return;
      }

      setVerifying(true);
      try {
        const ok = await verifyAppPin(candidate);
        if (ok) {
          resetPinAttempts();
          setAppLocked(false);
          setPinInput("");
          setErrorMsg(null);
          setCooldownSec(0);
          onUnlocked();
        } else {
          const result = recordFailedPinAttempt(Date.now());
          setPinInput("");
          setShakeKey((k) => k + 1);
          if (result.lockoutSeconds > 0) {
            setCooldownSec(result.lockoutSeconds);
            setErrorMsg(
              `Terlalu banyak percobaan gagal. Coba lagi dalam ${result.lockoutSeconds} detik.`
            );
          } else {
            setErrorMsg(`PIN salah (${result.attempts}/5 percobaan).`);
          }
        }
      } finally {
        setVerifying(false);
      }
    },
    [onUnlocked, verifying]
  );

  const handleDigit = useCallback(
    (digit: string) => {
      if (verifying || signingOut || isRecoveryOpen) return;
      if (getLockoutRemainingSeconds(Date.now()) > 0) return;

      setPinInput((prev) => {
        if (prev.length >= PIN_LENGTH) return prev;
        const next = `${prev}${digit}`;
        setErrorMsg(null);
        if (next.length === PIN_LENGTH) {
          void submitPin(next);
        }
        return next;
      });
    },
    [isRecoveryOpen, signingOut, submitPin, verifying]
  );

  const handleBackspace = useCallback(() => {
    if (verifying || signingOut || isRecoveryOpen) return;
    setPinInput((prev) => prev.slice(0, -1));
    setErrorMsg(null);
  }, [isRecoveryOpen, signingOut, verifying]);

  useEffect(() => {
    if (!locked || !pinEnabled || isRecoveryOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        handleBackspace();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleBackspace, handleDigit, isRecoveryOpen, locked, pinEnabled]);

  const isKeypadDisabled =
    verifying || signingOut || cooldownSec > 0 || isRecoveryOpen;

  return (
    <AnimatePresence>
      {locked && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          style={{ backgroundColor: persona.bg }}
          className="fixed inset-0 z-[100] flex items-center justify-center px-4 py-6 text-[#1E293B]"
        >
          <motion.div
            key={shakeKey}
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
              x: shakeKey > 0 ? [0, -10, 10, -7, 7, 0] : 0,
            }}
            transition={{ duration: 0.35 }}
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-[0_12px_36px_rgba(30,41,59,0.08)] space-y-5"
          >
            <div className="flex flex-col items-center text-center space-y-2.5">
              <div
                style={{
                  background: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
                }}
                className="w-16 h-16 rounded-3xl flex items-center justify-center text-3xl shadow-md"
              >
                {persona.mascotEmoji}
              </div>
              <div
                style={{
                  backgroundColor: persona.accentSoft,
                  color: persona.accentText,
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold"
              >
                <Lock
                  className="w-3.5 h-3.5"
                  style={{ color: persona.accent }}
                />
                <span>{persona.mascotLabel} • Terkunci Otomatis</span>
              </div>
              <h1 className="text-xl font-extrabold tracking-tight">
                RupiTrack Terkunci
              </h1>
              <p className="text-xs text-slate-500 max-w-xs">
                {pinEnabled
                  ? "Masukkan 6-digit PIN untuk membuka akses dompet & catatan."
                  : "PIN belum aktif. Keluar & login ulang untuk memverifikasi sesi."}
              </p>
            </div>

            {pinEnabled ? (
              <>
                <div className="flex items-center justify-center gap-3 py-1">
                  {Array.from({ length: PIN_LENGTH }).map((_, idx) => {
                    const filled = idx < pinInput.length;
                    return (
                      <span
                        key={idx}
                        style={
                          filled
                            ? {
                                backgroundColor: persona.accent,
                                borderColor: persona.accent,
                              }
                            : undefined
                        }
                        className={`w-3.5 h-3.5 rounded-full border-2 transition-all ${
                          filled
                            ? "scale-110"
                            : "bg-slate-100 border-slate-300"
                        }`}
                      />
                    );
                  })}
                </div>

                {errorMsg && (
                  <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-rose-600 bg-rose-50 rounded-2xl px-3 py-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2.5">
                  {KEYPAD_ROWS.flat().map((key, i) => {
                    if (key === "empty") {
                      return <div key={`empty_${i}`} className="h-[52px]" />;
                    }
                    if (key === "backspace") {
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={handleBackspace}
                          disabled={
                            verifying ||
                            signingOut ||
                            isRecoveryOpen ||
                            pinInput.length === 0
                          }
                          aria-label="Hapus digit PIN"
                          className="h-[52px] rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center active:scale-95 transition-transform disabled:opacity-40"
                        >
                          <Delete className="w-5 h-5" />
                        </button>
                      );
                    }
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleDigit(key)}
                        disabled={isKeypadDisabled}
                        className="h-[52px] rounded-2xl bg-[#FFF8EE] hover:bg-amber-50 text-lg font-extrabold text-slate-900 shadow-[0_2px_10px_rgba(30,41,59,0.04)] active:scale-95 transition-transform disabled:opacity-40"
                      >
                        {key}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setIsRecoveryOpen(true)}
                    disabled={signingOut || verifying}
                    className="w-full py-2.5 rounded-2xl text-xs font-extrabold text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <KeyRound
                      className="w-3.5 h-3.5"
                      style={{ color: persona.accent }}
                    />
                    <span>Lupa PIN? Reset lewat akun</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSignOutToLogin}
                    disabled={signingOut || verifying}
                    className="w-full py-2 rounded-2xl text-xs font-bold text-slate-500 hover:bg-slate-50 flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>
                      {signingOut
                        ? "Mengakhiri sesi..."
                        : "Keluar Akun & Login Ulang"}
                    </span>
                  </button>
                </div>
              </>
            ) : (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleSignOutToLogin}
                  disabled={signingOut}
                  style={{ backgroundColor: persona.accent }}
                  className="w-full py-3.5 rounded-full text-white text-sm font-extrabold shadow-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-60"
                >
                  <LogOut className="w-4 h-4" />
                  <span>
                    {signingOut ? "Mengakhiri sesi..." : "Keluar Akun & Login"}
                  </span>
                </button>
                <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>
                    Aktifkan PIN 6 digit di menu Profil untuk kunci cepat
                  </span>
                </div>
              </div>
            )}
          </motion.div>

          <PinRecoveryModal
            open={isRecoveryOpen}
            accentColor={persona.accent}
            bgColor={persona.bg}
            onClose={() => setIsRecoveryOpen(false)}
            onRecovered={() => {
              setPinInput("");
              setErrorMsg(null);
              setCooldownSec(0);
              setPinEnabled(false);
              onUnlocked();
            }}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}