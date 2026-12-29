export type PersonaId = "warm" | "sakura" | "matcha" | "slate";

export interface PersonaConfig {
  id: PersonaId;
  name: string;
  tagline: string;
  mascotEmoji: string;
  mascotLabel: string;
  bg: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  heroFrom: string;
  heroVia: string;
  heroTo: string;
  greetingPrefix: string;
  streakDoneText: string;
  tips: string[];
}

export const PERSONAS: Record<PersonaId, PersonaConfig> = {
  warm: {
    id: "warm",
    name: "Rupi Warm",
    tagline: "Hangat & playful",
    mascotEmoji: "👛",
    mascotLabel: "RUPI",
    bg: "#FFF8EE",
    accent: "#FF9F43",
    accentSoft: "#FFF1D6",
    accentText: "#9A5B00",
    heroFrom: "#FFCE73",
    heroVia: "#FFA94D",
    heroTo: "#FF8A3D",
    greetingPrefix: "Halo",
    streakDoneText: "Catatan hari ini sudah aman!",
    tips: [
      "Hebat! Catat pengeluaran kecil seperti kopi biar budget tetap aman.",
      "Coba fitur Scan Struk di tombol Catat biar hemat voucher otomatis terhitung!",
      "Jaga streak setiap hari supaya keuanganmu makin terpantau rapi.",
    ],
  },
  sakura: {
    id: "sakura",
    name: "Sakura Soft",
    tagline: "Lembut & estetik",
    mascotEmoji: "🎀",
    mascotLabel: "MIMI",
    bg: "#FFF5F7",
    accent: "#F472B6",
    accentSoft: "#FCE7F3",
    accentText: "#9D174D",
    heroFrom: "#FBCFE8",
    heroVia: "#F9A8D4",
    heroTo: "#EC4899",
    greetingPrefix: "Hai",
    streakDoneText: "Yeay, catatan hari ini beres!",
    tips: [
      "Self-reward boleh kok, asal tetap masuk rencana ya!",
      "Scan struk belanja biar diskon & promo nggak kelewat dicatat.",
      "Konsisten kecil tiap hari bikin tabungan makin manis hasilnya.",
    ],
  },
  matcha: {
    id: "matcha",
    name: "Matcha Zen",
    tagline: "Adem & fokus hemat",
    mascotEmoji: "🍵",
    mascotLabel: "MATCHA",
    bg: "#F3F8F2",
    accent: "#2E8B57",
    accentSoft: "#E2F2E8",
    accentText: "#1E5631",
    heroFrom: "#86EFAC",
    heroVia: "#4ADE80",
    heroTo: "#2E8B57",
    greetingPrefix: "Salam",
    streakDoneText: "Tenang, hari ini sudah tercatat.",
    tips: [
      "Tunggu 24 jam sebelum beli barang yang bukan kebutuhan utama.",
      "Catatan yang rapi bikin pikiran lebih tenang di akhir bulan.",
      "Sedikit demi sedikit, penghematan kecil akan terasa besar.",
    ],
  },
  slate: {
    id: "slate",
    name: "Slate Pro",
    tagline: "Tegas & profesional",
    mascotEmoji: "💼",
    mascotLabel: "ARKA",
    bg: "#F4F6F8",
    accent: "#2563EB",
    accentSoft: "#DBEAFE",
    accentText: "#1E40AF",
    heroFrom: "#93C5FD",
    heroVia: "#60A5FA",
    heroTo: "#2563EB",
    greetingPrefix: "Selamat datang",
    streakDoneText: "Log harian terverifikasi.",
    tips: [
      "Evaluasi rasio pengeluaran terbesar di menu Rencana secara berkala.",
      "Gunakan export CSV atau PDF di Profil untuk arsip bulanan.",
      "Disiplin pencatatan adalah fondasi arus kas yang sehat.",
    ],
  },
};

export const PERSONA_LIST: PersonaConfig[] = Object.values(PERSONAS);
export const DEFAULT_PERSONA: PersonaId = "warm";