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
  isPinConfigured,
  isAppLocked,
  setAppLocked,
} from "@/lib/appLock";

interface PersonaContextValue {
  personaId: PersonaId;
  persona: PersonaConfig;
  setPersona: (id: PersonaId) => Promise<void>;
  loading: boolean;
  isLocked: boolean;
  unlockApp: () => void;
}

const PersonaContext = createContext<PersonaContextValue>({
  personaId: DEFAULT_PERSONA.id,
  persona: DEFAULT_PERSONA,
  setPersona: async () => {},
  loading: false,
  isLocked: false,
  unlockApp: () => {},
});

const STORAGE_KEY = "rupitrack_persona";

const normalizePersonaId = (raw?: string | null): PersonaId => {
  if (raw && raw in PERSONAS) {
    return raw as PersonaId;
  }
  return DEFAULT_PERSONA.id;
};

export function PersonaProvider({ children }: { children: React.ReactNode }) {
  const [personaId, setPersonaId] = useState<PersonaId>(DEFAULT_PERSONA.id);
  const [loading, setLoading] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const userIdRef = useRef<string | null>(null);

  const applyThemeVars = useCallback((cfg: PersonaConfig) => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    const heroVia =
      (cfg as PersonaConfig & { heroVia?: string }).heroVia ?? cfg.heroTo;
    root.style.setProperty("--rt-bg", cfg.bg);
    root.style.setProperty("--rt-accent", cfg.accent);
    root.style.setProperty("--rt-accent-soft", cfg.accentSoft);
    root.style.setProperty("--rt-accent-text", cfg.accentText);
    root.style.setProperty("--rt-hero-from", cfg.heroFrom);
    root.style.setProperty("--rt-hero-via", heroVia);
    root.style.setProperty("--rt-hero-to", cfg.heroTo);
  }, []);

  const syncLockState = useCallback(() => {
    if (typeof window === "undefined") return;
    if (!isAuthenticated) {
      setIsLocked(false);
      return;
    }
    if (isPinConfigured()) {
      setIsLocked(isAppLocked());
    } else {
      setIsLocked(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    const activeCfg = PERSONAS[personaId] ?? DEFAULT_PERSONA;
    applyThemeVars(activeCfg);
  }, [personaId, applyThemeVars]);

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    const localId =
      typeof window !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
    const initialId = normalizePersonaId(localId);
    setPersonaId(initialId);
    applyThemeVars(PERSONAS[initialId] ?? DEFAULT_PERSONA);

    const loadUserPersona = async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!active) return;

        if (!user) {
          userIdRef.current = null;
          setIsAuthenticated(false);
          setIsLocked(false);
          setAuthChecked(true);
          return;
        }

        userIdRef.current = user.id;
        setIsAuthenticated(true);
        setAuthChecked(true);

        if (isPinConfigured()) {
          setIsLocked(isAppLocked());
        } else {
          setIsLocked(false);
        }

        const metaPersona = user.user_metadata?.persona as string | undefined;
        if (metaPersona && metaPersona in PERSONAS) {
          const validId = normalizePersonaId(metaPersona);
          setPersonaId(validId);
          localStorage.setItem(STORAGE_KEY, validId);
          applyThemeVars(PERSONAS[validId] ?? DEFAULT_PERSONA);
        }
      } catch {
        if (active) {
          setAuthChecked(true);
        }
      }
    };

    loadUserPersona();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const user = session?.user ?? null;
      if (!user) {
        userIdRef.current = null;
        setIsAuthenticated(false);
        setIsLocked(false);
      } else {
        userIdRef.current = user.id;
        setIsAuthenticated(true);
        if (isPinConfigured()) {
          setIsLocked(isAppLocked());
        }
      }
    });

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        syncLockState();
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        const nextId = normalizePersonaId(e.newValue);
        setPersonaId(nextId);
        applyThemeVars(PERSONAS[nextId] ?? DEFAULT_PERSONA);
      }
      if (e.key === "rupitrack_app_locked") {
        syncLockState();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("storage", handleStorage);

    return () => {
      active = false;
      subscription.unsubscribe();
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("storage", handleStorage);
    };
  }, [applyThemeVars, syncLockState]);

  const setPersona = useCallback(
    async (id: PersonaId) => {
      const validId = normalizePersonaId(id);
      const cfg = PERSONAS[validId] ?? DEFAULT_PERSONA;
      setPersonaId(validId);
      applyThemeVars(cfg);

      if (typeof window !== "undefined") {
        localStorage.setItem(STORAGE_KEY, validId);
      }

      if (!userIdRef.current) return;

      setLoading(true);
      try {
        const supabase = createClient();
        await supabase.auth.updateUser({
          data: { persona: validId },
        });
      } catch (err) {
        console.error("Gagal menyimpan persona ke Supabase:", err);
      } finally {
        setLoading(false);
      }
    },
    [applyThemeVars]
  );

  const unlockApp = useCallback(() => {
    setAppLocked(false);
    setIsLocked(false);
  }, []);

  const activePersona = PERSONAS[personaId] ?? DEFAULT_PERSONA;

  return (
    <PersonaContext.Provider
      value={{
        personaId,
        persona: activePersona,
        setPersona,
        loading,
        isLocked,
        unlockApp,
      }}
    >
      {children}
      {authChecked && isAuthenticated && isLocked && isPinConfigured() && (
        <AppLockScreen locked={isLocked} onUnlocked={unlockApp} />
      )}
    </PersonaContext.Provider>
  );
}

export function usePersona() {
  return useContext(PersonaContext);
}