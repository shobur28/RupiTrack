"use client";

import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Mic,
  MicOff,
  Camera,
  Keyboard,
  Sparkles,
  Check,
  Loader2,
  ChevronRight,
  Wallet,
} from "lucide-react";
import confetti from "canvas-confetti";
import imageCompression from "browser-image-compression";
import { getWallets } from "@/lib/transactions";
import { usePersona } from "@/components/PersonaProvider";
import { DEFAULT_PERSONA, PERSONAS } from "@/lib/personas";
import CategoryPicker, { DEFAULT_CATEGORIES } from "@/components/CategoryPicker";
import CatatSoundToggle from "@/components/CatatSoundToggle";
import ReceiptScanPicker from "@/components/ReceiptScanPicker";
import { playCatatSound } from "@/lib/catatSound";

interface CatatSheetProps {
  open: boolean;
  onClose: () => void;
  onSaved?: (data: ParsedTransaction) => Promise<void> | void;
  initialMode?: "ocr" | "voice" | "manual";
}

export interface ParsedTransaction {
  type: "income" | "expense" | "transfer";
  amount: number;
  note: string;
  category: string;
  merchant?: string;
  voucher_saved?: number;
  source: "voice" | "ocr" | "manual";
  wallet_id?: string;
}

interface WalletOption {
  id: string;
  name: string;
  balance: number;
}

interface SpeechRecognitionEvent extends Event {
  results: {
    [index: number]: {
      [index: number]: {
        transcript: string;
      };
    };
    length: number;
  };
}

interface SpeechRecognitionInstance extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: Event) => void) | null;
  onend: (() => void) | null;
}

const formatRupiah = (amount: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  })
    .format(amount)
    .replace("Rp", "Rp ");

const formatThousandsId = (digitsOnly: string) => {
  const clean = digitsOnly.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (!clean) return "";
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 0,
  }).format(Number(clean));
};

const parseThousandsId = (formatted: string) => {
  const clean = formatted.replace(/\D/g, "");
  return clean ? Number(clean) : 0;
};

const getDefaultCategoryForType = (type: "income" | "expense" | "transfer") => {
  if (type === "income") {
    return (
      DEFAULT_CATEGORIES.find((c) => c.groups.includes("income"))?.label ||
      "Gaji"
    );
  }
  return (
    DEFAULT_CATEGORIES.find((c) => c.groups.includes("expense"))?.label ||
    "Makanan & Minuman"
  );
};

