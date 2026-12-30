"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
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
import CategoryPicker, { DEFAULT_CATEGORIES } from "@/components/CategoryPicker";
import CatatSoundToggle from "@/components/CatatSoundToggle";
import ReceiptScanPicker from "@/components/ReceiptScanPicker";
import { playCatatSound } from "@/lib/catatSound";

interface CatatSheetProps {
  open: boolean;
  onClose: () => void;
  onSaved?: (data: ParsedTransaction) => Promise<void> | void;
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

export default function CatatSheet({ open, onClose, onSaved }: CatatSheetProps) {
  const { persona } = usePersona();
  const personaId = persona?.id || "warm";
  const accent = persona?.accent || "#FF9F43";
  const accentSoft = persona?.accentSoft || "#FFF1D6";

  const [mode, setMode] = useState<"voice" | "ocr" | "manual">("voice");
  const [voiceText, setVoiceText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<ParsedTransaction | null>(null);
  const [manualAmountInput, setManualAmountInput] = useState("");
  const [error, setError] = useState("");

  // Receipt preview state (Kamera & Galeri)
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string | null>(
    null
  );

  // Multi-Dompet state
  const [wallets, setWallets] = useState<WalletOption[]>([]);
  const [selectedWalletId, setSelectedWalletId] = useState<string>("");

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const clearReceiptPreview = useCallback(() => {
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
  }, [open, stopSpeech]);

  useEffect(() => {
    return () => {
      stopSpeech();
      clearReceiptPreview();
    };
  }, [stopSpeech, clearReceiptPreview]);

  const toggleListening = () => {
    setError("");
    if (isListening) {
      playCatatSound("mic_stop", { personaId });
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
      playCatatSound("error", { personaId });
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
      playCatatSound("error", { personaId });
      setError(
        "Gagal mengakses mikrofon. Pastikan izin mikrofon browser sudah aktif."
      );
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    playCatatSound("mic_start", { personaId });
    setIsListening(true);
    recognition.start();
  };

  const handleParseVoice = async () => {
    if (!voiceText.trim() || loading) return;
    playCatatSound("tap", { personaId });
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
      playCatatSound("scan_lock", { personaId });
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
      playCatatSound("error", { personaId });
      setError(err instanceof Error ? err.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  };

  const handleScanReceiptFile = async (file: File) => {
    if (loading) return;

    clearReceiptPreview();
    const objectUrl = URL.createObjectURL(file);
    setReceiptPreviewUrl(objectUrl);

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
      playCatatSound("scan_lock", { personaId });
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
      playCatatSound("error", { personaId });
      setError(err instanceof Error ? err.message : "Gagal membaca struk");
    } finally {
      setLoading(false);
    }
  };

  const handleSwitchType = (nextType: "expense" | "income") => {
    playCatatSound("tap", { personaId });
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
    if (!result || saving) return;
    setError("");

    const cleanAmount =
      mode === "manual"
        ? parseThousandsId(manualAmountInput)
        : Number(result.amount) || 0;
    if (cleanAmount <= 0) {
      playCatatSound("error", { personaId });
      setError("Nominal transaksi harus lebih dari 0.");
      return;
    }

    setSaving(true);
    try {
      await onSaved?.({
        ...result,
        amount: cleanAmount,
        note: result.note.trim() || result.category,
        wallet_id: selectedWalletId || wallets[0]?.id,
      });
      confetti({
        particleCount: 70,
        spread: 60,
        origin: { y: 0.7 },
        colors: ["#FF9F43", "#FFC34D", "#2ECC71", "#8E6CEF"],
      });
      setResult(null);
      setManualAmountInput("");
      setVoiceText("");
      clearReceiptPreview();
      onClose();
    } catch (err: unknown) {
      playCatatSound("error", { personaId });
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
    playCatatSound("tap", { personaId });
    stopSpeech();
    setError("");
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-[2px]"
        >
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 350, damping: 30 }}
            className="w-full max-w-md bg-[#FFF8EE] rounded-t-3xl p-5 pb-8 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-4" />

            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#FF9F43]" />
                <h2 className="text-lg font-extrabold text-[#1E293B]">
                  Catat Cepat AI
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <CatatSoundToggle personaId={personaId} />
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="Tutup Catat Cepat AI"
                  className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-slate-500 shadow-sm"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 bg-white p-1.5 rounded-2xl shadow-sm mb-4">
              <button
                type="button"
                onClick={() => {
                  playCatatSound("tap", { personaId });
                  stopSpeech();
                  setMode("voice");
                  setResult(null);
                  setManualAmountInput("");
                  setError("");
                }}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-all ${
                  mode === "voice"
                    ? "bg-[#8E6CEF] text-white shadow-sm"
                    : "text-slate-500"
                }`}
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Suara</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  playCatatSound("tap", { personaId });
                  stopSpeech();
                  setMode("ocr");
                  setResult(null);
                  setManualAmountInput("");
                  setError("");
                }}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-all ${
                  mode === "ocr"
                    ? "bg-[#FF9F43] text-white shadow-sm"
                    : "text-slate-500"
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Scan Struk</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  playCatatSound("tap", { personaId });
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
                className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-all ${
                  mode === "manual"
                    ? "bg-[#1E293B] text-white shadow-sm"
                    : "text-slate-500"
                }`}
              >
                <Keyboard className="w-3.5 h-3.5" />
                <span>Manual</span>
              </button>
            </div>

            {mode === "voice" && !result && (
              <div className="space-y-3">
                <div className="flex flex-col items-center py-2">
                  <motion.button
                    whileTap={{ scale: 0.9 }}
                    type="button"
                    onClick={toggleListening}
                    className={`w-16 h-16 rounded-full flex items-center justify-center shadow-lg transition-all ${
                      isListening
                        ? "bg-rose-500 text-white ring-8 ring-rose-500/20"
                        : "bg-[#8E6CEF] text-white ring-4 ring-[#8E6CEF]/20"
                    }`}
                  >
                    {isListening ? (
                      <MicOff className="w-7 h-7" />
                    ) : (
                      <Mic className="w-7 h-7" />
                    )}
                  </motion.button>

                  {isListening && (
                    <div className="flex items-center justify-center gap-1 h-6 mt-3">
                      {[0, 1, 2, 3, 4].map((bar) => (
                        <motion.span
                          key={bar}
                          animate={{ height: [6, 22, 8, 18, 6] }}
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

                  <span className="text-xs font-semibold text-slate-500 mt-2">
                    {isListening
                      ? "Mendengarkan... klik lagi untuk berhenti"
                      : "Klik ikon mic & mulai bicara"}
                  </span>
                </div>

                <textarea
                  value={voiceText}
                  onChange={(e) => setVoiceText(e.target.value)}
                  placeholder='Contoh: "nasi padang 15rb pakai gopay"'
                  rows={2}
                  className="w-full bg-white rounded-2xl p-3.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-sm focus:outline-none focus:ring-2 focus:ring-[#8E6CEF]/40 resize-none"
                />
                <button
                  type="button"
                  onClick={handleParseVoice}
                  disabled={loading || !voiceText.trim()}
                  className="w-full py-3 rounded-2xl bg-[#8E6CEF] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-md disabled:opacity-50 active:scale-[0.98] transition-all"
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
              </div>
            )}

            {mode === "ocr" && !result && (
              <ReceiptScanPicker
                personaId={personaId}
                accentColor={accent}
                accentSoft={accentSoft}
                previewUrl={receiptPreviewUrl}
                scanning={loading}
                onSelectFile={handleScanReceiptFile}
                onClear={clearReceiptPreview}
              />
            )}

            {error && (
              <p className="text-xs font-semibold text-rose-500 bg-rose-50 p-3 rounded-xl mt-3">
                {error}
              </p>
            )}

            {result && (
              <div className="bg-white rounded-3xl p-4 shadow-sm space-y-3">
                {mode === "manual" && (
                  <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => handleSwitchType("expense")}
                      className={`py-1.5 rounded-lg text-xs font-bold ${
                        result.type === "expense"
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-500"
                      }`}
                    >
                      Pengeluaran
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchType("income")}
                      className={`py-1.5 rounded-lg text-xs font-bold ${
                        result.type === "income"
                          ? "bg-white text-emerald-600 shadow-sm"
                          : "text-slate-500"
                      }`}
                    >
                      Pemasukan
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-between border-b border-slate-100 pb-3 gap-2">
                  <div>
                    <p className="text-[11px] font-bold text-slate-400 uppercase">
                      Nominal
                    </p>
                    {mode === "manual" ? (
                      <div className="flex items-baseline gap-1">
                        <span className="text-lg font-extrabold text-slate-400">
                          Rp
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={manualAmountInput}
                          onChange={(e) => {
                            const formatted = formatThousandsId(e.target.value);
                            setManualAmountInput(formatted);
                            setResult({
                              ...result,
                              amount: parseThousandsId(formatted),
                            });
                          }}
                          placeholder="0"
                          className="text-2xl font-extrabold text-[#1E293B] tabular-nums w-40 focus:outline-none"
                        />
                      </div>
                    ) : (
                      <p className="text-2xl font-extrabold text-[#1E293B] tabular-nums">
                        {formatRupiah(result.amount)}
                      </p>
                    )}
                  </div>

                  {mode === "manual" ? (
                    <CategoryPicker
                      value={result.category}
                      onChange={(nextCat) =>
                        setResult({ ...result, category: nextCat })
                      }
                      direction={result.type === "income" ? "income" : "expense"}
                      accent={accent}
                      accentSoft={accentSoft}
                    />
                  ) : (
                    <span className="px-3 py-1 rounded-full bg-orange-50 text-[#FF9F43] text-xs font-bold">
                      {result.category}
                    </span>
                  )}
                </div>

                <div className="flex justify-between items-center text-xs gap-2">
                  <span className="text-slate-400 font-medium">Catatan</span>
                  {mode === "manual" ? (
                    <input
                      type="text"
                      value={result.note}
                      onChange={(e) =>
                        setResult({ ...result, note: e.target.value })
                      }
                      placeholder="Contoh: Beli makan siang"
                      className="font-bold text-slate-800 text-right focus:outline-none flex-1"
                    />
                  ) : (
                    <span className="font-bold text-slate-800">
                      {result.note}
                    </span>
                  )}
                </div>

                {/* Multi-Dompet Picker */}
                {wallets.length > 0 && (
                  <div className="pt-1">
                    <p className="text-[11px] font-bold text-slate-400 mb-1.5 flex items-center gap-1">
                      <Wallet className="w-3.5 h-3.5" />
                      <span>
                        {result.type === "income"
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
                              playCatatSound("tap", { personaId });
                              setSelectedWalletId(w.id);
                            }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap border transition-all ${
                              active
                                ? "bg-[#1E293B] text-white border-[#1E293B]"
                                : "bg-slate-50 text-slate-600 border-slate-200"
                            }`}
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
                    <span className="text-slate-400 font-medium">Merchant</span>
                    <span className="font-bold text-slate-800">
                      {result.merchant}
                    </span>
                  </div>
                )}

                {(result.voucher_saved ?? 0) > 0 && (
                  <div className="flex justify-between text-xs bg-[#FFF1D6] px-3 py-2 rounded-xl">
                    <span className="text-[#9A5B00] font-semibold">
                      Hemat Voucher
                    </span>
                    <span className="font-extrabold text-[#16A34A] tabular-nums">
                      +{formatRupiah(result.voucher_saved || 0)}
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleConfirmSave}
                  disabled={saving}
                  className="w-full py-3.5 mt-2 rounded-full bg-[#1E293B] text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-lg active:scale-[0.98] transition-all disabled:opacity-60"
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
                      <ChevronRight className="w-4 h-4 opacity-70" />
                    </>
                  )}
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}