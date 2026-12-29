import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY belum diset di .env.local (atau dev server belum di-restart)" },
        { status: 500 }
      );
    }

    const { text } = await req.json();

    if (!text || typeof text !== "string") {
      return NextResponse.json(
        { error: "Teks transkrip suara tidak boleh kosong" },
        { status: 400 }
      );
    }

    const ai = new GoogleGenAI({ apiKey });

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: `Ekstrak informasi transaksi keuangan pribadi dari kalimat bahasa Indonesia berikut: "${text}".
      Jika nominal disebut dalam bentuk singkatan ("12rb", "12 ribu", "1.5jt"), konversi ke angka bulat penuh (12000, 1500000).
      Jika user tampak ragu atau nominal ambigu, berikan 1-2 alternatif nominal di confidence_alternatives.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            type: {
              type: Type.STRING,
              enum: ["income", "expense", "transfer"],
            },
            amount: { type: Type.NUMBER },
            note: { type: Type.STRING },
            category: { type: Type.STRING },
            wallet: { type: Type.STRING },
            confidence_alternatives: {
              type: Type.ARRAY,
              items: { type: Type.NUMBER },
            },
          },
          required: ["type", "amount", "note", "category"],
        },
      },
    });

    const rawText = response.text || "{}";
    const parsed = JSON.parse(rawText);
    return NextResponse.json(parsed);
  } catch (error: unknown) {
    console.error("parse-voice error:", error);
    const message =
      error instanceof Error ? error.message : "Gagal memproses suara dengan AI";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}