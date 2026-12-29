"use client";

import type { SplitLineItem } from "@/lib/splitBillEngine";

export type ReceiptProvider = "auto" | "grabfood" | "gofood" | "manual";
export type ExternalReceiptSource = ReceiptProvider | "shopeefood" | "text_file";

export interface BenchmarkReceiptItem {
  id: string;
  qty: number;
  name: string;
  unitPrice: number;
  lineTotal: number;
  notes?: string;
}

export interface BenchmarkReceipt {
  provider: Exclude<ReceiptProvider, "auto">;
  merchant: string;
  items: BenchmarkReceiptItem[];
  subtotal: number;
  taxAmount: number;
  serviceAmount: number;
  deliveryFee: number;
  platformFee: number;
  merchantDiscount: number;
  deliveryDiscount: number;
  orderDiscount: number;
  totalPaid: number;
  warnings: string[];
}

export interface ParsedExternalReceipt {
  source: Exclude<ExternalReceiptSource, "auto">;
  merchant: string;
  title: string;
  subtotal: number;
  taxPercent: number;
  servicePercent: number;
  discountAmount: number;
  items: Array<{
    label: string;
    amount: number;
  }>;
}

function toIdrNumber(raw: string): number {
  const cleaned = raw.replace(/rp/gi, "").replace(/\s+/g, "").trim();
  const isNegative = cleaned.startsWith("-") || cleaned.startsWith("(");
  const digitsOnly = cleaned.replace(/[^\d]/g, "");
  const val = digitsOnly ? Number(digitsOnly) : 0;
  return isNegative ? -val : val;
}

function detectProvider(text: string): Exclude<ReceiptProvider, "auto"> {
  const lower = text.toLowerCase();
  if (lower.includes("grabfood") || lower.includes("grab")) return "grabfood";
  if (
    lower.includes("gofood") ||
    lower.includes("gopud") ||
    lower.includes("gojek")
  ) {
    return "gofood";
  }
  return "manual";
}

function detectExternalSource(
  text: string
): Exclude<ExternalReceiptSource, "auto"> {
  const lower = text.toLowerCase();
  if (lower.includes("shopeefood") || lower.includes("shopee")) {
    return "shopeefood";
  }
  const provider = detectProvider(text);
  return provider === "manual" ? "text_file" : provider;
}

function matchFee(lines: string[], keys: string[]): number {
  for (const line of lines) {
    const lower = line.toLowerCase();
    if (keys.some((k) => lower.includes(k))) {
      const m = line.match(/-?\s*(?:rp\s*)?[\d.,]+/i);
      if (m) return Math.abs(toIdrNumber(m[0]));
    }
  }
  return 0;
}

export function parseBenchmarkReceipt(
  rawText: string,
  providerHint: ReceiptProvider = "auto"
): BenchmarkReceipt {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const provider =
    providerHint === "auto" ? detectProvider(rawText) : providerHint;

  const warnings: string[] = [];
  const headerLine = lines[0] || "Pesanan";
  const merchant = headerLine
    .replace(/^(grabfood|gofood|gopud|shopeefood)\s*[•\-–:]\s*/i, "")
    .trim();

  const feeKeywords = [
    "subtotal",
    "sub total",
    "harga makanan",
    "biaya pengiriman",
    "ongkos kirim",
    "ongkir",
    "biaya platform",
    "biaya jasa",
    "biaya aplikasi",
    "pajak",
    "pb1",
    "service",
    "diskon",
    "promo",
    "voucher",
    "total pembayaran",
    "total bayar",
    "total",
  ];

  const items: BenchmarkReceiptItem[] = [];
  let itemIdx = 0;

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    const lower = line.toLowerCase();
    if (feeKeywords.some((k) => lower.startsWith(k))) continue;

    if (/^(catatan|notes?)\s*:/i.test(line) && items.length > 0) {
      const noteText = line.replace(/^(catatan|notes?)\s*:/i, "").trim();
      items[items.length - 1].notes = noteText;
      continue;
    }

    const m = line.match(
      /^(?:(\d+)\s*x\s*)?(.+?)\s{2,}(?:rp\s*)?([\d.,]+)$|^(?:(\d+)\s*x\s*)?(.+?)\s+(?:rp\s*)?([\d.,]{3,})$/i
    );
    if (m) {
      const qty = Math.max(1, Number(m[1] || m[4]) || 1);
      const name = (m[2] || m[5] || "").trim();
      const lineTotal = Math.abs(toIdrNumber(m[3] || m[6] || "0"));
      if (name && lineTotal > 0) {
        itemIdx += 1;
        items.push({
          id: `item_${itemIdx}`,
          qty,
          name,
          unitPrice: Math.round(lineTotal / qty),
          lineTotal,
        });
      }
    }
  }

  const itemsSum = items.reduce((acc, it) => acc + it.lineTotal, 0);
  const parsedSubtotal = matchFee(lines, [
    "subtotal",
    "sub total",
    "harga makanan",
  ]);
  const subtotal = parsedSubtotal > 0 ? parsedSubtotal : itemsSum;

  if (parsedSubtotal > 0 && itemsSum > 0 && parsedSubtotal !== itemsSum) {
    warnings.push(
      `Subtotal struk (${parsedSubtotal}) beda dari jumlah item (${itemsSum}).`
    );
  }

  const taxAmount = matchFee(lines, ["pajak", "pb1", "tax"]);
  const serviceAmount = matchFee(lines, ["service", "layanan"]);
  const deliveryFee = matchFee(lines, [
    "biaya pengiriman",
    "ongkos kirim",
    "ongkir",
  ]);
  const platformFee = matchFee(lines, [
    "biaya platform",
    "biaya jasa",
    "biaya aplikasi",
  ]);

  const merchantDiscount = matchFee(lines, [
    "diskon resto",
    "diskon toko",
    "promo resto",
  ]);
  const deliveryDiscount = matchFee(lines, [
    "diskon ongkir",
    "promo ongkir",
    "gratis ongkir",
  ]);
  const orderDiscount = matchFee(lines, [
    "diskon",
    "promo gopood",
    "promo gofood",
    "promo grab",
    "voucher",
  ]);

  const totalPaidFromLine = matchFee(lines, [
    "total pembayaran",
    "total bayar",
    "total",
  ]);
  const computedTotal = Math.max(
    0,
    subtotal +
      taxAmount +
      serviceAmount +
      deliveryFee +
      platformFee -
      merchantDiscount -
      deliveryDiscount -
      orderDiscount
  );
  const totalPaid = totalPaidFromLine > 0 ? totalPaidFromLine : computedTotal;

  return {
    provider,
    merchant: merchant || "Merchant",
    items,
    subtotal,
    taxAmount,
    serviceAmount,
    deliveryFee,
    platformFee,
    merchantDiscount,
    deliveryDiscount,
    orderDiscount,
    totalPaid,
    warnings,
  };
}

