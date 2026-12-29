"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Users,
  Plus,
  Trash2,
  Copy,
  Check,
  Receipt,
  ArrowRight,
  Wallet,
  History,
  Upload,
  FileText,
} from "lucide-react";
import {
  type SplitBillDraft,
  type SplitMode,
  computeSplitBill,
  buildWhatsAppSummary,
  formatIdr,
  loadSavedSplitBills,
  saveSplitBillToHistory,
} from "@/lib/splitBillEngine";
import {
  type ExternalReceiptSource,
  parseExternalReceipt,
  readExternalReceiptFile,
  toSplitLineItems,
} from "@/lib/externalReceiptParser";
import { playCatatSound } from "@/lib/catatSound";

interface SplitBillSheetProps {
  open: boolean;
  onClose: () => void;
  personaId?: string;
  accentColor?: string;
  accentSoft?: string;
  streakDays?: number;
  onRecordMyShare?: (payload: {
    title: string;
    amount: number;
    merchant?: string;
  }) => Promise<void> | void;
}

const INITIAL_TIMESTAMP = "1970-01-01T00:00:00.000Z";

function createInitialDraft(): SplitBillDraft {
  return {
    id: "sb_draft_initial",
    title: "Makan Bareng",
    merchant: "",
    currency: "IDR",
    subtotal: 180_000,
    taxPercent: 10,
    servicePercent: 0,
    discountAmount: 0,
    mode: "equal",
    createdAt: INITIAL_TIMESTAMP,
    participants: [
      {
        id: "p_me",
        name: "Kamu",
        paidAmount: 180_000,
        percentShare: 50,
        settled: false,
      },
      {
        id: "p_2",
        name: "Teman 1",
        paidAmount: 0,
        percentShare: 50,
        settled: false,
      },
    ],
    items: [
      {
        id: "i_1",
        label: "Menu Utama",
        amount: 120_000,
        assignedParticipantIds: ["p_me", "p_2"],
      },
      {
        id: "i_2",
        label: "Minuman & Snack",
        amount: 60_000,
        assignedParticipantIds: ["p_2"],
      },
    ],
  };
}

