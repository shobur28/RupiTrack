"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Lock, ShieldCheck, Trash2, X, Loader2 } from "lucide-react";
import {
  saveAppPin,
  verifyAppPin,
  setAppLocked,
  getLockoutRemainingSeconds,
  recordFailedPinAttempt,
  resetPinAttempts,
} from "@/lib/appLock";
import { markPinPromptSeen, notifyAppLockChanged } from "@/lib/pinOnboarding";

export type PinModalMode = "create" | "change";

interface PinSetupModalProps {
  open: boolean;
  mode: PinModalMode;
  userId?: string | null;
  allowSkip?: boolean;
  accentColor?: string;
  bgColor?: string;
  onClose: () => void;
  onSuccess?: () => void;
  onDisable?: () => void;
}

const WEAK_PINS = new Set([
  "000000",
  "111111",
  "222222",
  "333333",
  "444444",
  "555555",
  "666666",
  "777777",
  "888888",
  "999999",
  "123456",
  "654321",
  "012345",
  "543210",
]);

type Step = "current" | "next" | "confirm";

export default function PinSetupModal({
  open,
  mode,
  userId,
  allowSkip = false,
  accentColor = "#FF9F43",
  bgColor = "#FFFFFF",
  onClose,
  onSuccess,
  onDisable,
}: PinSetupModalProps) {
  const [step, setStep] = useState<Step>(mode === "change" ? "current" : "next");
  const [currentPin, setCurrentPin] = useState("");
  const [nextPin, setNextPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [lockoutSec, setLockoutSec] = useState(0);

  useEffect(() => {
    if (!open) return;
    setStep(mode === "change" ? "current" : "next");
    setCurrentPin("");
    setNextPin("");
    setConfirmPin("");
    setError(null);
    setLockoutSec(getLockoutRemainingSeconds());
  }, [open, mode]);

  useEffect(() => {
    if (!open || lockoutSec <= 0) return;
    const t = window.setInterval(() => {
      const rem = getLockoutRemainingSeconds();
      setLockoutSec(rem);
      if (rem <= 0) setError(null);
    }, 1000);
    return () => window.clearInterval(t);
  }, [open, lockoutSec]);

  const activeValue = useMemo(() => {
    if (step === "current") return currentPin;
    if (step === "next") return nextPin;
    return confirmPin;
  }, [step, currentPin, nextPin, confirmPin]);

  const setActiveValue = (val: string) => {
    const clean = val.replace(/[^0-9]/g, "").slice(0, 6);
    setError(null);
    if (step === "current") setCurrentPin(clean);
    else if (step === "next") setNextPin(clean);
    else setConfirmPin(clean);
  };

  const handleSkip = () => {
    markPinPromptSeen(userId);
    setAppLocked(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockoutSec > 0) {
      setError(`Terlalu banyak percobaan. Coba lagi dalam ${lockoutSec} detik.`);
      return;
    }

    if (step === "current") {
      if (!/^\d{6}$/.test(currentPin)) {
        setError("Masukkan PIN lama 6 digit angka.");
        return;
      }
      setSubmitting(true);
      try {
        const ok = await verifyAppPin(currentPin);
        if (!ok) {
          const state = recordFailedPinAttempt();
          const seconds = state.lockoutSeconds;
          setLockoutSec(seconds);
          setError(
            seconds > 0
              ? `PIN salah. Tunggu ${seconds} detik.`
              : "PIN lama tidak sesuai."
          );
          setCurrentPin("");
          return;
        }
        resetPinAttempts();
        setStep("next");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (step === "next") {
      if (!/^\d{6}$/.test(nextPin)) {
        setError("PIN baru wajib terdiri dari 6 digit angka.");
        return;
      }
      if (WEAK_PINS.has(nextPin)) {
        setError("PIN terlalu mudah ditebak. Gunakan kombinasi lain.");
        return;
      }
      if (mode === "change" && nextPin === currentPin) {
        setError("PIN baru harus berbeda dari PIN lama.");
        return;
      }
      setStep("confirm");
      return;
    }

    if (confirmPin !== nextPin) {
      setError("Konfirmasi PIN tidak sama. Ulangi lagi.");
      setConfirmPin("");
      return;
    }

    setSubmitting(true);
    try {
      await saveAppPin(nextPin);
      resetPinAttempts();
      setAppLocked(false);
      markPinPromptSeen(userId);
      notifyAppLockChanged();
      onSuccess?.();
      onClose();
    } catch {
      setError("Gagal menyimpan PIN di perangkat ini.");
    } finally {
      setSubmitting(false);
    }
  };

  const title = mode === "change" ? "Ubah PIN Keamanan" : "Buat PIN 6 Digit";

  const stepLabel =
    step === "current"
      ? "Langkah 1/3 • Masukkan PIN lama"
      : mode === "change"
      ? step === "next"
        ? "Langkah 2/3 • Buat PIN baru (6 digit)"
        : "Langkah 3/3 • Konfirmasi PIN baru"
      : step === "next"
      ? "Langkah 1/2 • Buat PIN baru (6 digit)"
      : "Langkah 2/2 • Konfirmasi PIN baru";

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[1050] flex items-end lg:items-center justify-center bg-slate-900/45 backdrop-blur-[2px] lg:p-4"
        >
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 360, damping: 32 }}
            style={{ backgroundColor: bgColor }}
            className="w-full max-w-md rounded-t-3xl lg:rounded-3xl p-5 pb-8 lg:pb-6 shadow-2xl text-[#1E293B]"
          >
            <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-4 lg:hidden" />
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-2.5">
                <div
                  style={{ backgroundColor: `${accentColor}22`, color: accentColor }}
                  className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
                >
                  {mode === "change" ? (
                    <ShieldCheck className="w-5 h-5" />
                  ) : (
                    <Lock className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h2 className="text-base font-extrabold leading-tight">{title}</h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">{stepLabel}</p>
                </div>
              </div>
              {!allowSkip && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup modal PIN"
                  className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-slate-500 shadow-sm"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <p className="text-[11px] text-slate-500 bg-white/80 rounded-2xl px-3 py-2 mb-4 border border-slate-100">
              PIN disimpan lokal di perangkat ini untuk mengunci akses RupiTrack, terpisah dari password akun.
            </p>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <input
                  type="password"
                  inputMode="numeric"
                  autoFocus
                  maxLength={6}
                  value={activeValue}
                  onChange={(e) => setActiveValue(e.target.value)}
                  placeholder="••••••"
                  className="w-full bg-white rounded-2xl px-4 py-3.5 text-center text-2xl font-extrabold tracking-[0.5em] shadow-sm focus:outline-none tabular-nums"
                />
                {error && (
                  <p className="text-xs font-semibold text-rose-500 bg-rose-50 p-2.5 rounded-xl mt-2 text-center">
                    {error}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting || lockoutSec > 0}
                className="w-full py-3.5 rounded-full bg-[#1E293B] text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-md active:scale-[0.98] transition-all disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#FFC34D]" />
                ) : (
                  <Check className="w-4 h-4 text-[#FFC34D] stroke-[3]" />
                )}
                <span>
                  {submitting
                    ? "Memproses..."
                    : step === "confirm"
                    ? "Simpan PIN"
                    : "Lanjutkan"}
                </span>
              </button>

              {allowSkip && (
                <button
                  type="button"
                  onClick={handleSkip}
                  className="w-full py-2.5 rounded-full text-xs font-bold text-slate-500 hover:bg-white/60"
                >
                  Lewati Dulu
                </button>
              )}

              {mode === "change" && onDisable && step === "current" && (
                <button
                  type="button"
                  onClick={onDisable}
                  className="w-full py-3 rounded-full bg-rose-50 text-rose-600 text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Nonaktifkan PIN</span>
                </button>
              )}
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}