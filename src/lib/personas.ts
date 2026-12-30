export type PersonaId = "rupi-warm" | "slate-pro" | "gold-rich" | "eco-saver";

export interface PersonaConfig {
  id: PersonaId;
  name: string;
  mascotLabel: string;
  mascotEmoji: string;
  avatarSrc: string;
  tagline: string;
  bg: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  heroFrom: string;
  heroTo: string;
  greetingPrefix: string;
  streakDoneText: string;
  saveToast: (amountLabel: string) => string;
  budgetWarn80: (pct: number, limitLabel: string) => string;
  budgetOver100: (limitLabel: string) => string;
  tips: string[];
}

export const PERSONAS: Record<PersonaId, PersonaConfig> = {
  "rupi-warm": {
    id: "rupi-warm",
    name: "Rupi Warm",
    mascotLabel: "RUPI",
    mascotEmoji: "👛",
    avatarSrc: "/personas/rupi-warm.jpg",
    tagline: "Hangat & Suportif • Si Paling Sabar",
    bg: "#FFF8EE",
    accent: "#FF7E36",
    accentSoft: "#FFF0E6",
    accentText: "#C2410C",
    heroFrom: "#FF9F43",
    heroTo: "#FF6B6B",
    greetingPrefix: "Halo",
    streakDoneText: "Pelan-pelan tapi konsisten, dompetmu aman terkendali.",
    saveToast: (amt) => `Sip, ${amt} udah masuk catatan. Santai, masih on track!`,
    budgetWarn80: (pct, limit) =>
      `Sudah ${pct}% dari budget ${limit}. Yuk rem dikit biar tetap nyaman.`,
    budgetOver100: (limit) =>
      `Lewat dikit dari budget ${limit}—nggak apa, besok kita atur ritmenya lagi.`,
    tips: [
      "Cek struk sebelum checkout, sering ada voucher nyempil.",
      "Catat jajan kecil di hari yang sama biar nggak lupa.",
    ],
  },
  "slate-pro": {
    id: "slate-pro",
    name: "Slate Pro",
    mascotLabel: "ARKA",
    mascotEmoji: "💼",
    avatarSrc: "/personas/slate-pro.jpg",
    tagline: "Tegas & Terstruktur • Fokus Run-rate",
    bg: "#F4F6F9",
    accent: "#2563EB",
    accentSoft: "#DBEAFE",
    accentText: "#1E40AF",
    heroFrom: "#334155",
    heroTo: "#1E293B",
    greetingPrefix: "Selamat datang",
    streakDoneText: "Log harian aktif. Run-rate dan saldo terpantau.",
    saveToast: (amt) => `Tercatat: ${amt}. Saldo & pace diperbarui.`,
    budgetWarn80: (pct, limit) =>
      `Utilisasi ${pct}% dari batas ${limit}. Kurangi variabel non-esensial.`,
    budgetOver100: (limit) =>
      `Over budget (${limit}). Evaluasi transaksi terakhir segera.`,
    tips: [
      "Pisahkan pos tagihan tetap dari dana operasional harian.",
      "Audit transaksi terbesar tiap akhir pekan.",
    ],
  },
  "gold-rich": {
    id: "gold-rich",
    name: "Gold Rich",
    mascotLabel: "AUREL",
    mascotEmoji: "🪙",
    avatarSrc: "/personas/gold-rich.jpg",
    tagline: "Ambisius & Tumbuh • Target Cuan Maksimal",
    bg: "#FFFBEB",
    accent: "#D97706",
    accentSoft: "#FEF3C7",
    accentText: "#92400E",
    heroFrom: "#F59E0B",
    heroTo: "#B45309",
    greetingPrefix: "Gas",
    streakDoneText: "Disiplin catat = modal kuat buat naik kelas.",
    saveToast: (amt) => `Mantap, ${amt} tercatat. Jaga surplus buat alokasi!`,
    budgetWarn80: (pct, limit) =>
      `${pct}% dari target ${limit} terpakai. Amankan porsi nabung dulu.`,
    budgetOver100: (limit) =>
      `Melewati batas ${limit}. Saatnya tekan leak biar margin balik.`,
    tips: [
      "Sisihkan alokasi investasi di awal bulan, bukan sisa akhir bulan.",
      "Bandingkan harga per unit sebelum beli barang sekunder.",
    ],
  },
  "eco-saver": {
    id: "eco-saver",
    name: "Eco Saver",
    mascotLabel: "LEAF",
    mascotEmoji: "🌿",
    avatarSrc: "/personas/eco-saver.jpg",
    tagline: "Hemat & Sadar Diri • Habit Lebih Hijau",
    bg: "#F2FBF5",
    accent: "#16A34A",
    accentSoft: "#DCFCE7",
    accentText: "#166534",
    heroFrom: "#22C55E",
    heroTo: "#15803D",
    greetingPrefix: "Hai",
    streakDoneText: "Minim impulse, maksimal sadar diri. Keren!",
    saveToast: (amt) => `Tercatat ${amt}. Satu langkah lagi ke habit yang lebih sadar.`,
    budgetWarn80: (pct, limit) =>
      `Udah ${pct}% dari budget ${limit}. Coba pause 24 jam sebelum belanja lagi.`,
    budgetOver100: (limit) =>
      `Lewat dari budget ${limit}. Mode hemat diaktifkan sampai gajian.`,
    tips: [
      "Pakai aturan 24 jam buat belanja impulsif di e-commerce.",
      "Masak atau bawa bekal sesekali buat jaga napas dompet.",
    ],
  },
};

export const DEFAULT_PERSONA: PersonaConfig = PERSONAS["rupi-warm"];

export const PERSONA_LIST: PersonaConfig[] = Object.values(PERSONAS);

export function getPersonaById(id?: string | null): PersonaConfig {
  if (id && id in PERSONAS) {
    return PERSONAS[id as PersonaId];
  }
  return DEFAULT_PERSONA;
}