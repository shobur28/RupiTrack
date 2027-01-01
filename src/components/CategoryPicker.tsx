"use client";

import React, { useMemo, useState } from "react";
import { ChevronDown, Check, Search } from "lucide-react";
import { createClient } from "@/lib/supabase";
import { usePersona } from "@/components/PersonaProvider";
import { DEFAULT_PERSONA, PERSONAS } from "@/lib/personas";

export type TxDirection = "expense" | "income";

export interface CategoryOption {
  id: string;
  label: string;
  emoji: string;
  groups: TxDirection[];
}

export const DEFAULT_CATEGORIES: CategoryOption[] = [
  { id: "makanan-minuman", label: "Makanan & Minuman", emoji: "🍜", groups: ["expense"] },
  { id: "belanja", label: "Belanja", emoji: "🛒", groups: ["expense"] },
  { id: "shopping", label: "Shopping", emoji: "🛍️", groups: ["expense"] },
  { id: "transportasi", label: "Transportasi", emoji: "🛵", groups: ["expense"] },
  { id: "tagihan", label: "Tagihan & Listrik", emoji: "⚡", groups: ["expense"] },
  { id: "kesehatan", label: "Kesehatan", emoji: "💊", groups: ["expense"] },
  { id: "hiburan", label: "Hiburan", emoji: "🎬", groups: ["expense"] },
  { id: "lainnya-expense", label: "Lainnya", emoji: "📦", groups: ["expense"] },
  { id: "gaji", label: "Gaji", emoji: "💼", groups: ["income"] },
  { id: "bonus", label: "Bonus & Freelance", emoji: "✨", groups: ["income"] },
  { id: "investasi", label: "Investasi / Dividen", emoji: "📈", groups: ["income"] },
  { id: "lainnya-income", label: "Lainnya", emoji: "💰", groups: ["income"] },
];

export async function fetchUserCategories(): Promise<CategoryOption[]> {
  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("categories")
      .select("id, name, emoji, type")
      .order("name", { ascending: true });

    if (error || !Array.isArray(data) || data.length === 0) {
      return DEFAULT_CATEGORIES;
    }

    return data.map((row) => {
      const rawType = String(row.type || "").toLowerCase();
      const groups: TxDirection[] =
        rawType === "income"
          ? ["income"]
          : rawType === "both"
          ? ["expense", "income"]
          : ["expense"];

      return {
        id: String(row.id),
        label: String(row.name),
        emoji: String(row.emoji || "🏷️"),
        groups,
      };
    });
  } catch {
    return DEFAULT_CATEGORIES;
  }
}

interface CategoryPickerProps {
  value: string;
  onChange: (categoryLabel: string) => void;
  direction: TxDirection;
  accent: string;
  accentSoft: string;
  categories?: CategoryOption[];
}

export default function CategoryPicker({
  value,
  onChange,
  direction,
  accent,
  accentSoft,
  categories = DEFAULT_CATEGORIES,
}: CategoryPickerProps) {
  const { personaId, persona: ctxPersona } = usePersona();
  const persona =
    (personaId && personaId in PERSONAS ? PERSONAS[personaId] : ctxPersona) ??
    DEFAULT_PERSONA;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const availableCategories = useMemo(() => {
    const byDir = categories.filter((c) => c.groups.includes(direction));
    const q = query.trim().toLowerCase();
    if (!q) return byDir;
    return byDir.filter((c) => c.label.toLowerCase().includes(q));
  }, [categories, direction, query]);

  const activeCategory = useMemo(
    () =>
      categories.find((c) => c.label.toLowerCase() === (value || "").toLowerCase()) || {
        id: "custom",
        label: value || "Makanan & Minuman",
        emoji: "🏷️",
        groups: ["expense", "income"],
      },
    [categories, value]
  );

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        style={{
          backgroundColor: accentSoft || persona.accentSoft,
          color: persona.accentText || accent,
          borderColor: persona.border,
        }}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-extrabold active:scale-95 transition-transform"
      >
        <span>{activeCategory.emoji}</span>
        <span className="max-w-[140px] truncate">{activeCategory.label}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-30"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div
            style={{
              backgroundColor: persona.surface,
              borderColor: persona.border,
              color: persona.textPrimary,
            }}
            className="absolute right-0 mt-2 w-64 z-40 rounded-2xl border shadow-xl p-2.5 transition-colors duration-200"
          >
            <div
              style={{
                backgroundColor: persona.surfaceElevated,
                borderColor: persona.border,
              }}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl border mb-2"
            >
              <Search
                style={{ color: persona.textMuted }}
                className="w-3.5 h-3.5 shrink-0"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari kategori..."
                style={{ color: persona.textPrimary }}
                className="w-full bg-transparent text-xs font-semibold placeholder:opacity-60 focus:outline-none"
              />
            </div>

            <div className="max-h-52 overflow-y-auto space-y-1 pr-0.5">
              {availableCategories.length === 0 ? (
                <p
                  style={{ color: persona.textMuted }}
                  className="text-[11px] text-center py-3"
                >
                  Kategori tidak ditemukan.
                </p>
              ) : (
                availableCategories.map((cat) => {
                  const selected =
                    cat.label.toLowerCase() === (value || "").toLowerCase();
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        onChange(cat.label);
                        setQuery("");
                        setOpen(false);
                      }}
                      style={
                        selected
                          ? {
                              backgroundColor: accentSoft || persona.accentSoft,
                              color: persona.accentText || accent,
                              borderColor: persona.border,
                            }
                          : { color: persona.textSecondary }
                      }
                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                        selected ? "border" : "hover:opacity-85"
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <span>{cat.emoji}</span>
                        <span className="truncate">{cat.label}</span>
                      </span>
                      {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}