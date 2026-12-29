"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Lock, LogOut, Delete } from "lucide-react";
import { createClient } from "@/lib/supabase";

const IDLE_TIMEOUT_MS = 15 * 60 * 1000; // 15 menit tidak ada aktivitas

export default function SecurityGuard({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const [isLocked, setIsLocked] = useState(false);
  const [savedPin, setSavedPin] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState("");
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isPublicPage = pathname === "/login";

  const handleLockOrLogout = useCallback(async () => {
    const currentPin = localStorage.getItem("rupitrack_pin");
    if (currentPin) {
      setSavedPin(currentPin);
      setIsLocked(true);
      setPinInput("");
      setPinError("");
      sessionStorage.removeItem("rupitrack_unlocked");
    } else {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push("/login");
      router.refresh();
    }
  }, [router]);

  const resetIdleTimer = useCallback(() => {
    if (isPublicPage || isLocked) return;
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => {
      handleLockOrLogout();
    }, IDLE_TIMEOUT_MS);
  }, [isPublicPage, isLocked, handleLockOrLogout]);

  // Cek PIN saat pertama kali aplikasi dibuka di tab baru
  useEffect(() => {
    if (isPublicPage) {
      setIsLocked(false);
      return;
    }

    const pin = localStorage.getItem("rupitrack_pin");
    const unlockedInSession = sessionStorage.getItem("rupitrack_unlocked");

    setSavedPin(pin);
    if (pin && unlockedInSession !== "true") {
      setIsLocked(true);
    } else {
      setIsLocked(false);
    }
  }, [isPublicPage]);

  // Pasang listener aktivitas user untuk auto-lock idle
  useEffect(() => {
    if (isPublicPage || isLocked) return;

    const events = ["mousedown", "keydown", "scroll", "touchstart"];
    const onActivity = () => resetIdleTimer();

    resetIdleTimer();
    events.forEach((evt) => window.addEventListener(evt, onActivity, { passive: true }));

    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      events.forEach((evt) => window.removeEventListener(evt, onActivity));
    };
  }, [isPublicPage, isLocked, resetIdleTimer]);

  const handleDigitPress = (digit: string) => {
    if (pinInput.length >= 4) return;
    const next = pinInput + digit;
    setPinInput(next);
    setPinError("");

    if (next.length === 4) {
      if (next === savedPin) {
        sessionStorage.setItem("rupitrack_unlocked", "true");
        setIsLocked(false);
        setPinInput("");
      } else {
        setPinError("PIN salah, coba lagi.");
        setTimeout(() => setPinInput(""), 300);
      }
    }
  };

  const handleDelete = () => {
    setPinInput((prev) => prev.slice(0, -1));
    setPinError("");
  };

  const handleForgotPinLogout = async () => {
    localStorage.removeItem("rupitrack_pin");
    sessionStorage.removeItem("rupitrack_unlocked");
    const supabase = createClient();
    await supabase.auth.signOut();
    setIsLocked(false);
    router.push("/login");
    router.refresh();
  };

  if (isLocked && !isPublicPage) {
    return (
      <div className="min-h-screen bg-[#FFF8EE] px-6 py-10 flex flex-col items-center justify-between text-[#1E293B]">
        <div className="flex flex-col items-center text-center pt-6">
          <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-[#FFCE73] to-[#FF8A3D] text-white flex items-center justify-center shadow-lg mb-4">
            <Lock className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-extrabold tracking-tight">
            RupiTrack Terkunci
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Masukkan 4 digit PIN keamanan kamu
          </p>

          {/* Indikator 4 Titik PIN */}
          <div className="flex items-center gap-4 mt-8 mb-3">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className={`w-4 h-4 rounded-full transition-all ${
                  idx < pinInput.length
                    ? "bg-[#FF8A3D] scale-110"
                    : "bg-slate-200"
                }`}
              />
            ))}
          </div>

          <p className="text-xs font-bold text-rose-500 h-5">{pinError}</p>
        </div>

        {/* Numpad 0-9 */}
        <div className="w-full max-w-[280px] space-y-4">
          <div className="grid grid-cols-3 gap-4">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => handleDigitPress(num)}
                className="h-16 rounded-2xl bg-white text-xl font-extrabold text-[#1E293B] shadow-[0_4px_14px_rgba(30,41,59,0.05)] active:scale-95 transition-transform"
              >
                {num}
              </button>
            ))}
            <div />
            <button
              type="button"
              onClick={() => handleDigitPress("0")}
              className="h-16 rounded-2xl bg-white text-xl font-extrabold text-[#1E293B] shadow-[0_4px_14px_rgba(30,41,59,0.05)] active:scale-95 transition-transform"
            >
              0
            </button>
            <button
              type="button"
              onClick={handleDelete}
              aria-label="Hapus digit"
              className="h-16 rounded-2xl bg-[#FFF1D6] text-[#9A5B00] flex items-center justify-center active:scale-95 transition-transform"
            >
              <Delete className="w-6 h-6" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleForgotPinLogout}
            className="w-full pt-2 flex items-center justify-center gap-1.5 text-xs font-bold text-slate-400 hover:text-rose-500 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Lupa PIN? Keluar & Login Ulang</span>
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}