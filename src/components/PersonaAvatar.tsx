"use client";

import React, { useState } from "react";
import type { PersonaConfig } from "@/lib/personas";

interface PersonaAvatarProps {
  persona: PersonaConfig;
  className?: string;
  emojiClassName?: string;
}

export default function PersonaAvatar({
  persona,
  className = "w-10 h-10 rounded-2xl",
  emojiClassName = "text-xl",
}: PersonaAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      style={{
        background: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
      }}
      className={`relative overflow-hidden flex items-center justify-center shrink-0 ${className}`}
    >
      {!imgFailed ? (
        <img
          src={persona.avatarSrc}
          alt={persona.name}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span className={emojiClassName}>{persona.mascotEmoji}</span>
      )}
    </div>
  );
}