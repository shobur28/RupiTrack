"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";
import {
  DEFAULT_PERSONA,
  PERSONAS,
  type PersonaConfig,
  type PersonaId,
} from "@/lib/personas";
import { createClient } from "@/lib/supabase";

interface PersonaContextValue {
  personaId: PersonaId;
  persona: PersonaConfig;
  setPersona: (id: PersonaId) => Promise<void>;
}

const PersonaContext = createContext<PersonaContextValue>({
  personaId: DEFAULT_PERSONA,
  persona: PERSONAS[DEFAULT_PERSONA],
  setPersona: async () => {},
});

export function PersonaProvider({ children }: { children: React.ReactNode }) {
  const [personaId, setPersonaId] = useState<PersonaId>(DEFAULT_PERSONA);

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

  useEffect(() => {
    // 1. Load cepat dari localStorage agar tidak berkedip
    const stored = localStorage.getItem("rupitrack_persona") as PersonaId | null;
    if (stored && PERSONAS[stored]) {
      setPersonaId(stored);
      applyThemeVars(PERSONAS[stored]);
    } else {
      applyThemeVars(PERSONAS[DEFAULT_PERSONA]);
    }

    // 2. Sinkron dari Supabase user_metadata jika sudah login
    const syncFromAuth = async () => {
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        const remote = user?.user_metadata?.persona as PersonaId | undefined;
        if (remote && PERSONAS[remote]) {
          setPersonaId(remote);
          localStorage.setItem("rupitrack_persona", remote);
          applyThemeVars(PERSONAS[remote]);
        }
      } catch {
        // Abaikan jika belum login
      }
    };
    syncFromAuth();
  }, [applyThemeVars]);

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
      value={{ personaId, persona: PERSONAS[personaId], setPersona }}
    >
      {children}
    </PersonaContext.Provider>
  );
}

export function usePersona() {
  return useContext(PersonaContext);
}