export default function CatatSheet({
  open,
  onClose,
  onSaved,
  initialMode = "ocr",
}: CatatSheetProps) {
  const { personaId, persona: ctxPersona } = usePersona();
  const persona =
    (personaId && personaId in PERSONAS ? PERSONAS[personaId] : ctxPersona) ??
    DEFAULT_PERSONA;
  const activePersonaId = persona.id;
  const isDark = Boolean(persona.isDark);
  const accent = persona.accent;
  const accentSoft = persona.accentSoft;

  // Default menu utama: Scan Struk ("ocr")
  const [mode, setMode] = useState<"ocr" | "voice" | "manual">(initialMode);
  const [voiceText, setVoiceText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<ParsedTransaction | null>(null);
  const [manualAmountInput, setManualAmountInput] = useState("");
  const [error, setError] = useState("");

  // Receipt preview & file state (Kamera & Galeri)
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string | null>(
    null
  );

  // Multi-Dompet state
  const [wallets, setWallets] = useState<WalletOption[]>([]);
  const [selectedWalletId, setSelectedWalletId] = useState<string>("");

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const ocrStageRef = useRef<HTMLDivElement | null>(null);
  const autoScanTokenRef = useRef<string>("");

  const clearReceiptPreview = useCallback(() => {
    autoScanTokenRef.current = "";
    setReceiptFile(null);
    setReceiptPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, []);

  const stopSpeech = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore if already stopped
    }
    setIsListening(false);
  }, []);

  useEffect(() => {
    if (!open) {
      stopSpeech();
      return;
    }
    setMode(initialMode);
    let active = true;
    getWallets()
      .then((list) => {
        if (!active) return;
        const mapped = (list as WalletOption[]) || [];
        setWallets(mapped);
        if (mapped.length > 0) {
          setSelectedWalletId((prev) =>
            mapped.some((w) => w.id === prev) ? prev : mapped[0].id
          );
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [open, initialMode, stopSpeech]);

  useEffect(() => {
    return () => {
      stopSpeech();
      clearReceiptPreview();
    };
  }, [stopSpeech, clearReceiptPreview]);

  const openReceiptPicker = useCallback(() => {
    playCatatSound("tap", { personaId: activePersonaId });
    const inputEl = ocrStageRef.current?.querySelector<HTMLInputElement>(
      'input[type="file"]'
    );
    inputEl?.click();
  }, [activePersonaId]);

  const toggleListening = () => {
    setError("");
    if (isListening) {
      playCatatSound("mic_stop", { personaId: activePersonaId });
      stopSpeech();
      return;
    }

    const SpeechRecognitionAPI =
      (
        window as unknown as {
          SpeechRecognition?: new () => SpeechRecognitionInstance;
          webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
        }
      ).SpeechRecognition ||
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
        }
      ).webkitSpeechRecognition;

    if (!SpeechRecognitionAPI) {
      playCatatSound("error", { personaId: activePersonaId });
      setError(
        "Browser ini belum mendukung Web Speech API. Gunakan Chrome atau Safari."
      );
      return;
    }

    const recognition = new SpeechRecognitionAPI();
    recognition.lang = "id-ID";
    recognition.continuous = false;
    recognition.interimResults = true;

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      setVoiceText(transcript);
    };

    recognition.onerror = () => {
      playCatatSound("error", { personaId: activePersonaId });
      setError(
        "Gagal mengakses mikrofon. Pastikan izin mikrofon browser sudah aktif."
      );
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    playCatatSound("mic_start", { personaId: activePersonaId });
    setIsListening(true);
    recognition.start();
  };

  const handleParseVoice = async () => {
    if (!voiceText.trim() || loading) return;
    playCatatSound("tap", { personaId: activePersonaId });
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/parse-voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: voiceText.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memproses");
      const parsedType: "income" | "expense" | "transfer" =
        data.type === "income" || data.type === "transfer"
          ? data.type
          : "expense";
      const parsedAmount = Number(data.amount) || 0;
      playCatatSound("scan_lock", { personaId: activePersonaId });
      setResult({
        type: parsedType,
        amount: parsedAmount,
        note: data.note || voiceText.trim(),
        category: data.category || getDefaultCategoryForType(parsedType),
        source: "voice",
      });
      setManualAmountInput(
        parsedAmount > 0 ? formatThousandsId(String(parsedAmount)) : ""
      );
    } catch (err: unknown) {
      playCatatSound("error", { personaId: activePersonaId });
      setError(err instanceof Error ? err.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  };

  const handleScanReceiptFile = useCallback(
    async (fileToScan?: File) => {
      const file = fileToScan || receiptFile;
      if (!file) {
        openReceiptPicker();
        return;
      }
      if (loading) return;

      playCatatSound("tap", { personaId: activePersonaId });
      setLoading(true);
      setError("");
      try {
        const compressed = await imageCompression(file, {
          maxSizeMB: 0.6,
          maxWidthOrHeight: 1280,
          useWebWorker: true,
        });
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(String(reader.result || ""));
          reader.onerror = () => reject(new Error("Gagal membaca file gambar"));
          reader.readAsDataURL(compressed);
        });

        const res = await fetch("/api/scan-receipt", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageBase64: base64,
            mimeType: compressed.type || file.type || "image/jpeg",
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Gagal membaca struk");

        const parsedAmount = Number(data.total_amount) || 0;
        playCatatSound("scan_lock", { personaId: activePersonaId });
        setResult({
          type: "expense",
          amount: parsedAmount,
          note: data.note || data.merchant || "Scan Struk",
          merchant: data.merchant,
          voucher_saved: Number(data.voucher_saved) || 0,
          category: data.category || "Belanja",
          source: "ocr",
        });
        setManualAmountInput(
          parsedAmount > 0 ? formatThousandsId(String(parsedAmount)) : ""
        );
      } catch (err: unknown) {
        playCatatSound("error", { personaId: activePersonaId });
        setError(err instanceof Error ? err.message : "Gagal membaca struk");
      } finally {
        setLoading(false);
      }
    },
    [loading, activePersonaId, openReceiptPicker, receiptFile]
  );

  // Otomatis memicu scan AI begitu file struk diambil/dipilih
  const handleSelectReceiptFile = (file: File) => {
    if (loading) return;
    const token = `${file.name}-${file.size}-${file.lastModified}`;
    if (autoScanTokenRef.current === token) return;
    autoScanTokenRef.current = token;

    setError("");
    setReceiptFile(file);
    setReceiptPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
    void handleScanReceiptFile(file);
  };

  const handleSwitchType = (nextType: "expense" | "income") => {
    playCatatSound("tap", { personaId: activePersonaId });
    setResult((prev) => {
      if (!prev) return prev;
      const matchesGroup = DEFAULT_CATEGORIES.some(
        (c) =>
          c.label.toLowerCase() === prev.category.toLowerCase() &&
          c.groups.includes(nextType)
      );
      return {
        ...prev,
        type: nextType,
        category: matchesGroup
          ? prev.category
          : getDefaultCategoryForType(nextType),
      };
    });
  };

  const handleConfirmSave = async () => {
    const activeData =
      result ||
      (mode === "manual"
        ? {
            type: "expense" as const,
            amount: parseThousandsId(manualAmountInput),
            note: "",
            category: getDefaultCategoryForType("expense"),
            source: "manual" as const,
          }
        : null);

    if (!activeData || saving) return;
    setError("");

    const cleanAmount =
      mode === "manual"
        ? parseThousandsId(manualAmountInput)
        : Number(activeData.amount) || 0;

    if (cleanAmount <= 0) {
      playCatatSound("error", { personaId: activePersonaId });
      setError("Nominal transaksi harus lebih dari 0.");
      return;
    }

    setSaving(true);
    try {
      await onSaved?.({
        ...activeData,
        amount: cleanAmount,
        note: activeData.note.trim() || activeData.category,
        wallet_id: selectedWalletId || wallets[0]?.id,
      });
      confetti({
        particleCount: 70,
        spread: 60,
        origin: { y: 0.7 },
        colors: [accent, persona.heroFrom, persona.heroTo, "#FFC34D"],
      });
      setResult(null);
      setManualAmountInput("");
      setVoiceText("");
      clearReceiptPreview();
      onClose();
    } catch (err: unknown) {
      playCatatSound("error", { personaId: activePersonaId });
      setError(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan transaksi ke database."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleClose = () => {
    playCatatSound("tap", { personaId: activePersonaId });
    stopSpeech();
    setError("");
    onClose();
  };

  const isReviewOrManual = Boolean(result) || mode === "manual";
  const currentType = result?.type || "expense";
  const currentCategory =
    result?.category || getDefaultCategoryForType(currentType);
  const currentNote = result?.note || "";

  const sheetSurfaceStyle: React.CSSProperties = useMemo(
    () => ({
      backgroundColor: persona.surface,
      borderColor: persona.border,
      color: persona.textPrimary,
    }),
    [persona.border, persona.surface, persona.textPrimary]
  );

  const elevatedStyle: React.CSSProperties = useMemo(
    () => ({
      backgroundColor: persona.surfaceElevated,
      borderColor: persona.border,
      color: persona.textPrimary,
    }),
    [persona.border, persona.surfaceElevated, persona.textPrimary]
  );

  const heroGradientStyle: React.CSSProperties = useMemo(
    () => ({
      backgroundImage: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
      color: persona.heroText,
    }),
    [persona.heroFrom, persona.heroText, persona.heroTo]
  );

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-slate-950/55 backdrop-blur-[2px] lg:p-4"
        >
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 350, damping: 30 }}
            style={{
              backgroundColor: persona.bg,
              borderColor: persona.border,
              color: persona.textPrimary,
            }}
            className="w-full max-w-md lg:max-w-lg max-h-[88dvh] flex flex-col rounded-t-3xl lg:rounded-3xl border p-5 pb-6 shadow-2xl transition-colors duration-300"
          >
            {/* Grabber */}
            <div
              style={{ backgroundColor: persona.border }}
              className="w-10 h-1 rounded-full mx-auto mb-3 shrink-0 lg:hidden"
            />

            {/* Header (Fixed) */}
            <div className="flex items-center justify-between mb-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  style={{
                    backgroundColor: accentSoft,
                    color: persona.accentText,
                    borderColor: persona.border,
                  }}
                  className="w-8 h-8 rounded-xl border flex items-center justify-center shrink-0"
                >
                  <Sparkles className="w-4 h-4" style={{ color: accent }} />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-extrabold leading-tight truncate">
                    Catat Cepat AI
                  </h2>
                  <p
                    style={{ color: persona.textMuted }}
                    className="text-[10px] font-bold truncate"
                  >
                    {persona.name} · {persona.mascotLabel}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <CatatSoundToggle personaId={activePersonaId} />
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="Tutup Catat Cepat AI"
                  style={sheetSurfaceStyle}
                  className="w-8 h-8 rounded-full border flex items-center justify-center shadow-sm active:scale-95 transition-transform"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Segmented Tab (Fixed, Scan Struk jadi menu utama) */}
            <div
              style={sheetSurfaceStyle}
              className="grid grid-cols-3 gap-1.5 border p-1.5 rounded-2xl shadow-sm mb-3 shrink-0"
            >
              <button
                type="button"
                onClick={() => {
                  playCatatSound("tap", { personaId: activePersonaId });
                  stopSpeech();
                  setMode("ocr");
                  setResult(null);
                  setManualAmountInput("");
                  setError("");
                }}
                style={
                  mode === "ocr"
                    ? heroGradientStyle
                    : { color: persona.textSecondary }
                }
                className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-all ${
                  mode === "ocr" ? "shadow-sm" : "hover:opacity-90"
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Scan Struk</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  playCatatSound("tap", { personaId: activePersonaId });
                  stopSpeech();
                  setMode("voice");
                  setResult(null);
                  setManualAmountInput("");
                  setError("");
                }}
                style={
                  mode === "voice"
                    ? { backgroundColor: accent, color: "#FFFFFF" }
                    : { color: persona.textSecondary }
                }
                className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-all ${
                  mode === "voice" ? "shadow-sm" : "hover:opacity-90"
                }`}
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Suara</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  playCatatSound("tap", { personaId: activePersonaId });
                  stopSpeech();
                  setMode("manual");
                  setError("");
                  setManualAmountInput("");
                  setResult({
                    type: "expense",
                    amount: 0,
                    note: "",
                    category: getDefaultCategoryForType("expense"),
                    source: "manual",
                  });
                }}
                style={
                  mode === "manual"
                    ? {
                        backgroundColor: isDark
                          ? persona.surfaceElevated
                          : "#1E293B",
                        color: "#FFFFFF",
                        borderColor: persona.border,
                      }
                    : { color: persona.textSecondary }
                }
                className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-all ${
                  mode === "manual" ? "shadow-sm border" : "hover:opacity-90"
                }`}
              >
                <Keyboard className="w-3.5 h-3.5" />
                <span>Manual</span>
              </button>
            </div>

            {/* Stage */}
            <div className="min-h-0 overflow-y-auto pr-0.5 flex flex-col gap-2.5">
              {error && (
                <p
                  className={`text-xs font-semibold p-3 rounded-xl shrink-0 border ${
                    isDark
                      ? "text-rose-300 bg-rose-950/60 border-rose-800/60"
                      : "text-rose-600 bg-rose-50 border-rose-200"
                  }`}
                >
                  {error}
                </p>
              )}

              {/* Tab 1: Scan Struk (Auto-generate saat foto dipilih) */}
              {mode === "ocr" && !result && (
                <div ref={ocrStageRef} className="flex flex-col gap-2">
                  <div
                    style={sheetSurfaceStyle}
                    className="rounded-3xl border p-2.5 shadow-sm"
                  >
                    <ReceiptScanPicker
                      personaId={activePersonaId}
                      accentColor={accent}
                      accentSoft={accentSoft}
                      previewUrl={receiptPreviewUrl}
                      scanning={loading}
                      onSelectFile={handleSelectReceiptFile}
                      onClear={clearReceiptPreview}
                    />
                  </div>
                  <p
                    style={{ color: persona.textMuted }}
                    className="text-center text-[11px] font-semibold truncate max-w-[340px] mx-auto"
                  >
                    {loading
                      ? "Memindai & mengekstrak struk otomatis..."
                      : receiptFile
                      ? `File dipilih: ${receiptFile.name}`
                      : "Begitu foto diambil, AI langsung memindai otomatis"}
                  </p>
                </div>
              )}

              {/* Tab 2: Suara */}
              {mode === "voice" && !result && (
                <div className="flex flex-col items-center gap-3 py-1">
                  <div className="flex flex-col items-center pt-1">
                    <motion.button
                      whileTap={{ scale: 0.9 }}
                      type="button"
                      onClick={toggleListening}
                      style={
                        isListening
                          ? undefined
                          : {
                              backgroundColor: accent,
                              boxShadow: `0 0 0 6px ${accentSoft}`,
                            }
                      }
                      className={`w-16 h-16 rounded-full flex items-center justify-center shadow-lg transition-all text-white ${
                        isListening ? "bg-rose-500 ring-8 ring-rose-500/20" : ""
                      }`}
                    >
                      {isListening ? (
                        <MicOff className="w-7 h-7" />
                      ) : (
                        <Mic className="w-7 h-7" />
                      )}
                    </motion.button>

                    {isListening && (
                      <div className="flex items-center justify-center gap-1 h-5 mt-2.5">
                        {[0, 1, 2, 3, 4].map((bar) => (
                          <motion.span
                            key={bar}
                            animate={{ height: [6, 20, 8, 16, 6] }}
                            transition={{
                              duration: 0.8 + bar * 0.1,
                              repeat: Infinity,
                              ease: "easeInOut",
                              delay: bar * 0.08,
                            }}
                            className="w-1.5 rounded-full bg-rose-500"
                          />
                        ))}
                      </div>
                    )}

                    <span
                      style={{ color: persona.textSecondary }}
                      className="text-xs font-semibold mt-2"
                    >
                      {isListening
                        ? "Mendengarkan... klik lagi untuk berhenti"
                        : "Klik ikon mic & mulai bicara"}
                    </span>
                  </div>

                  <textarea
                    value={voiceText}
                    onChange={(e) => setVoiceText(e.target.value)}
                    placeholder='Contoh: "nasi padang 15rb pakai gopay"'
                    rows={3}
                    style={sheetSurfaceStyle}
                    className="w-full rounded-2xl border p-3.5 text-sm placeholder:opacity-55 shadow-sm focus:outline-none resize-none"
                  />
                </div>
              )}

              {/* Panel Review / Manual */}
              {result && (
                <div
                  style={sheetSurfaceStyle}
                  className="rounded-3xl border p-4 shadow-sm space-y-3"
                >
                  {mode === "manual" && (
                    <div
                      style={elevatedStyle}
                      className="grid grid-cols-2 gap-1.5 border p-1 rounded-xl"
                    >
                      <button
                        type="button"
                        onClick={() => handleSwitchType("expense")}
                        style={
                          currentType === "expense"
                            ? {
                                backgroundColor: persona.surface,
                                color: persona.textPrimary,
                              }
                            : { color: persona.textMuted }
                        }
                        className={`py-1.5 rounded-lg text-xs font-bold ${
                          currentType === "expense" ? "shadow-sm" : ""
                        }`}
                      >
                        Pengeluaran
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSwitchType("income")}
                        style={
                          currentType === "income"
                            ? { backgroundColor: "#16A34A", color: "#FFFFFF" }
                            : { color: persona.textMuted }
                        }
                        className={`py-1.5 rounded-lg text-xs font-bold ${
                          currentType === "income" ? "shadow-sm" : ""
                        }`}
                      >
                        Pemasukan
                      </button>
                    </div>
                  )}

                  <div
                    style={{ borderColor: persona.border }}
                    className="flex items-center justify-between border-b pb-3 gap-2"
                  >
                    <div>
                      <p
                        style={{ color: persona.textMuted }}
                        className="text-[11px] font-bold uppercase"
                      >
                        Nominal
                      </p>
                      {mode === "manual" ? (
                        <div className="flex items-baseline gap-1">
                          <span
                            style={{ color: persona.textMuted }}
                            className="text-lg font-extrabold"
                          >
                            Rp
                          </span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={manualAmountInput}
                            onChange={(e) => {
                              const formatted = formatThousandsId(
                                e.target.value
                              );
                              setManualAmountInput(formatted);
                              setResult({
                                ...result,
                                amount: parseThousandsId(formatted),
                              });
                            }}
                            placeholder="0"
                            className="text-2xl font-extrabold bg-transparent tabular-nums w-40 focus:outline-none"
                          />
                        </div>
                      ) : (
                        <p className="text-2xl font-extrabold tabular-nums">
                          {formatRupiah(result.amount)}
                        </p>
                      )}
                    </div>

                    {mode === "manual" ? (
                      <CategoryPicker
                        value={currentCategory}
                        onChange={(nextCat) =>
                          setResult({ ...result, category: nextCat })
                        }
                        direction={
                          currentType === "income" ? "income" : "expense"
                        }
                        accent={accent}
                        accentSoft={accentSoft}
                      />
                    ) : (
                      <span
                        style={{
                          backgroundColor: accentSoft,
                          color: persona.accentText,
                          borderColor: persona.border,
                        }}
                        className="px-3 py-1 rounded-full border text-xs font-bold"
                      >
                        {currentCategory}
                      </span>
                    )}
                  </div>

                  <div className="flex justify-between items-center text-xs gap-2">
                    <span
                      style={{ color: persona.textMuted }}
                      className="font-medium"
                    >
                      Catatan
                    </span>
                    {mode === "manual" ? (
                      <input
                        type="text"
                        value={currentNote}
                        onChange={(e) =>
                          setResult({ ...result, note: e.target.value })
                        }
                        placeholder="Contoh: Beli makan siang"
                        className="font-bold bg-transparent text-right focus:outline-none flex-1"
                      />
                    ) : (
                      <span className="font-bold text-right">
                        {currentNote}
                      </span>
                    )}
                  </div>

                  {/* Multi-Dompet Picker */}
                  {wallets.length > 0 && (
                    <div className="pt-1">
                      <p
                        style={{ color: persona.textMuted }}
                        className="text-[11px] font-bold mb-1.5 flex items-center gap-1"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        <span>
                          {currentType === "income"
                            ? "Masuk ke Dompet"
                            : "Bayar Pakai Dompet"}
                        </span>
                      </p>
                      <div className="flex gap-1.5 overflow-x-auto pb-1">
                        {wallets.map((w) => {
                          const active = selectedWalletId === w.id;
                          return (
                            <button
                              key={w.id}
                              type="button"
                              onClick={() => {
                                playCatatSound("tap", {
                                  personaId: activePersonaId,
                                });
                                setSelectedWalletId(w.id);
                              }}
                              style={
                                active
                                  ? heroGradientStyle
                                  : elevatedStyle
                              }
                              className="px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap border transition-all"
                            >
                              {w.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {result.merchant && (
                    <div className="flex justify-between text-xs">
                      <span
                        style={{ color: persona.textMuted }}
                        className="font-medium"
                      >
                        Merchant
                      </span>
                      <span className="font-bold">{result.merchant}</span>
                    </div>
                  )}

                  {(result.voucher_saved ?? 0) > 0 && (
                    <div
                      style={{
                        backgroundColor: accentSoft,
                        borderColor: persona.border,
                      }}
                      className="flex justify-between text-xs border px-3 py-2 rounded-xl"
                    >
                      <span
                        style={{ color: persona.accentText }}
                        className="font-semibold"
                      >
                        Hemat Voucher
                      </span>
                      <span className="font-extrabold text-emerald-500 tabular-nums">
                        +{formatRupiah(result.voucher_saved || 0)}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer CTA (Fixed) */}
            <div className="pt-3 shrink-0 space-y-1.5">
              {mode === "voice" && !result ? (
                <button
                  type="button"
                  onClick={handleParseVoice}
                  disabled={loading || !voiceText.trim()}
                  style={heroGradientStyle}
                  className="w-full py-3.5 rounded-full text-sm font-extrabold flex items-center justify-center gap-2 shadow-md disabled:opacity-50 active:scale-[0.98] transition-all"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>AI sedang menganalisa...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Proses dengan AI</span>
                    </>
                  )}
                </button>
              ) : isReviewOrManual ? (
                <button
                  type="button"
                  onClick={handleConfirmSave}
                  disabled={saving}
                  style={heroGradientStyle}
                  className="w-full py-3.5 rounded-full text-sm font-extrabold flex items-center justify-center gap-2 shadow-lg active:scale-[0.98] transition-all disabled:opacity-60"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-[#FFC34D]" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4 text-[#FFC34D] stroke-[3]" />
                      <span>Simpan Transaksi</span>
                      <ChevronRight className="w-4 h-4 opacity-75" />
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleScanReceiptFile()}
                  style={heroGradientStyle}
                  className="w-full py-3.5 rounded-full text-sm font-extrabold flex items-center justify-center gap-2 shadow-md disabled:opacity-50 active:scale-[0.98] transition-all"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Memindai struk otomatis...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>
                        {receiptFile ? "Pindai Ulang Struk" : "Pilih & Scan Struk"}
                      </span>
                    </>
                  )}
                </button>
              )}

              <p
                style={{ color: persona.textMuted }}
                className="text-center text-[10px] font-semibold"
              >
                {mode === "ocr" && !result
                  ? "AI akan otomatis membaca item, nominal, dan kategori"
                  : mode === "voice" && !result
                  ? "AI akan mengekstrak nominal, dompet, dan kategori dari teks"
                  : "Transaksi langsung masuk ke saldo & riwayat utama"}
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}