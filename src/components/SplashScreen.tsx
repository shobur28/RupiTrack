"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { usePersona } from "@/components/PersonaProvider";
import {
  DEFAULT_PERSONA,
  PERSONAS,
  type PersonaConfig,
  type PersonaId,
} from "@/lib/personas";

const SPLASH_SESSION_KEY = "rupitrack_splash_seen_v1";
const SPLASH_DURATION_MS = 650;
const HARD_TIMEOUT_MS = 1800;

export default function SplashScreen() {
  const personaCtx = usePersona();
  const rawPersona = personaCtx?.persona as
    | (Partial<PersonaConfig> & { id?: PersonaId })
    | undefined;
  const basePersona =
    rawPersona?.id && rawPersona.id in PERSONAS
      ? PERSONAS[rawPersona.id]
      : DEFAULT_PERSONA;

  const persona: PersonaConfig = {
    ...basePersona,
    ...rawPersona,
    bg: rawPersona?.bg || basePersona.bg,
    accent: rawPersona?.accent || basePersona.accent,
    heroFrom: rawPersona?.heroFrom || basePersona.heroFrom,
    heroTo: rawPersona?.heroTo || basePersona.heroTo,
    name: rawPersona?.name || basePersona.name,
    mascotEmoji: rawPersona?.mascotEmoji || basePersona.mascotEmoji,
  };

  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let shouldShow = true;
    try {
      if (sessionStorage.getItem(SPLASH_SESSION_KEY) === "1") {
        shouldShow = false;
      } else {
        sessionStorage.setItem(SPLASH_SESSION_KEY, "1");
      }
    } catch {
      shouldShow = true;
    }

    if (!shouldShow) {
      setVisible(false);
      return;
    }

    setVisible(true);

    const softTimer = window.setTimeout(() => {
      setVisible(false);
    }, SPLASH_DURATION_MS);

    const hardTimer = window.setTimeout(() => {
      setVisible(false);
    }, HARD_TIMEOUT_MS);

    return () => {
      window.clearTimeout(softTimer);
      window.clearTimeout(hardTimer);
    };
  }, []);

  return (
    <AnimatePresence mode="wait">
      {visible && (
        <motion.div
          key="rupitrack-splash"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          style={{
            background: `linear-gradient(145deg, ${persona.heroFrom}, ${persona.heroTo})`,
          }}
          className="fixed inset-0 z-[90] flex flex-col items-center justify-center text-white select-none pointer-events-none"
          aria-hidden="true"
        >
          <motion.div
            initial={{ scale: 0.92, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.28, ease: "easeOut" }}
            className="flex flex-col items-center gap-3"
          >
            <div className="w-16 h-16 rounded-3xl bg-white/20 backdrop-blur-md flex items-center justify-center text-3xl shadow-lg ring-1 ring-white/30">
              <span>{persona.mascotEmoji}</span>
            </div>
            <div className="text-center">
              <p className="text-2xl font-extrabold tracking-tight leading-none">
                RupiTrack
              </p>
              <p className="text-xs font-medium text-white/80 mt-1">
                Catat cepat, arus kas aman
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}