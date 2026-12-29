"use client";

import React, { useRef } from "react";
import { motion } from "framer-motion";
import { Camera, ImagePlus, Loader2, Sparkles, RotateCcw } from "lucide-react";
import { playCatatSound } from "@/lib/catatSound";

interface ReceiptScanPickerProps {
  personaId?: string;
  accentColor: string;
  accentSoft: string;
  previewUrl: string | null;
  scanning: boolean;
  onSelectFile: (file: File) => void;
  onClear?: () => void;
}

export default function ReceiptScanPicker({
  personaId,
  accentColor,
  accentSoft,
  previewUrl,
  scanning,
  onSelectFile,
  onClear,
}: ReceiptScanPickerProps) {
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    playCatatSound("tap", { personaId });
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
        style={{ backgroundColor: accentSoft }}
        className="relative h-44 w-full rounded-2xl overflow-hidden flex flex-col items-center justify-center border border-dashed border-slate-300/80"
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
                style={{ backgroundColor: accentColor }}
                className="absolute left-0 right-0 h-1 shadow-[0_0_14px_rgba(255,159,67,0.9)]"
              />
            )}
            {scanning && (
              <div className="absolute inset-0 bg-slate-950/35 backdrop-blur-[1px] flex flex-col items-center justify-center text-white gap-1.5">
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
            <p className="text-xs font-extrabold text-slate-700">
              Upload foto struk dari Kamera atau Galeri
            </p>
            <p className="text-[11px] text-slate-500">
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
            playCatatSound("tap", { personaId });
            cameraInputRef.current?.click();
          }}
          style={{ backgroundColor: accentColor }}
          className="py-2.5 px-3 rounded-2xl text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-50"
        >
          <Camera className="w-4 h-4" />
          <span>Kamera</span>
        </motion.button>

        <motion.button
          whileTap={{ scale: 0.96 }}
          type="button"
          disabled={scanning}
          onClick={() => {
            playCatatSound("tap", { personaId });
            galleryInputRef.current?.click();
          }}
          className="py-2.5 px-3 rounded-2xl bg-white text-slate-800 text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm border border-slate-200 disabled:opacity-50"
        >
          <ImagePlus className="w-4 h-4" />
          <span>Pilih Galeri</span>
        </motion.button>
      </div>

      {previewUrl && onClear && !scanning && (
        <button
          type="button"
          onClick={() => {
            playCatatSound("tap", { personaId });
            onClear();
          }}
          className="w-full py-1.5 text-[11px] font-bold text-slate-500 hover:text-slate-800 inline-flex items-center justify-center gap-1"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Ganti / Hapus Foto</span>
        </button>
      )}
    </div>
  );
}