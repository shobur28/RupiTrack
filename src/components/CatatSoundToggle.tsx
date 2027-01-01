"use client";

import React, { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import {
  isCatatSoundMuted,
  setCatatSoundMuted,
  playCatatSound,
} from "@/lib/catatSound";
import { usePersona } from "@/components/PersonaProvider";
import {
  DEFAULT_PERSONA,
  PERSONAS,
  type PersonaConfig,
  type PersonaId,
} from "@/lib/personas";

interface CatatSoundToggleProps {
  personaId?: string;
}

const isPersonaId = (id: string | undefined): id is PersonaId =>
  Boolean(id && Object.prototype.hasOwnProperty.call(PERSONAS, id));

export default function CatatSoundToggle({ personaId }: CatatSoundToggleProps) {
  const { personaId: ctxPersonaId, persona: ctxPersona } = usePersona();
  const resolvedId = personaId || ctxPersonaId;
  const persona: PersonaConfig = isPersonaId(resolvedId)
    ? PERSONAS[resolvedId]
    : ctxPersona ?? DEFAULT_PERSONA;

  const [muted, setMuted] = useState(false);

  useEffect(() => {
    setMuted(isCatatSoundMuted());
  }, []);

  const handleToggle = () => {
    const next = !muted;
    setMuted(next);
    setCatatSoundMuted(next);
    if (!next) {
      playCatatSound("tap", { personaId: resolvedId });
    }
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={muted ? "Aktifkan suara Catat" : "Bisukan suara Catat"}
      title={muted ? "Suara mati" : "Suara aktif"}
      style={
        muted
          ? {
              backgroundColor: persona.surfaceElevated,
              borderColor: persona.border,
              color: persona.textMuted,
            }
          : {
              backgroundColor: persona.accentSoft,
              borderColor: persona.border,
              color: persona.accentText,
            }
      }
      className="w-8 h-8 rounded-full border flex items-center justify-center shadow-sm active:scale-90 transition-all duration-200"
    >
      {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
    </button>
  );
}