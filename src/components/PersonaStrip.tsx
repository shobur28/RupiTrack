"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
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
  Loader2,
  Copy,
  Palette,
  MessageSquarePlus,
} from "lucide-react";
import BottomNav from "@/components/BottomNav";
import FeedbackSheet from "@/components/FeedbackSheet";
import PinSetupModal from "@/components/PinSetupModal";
import { usePersona } from "@/components/PersonaProvider";
import {
  DEFAULT_PERSONA,
  PERSONAS,
  PERSONA_LIST,
  type PersonaConfig,
  type PersonaId,
} from "@/lib/personas";
import { createClient } from "@/lib/supabase";
import { getStreak, getWallets } from "@/lib/transactions";
import {
  APP_LOCK_EVENT,
  isPinConfigured,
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
  wallet_id?: string | null;
  wallet_name?: string;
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
        backgroundColor: persona.heroFrom,
        backgroundImage: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
        color: persona.heroText,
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

function PersonaStripInline({
  selectedId,
  onSelect,
}: {
  selectedId: PersonaId;
  onSelect: (persona: PersonaConfig) => void;
}) {
  return (
    <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1">
      {PERSONA_LIST.map((p) => {
        const isActive = p.id === selectedId;
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => onSelect(p)}
            style={{
              backgroundColor: p.heroFrom,
              backgroundImage: `linear-gradient(145deg, ${p.heroFrom} 0%, ${p.heroTo} 100%)`,
              color: p.heroText,
              boxShadow: isActive
                ? `0 10px 24px -4px ${p.accent}88, 0 0 0 2.5px #FFFFFF, 0 0 0 4.5px ${p.accent}`
                : "0 6px 16px -4px rgba(15, 23, 42, 0.22)",
            }}
            className={`relative shrink-0 w-[126px] p-3 rounded-2xl text-left transition-all duration-200 active:scale-95 ${
              isActive ? "-translate-y-0.5" : "opacity-90 hover:opacity-100"
            }`}
          >
            {isActive && (
              <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-white text-slate-900 flex items-center justify-center shadow">
                <Check className="w-3 h-3 stroke-[3]" />
              </span>
            )}

            <PersonaAvatar
              persona={p}
              className="w-11 h-11 rounded-xl mb-2"
              emojiClassName="text-2xl"
            />

            <p className="text-xs font-extrabold tracking-tight leading-tight truncate">
              {p.name}
            </p>
            <p className="text-[10px] font-medium opacity-90 line-clamp-1 mt-0.5">
              {p.tagline}
            </p>
          </button>
        );
      })}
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
  const { personaId, persona, setPersona, isLocked } = usePersona();

  const activePersona: PersonaConfig = useMemo(
    () =>
      persona ??
      (personaId && personaId in PERSONAS ? PERSONAS[personaId] : DEFAULT_PERSONA),
    [persona, personaId]
  );
  const isDark = Boolean(activePersona.isDark);

  const [userId, setUserId] = useState<string | null>(null);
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
        setUserId(user.id);
        setUserEmail(user.email || "-");
        const metaName =
          user.user_metadata?.full_name ||
          user.email?.split("@")[0] ||
          "Pengguna";
        setDisplayName(metaName.charAt(0).toUpperCase() + metaName.slice(1));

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
        setUserId(null);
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

    const syncPin = () => setHasPin(isPinConfigured());
    window.addEventListener(APP_LOCK_EVENT, syncPin);

    void loadProfileData();
    return () => window.removeEventListener(APP_LOCK_EVENT, syncPin);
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

    const [txRes, wallets] = await Promise.all([
      supabase
        .from("transactions")
        .select(
          "transaction_date, type, amount, voucher_saved, merchant, note, source, wallet_id, categories(name)"
        )
        .eq("user_id", user.id)
        .order("transaction_date", { ascending: false }),
      getWallets(),
    ]);

    if (txRes.error) throw new Error(txRes.error.message);

    const walletMap = new Map<string, string>();
    for (const w of wallets) {
      walletMap.set(String(w.id), String(w.name || "Dompet"));
    }

    const rows = (txRes.data as unknown as ExportTx[]) ?? [];
    return rows.map((r) => ({
      ...r,
      wallet_name:
        (r.wallet_id && walletMap.get(r.wallet_id)) ||
        wallets[0]?.name ||
        "-",
    }));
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
          const badgeBg = isIncome ? "#ECFDF5" : activePersona.accentSoft;
          const badgeText = isIncome ? "#059669" : activePersona.accentText;
          const catName = r.categories?.name || "Umum";
          const walletName = (r.wallet_name || "-")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");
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
              <td style="color:#475569;font-weight:600;white-space:nowrap;">${walletName}</td>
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
              background: ${activePersona.bg};
              color: #1E293B;
              padding: 32px 24px;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .container { max-width: 820px; margin: 0 auto; }
            .hero {
              background: linear-gradient(135deg, ${activePersona.heroFrom} 0%, ${activePersona.heroTo} 100%);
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
                <div style="font-size:12px;opacity:0.92;margin-top:4px;">${activePersona.name} • ${displayName} (${userEmail})</div>
                <div style="font-size:12px;opacity:0.92;">Dicetak ${printedDate} • Streak: ${streakDays} Hari 🔥</div>
              </div>
              <div style="background:rgba(255,255,255,0.25);border-radius:18px;padding:10px 14px;text-align:center;">
                <div style="font-size:28px;">${activePersona.mascotEmoji}</div>
                <div style="font-size:10px;font-weight:800;letter-spacing:0.08em;">${activePersona.name.toUpperCase()}</div>
              </div>
            </div>
            <div class="summary-grid">
              <div class="card"><div class="card-label">Total Pemasukan</div><div class="card-value" style="color:#16A34A;">${formatRupiah(totalIncome)}</div></div>
              <div class="card"><div class="card-label">Total Pengeluaran</div><div class="card-value">${formatRupiah(totalExpense)}</div></div>
              <div class="card" style="background:${activePersona.accentSoft};"><div class="card-label" style="color:${activePersona.accentText};">Hemat Voucher</div><div class="card-value" style="color:${activePersona.accent};">${formatRupiah(totalVoucher)}</div></div>
            </div>
            <div class="table-card">
              <div style="font-size:14px;font-weight:800;">Rincian Transaksi (${rows.length})</div>
              <table>
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Catatan</th>
                    <th>Kategori</th>
                    <th>Sumber Dana</th>
                    <th style="text-align:right;">Nominal</th>
                  </tr>
                </thead>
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
        "Sumber Dana",
        "Catatan",
        "Merchant",
        "Nominal (Rp)",
        "Hemat Voucher (Rp)",
        "Sumber Input",
      ];

      const escapeCsv = (val: string | number | null | undefined) =>
        `"${String(val ?? "").replace(/"/g, '""')}"`;

      const csvBody = rows
        .map((r) =>
          [
            r.transaction_date?.slice(0, 10) || "",
            r.type,
            r.categories?.name || "Umum",
            r.wallet_name || "-",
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
        "Sumber Dana",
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
            r.wallet_name || "-",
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

  const handleDisablePin = () => {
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

  const cardStyle: React.CSSProperties = {
    backgroundColor: activePersona.surface,
    borderColor: activePersona.border,
    color: activePersona.textPrimary,
    boxShadow: isDark
      ? "0 10px 30px rgba(0, 0, 0, 0.35)"
      : "0 4px 20px rgba(30, 41, 59, 0.05)",
  };

  const hoverBg = isDark ? "hover:bg-white/5" : "hover:bg-slate-50";

  return (
    <main
      aria-hidden={isLocked}
      style={{
        backgroundColor: activePersona.bg,
        color: activePersona.textPrimary,
      }}
      className={`min-h-screen px-4 pt-6 pb-28 transition-colors duration-300 ${
        isLocked ? "pointer-events-none select-none" : ""
      }`}
    >
      {toast && (
        <div
          style={{
            backgroundColor: isDark ? activePersona.surfaceElevated : "#1E293B",
            borderColor: activePersona.border,
            color: "#FFFFFF",
          }}
          className="fixed top-5 left-1/2 -translate-x-1/2 z-50 text-xs font-bold px-4 py-2.5 rounded-full shadow-lg border flex items-center gap-2 whitespace-nowrap"
        >
          <Check className="w-3.5 h-3.5 text-[#FFC34D] stroke-[3]" />
          <span>{toast}</span>
        </div>
      )}

      <header className="mb-5 flex items-center justify-between">
        <h1 className="text-xl font-extrabold tracking-tight">Profil</h1>
        <span
          style={{
            backgroundColor: activePersona.accentSoft,
            color: activePersona.accentText,
            borderColor: activePersona.border,
          }}
          className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full border"
        >
          {activePersona.name}
        </span>
      </header>

      <section
        style={cardStyle}
        className="rounded-3xl p-4 border flex items-center justify-between mb-4"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <PersonaAvatar
            persona={activePersona}
            className="w-14 h-14 rounded-full"
            emojiClassName="text-2xl"
          />
          <div className="min-w-0">
            <h2 className="text-base font-extrabold truncate">{displayName}</h2>
            <p
              style={{ color: activePersona.textSecondary }}
              className="text-xs truncate"
            >
              {userEmail}
            </p>
            <p
              style={{ color: activePersona.accent }}
              className="text-[11px] font-semibold mt-0.5"
            >
              {txCount} transaksi tercatat
            </p>
          </div>
        </div>
        <div
          style={{
            backgroundColor: activePersona.accentSoft,
            color: activePersona.accentText,
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold shrink-0"
        >
          <Flame className="w-3.5 h-3.5" />
          <span>{streakDays} Hari</span>
        </div>
      </section>

      <section style={cardStyle} className="rounded-3xl p-4 border mb-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Palette
              className="w-4 h-4"
              style={{ color: activePersona.accent }}
            />
            <p className="text-xs font-extrabold uppercase tracking-wider">
              Pilih Persona & Tema
            </p>
          </div>
          <span
            style={{ color: activePersona.textMuted }}
            className="text-[10px] font-bold"
          >
            {PERSONA_LIST.length} Tema
          </span>
        </div>

        <PersonaStripInline
          selectedId={personaId}
          onSelect={(p) => void handleSelectPersona(p.id, p.name)}
        />
      </section>

      <section style={cardStyle} className="rounded-3xl p-2 border mb-4">
        <p
          style={{ color: activePersona.textMuted }}
          className="text-[11px] font-bold uppercase tracking-wider px-3 pt-2 pb-1"
        >
          Laporan & Data
        </p>

        <button
          type="button"
          onClick={() => void handleExportPdf()}
          disabled={exporting}
          className={`w-full flex items-center justify-between p-3 rounded-2xl ${hoverBg} active:scale-[0.99] transition-all disabled:opacity-60`}
        >
          <div className="flex items-center gap-3">
            <div
              style={{
                backgroundColor: activePersona.accentSoft,
                color: activePersona.accent,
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
              <p
                style={{ color: activePersona.textSecondary }}
                className="text-[11px]"
              >
                Sesuai tema {activePersona.name}
              </p>
            </div>
          </div>
          <Download
            className="w-4 h-4"
            style={{ color: activePersona.textMuted }}
          />
        </button>

        <button
          type="button"
          onClick={() => void handleExportExcelCsv()}
          disabled={exporting}
          className={`w-full flex items-center justify-between p-3 rounded-2xl ${hoverBg} active:scale-[0.99] transition-all disabled:opacity-60`}
        >
          <div className="flex items-center gap-3">
            <div
              style={{
                backgroundColor: isDark ? "rgba(16,185,129,0.16)" : "#ECFDF5",
                color: isDark ? "#34D399" : "#059669",
              }}
              className="w-9 h-9 rounded-xl flex items-center justify-center"
            >
              {exporting ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-5 h-5" />
              )}
            </div>
            <div className="text-left">
              <p className="text-sm font-bold">Export Excel / CSV</p>
              <p
                style={{ color: activePersona.textSecondary }}
                className="text-[11px]"
              >
                Unduh seluruh rekap transaksi (.csv)
              </p>
            </div>
          </div>
          <Download
            className="w-4 h-4"
            style={{ color: activePersona.textMuted }}
          />
        </button>

        <button
          type="button"
          onClick={() => void handleCopyForSheets()}
          disabled={exporting}
          className={`w-full flex items-center justify-between p-3 rounded-2xl ${hoverBg} active:scale-[0.99] transition-all disabled:opacity-60`}
        >
          <div className="flex items-center gap-3">
            <div
              style={{
                backgroundColor: isDark ? "rgba(59,130,246,0.16)" : "#EFF6FF",
                color: isDark ? "#60A5FA" : "#2563EB",
              }}
              className="w-9 h-9 rounded-xl flex items-center justify-center"
            >
              <Copy className="w-4 h-4" />
            </div>
            <div className="text-left">
              <p className="text-sm font-bold">Salin untuk Google Sheets</p>
              <p
                style={{ color: activePersona.textSecondary }}
                className="text-[11px]"
              >
                Format TSV siap tempel otomatis
              </p>
            </div>
          </div>
          <ChevronRight
            className="w-4 h-4"
            style={{ color: activePersona.textMuted }}
          />
        </button>
      </section>

      <section style={cardStyle} className="rounded-3xl p-2 border mb-4">
        <p
          style={{ color: activePersona.textMuted }}
          className="text-[11px] font-bold uppercase tracking-wider px-3 pt-2 pb-1"
        >
          Preferensi & Bantuan
        </p>

        <div className="flex items-center justify-between p-3">
          <div className="flex items-center gap-3">
            <div
              style={{
                backgroundColor: activePersona.accentSoft,
                color: activePersona.accent,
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
              backgroundColor: sfxEnabled
                ? activePersona.accent
                : isDark
                  ? "#334155"
                  : "#E2E8F0",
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
            <div
              style={{
                backgroundColor: isDark ? "rgba(142,108,239,0.18)" : "#F5F3FF",
                color: isDark ? "#A78BFA" : "#8E6CEF",
              }}
              className="w-9 h-9 rounded-xl flex items-center justify-center"
            >
              <Bell className="w-5 h-5" />
            </div>
            <span className="text-sm font-bold">Pengingat Streak</span>
          </div>
          <button
            type="button"
            onClick={() => void handleToggleNotif()}
            aria-label="Toggle Pengingat Streak"
            style={{
              backgroundColor: notifEnabled
                ? activePersona.accent
                : isDark
                  ? "#334155"
                  : "#E2E8F0",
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
          onClick={() => setIsPinModalOpen(true)}
          className={`w-full flex items-center justify-between p-3 rounded-2xl ${hoverBg} active:scale-[0.99] transition-all`}
        >
          <div className="flex items-center gap-3">
            <div
              style={{
                backgroundColor: activePersona.surfaceElevated,
                color: activePersona.textSecondary,
              }}
              className="w-9 h-9 rounded-xl flex items-center justify-center"
            >
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="text-left">
              <p className="text-sm font-bold">Keamanan & PIN</p>
              <p
                style={{ color: activePersona.textSecondary }}
                className="text-[11px]"
              >
                {hasPin
                  ? "PIN 6 digit aktif • Ketuk untuk ubah"
                  : "Belum diatur"}
              </p>
            </div>
          </div>
          <ChevronRight
            className="w-4 h-4"
            style={{ color: activePersona.textMuted }}
          />
        </button>

        <button
          type="button"
          onClick={() => setIsFeedbackOpen(true)}
          className={`w-full flex items-center justify-between p-3 rounded-2xl ${hoverBg} active:scale-[0.99] transition-all`}
        >
          <div className="flex items-center gap-3">
            <div
              style={{
                backgroundColor: activePersona.accentSoft,
                color: activePersona.accent,
              }}
              className="w-9 h-9 rounded-xl flex items-center justify-center"
            >
              <MessageSquarePlus className="w-5 h-5" />
            </div>
            <div className="text-left">
              <p className="text-sm font-bold">Kirim Masukan / Lapor Bug</p>
              <p
                style={{ color: activePersona.textSecondary }}
                className="text-[11px]"
              >
                Saran fitur atau kendala aplikasi
              </p>
            </div>
          </div>
          <ChevronRight
            className="w-4 h-4"
            style={{ color: activePersona.textMuted }}
          />
        </button>
      </section>

      <button
        type="button"
        onClick={() => void handleLogout()}
        disabled={loggingOut}
        style={cardStyle}
        className="w-full rounded-3xl p-4 border flex items-center justify-center gap-2 text-sm font-bold text-rose-500 active:scale-[0.99] transition-transform disabled:opacity-60"
      >
        {loggingOut ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <LogOut className="w-4 h-4" />
        )}
        <span>{loggingOut ? "Keluar..." : "Keluar Akun"}</span>
      </button>

      <PinSetupModal
        open={isPinModalOpen}
        mode={hasPin ? "change" : "create"}
        userId={userId}
        allowSkip={false}
        accentColor={activePersona.accent}
        bgColor={activePersona.bg}
        onClose={() => setIsPinModalOpen(false)}
        onSuccess={() => {
          setHasPin(true);
          if (sfxEnabled) playSoftBeep();
          showToast(
            hasPin
              ? "PIN keamanan berhasil diperbarui!"
              : "PIN keamanan 6 digit aktif & tersinkron!"
          );
        }}
        onDisable={hasPin ? handleDisablePin : undefined}
      />

      <FeedbackSheet
        open={isFeedbackOpen}
        onClose={() => setIsFeedbackOpen(false)}
        onSubmitted={(msg) => {
          if (sfxEnabled) playSoftBeep();
          showToast(msg);
        }}
      />

      <BottomNav
        accentColor={activePersona.accent}
        onTransactionSaved={() => void loadProfileData()}
      />
    </main>
  );
}