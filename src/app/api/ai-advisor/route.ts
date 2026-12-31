import { NextResponse } from "next/server";

interface TopCategoryInput {
  name?: string;
  category?: string;
  amount?: number;
  pct?: number;
}

interface AdvisorRequest {
  personaName?: string;
  personaTagline?: string;
  totalIncome?: number;
  totalExpense?: number;
  monthlyBudget?: number;
  monthlyExpense?: number;
  remainingBudget?: number;
  budgetRatio?: number;
  totalBalance?: number;
  walletCount?: number;
  unpaidRecurringBills?: number;
  topCategories?: TopCategoryInput[];
  txCount?: number;
}

interface AdvisorResponse {
  headline: string;
  summary: string;
  roast: string;
  tips: string[];
  actionItem: string;
  source: "gemini" | "local-smart";
}

const formatRupiah = (amount: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  })
    .format(Number.isFinite(amount) ? amount : 0)
    .replace("Rp", "Rp ");

function normalizeCategories(topCategories: TopCategoryInput[] = []) {
  return topCategories.map((c) => ({
    name: c.name || c.category || "Lainnya",
    amount: Number(c.amount || 0),
    pct: Number(c.pct || 0),
  }));
}

function buildLocalFallback(body: AdvisorRequest): AdvisorResponse {
  const expense = Number(body.monthlyExpense ?? body.totalExpense ?? 0);
  const incomeOrBudget = Number(body.monthlyBudget ?? body.totalIncome ?? 0);
  const unpaid = Number(body.unpaidRecurringBills ?? 0);
  const categories = normalizeCategories(body.topCategories);
  const biggest = categories[0];

  const ratio =
    typeof body.budgetRatio === "number"
      ? body.budgetRatio
      : incomeOrBudget > 0
      ? Math.min(100, Math.round((expense / incomeOrBudget) * 100))
      : expense > 0
      ? 100
      : 0;

  const isTight = ratio >= 85;
  const savingsEst = biggest ? Math.round(biggest.amount * 0.2) : 0;

  const roast =
    biggest && biggest.pct >= 40
      ? `Waduh, ${biggest.name} sudah makan hampir setengah porsi! Hati-hati kebobolan di akhir bulan.`
      : "Distribusi pengeluaranmu cukup merata, tapi tetap pantau transaksi kecil yang sering tak terasa.";

  const summary = biggest
    ? `Terpakai ${ratio}% (${formatRupiah(expense)}). Kategori terbesar: ${biggest.name} (${biggest.pct}%). Tagihan rutin belum bayar: ${formatRupiah(unpaid)}.`
    : `Terpakai ${ratio}% (${formatRupiah(expense)}). Tagihan rutin belum bayar: ${formatRupiah(unpaid)}.`;

  const tips = [
    biggest
      ? `Pangkas 20% budget ${biggest.name} minggu depan untuk hemat sekitar ${formatRupiah(savingsEst)}.`
      : "Catat transaksi harian agar pola pengeluaran terbaca.",
    isTight
      ? "Pakai mode hemat dan tunda belanja non-primer sampai gajian."
      : "Terapkan aturan 24 jam sebelum checkout belanja impulsif.",
    "Sisihkan minimal 10–20% setiap ada pemasukan ke Target Impian.",
  ];

  return {
    headline: isTight ? "Rem Pengeluaran Dulu" : "Ritme Kas Terjaga",
    summary,
    roast,
    tips,
    actionItem:
      unpaid > 0
        ? "Cek Pembayaran Rutin sebelum belanja impulsif."
        : "Amankan sebagian sisa kas ke Target Impian.",
    source: "local-smart",
  };
}

export async function POST(req: Request) {
  let body: AdvisorRequest = {};
  try {
    body = (await req.json()) as AdvisorRequest;
  } catch {
    return NextResponse.json(buildLocalFallback({}));
  }

  const fallback = buildLocalFallback(body);
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(fallback);
  }

  const {
    personaName = "Rupi Warm",
    personaTagline = "Hangat & playful",
    totalIncome = 0,
    monthlyBudget = 0,
    unpaidRecurringBills = 0,
    txCount = 0,
  } = body;

  const expense = Number(body.monthlyExpense ?? body.totalExpense ?? 0);
  const categories = normalizeCategories(body.topCategories);

  try {
    const catText = categories
      .map((c) => `- ${c.name}: ${formatRupiah(c.amount)} (${c.pct}%)`)
      .join("\n");

    const prompt = `Kamu adalah asisten keuangan RupiTrack dengan persona "${personaName}" (${personaTagline}).
Analisa data keuangan user berikut dalam Bahasa Indonesia yang santai, tajam, dan actionable:
- Jumlah transaksi: ${txCount}
- Total pemasukan: ${formatRupiah(Number(totalIncome))}
- Budget bulanan: ${formatRupiah(Number(monthlyBudget))}
- Total pengeluaran: ${formatRupiah(expense)}
- Tagihan rutin belum bayar: ${formatRupiah(Number(unpaidRecurringBills))}
- Top kategori pengeluaran:
${catText || "- Belum ada pengeluaran"}

Balas HANYA dalam format JSON valid tanpa markdown backtick:
{
  "headline": "judul singkat 2-4 kata",
  "summary": "1-2 kalimat ringkasan kondisi arus kas",
  "roast": "1 kalimat teguran halus/roast sesuai persona",
  "tips": ["aksi konkret 1", "aksi konkret 2", "aksi konkret 3"],
  "actionItem": "1 langkah berikutnya yang paling mendesak"
}`;

    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        signal: AbortSignal.timeout(12_000),
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json" },
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      console.error("Gemini API failed:", res.status, errText);
      return NextResponse.json(fallback);
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    const cleaned = rawText
      .replace(/^```json\s*/i, "")
      .replace(/```$/i, "")
      .trim();
    const parsed = JSON.parse(cleaned) as Partial<AdvisorResponse>;

    return NextResponse.json({
      headline: parsed.headline || fallback.headline,
      summary: parsed.summary || fallback.summary,
      roast: parsed.roast || fallback.roast,
      tips:
        Array.isArray(parsed.tips) && parsed.tips.length > 0
          ? parsed.tips.slice(0, 3)
          : fallback.tips,
      actionItem: parsed.actionItem || fallback.actionItem,
      source: "gemini",
    } satisfies AdvisorResponse);
  } catch (err) {
    console.error("AI Advisor error (falling back to local-smart):", err);
    return NextResponse.json(fallback);
  }
}