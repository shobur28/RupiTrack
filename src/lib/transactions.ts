import { createClient } from "@/lib/supabase";
import type { ParsedTransaction } from "@/components/CatatSheet";

export type TransactionType = "income" | "expense" | "transfer";

export interface CategoryRef {
  name: string;
}

export interface WalletRecord {
  id: string;
  name: string;
  balance: number;
  created_at?: string;
  [key: string]: unknown;
}

export interface NormalizedTransaction {
  id: string;
  type: TransactionType;
  amount: number;
  voucher_saved?: number | null;
  note?: string | null;
  merchant?: string | null;
  transaction_date: string;
  created_at?: string | null;
  wallet_id?: string | null;
  categories: CategoryRef | null;
}

function toLocalDateString(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function sanitizeDateOnly(raw?: string | null): string {
  if (!raw) return toLocalDateString();
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(raw.trim());
  if (match) return match[1];
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return toLocalDateString();
  return toLocalDateString(parsed);
}

function normalizeType(raw: unknown): TransactionType {
  if (raw === "income" || raw === "expense" || raw === "transfer") {
    return raw;
  }
  return "expense";
}

function normalizeNumber(raw: unknown, fallback = 0): number {
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeCategory(raw: unknown): CategoryRef | null {
  if (!raw) return null;
  if (Array.isArray(raw)) {
    const first = raw[0] as { name?: unknown } | undefined;
    return first && typeof first.name === "string" && first.name.trim()
      ? { name: first.name }
      : null;
  }
  if (typeof raw === "object" && "name" in raw) {
    const name = (raw as { name?: unknown }).name;
    return typeof name === "string" && name.trim() ? { name } : null;
  }
  return null;
}

export function normalizeTransactions(rows: unknown): NormalizedTransaction[] {
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => {
    const r = (row ?? {}) as Record<string, unknown>;
    return {
      id: String(r.id ?? ""),
      type: normalizeType(r.type),
      amount: normalizeNumber(r.amount, 0),
      voucher_saved:
        r.voucher_saved === null || r.voucher_saved === undefined
          ? null
          : normalizeNumber(r.voucher_saved, 0),
      note: typeof r.note === "string" ? r.note : null,
      merchant: typeof r.merchant === "string" ? r.merchant : null,
      transaction_date:
        typeof r.transaction_date === "string" ? r.transaction_date : "",
      created_at: typeof r.created_at === "string" ? r.created_at : null,
      wallet_id: typeof r.wallet_id === "string" ? r.wallet_id : null,
      categories: normalizeCategory(r.categories),
    };
  });
}

export async function getWallets(): Promise<WalletRecord[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("wallets")
    .select("*")
    .order("created_at", { ascending: true });

  if (error) {
    console.error("getWallets error:", error.message, error.code, error.details);
    return [];
  }
  return (data ?? []).map((w) => ({
    ...(w as Record<string, unknown>),
    id: String(w.id),
    name: String(w.name ?? "Dompet"),
    balance: normalizeNumber(w.balance, 0),
  }));
}

export async function getRecentTransactions(
  limit = 10
): Promise<NormalizedTransaction[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("transactions")
    .select(
      "id, type, amount, voucher_saved, note, merchant, transaction_date, created_at, wallet_id, categories(name)"
    )
    .order("transaction_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error(
      "getRecentTransactions error:",
      error.message,
      error.code,
      error.details
    );
    return [];
  }
  return normalizeTransactions(data);
}

export async function getStreak() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data, error } = await supabase
    .from("user_streaks")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    console.error("getStreak error:", error.message, error.code, error.details);
    return null;
  }
  return data;
}

export async function adjustWalletBalance(walletId: string, delta: number) {
  const supabase = createClient();
  const { data: wallet, error } = await supabase
    .from("wallets")
    .select("balance")
    .eq("id", walletId)
    .single();

  if (error) throw new Error(error.message);
  if (!wallet) return;

  const nextBalance = Number(wallet.balance) + Number(delta);
  const { error: updErr } = await supabase
    .from("wallets")
    .update({ balance: nextBalance })
    .eq("id", walletId);

  if (updErr) throw new Error(updErr.message);
}

export async function saveTransaction(
  tx: ParsedTransaction & { transaction_date?: string | null },
  walletId: string
) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Silakan login dulu untuk menyimpan transaksi.");
  }

  // 1. Cari atau buat kategori berdasarkan nama hasil AI
  const slug = tx.category
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

  let { data: category } = await supabase
    .from("categories")
    .select("id")
    .eq("user_id", user.id)
    .eq("slug", slug)
    .maybeSingle();

  if (!category) {
    const { data: newCat, error: catErr } = await supabase
      .from("categories")
      .insert({
        user_id: user.id,
        name: tx.category,
        slug,
        type: tx.type === "income" ? "income" : "expense",
      })
      .select("id")
      .single();
    if (catErr) throw new Error(catErr.message);
    category = newCat;
  }

  // 2. Simpan transaksi (pakai tanggal struk/override bila ada, default tanggal lokal)
  const effectiveTxDate = sanitizeDateOnly(tx.transaction_date);
  const { error: txErr } = await supabase.from("transactions").insert({
    user_id: user.id,
    wallet_id: walletId,
    category_id: category.id,
    type: tx.type,
    amount: tx.amount,
    voucher_saved: tx.voucher_saved ?? 0,
    merchant: tx.merchant ?? null,
    note: tx.note,
    source: tx.source,
    transaction_date: effectiveTxDate,
  });
  if (txErr) throw new Error(txErr.message);

  // 3. Update saldo dompet (transfer antar dompet dikelola terpisah)
  if (tx.type !== "transfer") {
    const delta = tx.type === "income" ? tx.amount : -tx.amount;
    await adjustWalletBalance(walletId, delta);
  }

  // 4. Update Streak harian (pakai tanggal lokal)
  const today = toLocalDateString();
  const { data: streak } = await supabase
    .from("user_streaks")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!streak) {
    await supabase.from("user_streaks").insert({
      user_id: user.id,
      current_streak: 1,
      longest_streak: 1,
      last_logged_date: today,
    });
  } else if (streak.last_logged_date !== today) {
    const yesterday = toLocalDateString(new Date(Date.now() - 86400000));
    const nextStreak =
      streak.last_logged_date === yesterday ? streak.current_streak + 1 : 1;
    await supabase
      .from("user_streaks")
      .update({
        current_streak: nextStreak,
        longest_streak: Math.max(streak.longest_streak, nextStreak),
        last_logged_date: today,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", user.id);
  }
}