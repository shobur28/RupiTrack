"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Download,
  Volume2,
  Bell,
  ShieldCheck,
  ChevronRight,
  LogOut,
  Flame,
  FileSpreadsheet,
  FileText,
  Check,
  X,
  Loader2,
  Lock,
  Trash2,
  Copy,
  Palette,
  MessageSquarePlus,
} from "lucide-react";
import BottomNav from "@/components/BottomNav";
import FeedbackSheet from "@/components/FeedbackSheet";
import { usePersona } from "@/components/PersonaProvider";
import {
  DEFAULT_PERSONA,
  PERSONAS,
  PERSONA_LIST,
  type PersonaConfig,
  type PersonaId,
} from "@/lib/personas";
import { createClient } from "@/lib/supabase";
import { getStreak } from "@/lib/transactions";
import {
  isPinConfigured,
  saveAppPin,
  clearAppPin,
  setAppLocked,
} from "@/lib/appLock";

interface ExportTx {
  transaction_date: string;
  type: string;
  amount: number;
  voucher_saved: number | null;
  merchant: string | null;
  note: string | null;
  source: string | null;
  categories: { name: string } | null;
}

function PersonaAvatar({
  persona,
  className = "w-10 h-10 rounded-xl",
  emojiClassName = "text-xl",
}: {
  persona: PersonaConfig;
  className?: string;
  emojiClassName?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      style={{
        background: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
      }}
      className={`relative overflow-hidden flex items-center justify-center shadow-sm shrink-0 ${className}`}
    >
      {persona.avatarSrc && !imgFailed ? (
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

const formatRupiah = (amount: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  })
    .format(amount)
    .replace("Rp", "Rp ");

const playSoftBeep = () => {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
  } catch {
    // Ignore audio context errors
  }
};

export default function ProfilPage() {
  const router = useRouter();
  const personaCtx = usePersona();

  const rawPersona = personaCtx?.persona as
    | (Partial<PersonaConfig> & { id?: PersonaId })
    | undefined;
  const personaId: PersonaId =
    (personaCtx?.personaId as PersonaId) ||
    (rawPersona?.id && rawPersona.id in PERSONAS
      ? rawPersona.id
      : DEFAULT_PERSONA.id);
  const basePersona =
    personaId in PERSONAS ? PERSONAS[personaId] : DEFAULT_PERSONA;

  const persona: PersonaConfig = {
    ...basePersona,
    ...rawPersona,
    bg: rawPersona?.bg || basePersona.bg,
    accent: rawPersona?.accent || basePersona.accent,
    accentSoft: rawPersona?.accentSoft || basePersona.accentSoft,
    accentText: rawPersona?.accentText || basePersona.accentText,
    heroFrom: rawPersona?.heroFrom || basePersona.heroFrom,
    heroTo: rawPersona?.heroTo || basePersona.heroTo,
    name: rawPersona?.name || basePersona.name,
    mascotLabel: rawPersona?.mascotLabel || basePersona.mascotLabel,
    mascotEmoji: rawPersona?.mascotEmoji || basePersona.mascotEmoji,
    avatarSrc: rawPersona?.avatarSrc || basePersona.avatarSrc,
  };

  const setPersona = personaCtx?.setPersona ?? (async () => {});

  const [userEmail, setUserEmail] = useState("Memuat...");
  const [displayName, setDisplayName] = useState("Shobur");
  const [streakDays, setStreakDays] = useState(0);
  const [txCount, setTxCount] = useState(0);

  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [notifEnabled, setNotifEnabled] = useState(false);
  const [hasPin, setHasPin] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState("");
  const [savingPin, setSavingPin] = useState(false);

  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  const loadProfileData = useCallback(async () => {
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        setUserEmail(user.email || "-");
        const metaName =
          user.user_metadata?.full_name ||
          user.email?.split("@")[0] ||
          "Pengguna";
        setDisplayName(
          metaName.charAt(0).toUpperCase() + metaName.slice(1)
        );

        const [streakData, countRes] = await Promise.all([
          getStreak(),
          supabase
            .from("transactions")
            .select("id", { count: "exact", head: true })
            .eq("user_id", user.id),
        ]);

        setStreakDays(streakData?.current_streak ?? 0);
        setTxCount(countRes.count ?? 0);
      } else {
        setUserEmail("Belum login");
        setDisplayName("Tamu");
      }
    } catch (err) {
      console.error("Gagal memuat profil:", err);
    }
  }, []);

  useEffect(() => {
    const savedSfx = localStorage.getItem("rupitrack_sfx_enabled");
    const savedNotif = localStorage.getItem("rupitrack_notif_enabled");

    if (savedSfx !== null) setSfxEnabled(savedSfx === "true");
    if (savedNotif !== null) setNotifEnabled(savedNotif === "true");
    setHasPin(isPinConfigured());

    loadProfileData();
  }, [loadProfileData]);

  const handleSelectPersona = async (id: PersonaId, name: string) => {
    await setPersona(id);
    if (sfxEnabled) playSoftBeep();
    showToast(`Persona "${name}" aktif!`);
  };

  const fetchAllTransactions = async (): Promise<ExportTx[]> => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) throw new Error("Silakan login dulu untuk export data.");

    const { data, error } = await supabase
      .from("transactions")
      .select(
        "transaction_date, type, amount, voucher_saved, merchant, note, source, categories(name)"
      )
      .eq("user_id", user.id)
      .order("transaction_date", { ascending: false });

    if (error) throw new Error(error.message);
    return (data as unknown as ExportTx[]) ?? [];
  };

  const handleExportPdf = async () => {
    setExporting(true);
    try {
      const rows = await fetchAllTransactions();
      if (rows.length === 0) {
        showToast("Belum ada transaksi untuk dibuat PDF.");
        return;
      }

      const totalIncome = rows
        .filter((r) => r.type === "income")
        .reduce((acc, r) => acc + Number(r.amount), 0);
      const totalExpense = rows
        .filter((r) => r.type === "expense")
        .reduce((acc, r) => acc + Number(r.amount), 0);
      const totalVoucher = rows.reduce(
        (acc, r) => acc + Number(r.voucher_saved ?? 0),
        0
      );
      const printedDate = new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(new Date());

      const rowsHtml = rows
        .map((r) => {
          const isIncome = r.type === "income";
          const isTransfer = r.type === "transfer";
          const amountColor = isIncome
            ? "#16A34A"
            : isTransfer
            ? "#64748B"
            : "#1E293B";
          const prefix = isIncome ? "+ " : isTransfer ? "" : "- ";
          const badgeBg = isIncome ? "#ECFDF5" : persona.accentSoft;
          const badgeText = isIncome ? "#059669" : persona.accentText;
          const catName = r.categories?.name || "Umum";
          const noteText = (r.note || r.merchant || "Transaksi")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");

          return `
            <tr>
              <td style="color:#64748B;white-space:nowrap;">${r.transaction_date?.slice(0, 10) || "-"}</td>
              <td>
                <div style="font-weight:700;color:#1E293B;">${noteText}</div>
                ${r.merchant ? `<div style="font-size:11px;color:#94A3B8;">${r.merchant.replace(/</g, "&lt;")}</div>` : ""}
              </td>
              <td>
                <span style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:700;background:${badgeBg};color:${badgeText};">
                  ${catName}
                </span>
              </td>
              <td style="text-align:right;font-weight:800;color:${amountColor};font-variant-numeric:tabular-nums;white-space:nowrap;">
                ${prefix}${formatRupiah(Number(r.amount))}
              </td>
            </tr>
          `;
        })
        .join("");

      const printWindow = window.open("", "_blank");
      if (!printWindow) {
        showToast("Izinkan pop-up browser untuk membuka PDF.");
        return;
      }

      printWindow.document.write(`
        <!DOCTYPE html>
        <html lang="id">
        <head>
          <meta charset="UTF-8" />
          <title>Laporan Keuangan RupiTrack - ${displayName}</title>
          <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap" rel="stylesheet">
          <style>
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body {
              font-family: 'Plus Jakarta Sans', -apple-system, sans-serif;
              background: ${persona.bg};
              color: #1E293B;
              padding: 32px 24px;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .container { max-width: 780px; margin: 0 auto; }
            .hero {
              background: linear-gradient(135deg, ${persona.heroFrom} 0%, ${persona.heroTo} 100%);
              border-radius: 24px;
              padding: 24px 28px;
              color: #FFFFFF;
              display: flex;
              justify-content: space-between;
              align-items: center;
              margin-bottom: 20px;
            }
            .summary-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 20px; }
            .card { background: #FFFFFF; border-radius: 20px; padding: 16px 18px; }
            .card-label { font-size: 11px; font-weight: 700; color: #64748B; text-transform: uppercase; }
            .card-value { font-size: 20px; font-weight: 800; margin-top: 6px; font-variant-numeric: tabular-nums; }
            .table-card { background: #FFFFFF; border-radius: 24px; padding: 20px 22px; }
            table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 12px; }
            th { text-align: left; font-size: 10px; font-weight: 800; text-transform: uppercase; color: #94A3B8; padding: 0 8px 10px 8px; border-bottom: 1px solid #F1F5F9; }
            td { padding: 12px 8px; border-bottom: 1px solid #F8FAFC; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="hero">
              <div>
                <div style="font-size:24px;font-weight:800;">RupiTrack</div>
                <div style="font-size:12px;opacity:0.92;margin-top:4px;">${persona.name} • ${displayName} (${userEmail})</div>
                <div style="font-size:12px;opacity:0.92;">Dicetak ${printedDate} • Streak: ${streakDays} Hari 🔥</div>
              </div>
              <div style="background:rgba(255,255,255,0.25);border-radius:18px;padding:10px 14px;text-align:center;">
                <div style="font-size:28px;">${persona.mascotEmoji}</div>
                <div style="font-size:10px;font-weight:800;letter-spacing:0.08em;">${persona.mascotLabel}</div>
              </div>
            </div>
            <div class="summary-grid">
              <div class="card"><div class="card-label">Total Pemasukan</div><div class="card-value" style="color:#16A34A;">${formatRupiah(totalIncome)}</div></div>
              <div class="card"><div class="card-label">Total Pengeluaran</div><div class="card-value">${formatRupiah(totalExpense)}</div></div>
              <div class="card" style="background:${persona.accentSoft};"><div class="card-label" style="color:${persona.accentText};">Hemat Voucher</div><div class="card-value" style="color:${persona.accent};">${formatRupiah(totalVoucher)}</div></div>
            </div>
            <div class="table-card">
              <div style="font-size:14px;font-weight:800;">Rincian Transaksi (${rows.length})</div>
              <table>
                <thead><tr><th>Tanggal</th><th>Catatan</th><th>Kategori</th><th style="text-align:right;">Nominal</th></tr></thead>
                <tbody>${rowsHtml}</tbody>
              </table>
            </div>
          </div>
          <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 400); };</script>
        </body>
        </html>
      `);
      printWindow.document.close();

      if (sfxEnabled) playSoftBeep();
      showToast("Laporan PDF siap disimpan!");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Gagal membuat PDF.");
    } finally {
      setExporting(false);
    }
  };

  const handleExportExcelCsv = async () => {
    setExporting(true);
    try {
      const rows = await fetchAllTransactions();
      if (rows.length === 0) {
        showToast("Belum ada transaksi untuk diunduh.");
        return;
      }

      const headers = [
        "Tanggal",
        "Tipe",
        "Kategori",
        "Catatan",
        "Merchant",
        "Nominal (Rp)",
        "Hemat Voucher (Rp)",
        "Sumber",
      ];

      const escapeCsv = (val: string | number | null | undefined) =>
        `"${String(val ?? "").replace(/"/g, '""')}"`;

      const csvBody = rows
        .map((r) =>
          [
            r.transaction_date?.slice(0, 10) || "",
            r.type,
            r.categories?.name || "Umum",
            r.note || "",
            r.merchant || "",
            r.amount,
            r.voucher_saved ?? 0,
            r.source || "manual",
          ]
            .map(escapeCsv)
            .join(",")
        )
        .join("\n");

      const csvContent = "\uFEFF" + headers.join(",") + "\n" + csvBody;
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `rupitrack-transaksi.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      if (sfxEnabled) playSoftBeep();
      showToast(`Berhasil mengunduh ${rows.length} transaksi!`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Gagal export data.");
    } finally {
      setExporting(false);
    }
  };

  const handleCopyForSheets = async () => {
    setExporting(true);
    try {
      const rows = await fetchAllTransactions();
      if (rows.length === 0) {
        showToast("Belum ada transaksi untuk disalin.");
        return;
      }

      const headers = [
        "Tanggal",
        "Tipe",
        "Kategori",
        "Catatan",
        "Merchant",
        "Nominal",
        "Hemat Voucher",
      ];

      const tsvBody = rows
        .map((r) =>
          [
            r.transaction_date?.slice(0, 10) || "",
            r.type,
            r.categories?.name || "Umum",
            r.note || "",
            r.merchant || "",
            r.amount,
            r.voucher_saved ?? 0,
          ].join("\t")
        )
        .join("\n");

      await navigator.clipboard.writeText(headers.join("\t") + "\n" + tsvBody);
      if (sfxEnabled) playSoftBeep();
      showToast(`${rows.length} transaksi disalin! Tinggal tempel di Sheets.`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Gagal menyalin data.");
    } finally {
      setExporting(false);
    }
  };

  const handleToggleSfx = () => {
    const next = !sfxEnabled;
    setSfxEnabled(next);
    localStorage.setItem("rupitrack_sfx_enabled", String(next));
    if (next) playSoftBeep();
    showToast(next ? "Efek suara aktif" : "Efek suara dimatikan");
  };

  const handleToggleNotif = async () => {
    const next = !notifEnabled;
    if (next && typeof window !== "undefined" && "Notification" in window) {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        showToast("Izin notifikasi belum diaktifkan di browser.");
        return;
      }
    }
    setNotifEnabled(next);
    localStorage.setItem("rupitrack_notif_enabled", String(next));
    showToast(next ? "Pengingat streak aktif!" : "Pengingat streak dimatikan");
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError("");
    if (!/^\d{6}$/.test(pinInput)) {
      setPinError("PIN wajib terdiri dari 6 digit angka.");
      return;
    }

    setSavingPin(true);
    try {
      await saveAppPin(pinInput);
      setAppLocked(false);
      setHasPin(true);
      setPinInput("");
      setIsPinModalOpen(false);
      if (sfxEnabled) playSoftBeep();
      showToast("PIN keamanan 6 digit aktif & tersinkron!");
    } catch {
      setPinError("Gagal menyimpan PIN keamanan.");
    } finally {
      setSavingPin(false);
    }
  };

  const handleRemovePin = () => {
    clearAppPin();
    setAppLocked(false);
    setHasPin(false);
    setIsPinModalOpen(false);
    showToast("PIN keamanan telah dinonaktifkan.");
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      clearAppPin();
      setAppLocked(false);
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push("/login");
      router.refresh();
    } catch (err) {
      console.error("Gagal logout:", err);
      showToast("Gagal keluar akun.");
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <main
      style={{ backgroundColor: persona.bg }}
      className="min-h-screen px-4 pt-6 pb-28 text-[#1E293B] transition-colors duration-300"
    >
      {toast && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 bg-[#1E293B] text-white text-xs font-bold px-4 py-2.5 rounded-full shadow-lg flex items-center gap-2 whitespace-nowrap">
          <Check className="w-3.5 h-3.5 text-[#FFC34D] stroke-[3]" />
          <span>{toast}</span>
        </div>
      )}

      <header className="mb-5">
        <h1 className="text-xl font-extrabold tracking-tight">Profil</h1>
      </header>

      <section className="bg-white rounded-3xl p-4 shadow-[0_4px_20px_rgba(30,41,59,0.04)] flex items-center justify-between mb-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <PersonaAvatar
            persona={persona}
            className="w-14 h-14 rounded-full"
            emojiClassName="text-2xl"
          />
          <div className="min-w-0">
            <h2 className="text-base font-extrabold truncate">{displayName}</h2>
            <p className="text-xs text-slate-500 truncate">{userEmail}</p>
            <p
              style={{ color: persona.accent }}
              className="text-[11px] font-semibold mt-0.5"
            >
              {txCount} transaksi tercatat
            </p>
          </div>
        </div>
        <div
          style={{
            backgroundColor: persona.accentSoft,
            color: persona.accentText,
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold shrink-0"
        >
          <Flame className="w-3.5 h-3.5" />
          <span>{streakDays} Hari</span>
        </div>
      </section>

      <section className="bg-white rounded-3xl p-4 shadow-[0_4px_20px_rgba(30,41,59,0.04)] mb-4">
        <div className="flex items-center gap-2 mb-3">
          <Palette className="w-4 h-4" style={{ color: persona.accent }} />
          <p className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
            Pilih Persona & Tema
          </p>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {PERSONA_LIST.map((p) => {
            const active = personaId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => handleSelectPersona(p.id, p.name)}
                style={{
                  backgroundColor: active ? p.accentSoft : "#F8FAFC",
                  borderColor: active ? p.accent : "transparent",
                }}
                className="relative rounded-2xl p-3 border-2 text-left transition-all active:scale-95"
              >
                {active && (
                  <span
                    style={{ backgroundColor: p.accent }}
                    className="absolute top-2.5 right-2.5 w-5 h-5 rounded-full text-white flex items-center justify-center shadow-sm z-10"
                  >
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                )}
                <PersonaAvatar
                  persona={p}
                  className="w-10 h-10 rounded-xl mb-2"
                  emojiClassName="text-xl"
                />
                <p className="text-xs font-extrabold text-slate-800 leading-tight">
                  {p.name}
                </p>
                <p className="text-[10px] font-medium text-slate-500 mt-0.5">
                  {p.tagline}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      <section className="bg-white rounded-3xl p-2 shadow-[0_4px_20px_rgba(30,41,59,0.04)] mb-4">
        <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-3 pt-2 pb-1">
          Laporan & Data
        </p>

        <button
          type="button"
          onClick={handleExportPdf}
          disabled={exporting}
          className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-slate-50 active:scale-[0.99] transition-all disabled:opacity-60"
        >
          <div className="flex items-center gap-3">
            <div
              style={{
                backgroundColor: persona.accentSoft,
                color: persona.accent,
              }}
              className="w-9 h-9 rounded-xl flex items-center justify-center"
            >
              {exporting ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <FileText className="w-5 h-5" />
              )}
            </div>
            <div className="text-left">
              <p className="text-sm font-bold">Download Laporan PDF</p>
              <p className="text-[11px] text-slate-400">
                Sesuai tema {persona.name}
              </p>
            </div>
          </div>
          <Download className="w-4 h-4 text-slate-300" />
        </button>

        <button
          type="button"
          onClick={handleExportExcelCsv}
          disabled={exporting}
          className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-slate-50 active:scale-[0.99] transition-all disabled:opacity-60"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              {exporting ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-5 h-5" />
              )}
            </div>
            <div className="text-left">
              <p className="text-sm font-bold">Export Excel / CSV</p>
              <p className="text-[11px] text-slate-400">
                Unduh seluruh rekap transaksi (.csv)
              </p>
            </div>
          </div>
          <Download className="w-4 h-4 text-slate-300" />
        </button>

        <button
          type="button"
          onClick={handleCopyForSheets}
          disabled={exporting}
          className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-slate-50 active:scale-[0.99] transition-all disabled:opacity-60"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Copy className="w-4 h-4" />
            </div>
            <div className="text-left">
              <p className="text-sm font-bold">Salin untuk Google Sheets</p>
              <p className="text-[11px] text-slate-400">
                Format TSV siap tempel otomatis
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-300" />
        </button>
      </section>

      <section className="bg-white rounded-3xl p-2 shadow-[0_4px_20px_rgba(30,41,59,0.04)] mb-4">
        <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-3 pt-2 pb-1">
          Preferensi & Bantuan
        </p>

        <div className="flex items-center justify-between p-3">
          <div className="flex items-center gap-3">
            <div
              style={{
                backgroundColor: persona.accentSoft,
                color: persona.accent,
              }}
              className="w-9 h-9 rounded-xl flex items-center justify-center"
            >
              <Volume2 className="w-5 h-5" />
            </div>
            <span className="text-sm font-bold">Efek Suara (SFX)</span>
          </div>
          <button
            type="button"
            onClick={handleToggleSfx}
            aria-label="Toggle Efek Suara"
            style={{
              backgroundColor: sfxEnabled ? persona.accent : "#E2E8F0",
            }}
            className="w-11 h-6 rounded-full transition-colors p-0.5"
          >
            <div
              className={`w-5 h-5 bg-white rounded-full shadow-sm transition-transform ${
                sfxEnabled ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between p-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-purple-50 text-[#8E6CEF] flex items-center justify-center">
              <Bell className="w-5 h-5" />
            </div>
            <span className="text-sm font-bold">Pengingat Streak</span>
          </div>
          <button
            type="button"
            onClick={handleToggleNotif}
            aria-label="Toggle Pengingat Streak"
            style={{
              backgroundColor: notifEnabled ? persona.accent : "#E2E8F0",
            }}
            className="w-11 h-6 rounded-full transition-colors p-0.5"
          >
            <div
              className={`w-5 h-5 bg-white rounded-full shadow-sm transition-transform ${
                notifEnabled ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setPinError("");
            setPinInput("");
            setIsPinModalOpen(true);
          }}
          className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-slate-50 active:scale-[0.99] transition-all"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="text-left">
              <p className="text-sm font-bold">Keamanan & PIN</p>
              <p className="text-[11px] text-slate-400">
                {hasPin ? "PIN 6 digit aktif" : "Belum diatur"}
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-300" />
        </button>

        <button
          type="button"
          onClick={() => setIsFeedbackOpen(true)}
          className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-slate-50 active:scale-[0.99] transition-all"
        >
          <div className="flex items-center gap-3">
            <div
              style={{
                backgroundColor: persona.accentSoft,
                color: persona.accent,
              }}
              className="w-9 h-9 rounded-xl flex items-center justify-center"
            >
              <MessageSquarePlus className="w-5 h-5" />
            </div>
            <div className="text-left">
              <p className="text-sm font-bold">Kirim Masukan / Lapor Bug</p>
              <p className="text-[11px] text-slate-400">
                Saran fitur atau kendala aplikasi
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-300" />
        </button>
      </section>

      <button
        type="button"
        onClick={handleLogout}
        disabled={loggingOut}
        className="w-full bg-white rounded-3xl p-4 shadow-[0_4px_20px_rgba(30,41,59,0.04)] flex items-center justify-center gap-2 text-sm font-bold text-rose-500 active:scale-[0.99] transition-transform disabled:opacity-60"
      >
        {loggingOut ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <LogOut className="w-4 h-4" />
        )}
        <span>{loggingOut ? "Keluar..." : "Keluar Akun"}</span>
      </button>

      {isPinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-slate-900/40 backdrop-blur-[2px] lg:p-4">
          <div
            style={{ backgroundColor: persona.bg }}
            className="w-full max-w-md rounded-t-3xl lg:rounded-3xl p-5 pb-8 lg:pb-6 shadow-2xl"
          >
            <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-4 lg:hidden" />
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4" style={{ color: persona.accent }} />
                <h2 className="text-base font-extrabold text-[#1E293B]">
                  {hasPin ? "Ubah PIN Keamanan" : "Buat PIN Keamanan"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsPinModalOpen(false)}
                className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-slate-500 shadow-sm"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePin} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1 px-1">
                  Masukkan 6 Digit PIN
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pinInput}
                  onChange={(e) =>
                    setPinInput(e.target.value.replace(/[^0-9]/g, ""))
                  }
                  placeholder="••••••"
                  className="w-full bg-white rounded-2xl px-4 py-3.5 text-center text-2xl font-extrabold tracking-[0.5em] shadow-sm focus:outline-none"
                />
              </div>

              {pinError && (
                <p className="text-xs font-semibold text-rose-500 bg-rose-50 p-3 rounded-xl">
                  {pinError}
                </p>
              )}

              <button
                type="submit"
                disabled={savingPin}
                className="w-full py-3.5 rounded-full bg-[#1E293B] text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-md active:scale-[0.98] transition-all disabled:opacity-60"
              >
                {savingPin ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#FFC34D]" />
                ) : (
                  <Check className="w-4 h-4 text-[#FFC34D] stroke-[3]" />
                )}
                <span>{savingPin ? "Menyimpan..." : "Simpan PIN"}</span>
              </button>

              {hasPin && (
                <button
                  type="button"
                  onClick={handleRemovePin}
                  className="w-full py-3 rounded-full bg-rose-50 text-rose-600 text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Nonaktifkan PIN</span>
                </button>
              )}
            </form>
          </div>
        </div>
      )}

      <FeedbackSheet
        open={isFeedbackOpen}
        onClose={() => setIsFeedbackOpen(false)}
        onSubmitted={(msg) => {
          if (sfxEnabled) playSoftBeep();
          showToast(msg);
        }}
      />

      <BottomNav onTransactionSaved={() => loadProfileData()} />
    </main>
  );
}