"use client";

import React, { useRef } from "react";
import { motion } from "framer-motion";
import { Camera, ImagePlus, Loader2, Sparkles, RotateCcw } from "lucide-react";
import { playCatatSound } from "@/lib/catatSound";
import { usePersona } from "@/components/PersonaProvider";
import {
  DEFAULT_PERSONA,
  PERSONAS,
  type PersonaConfig,
  type PersonaId,
} from "@/lib/personas";

interface ReceiptScanPickerProps {
  personaId?: string;
  accentColor: string;
  accentSoft: string;
  previewUrl: string | null;
  scanning: boolean;
  onSelectFile: (file: File) => void;
  onClear?: () => void;
}

const isPersonaId = (id: string | undefined): id is PersonaId =>
  Boolean(id && Object.prototype.hasOwnProperty.call(PERSONAS, id));

export default function ReceiptScanPicker({
  personaId,
  accentColor,
  accentSoft,
  previewUrl,
  scanning,
  onSelectFile,
  onClear,
}: ReceiptScanPickerProps) {
  const { personaId: ctxPersonaId, persona: ctxPersona } = usePersona();
  const resolvedId = personaId || ctxPersonaId;
  const persona: PersonaConfig = isPersonaId(resolvedId)
    ? PERSONAS[resolvedId]
    : ctxPersona ?? DEFAULT_PERSONA;

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    playCatatSound("tap", { personaId: resolvedId });
    onSelectFile(file);
    e.target.value = "";
  };

  return (
    <div className="space-y-3">
      {/* Input Kamera */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
      />
      {/* Input Galeri / File */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/*"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Area Preview + Scan Laser */}
      <div
        style={{
          backgroundColor: previewUrl ? persona.surfaceElevated : accentSoft,
          borderColor: persona.border,
          color: persona.textPrimary,
        }}
        className="relative h-44 w-full rounded-2xl overflow-hidden flex flex-col items-center justify-center border border-dashed transition-colors duration-300"
      >
        {previewUrl ? (
          <>
            <img
              src={previewUrl}
              alt="Preview struk"
              className="w-full h-full object-cover"
            />
            {scanning && (
              <motion.div
                aria-hidden="true"
                initial={{ top: "0%" }}
                animate={{ top: ["0%", "92%", "0%"] }}
                transition={{ duration: 1.7, repeat: Infinity, ease: "easeInOut" }}
                style={{
                  backgroundColor: accentColor,
                  boxShadow: `0 0 14px ${accentColor}`,
                }}
                className="absolute left-0 right-0 h-1"
              />
            )}
            {scanning && (
              <div className="absolute inset-0 bg-slate-950/45 backdrop-blur-[1px] flex flex-col items-center justify-center text-white gap-1.5">
                <Loader2 className="w-6 h-6 animate-spin" />
                <span className="text-xs font-extrabold">
                  Membaca struk dengan AI...
                </span>
              </div>
            )}
          </>
        ) : (
          <div className="px-4 text-center space-y-1">
            <Sparkles
              className="w-6 h-6 mx-auto"
              style={{ color: accentColor }}
            />
            <p className="text-xs font-extrabold">
              Upload foto struk dari Kamera atau Galeri
            </p>
            <p
              style={{ color: persona.textMuted }}
              className="text-[11px] font-medium"
            >
              JPG, PNG, WEBP, atau HEIC
            </p>
          </div>
        )}
      </div>

      {/* Tombol Aksi Kamera & Galeri */}
      <div className="grid grid-cols-2 gap-2">
        <motion.button
          whileTap={{ scale: 0.96 }}
          type="button"
          disabled={scanning}
          onClick={() => {
            playCatatSound("tap", { personaId: resolvedId });
            cameraInputRef.current?.click();
          }}
          style={{
            backgroundImage: `linear-gradient(135deg, ${persona.heroFrom}, ${persona.heroTo})`,
            color: persona.heroText,
          }}
          className="py-2.5 px-3 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-50"
        >
          <Camera className="w-4 h-4" />
          <span>Kamera</span>
        </motion.button>

        <motion.button
          whileTap={{ scale: 0.96 }}
          type="button"
          disabled={scanning}
          onClick={() => {
            playCatatSound("tap", { personaId: resolvedId });
            galleryInputRef.current?.click();
          }}
          style={{
            backgroundColor: persona.surfaceElevated,
            borderColor: persona.border,
            color: persona.textPrimary,
          }}
          className="py-2.5 px-3 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm border disabled:opacity-50"
        >
          <ImagePlus className="w-4 h-4" />
          <span>Pilih Galeri</span>
        </motion.button>
      </div>

      {previewUrl && onClear && !scanning && (
        <button
          type="button"
          onClick={() => {
            playCatatSound("tap", { personaId: resolvedId });
            onClear();
          }}
          style={{ color: persona.textMuted }}
          className="w-full py-1.5 text-[11px] font-bold hover:opacity-80 inline-flex items-center justify-center gap-1"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Ganti / Hapus Foto</span>
        </button>
      )}
    </div>
  );
}