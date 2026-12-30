"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { KeyRound, Loader2, ShieldAlert, X } from "lucide-react";
import { createClient } from "@/lib/supabase";
import { clearAppPin, resetPinAttempts, setAppLocked } from "@/lib/appLock";
import { notifyAppLockChanged } from "@/lib/pinOnboarding";

interface PinRecoveryModalProps {
  open: boolean;
  accentColor?: string;
  bgColor?: string;
  onClose: () => void;
  onRecovered?: () => void;
}

export default function PinRecoveryModal({
  open,
  accentColor = "#FF9F43",
  bgColor = "#FFFFFF",
  onClose,
  onRecovered,
}: PinRecoveryModalProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loadingUser, setLoadingUser] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPassword("");
    setErrorMsg(null);
    setLoadingUser(true);

    let active = true;
    const supabase = createClient();
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!active) return;
        setEmail(data.user?.email ?? "");
      })
      .catch(() => {
        // biarkan user isi manual jika gagal ambil sesi
      })
      .finally(() => {
        if (active) setLoadingUser(false);
      });

    return () => {
      active = false;
    };
  }, [open]);

  const handleRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setErrorMsg("Masukkan email dan password akun Supabase kamu.");
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error || !data.user) {
        throw new Error(error?.message || "Verifikasi akun gagal.");
      }

      clearAppPin();
      resetPinAttempts();
      setAppLocked(false);
      notifyAppLockChanged();

      onRecovered?.();
      onClose();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Email atau password tidak sesuai. Coba lagi."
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
          className="fixed inset-0 z-[1100] flex items-end lg:items-center justify-center bg-slate-950/60 backdrop-blur-[2px] lg:p-4"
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
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold leading-tight">
                    Reset PIN via Akun
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Verifikasi ulang password Supabase untuk hapus PIN lokal
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup modal reset PIN"
                className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-slate-500 shadow-sm"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-start gap-2 text-[11px] text-amber-800 bg-amber-50 border border-amber-200/80 rounded-2xl px-3 py-2.5 mb-4">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                Setelah verifikasi berhasil, PIN di perangkat ini akan dihapus dan cooldown gagal reset. Kamu bisa buat PIN baru di <b>Profil</b>.
              </span>
            </div>

            <form onSubmit={handleRecover} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1 px-1">
                  Email Akun
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  disabled={loadingUser || submitting}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                  className="w-full bg-white rounded-2xl px-4 py-3 text-sm font-semibold shadow-sm focus:outline-none disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1 px-1">
                  Password Akun Supabase
                </label>
                <input
                  type="password"
                  required
                  autoFocus
                  value={password}
                  disabled={submitting}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password akun"
                  className="w-full bg-white rounded-2xl px-4 py-3 text-sm font-semibold shadow-sm focus:outline-none disabled:opacity-60"
                />
              </div>

              {errorMsg && (
                <p className="text-xs font-bold text-rose-600 bg-rose-50 px-3 py-2 rounded-xl">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting || loadingUser}
                className="w-full py-3.5 rounded-full bg-[#1E293B] text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-md active:scale-[0.98] transition-all disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#FFC34D]" />
                ) : (
                  <KeyRound className="w-4 h-4 text-[#FFC34D]" />
                )}
                <span>{submitting ? "Memverifikasi..." : "Verifikasi & Reset PIN"}</span>
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}