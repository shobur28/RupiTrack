"use client";

import React, { useState } from "react";

interface ProviderSpec {
  key: string;
  label: string;
  src: string;
  bg: string;
  fg: string;
  short: string;
}

const PROVIDERS: ProviderSpec[] = [
  { key: "bca", label: "BCA", src: "/logos/bca.svg", bg: "#005CA8", fg: "#FFFFFF", short: "BCA" },
  { key: "mandiri", label: "Mandiri", src: "/logos/mandiri.svg", bg: "#003D79", fg: "#FFBE00", short: "MDR" },
  { key: "bri", label: "BRI", src: "/logos/bri.svg", bg: "#00529C", fg: "#FFFFFF", short: "BRI" },
  { key: "bni", label: "BNI", src: "/logos/bni.svg", bg: "#F15A22", fg: "#FFFFFF", short: "BNI" },
  { key: "permata", label: "PermataBank", src: "/logos/permata.svg", bg: "#7AC143", fg: "#0F291E", short: "PRM" },
  { key: "bsi", label: "BSI", src: "/logos/bsi.svg", bg: "#00A39D", fg: "#FFFFFF", short: "BSI" },
  { key: "jenius", label: "Jenius", src: "/logos/jenius.svg", bg: "#00A8E8", fg: "#FFFFFF", short: "JNS" },
  { key: "seabank", label: "SeaBank", src: "/logos/seabank.svg", bg: "#EE4D2D", fg: "#FFFFFF", short: "SEA" },
  { key: "gopay", label: "GoPay", src: "/logos/gopay.svg", bg: "#00AA13", fg: "#FFFFFF", short: "GP" },
  { key: "ovo", label: "OVO", src: "/logos/ovo.svg", bg: "#4C3494", fg: "#FFFFFF", short: "OVO" },
  { key: "dana", label: "DANA", src: "/logos/dana.svg", bg: "#108EE9", fg: "#FFFFFF", short: "DNA" },
  { key: "shopeepay", label: "ShopeePay", src: "/logos/shopeepay.svg", bg: "#EE4D2D", fg: "#FFFFFF", short: "SP" },
  { key: "linkaja", label: "LinkAja", src: "/logos/linkaja.svg", bg: "#E31E25", fg: "#FFFFFF", short: "LA" },
];

export function detectProvider(name: string, type?: string): ProviderSpec | null {
  const hay = `${name} ${type ?? ""}`.toLowerCase();
  for (const p of PROVIDERS) {
    if (hay.includes(p.key)) return p;
  }
  if (hay.includes("bank") || hay.includes("tahapan") || hay.includes("tabungan")) {
    return { key: "bank", label: "Bank", src: "/logos/bank-generic.svg", bg: "#1E293B", fg: "#FFFFFF", short: "BNK" };
  }
  if (hay.includes("ewallet") || hay.includes("e-wallet") || hay.includes("wallet")) {
    return { key: "ewallet", label: "E-Wallet", src: "/logos/ewallet-generic.svg", bg: "#0F766E", fg: "#FFFFFF", short: "EW" };
  }
  return null;
}

export default function ProviderLogo({
  name,
  type,
  accentColor = "#1E293B",
  size = 40,
}: {
  name: string;
  type?: string;
  accentColor?: string;
  size?: number;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const spec = detectProvider(name, type);

  const bg = spec?.bg ?? accentColor;
  const fg = spec?.fg ?? "#FFFFFF";
  const label = spec?.short ?? name.slice(0, 3).toUpperCase();

  return (
    <div
      style={{
        width: size,
        height: size,
        backgroundColor: imgFailed || !spec ? bg : "#FFFFFF",
        color: fg,
      }}
      className="rounded-2xl border border-slate-200/80 flex items-center justify-center overflow-hidden shrink-0 shadow-sm"
      title={spec?.label ?? name}
    >
      {spec && !imgFailed ? (
        <img
          src={spec.src}
          alt={spec.label}
          onError={() => setImgFailed(true)}
          className="w-[74%] h-[74%] object-contain"
        />
      ) : (
        <span className="text-[10px] font-black tracking-tight">{label}</span>
      )}
    </div>
  );
}