export function parseExternalReceipt(
  rawText: string,
  preferredSource: ExternalReceiptSource = "auto",
  seedCounter = 1
): ParsedExternalReceipt {
  const normalizedText = rawText
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, "\n")
    .replace(/\r\n/g, "\n");

  const providerHint: ReceiptProvider =
    preferredSource === "grabfood" || preferredSource === "gofood"
      ? preferredSource
      : "auto";

  const bench = parseBenchmarkReceipt(normalizedText, providerHint);
  const source =
    preferredSource === "auto"
      ? detectExternalSource(normalizedText)
      : preferredSource;

  const sourceLabelMap: Record<Exclude<ExternalReceiptSource, "auto">, string> =
    {
      grabfood: "GrabFood",
      gofood: "GoFood",
      shopeefood: "ShopeeFood",
      text_file: "Struk Impor",
      manual: "Manual",
    };

  const label = sourceLabelMap[source];
  const baseSubtotal = bench.subtotal;
  const taxPercent =
    baseSubtotal > 0 && bench.taxAmount > 0
      ? Math.round((bench.taxAmount / baseSubtotal) * 1000) / 10
      : 0;
  const servicePool = bench.serviceAmount + bench.platformFee + bench.deliveryFee;
  const servicePercent =
    baseSubtotal > 0 && servicePool > 0
      ? Math.round((servicePool / baseSubtotal) * 1000) / 10
      : 0;

  const discountAmount =
    bench.merchantDiscount + bench.deliveryDiscount + bench.orderDiscount;

  const items =
    bench.items.length > 0
      ? bench.items.map((it) => ({
          label: it.qty > 1 ? `${it.qty}x ${it.name}` : it.name,
          amount: it.lineTotal,
        }))
      : baseSubtotal > 0
        ? [{ label: `Pesanan ${label} #${seedCounter}`, amount: baseSubtotal }]
        : [];

  return {
    source,
    merchant: `${label} • ${bench.merchant}`,
    title: `${label} - ${bench.merchant}`,
    subtotal: baseSubtotal,
    taxPercent,
    servicePercent,
    discountAmount,
    items,
  };
}

export function toSplitLineItems(
  parsed: ParsedExternalReceipt,
  participantIds: string[],
  idPrefix = "imp"
): SplitLineItem[] {
  return parsed.items.map((it, idx) => ({
    id: `${idPrefix}_${idx}`,
    label: it.label,
    amount: it.amount,
    assignedParticipantIds: participantIds,
  }));
}

export async function readExternalReceiptFile(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  const buffer = await file.arrayBuffer();

  if (name.endsWith(".pdf")) {
    const decoder = new TextDecoder("latin1");
    const raw = decoder.decode(buffer);
    const matches = Array.from(raw.matchAll(/\(([^()]{2,120})\)/g)).map(
      (m) => m[1]
    );
    return matches.join("\n").trim();
  }

  return new TextDecoder("utf-8").decode(buffer);
}