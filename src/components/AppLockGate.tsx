"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Lock, Unlock } from "lucide-react";

const LAST_ACTIVE_KEY = "rupitrack_last_active_at";
const SESSION_UNLOCKED_KEY = "rupitrack_session_unlocked";
const IDLE_LOCK_MS = 5 * 60 * 1000;

interface AppLockGateProps {
  children: React.ReactNode;
  enabled?: boolean;
  pin?: string; // opsional: contoh "123456" (atau hubungkan ke WebAuthn/biometrik)
}

export default function AppLockGate({
  children,
  enabled = true,
  pin,
}: AppLockGateProps) {
  const [locked, setLocked] = useState(false);
  const [inputPin, setInputPin] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const checkingRef = useRef(false);

  const evaluateLock = useCallback(() => {
    if (!enabled || typeof window === "undefined" || checkingRef.current) return;
    checkingRef.current = true;

    try {
      const sessionUnlocked = window.sessionStorage.getItem(SESSION_UNLOCKED_KEY) === "1";
      const rawLastActive = window.localStorage.getItem(LAST_ACTIVE_KEY);
      const lastActive = rawLastActive ? Number(rawLastActive) : 0;
      const isExpired = !lastActive || Date.now() - lastActive >= IDLE_LOCK_MS;

      if (!sessionUnlocked || isExpired) {
        setLocked(true);
      }
    } finally {
      checkingRef.current = false;
    }
  }, [enabled]);

  const touchActivity = useCallback(() => {
    if (!enabled || typeof window === "undefined" || locked) return;
    window.localStorage.setItem(LAST_ACTIVE_KEY, String(Date.now()));
  }, [enabled, locked]);

  useEffect(() => {
    evaluateLock();

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        window.localStorage.setItem(LAST_ACTIVE_KEY, String(Date.now()));
      } else {
        evaluateLock();
      }
    };

    const onPageShow = () => evaluateLock();

    const activityEvents: Array<keyof WindowEventMap> = [
      "pointerdown",
      "keydown",
      "scroll",
      "touchstart",
    ];
    activityEvents.forEach((evt) =>
      window.addEventListener(evt, touchActivity, { passive: true })
    );
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pageshow", onPageShow);

    const interval = window.setInterval(evaluateLock, 15_000);

    return () => {
      activityEvents.forEach((evt) =>
        window.removeEventListener(evt, touchActivity)
      );
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pageshow", onPageShow);
      window.clearInterval(interval);
    };
  }, [evaluateLock, touchActivity]);

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (pin && inputPin !== pin) {
      setErrorMsg("PIN tidak sesuai.");
      return;
    }
    window.sessionStorage.setItem(SESSION_UNLOCKED_KEY, "1");
    window.localStorage.setItem(LAST_ACTIVE_KEY, String(Date.now()));
    setInputPin("");
    setErrorMsg(null);
    setLocked(false);
  };

  if (!enabled || !locked) {
    return <>{children}</>;
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0F172A]/95 px-6 text-white backdrop-blur-md">
      <form
        onSubmit={handleUnlock}
        className="w-full max-w-sm rounded-3xl bg-slate-900 p-6 shadow-2xl border border-slate-800 space-y-4 text-center"
      >
        <div className="w-12 h-12 rounded-2xl bg-slate-800 mx-auto flex items-center justify-center text-amber-400">
          <Lock className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-lg font-extrabold">RupiTrack Terkunci</h2>
          <p className="text-xs text-slate-400 mt-1">
            Terkunci otomatis setelah aplikasi ditutup atau idle 5 menit.
          </p>
        </div>

        {pin && (
          <input
            type="password"
            inputMode="numeric"
            maxLength={8}
            value={inputPin}
            onChange={(e) => {
              setInputPin(e.target.value);
              setErrorMsg(null);
            }}
            placeholder="Masukkan PIN"
            className="w-full rounded-2xl bg-slate-800 px-4 py-3 text-center text-base font-bold tracking-widest focus:outline-none focus:ring-2 focus:ring-amber-400"
          />
        )}

        {errorMsg && <p className="text-xs text-rose-400 font-semibold">{errorMsg}</p>}

        <button
          type="submit"
          className="w-full rounded-full bg-white py-3 text-sm font-extrabold text-slate-900 flex items-center justify-center gap-2 active:scale-95 transition-transform"
        >
          <Unlock className="w-4 h-4" />
          <span>Buka Kunci</span>
        </button>
      </form>
    </div>
  );
}