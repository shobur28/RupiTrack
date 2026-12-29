import { NextResponse } from "next/server";

interface AdvisorRequest {
  personaName?: string;
  personaTagline?: string;
  totalIncome?: number;
  totalExpense?: number;
  topCategories?: { name: string; amount: number; pct: number }[];
  txCount?: number;
}

const formatRupiah = (amount: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  })
    .format(amount)
    .replace("Rp", "Rp ");

function buildLocalFallback({
  totalIncome = 0,
  totalExpense = 0,
  topCategories = [],
}: AdvisorRequest) {
  const biggest = topCategories[0];
  const savingsEst = biggest ? Math.round(biggest.amount * 0.2) : 0;
  const ratio =
    totalIncome > 0
      ? Math.round((totalExpense / totalIncome) * 100)
      : totalExpense > 0
      ? 100
      : 0;

  return {
    summary: biggest
      ? `Pengeluaran terbesarmu ada di ${biggest.name} (${biggest.pct}% dari total ${formatRupiah(totalExpense)}). Rasio belanja terhadap pemasukanmu sekitar ${ratio}%.`
      : "Belum cukup data pengeluaran untuk dianalisa. Catat beberapa transaksi dulu ya!",
    roast:
      biggest && biggest.pct >= 40
        ? `Waduh, ${biggest.name} sudah makan hampir setengah budgetmu! Hati-hati kebobolan di akhir bulan.`
        : "Distribusi pengeluaranmu cukup merata, tapi tetap pantau transaksi kecil yang sering tak terasa.",
    tips: [
      biggest
        ? `Pangkas 20% budget ${biggest.name} minggu depan untuk hemat sekitar ${formatRupiah(savingsEst)}.`
        : "Mulai catat semua transaksi harian agar AI bisa kasih target hemat yang akurat.",
      "Terapkan aturan 24 jam sebelum checkout belanja non-primer.",
      "Sisihkan minimal 10–20% setiap ada pemasukan baru ke target tabungan.",
    ],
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

  const {
    personaName = "Rupi Warm",
    personaTagline = "Hangat & playful",
    totalIncome = 0,
    totalExpense = 0,
    topCategories = [],
    txCount = 0,
  } = body;

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(buildLocalFallback(body));
  }

  try {
    const catText = topCategories
      .map((c) => `- ${c.name}: ${formatRupiah(c.amount)} (${c.pct}%)`)
      .join("\n");

    const prompt = `Kamu adalah asisten keuangan RupiTrack dengan persona "${personaName}" (${personaTagline}).
Analisa data keuangan user berikut dalam Bahasa Indonesia yang santai, tajam, dan actionable:
- Jumlah transaksi: ${txCount}
- Total pemasukan: ${formatRupiah(totalIncome)}
- Total pengeluaran: ${formatRupiah(totalExpense)}
- Top kategori pengeluaran:
${catText || "- Belum ada pengeluaran"}

Balas HANYA dalam format JSON valid tanpa markdown backtick:
{
  "summary": "1-2 kalimat ringkasan kondisi arus kas",
  "roast": "1 kalimat teguran halus/roast sesuai persona",
  "tips": ["aksi konkret 1", "aksi konkret 2", "aksi konkret 3"]
}`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json" },
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      console.error("Gemini API failed:", res.status, errText);
      return NextResponse.json(buildLocalFallback(body));
    }

    const data = await res.json();
    const rawText =
      data?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    const cleaned = rawText
      .replace(/^```json\s*/i, "")
      .replace(/```$/i, "")
      .trim();
    const parsed = JSON.parse(cleaned);

    return NextResponse.json({
      summary: parsed.summary || buildLocalFallback(body).summary,
      roast: parsed.roast || buildLocalFallback(body).roast,
      tips:
        Array.isArray(parsed.tips) && parsed.tips.length > 0
          ? parsed.tips.slice(0, 3)
          : buildLocalFallback(body).tips,
      source: "gemini",
    });
  } catch (err) {
    console.error("AI Advisor error (falling back to local-smart):", err);
    return NextResponse.json(buildLocalFallback(body));
  }
}