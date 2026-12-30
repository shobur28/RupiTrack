"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  CalendarRange,
  Wallet,
  User,
  Plus,
  Flame,
} from "lucide-react";
import { usePersona } from "@/components/PersonaProvider";
import {
  DEFAULT_PERSONA,
  PERSONAS,
  type PersonaConfig,
  type PersonaId,
} from "@/lib/personas";

const NAV_ITEMS = [
  { href: "/", label: "Beranda", icon: Home },
  { href: "/rencana", label: "Rencana", icon: CalendarRange },
  { href: "/dompet", label: "Dompet", icon: Wallet },
  { href: "/profil", label: "Profil", icon: User },
];

function SidebarAvatar({ persona }: { persona: PersonaConfig }) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      style={{
        background: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
      }}
      className="relative overflow-hidden w-11 h-11 rounded-2xl flex items-center justify-center text-2xl shadow-sm shrink-0"
    >
      {persona.avatarSrc && !imgFailed ? (
        <img
          src={persona.avatarSrc}
          alt={persona.name}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span>{persona.mascotEmoji}</span>
      )}
    </div>
  );
}

export default function DesktopSidebar() {
  const pathname = usePathname();
  const personaCtx = usePersona();

  if (pathname === "/login" || pathname?.startsWith("/auth")) {
    return null;
  }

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
    heroFrom: rawPersona?.heroFrom || basePersona.heroFrom,
    heroTo: rawPersona?.heroTo || basePersona.heroTo,
    accent: rawPersona?.accent || basePersona.accent,
    accentSoft: rawPersona?.accentSoft || basePersona.accentSoft,
    accentText: rawPersona?.accentText || basePersona.accentText,
    bg: rawPersona?.bg || basePersona.bg,
    name: rawPersona?.name || basePersona.name,
    mascotLabel: rawPersona?.mascotLabel || basePersona.mascotLabel,
    mascotEmoji: rawPersona?.mascotEmoji || basePersona.mascotEmoji,
    avatarSrc: rawPersona?.avatarSrc || basePersona.avatarSrc,
  };

  const triggerQuickCatat = () => {
    window.dispatchEvent(new Event("rupitrack:open-catat"));
  };

  return (
    <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:justify-between lg:sticky lg:top-6 lg:h-[calc(100vh-3rem)] bg-white rounded-[32px] p-5 shadow-[0_10px_32px_rgba(30,41,59,0.05)]">
      <div className="space-y-6">
        {/* Brand + Persona */}
        <div className="flex items-center gap-3 px-1">
          <SidebarAvatar persona={persona} />
          <div className="min-w-0">
            <p className="text-base font-extrabold tracking-tight text-[#1E293B]">
              RupiTrack
            </p>
            <p
              style={{ color: persona.accentText }}
              className="text-[11px] font-bold truncate"
            >
              {persona.name}
            </p>
          </div>
        </div>

        {/* Primary CTA */}
        <button
          type="button"
          onClick={triggerQuickCatat}
          style={{ backgroundColor: persona.accent }}
          className="w-full py-3 px-4 rounded-2xl text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm hover:opacity-95 active:scale-[0.98] transition-all"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>Catat Transaksi</span>
        </button>

        {/* Nav Links */}
        <nav className="space-y-1">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active =
              href === "/" ? pathname === "/" : pathname?.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                style={
                  active
                    ? {
                        backgroundColor: persona.accentSoft,
                        color: persona.accentText,
                      }
                    : undefined
                }
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-bold transition-colors ${
                  active ? "" : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                <Icon
                  className="w-4 h-4"
                  style={active ? { color: persona.accent } : undefined}
                />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Footer Info */}
      <div
        style={{ backgroundColor: persona.bg }}
        className="rounded-2xl p-3.5 flex items-center justify-between"
      >
        <div className="flex items-center gap-2">
          <Flame className="w-4 h-4 text-[#FF7E36]" />
          <span className="text-xs font-bold text-slate-700">
            {persona.mascotLabel} Mode
          </span>
        </div>
        <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
          PWA
        </span>
      </div>
    </aside>
  );
}