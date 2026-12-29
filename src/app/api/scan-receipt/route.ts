import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function POST(req: NextRequest) {
  try {
    const { imageBase64, mimeType = "image/jpeg" } = await req.json();

    if (!imageBase64) {
      return NextResponse.json(
        { error: "Gambar struk tidak ditemukan" },
        { status: 400 }
      );
    }

    // Bersihkan prefix data URL jika ada (contoh: data:image/jpeg;base64,...)
    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, "");

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: [
        {
          inlineData: {
            mimeType,
            data: cleanBase64,
          },
        },
        {
          text: `Analisa foto struk belanja atau screenshot transaksi digital (ShopeePay/GoPay/OVO/Transfer) ini.
          Ekstrak:
          - merchant: nama toko/merchant
          - total_amount: total akhir yang dibayar user (angka bulat Rupiah)
          - voucher_saved: total diskon/potongan voucher jika ada (0 jika tidak ada)
          - category: kategori transaksi yang paling cocok (contoh: "Makanan & Minuman", "Kopi & Nongkrong", "Belanja", "Transportasi", "Top Up Game")
          - note: ringkasan singkat barang/transaksi
          - date: tanggal transaksi format YYYY-MM-DD (kosongkan jika tidak terbaca)`,
        },
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            merchant: { type: Type.STRING },
            total_amount: { type: Type.NUMBER },
            voucher_saved: { type: Type.NUMBER },
            category: { type: Type.STRING },
            note: { type: Type.STRING },
            date: { type: Type.STRING },
          },
          required: ["merchant", "total_amount", "voucher_saved", "category"],
        },
      },
    });

    const parsed = JSON.parse(response.text || "{}");
    return NextResponse.json(parsed);
  } catch (error) {
    console.error("scan-receipt error:", error);
    return NextResponse.json(
      { error: "Gagal membaca struk dengan AI" },
      { status: 500 }
    );
  }
}