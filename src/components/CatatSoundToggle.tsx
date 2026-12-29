"use client";

import React, { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import {
  isCatatSoundMuted,
  setCatatSoundMuted,
  playCatatSound,
} from "@/lib/catatSound";

interface CatatSoundToggleProps {
  personaId?: string;
}

export default function CatatSoundToggle({ personaId }: CatatSoundToggleProps) {
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    setMuted(isCatatSoundMuted());
  }, []);

  const handleToggle = () => {
    const next = !muted;
    setMuted(next);
    setCatatSoundMuted(next);
    if (!next) {
      playCatatSound("tap", { personaId });
    }
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={muted ? "Aktifkan suara Catat" : "Bisukan suara Catat"}
      title={muted ? "Suara mati" : "Suara aktif"}
      className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-slate-600 shadow-sm active:scale-90 transition-transform"
    >
      {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
    </button>
  );
}