export default function SplitBillSheet({
  open,
  onClose,
  personaId = "warm",
  accentColor = "#FF9F43",
  accentSoft = "#FFF1D6",
  streakDays = 0,
  onRecordMyShare,
}: SplitBillSheetProps) {
  const [draft, setDraft] = useState<SplitBillDraft>(() => createInitialDraft());
  const [history, setHistory] = useState<SplitBillDraft[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [copied, setCopied] = useState(false);
  const [recordingShare, setRecordingShare] = useState(false);
  const [newName, setNewName] = useState("");
  const [newItemLabel, setNewItemLabel] = useState("");
  const [newItemAmount, setNewItemAmount] = useState("");

  // Import struk luar (GoFood / GrabFood / ShopeeFood / file)
  const [showImportPanel, setShowImportPanel] = useState(false);
  const [importSource, setImportSource] = useState<ExternalReceiptSource>("auto");
  const [importText, setImportText] = useState("");
  const [importStatus, setImportStatus] = useState("");

  const idCounterRef = useRef(1);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const nextId = (prefix: string) => {
    idCounterRef.current += 1;
    return `${prefix}_${idCounterRef.current}`;
  };

  useEffect(() => {
    if (!open) return;
    setHistory(loadSavedSplitBills());
    setDraft((prev) =>
      prev.id === "sb_draft_initial"
        ? {
            ...prev,
            id: `sb_${Date.now()}`,
            createdAt: new Date().toISOString(),
          }
        : prev
    );
  }, [open]);

  const computation = useMemo(() => computeSplitBill(draft), [draft]);

  const myBreakdown = computation.breakdowns.find(
    (b) => b.participantId === "p_me"
  );

  const addParticipant = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    playCatatSound("tap", { personaId, streakDays });
    const id = nextId("p");
    setDraft((prev) => ({
      ...prev,
      participants: [
        ...prev.participants,
        { id, name: trimmed, paidAmount: 0, percentShare: 0, settled: false },
      ],
    }));
    setNewName("");
  };

  const removeParticipant = (id: string) => {
    if (id === "p_me" || draft.participants.length <= 1) return;
    playCatatSound("tap", { personaId, streakDays });
    setDraft((prev) => ({
      ...prev,
      participants: prev.participants.filter((p) => p.id !== id),
      items: prev.items.map((it) => ({
        ...it,
        assignedParticipantIds: it.assignedParticipantIds.filter(
          (pid) => pid !== id
        ),
      })),
    }));
  };

  const addItem = () => {
    const amt = Number(newItemAmount) || 0;
    if (!newItemLabel.trim() || amt <= 0) return;
    playCatatSound("tap", { personaId, streakDays });
    const allIds = draft.participants.map((p) => p.id);
    setDraft((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          id: nextId("i"),
          label: newItemLabel.trim(),
          amount: amt,
          assignedParticipantIds: allIds,
        },
      ],
    }));
    setNewItemLabel("");
    setNewItemAmount("");
  };

  const toggleItemAssignee = (itemId: string, participantId: string) => {
    playCatatSound("tap", { personaId, streakDays });
    setDraft((prev) => ({
      ...prev,
      items: prev.items.map((it) => {
        if (it.id !== itemId) return it;
        const exists = it.assignedParticipantIds.includes(participantId);
        const nextIds = exists
          ? it.assignedParticipantIds.filter((id) => id !== participantId)
          : [...it.assignedParticipantIds, participantId];
        return { ...it, assignedParticipantIds: nextIds };
      }),
    }));
  };

  const toggleSettled = (participantId: string) => {
    playCatatSound("coin_drop", { personaId, streakDays });
    setDraft((prev) => {
      const next: SplitBillDraft = {
        ...prev,
        id: prev.id === "sb_draft_initial" ? `sb_${Date.now()}` : prev.id,
        createdAt:
          prev.createdAt === INITIAL_TIMESTAMP
            ? new Date().toISOString()
            : prev.createdAt,
        participants: prev.participants.map((p) =>
          p.id === participantId ? { ...p, settled: !p.settled } : p
        ),
      };
      setHistory(saveSplitBillToHistory(next));
      return next;
    });
  };

  const applyImportedText = (
    rawText: string,
    sourceOverride?: ExternalReceiptSource
  ) => {
    const trimmed = rawText.trim();
    if (!trimmed) {
      playCatatSound("error", { personaId, streakDays });
      setImportStatus(
        "Teks struk kosong atau PDF hasil scan (gunakan Scan Struk AI)."
      );
      return;
    }

    const seed = idCounterRef.current + 1;
    idCounterRef.current = seed;

    const parsed = parseExternalReceipt(
      trimmed,
      sourceOverride ?? importSource,
      seed
    );
    const participantIds = draft.participants.map((p) => p.id);
    const importedItems = toSplitLineItems(
      parsed,
      participantIds,
      `imp_${seed}`
    );

    setDraft((prev) => ({
      ...prev,
      title: parsed.title,
      merchant: parsed.merchant,
      subtotal: parsed.subtotal > 0 ? parsed.subtotal : prev.subtotal,
      taxPercent: parsed.taxPercent,
      servicePercent: parsed.servicePercent,
      discountAmount: parsed.discountAmount,
      mode: importedItems.length > 0 ? "itemized" : prev.mode,
      items: importedItems.length > 0 ? importedItems : prev.items,
    }));

    playCatatSound("scan_lock", { personaId, streakDays });
    setImportStatus(
      `Terimpor ${importedItems.length} item (${formatIdr(parsed.subtotal)}).`
    );
    setShowImportPanel(false);
  };

  const handleImportFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const content = await readExternalReceiptFile(file);
      setImportText(content);
      applyImportedText(content);
    } catch {
      playCatatSound("error", { personaId, streakDays });
      setImportStatus("Gagal membaca file struk.");
    }
  };

  const handleCopySummary = async () => {
    const text = buildWhatsAppSummary(draft, computation);
    try {
      await navigator.clipboard.writeText(text);
      playCatatSound("save_success", { personaId, streakDays });
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      playCatatSound("error", { personaId, streakDays });
    }
  };

  const handleSaveHistoryAndRecord = async () => {
    const finalizedDraft: SplitBillDraft = {
      ...draft,
      id: draft.id === "sb_draft_initial" ? `sb_${Date.now()}` : draft.id,
      createdAt:
        draft.createdAt === INITIAL_TIMESTAMP
          ? new Date().toISOString()
          : draft.createdAt,
    };
    setDraft(finalizedDraft);
    const updatedHistory = saveSplitBillToHistory(finalizedDraft);
    setHistory(updatedHistory);
    playCatatSound("coin_drop", { personaId, streakDays });

    if (onRecordMyShare && myBreakdown && myBreakdown.totalOwed > 0) {
      setRecordingShare(true);
      try {
        await onRecordMyShare({
          title: `Split: ${finalizedDraft.title || "Patungan"}`,
          amount: myBreakdown.totalOwed,
          merchant: finalizedDraft.merchant || undefined,
        });
        playCatatSound("save_success", { personaId, streakDays });
      } finally {
        setRecordingShare(false);
      }
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 backdrop-blur-[2px]"
        >
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 340, damping: 30 }}
            className="w-full max-w-md bg-[#FFF8EE] rounded-t-3xl p-5 pb-8 shadow-2xl max-h-[92vh] overflow-y-auto space-y-4"
          >
            <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto" />

            {/* Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div
                  style={{ backgroundColor: accentSoft, color: accentColor }}
                  className="w-9 h-9 rounded-2xl flex items-center justify-center"
                >
                  <Receipt className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">
                    Split Bills Pro
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Itemized, pajak/voucher & simplified transfer
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowHistory((v) => !v)}
                  className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-slate-600 shadow-sm"
                  aria-label="Riwayat Split Bill"
                >
                  <History className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-slate-600 shadow-sm"
                  aria-label="Tutup Split Bills"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {showHistory ? (
              <div className="space-y-2">
                {history.length === 0 ? (
                  <div className="bg-white rounded-2xl p-4 text-center text-xs text-slate-400">
                    Belum ada riwayat split bill tersimpan.
                  </div>
                ) : (
                  history.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setDraft(item);
                        setShowHistory(false);
                      }}
                      className="w-full bg-white rounded-2xl p-3 text-left flex items-center justify-between shadow-sm"
                    >
                      <div>
                        <p className="text-xs font-extrabold text-slate-800">
                          {item.title}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {item.participants.length} orang • Mode {item.mode}
                        </p>
                      </div>
                      <span className="text-xs font-bold text-slate-600">
                        {formatIdr(item.subtotal)}
                      </span>
                    </button>
                  ))
                )}
              </div>
            ) : (
              <>
                {/* Judul & Subtotal */}
                <div className="bg-white rounded-3xl p-3.5 shadow-sm space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={draft.title}
                      onChange={(e) =>
                        setDraft({ ...draft, title: e.target.value })
                      }
                      placeholder="Judul patungan"
                      className="rounded-xl bg-slate-50 px-3 py-2 text-xs font-bold focus:outline-none"
                    />
                    <input
                      type="text"
                      value={draft.merchant || ""}
                      onChange={(e) =>
                        setDraft({ ...draft, merchant: e.target.value })
                      }
                      placeholder="Merchant (opsional)"
                      className="rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-slate-400">
                        Subtotal
                      </label>
                      <input
                        type="number"
                        disabled={draft.mode === "itemized"}
                        value={computation.baseSubtotal || ""}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            subtotal: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full rounded-xl bg-slate-50 px-2.5 py-1.5 text-xs font-extrabold tabular-nums disabled:opacity-60"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-400">
                        Pajak (%)
                      </label>
                      <input
                        type="number"
                        value={draft.taxPercent || ""}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            taxPercent: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full rounded-xl bg-slate-50 px-2.5 py-1.5 text-xs font-extrabold tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-400">
                        Diskon (Rp)
                      </label>
                      <input
                        type="number"
                        value={draft.discountAmount || ""}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            discountAmount: Math.max(
                              0,
                              Number(e.target.value) || 0
                            ),
                          })
                        }
                        className="w-full rounded-xl bg-slate-50 px-2.5 py-1.5 text-xs font-extrabold tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                {/* Mode Switcher */}
                <div className="grid grid-cols-4 gap-1 bg-white p-1 rounded-2xl shadow-sm">
                  {(
                    [
                      { id: "equal", label: "Rata" },
                      { id: "exact", label: "Nominal" },
                      { id: "percent", label: "%" },
                      { id: "itemized", label: "Per-Item" },
                    ] as Array<{ id: SplitMode; label: string }>
                  ).map((m) => {
                    const active = draft.mode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          playCatatSound("tap", { personaId, streakDays });
                          setDraft({ ...draft, mode: m.id });
                        }}
                        style={
                          active
                            ? { backgroundColor: accentColor, color: "#fff" }
                            : undefined
                        }
                        className={`py-1.5 rounded-xl text-[11px] font-extrabold transition-all ${
                          active ? "shadow-sm" : "text-slate-500"
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>

                {/* Import Struk Luar */}
                <button
                  type="button"
                  onClick={() => {
                    playCatatSound("tap", { personaId, streakDays });
                    setShowImportPanel((v) => !v);
                    setImportStatus("");
                  }}
                  className="w-full py-2 px-3 rounded-2xl bg-white text-slate-800 text-xs font-extrabold border border-slate-200 flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <Upload
                    className="w-3.5 h-3.5"
                    style={{ color: accentColor }}
                  />
                  <span>
                    Import Struk Luar (GoFood / Grab / ShopeeFood / File)
                  </span>
                </button>

                {showImportPanel && (
                  <div className="bg-white rounded-3xl p-3.5 shadow-sm space-y-2.5 border border-slate-100">
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          { id: "auto", label: "Auto" },
                          { id: "gofood", label: "GoFood" },
                          { id: "grabfood", label: "GrabFood" },
                          { id: "shopeefood", label: "ShopeeFood" },
                          { id: "text_file", label: "Teks/PDF" },
                        ] as Array<{ id: ExternalReceiptSource; label: string }>
                      ).map((src) => {
                        const active = importSource === src.id;
                        return (
                          <button
                            key={src.id}
                            type="button"
                            onClick={() => setImportSource(src.id)}
                            style={
                              active
                                ? { backgroundColor: accentColor, color: "#fff" }
                                : undefined
                            }
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                              active
                                ? ""
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {src.label}
                          </button>
                        );
                      })}
                    </div>

                    <textarea
                      value={importText}
                      onChange={(e) => setImportText(e.target.value)}
                      placeholder="Paste ringkasan pesanan GoFood / GrabFood / ShopeeFood (item, subtotal, ongkir, pajak, promo)..."
                      rows={4}
                      className="w-full rounded-2xl bg-slate-50 p-2.5 text-[11px] font-medium focus:outline-none resize-none"
                    />

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Pilih File (.txt/.pdf)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => applyImportedText(importText)}
                        className="py-2 rounded-xl bg-[#1E293B] text-white text-xs font-extrabold"
                      >
                        Parse & Terapkan
                      </button>
                    </div>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".txt,.csv,.html,.htm,.pdf,text/plain,application/pdf"
                      onChange={handleImportFileChange}
                      className="hidden"
                    />
                  </div>
                )}

                {importStatus && (
                  <p className="text-[11px] font-semibold text-slate-600 px-1">
                    {importStatus}
                  </p>
                )}

                {/* Participants + Multi-Payer */}
                <div className="bg-white rounded-3xl p-3.5 shadow-sm space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-slate-500" />
                      Peserta & Talangan
                    </span>
                    <span className="text-[10px] font-bold text-slate-400">
                      Grand Total: {formatIdr(computation.grandTotal)}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {draft.participants.map((p) => (
                      <div
                        key={p.id}
                        className="rounded-2xl bg-slate-50 p-2.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-slate-800">
                            {p.name}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => toggleSettled(p.id)}
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                p.settled
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-slate-200 text-slate-600"
                              }`}
                            >
                              {p.settled ? "Lunas" : "Belum"}
                            </button>
                            {p.id !== "p_me" && (
                              <button
                                type="button"
                                onClick={() => removeParticipant(p.id)}
                                className="text-rose-500 p-0.5"
                                aria-label={`Hapus ${p.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[10px] text-slate-400">
                              Sudah bayar (Rp)
                            </label>
                            <input
                              type="number"
                              value={p.paidAmount || ""}
                              onChange={(e) => {
                                const val = Math.max(
                                  0,
                                  Number(e.target.value) || 0
                                );
                                setDraft((prev) => ({
                                  ...prev,
                                  participants: prev.participants.map((item) =>
                                    item.id === p.id
                                      ? { ...item, paidAmount: val }
                                      : item
                                  ),
                                }));
                              }}
                              className="w-full rounded-lg bg-white px-2 py-1 text-xs font-bold tabular-nums border border-slate-200"
                            />
                          </div>

                          {draft.mode === "exact" && (
                            <div>
                              <label className="text-[10px] text-slate-400">
                                Porsi (Rp)
                              </label>
                              <input
                                type="number"
                                value={p.exactShare || ""}
                                onChange={(e) => {
                                  const val = Math.max(
                                    0,
                                    Number(e.target.value) || 0
                                  );
                                  setDraft((prev) => ({
                                    ...prev,
                                    participants: prev.participants.map((item) =>
                                      item.id === p.id
                                        ? { ...item, exactShare: val }
                                        : item
                                    ),
                                  }));
                                }}
                                className="w-full rounded-lg bg-white px-2 py-1 text-xs font-bold tabular-nums border border-slate-200"
                              />
                            </div>
                          )}

                          {draft.mode === "percent" && (
                            <div>
                              <label className="text-[10px] text-slate-400">
                                Porsi (%)
                              </label>
                              <input
                                type="number"
                                value={p.percentShare || ""}
                                onChange={(e) => {
                                  const val = Math.max(
                                    0,
                                    Number(e.target.value) || 0
                                  );
                                  setDraft((prev) => ({
                                    ...prev,
                                    participants: prev.participants.map((item) =>
                                      item.id === p.id
                                        ? { ...item, percentShare: val }
                                        : item
                                    ),
                                  }));
                                }}
                                className="w-full rounded-lg bg-white px-2 py-1 text-xs font-bold tabular-nums border border-slate-200"
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="Tambah nama teman..."
                      className="flex-1 rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={addParticipant}
                      className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah</span>
                    </button>
                  </div>
                </div>

                {/* Itemized Assignment */}
                {draft.mode === "itemized" && (
                  <div className="bg-white rounded-3xl p-3.5 shadow-sm space-y-2.5">
                    <span className="text-xs font-extrabold">
                      Assign Item Struk
                    </span>
                    <div className="space-y-2">
                      {draft.items.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-2xl bg-slate-50 p-2.5 space-y-1.5"
                        >
                          <div className="flex items-center justify-between text-xs font-bold">
                            <span>{item.label}</span>
                            <span className="tabular-nums">
                              {formatIdr(item.amount)}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {draft.participants.map((p) => {
                              const active = item.assignedParticipantIds.includes(
                                p.id
                              );
                              return (
                                <button
                                  key={p.id}
                                  type="button"
                                  onClick={() =>
                                    toggleItemAssignee(item.id, p.id)
                                  }
                                  style={
                                    active
                                      ? {
                                          backgroundColor: accentColor,
                                          color: "#fff",
                                        }
                                      : undefined
                                  }
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    active
                                      ? ""
                                      : "bg-white text-slate-500 border border-slate-200"
                                  }`}
                                >
                                  {p.name}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      <input
                        type="text"
                        value={newItemLabel}
                        onChange={(e) => setNewItemLabel(e.target.value)}
                        placeholder="Nama item"
                        className="col-span-2 rounded-xl bg-slate-50 px-2.5 py-2 text-xs font-semibold"
                      />
                      <input
                        type="number"
                        value={newItemAmount}
                        onChange={(e) => setNewItemAmount(e.target.value)}
                        placeholder="Rp"
                        className="col-span-2 rounded-xl bg-slate-50 px-2.5 py-2 text-xs font-semibold tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={addItem}
                        className="rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Simplified Transfers */}
                <div className="bg-white rounded-3xl p-3.5 shadow-sm space-y-2">
                  <span className="text-xs font-extrabold">
                    Rencana Transfer (Simplified)
                  </span>
                  {computation.transfers.length === 0 ? (
                    <p className="text-[11px] text-emerald-700 font-semibold">
                      Semua saldo sudah seimbang / lunas.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {computation.transfers.map((t, idx) => (
                        <div
                          key={`${t.fromId}-${t.toId}-${idx}`}
                          className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs font-bold"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            {t.fromName}
                            <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                            {t.toName}
                          </span>
                          <span className="tabular-nums text-slate-900">
                            {formatIdr(t.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCopySummary}
                    className="py-3 rounded-full bg-white text-slate-900 text-xs font-extrabold border border-slate-200 flex items-center justify-center gap-1.5"
                  >
                    {copied ? (
                      <Check className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                    <span>{copied ? "Tersalin!" : "Copy WA"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={recordingShare}
                    onClick={handleSaveHistoryAndRecord}
                    className="py-3 rounded-full bg-[#1E293B] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-60"
                  >
                    <Wallet className="w-4 h-4 text-[#FFC34D]" />
                    <span>
                      {recordingShare
                        ? "Mencatat..."
                        : `Catat Porsiku (${formatIdr(myBreakdown?.totalOwed || 0)})`}
                    </span>
                  </button>
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}