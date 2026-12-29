"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";
import {
  DEFAULT_PERSONA,
  PERSONAS,
  type PersonaConfig,
  type PersonaId,
} from "@/lib/personas";
import { createClient } from "@/lib/supabase";
import AppLockScreen from "@/components/AppLockScreen";
import {
  isAppLocked,
  setAppLocked,
  isPinConfigured,
} from "@/lib/appLock";

const IDLE_LOCK_MS = 5 * 60 * 1000;

interface PersonaContextValue {
  personaId: PersonaId;
  persona: PersonaConfig;
  setPersona: (id: PersonaId) => Promise<void>;
  isLocked: boolean;
  lockApp: () => void;
  unlockApp: () => void;
}

const PersonaContext = createContext<PersonaContextValue>({
  personaId: DEFAULT_PERSONA,
  persona: PERSONAS[DEFAULT_PERSONA],
  setPersona: async () => {},
  isLocked: false,
  lockApp: () => {},
  unlockApp: () => {},
});

export function PersonaProvider({ children }: { children: React.ReactNode }) {
  const [personaId, setPersonaId] = useState<PersonaId>(DEFAULT_PERSONA);
  const [isLocked, setIsLocked] = useState(false);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasSessionRef = useRef(false);

  // Terapkan CSS variables ke documentElement agar seluruh UI ikut berubah
  const applyThemeVars = useCallback((cfg: PersonaConfig) => {
    const root = document.documentElement;
    root.style.setProperty("--rt-bg", cfg.bg);
    root.style.setProperty("--rt-accent", cfg.accent);
    root.style.setProperty("--rt-accent-soft", cfg.accentSoft);
    root.style.setProperty("--rt-accent-text", cfg.accentText);
    root.style.setProperty("--rt-hero-from", cfg.heroFrom);
    root.style.setProperty("--rt-hero-via", cfg.heroVia);
    root.style.setProperty("--rt-hero-to", cfg.heroTo);
    document.body.style.backgroundColor = cfg.bg;
  }, []);

  const lockApp = useCallback(() => {
    if (!hasSessionRef.current && !isPinConfigured()) return;
    setAppLocked(true);
    setIsLocked(true);
  }, []);

  const unlockApp = useCallback(() => {
    setAppLocked(false);
    setIsLocked(false);
  }, []);

  const resetIdleTimer = useCallback(() => {
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
    }
    idleTimerRef.current = setTimeout(() => {
      if (hasSessionRef.current || isPinConfigured()) {
        setAppLocked(true);
        setIsLocked(true);
      }
    }, IDLE_LOCK_MS);
  }, []);

  useEffect(() => {
    // 1. Load cepat dari localStorage agar tidak berkedip
    const stored = localStorage.getItem("rupitrack_persona") as PersonaId | null;
    if (stored && PERSONAS[stored]) {
      setPersonaId(stored);
      applyThemeVars(PERSONAS[stored]);
    } else {
      applyThemeVars(PERSONAS[DEFAULT_PERSONA]);
    }

    // Cek flag lock awal (client-side only)
    if (isAppLocked() && (isPinConfigured() || stored)) {
      setIsLocked(true);
    }

    // 2. Sinkron dari Supabase user_metadata jika sudah login
    const syncFromAuth = async () => {
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        hasSessionRef.current = Boolean(user);

        if (!user) {
          setAppLocked(false);
          setIsLocked(false);
          return;
        }

        const remote = user.user_metadata?.persona as PersonaId | undefined;
        if (remote && PERSONAS[remote]) {
          setPersonaId(remote);
          localStorage.setItem("rupitrack_persona", remote);
          applyThemeVars(PERSONAS[remote]);
        }

        if (isAppLocked()) {
          setIsLocked(true);
        }
      } catch {
        // Abaikan jika belum login
      }
    };
    void syncFromAuth();
  }, [applyThemeVars]);

  useEffect(() => {
    const events: Array<keyof WindowEventMap> = [
      "pointerdown",
      "keydown",
      "scroll",
      "touchstart",
    ];

    const onActivity = () => resetIdleTimer();
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        if (hasSessionRef.current || isPinConfigured()) {
          setAppLocked(true);
        }
      } else if (document.visibilityState === "visible") {
        if (isAppLocked() && (hasSessionRef.current || isPinConfigured())) {
          setIsLocked(true);
        } else {
          resetIdleTimer();
        }
      }
    };

    resetIdleTimer();
    events.forEach((ev) => window.addEventListener(ev, onActivity, { passive: true }));
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      events.forEach((ev) => window.removeEventListener(ev, onActivity));
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [resetIdleTimer]);

  const setPersona = useCallback(
    async (id: PersonaId) => {
      const cfg = PERSONAS[id] ?? PERSONAS[DEFAULT_PERSONA];
      setPersonaId(cfg.id);
      localStorage.setItem("rupitrack_persona", cfg.id);
      applyThemeVars(cfg);

      // Sinkron ke Supabase user_metadata (tidak menghambat UI)
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        hasSessionRef.current = Boolean(user);
        if (user) {
          await supabase.auth.updateUser({ data: { persona: cfg.id } });
        }
      } catch {
        // Fallback tetap tersimpan di localStorage
      }
    },
    [applyThemeVars]
  );

  return (
    <PersonaContext.Provider
      value={{
        personaId,
        persona: PERSONAS[personaId],
        setPersona,
        isLocked,
        lockApp,
        unlockApp,
      }}
    >
      {children}
      <AppLockScreen locked={isLocked} onUnlocked={unlockApp} />
    </PersonaContext.Provider>
  );
}

export function usePersona() {
  return useContext(PersonaContext);
}