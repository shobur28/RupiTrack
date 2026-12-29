"use client";

export type SplitMode = "equal" | "exact" | "percent" | "itemized";

export interface SplitParticipant {
  id: string;
  name: string;
  phoneOrHandle?: string;
  paidAmount: number; // berapa yang sudah ditalangin orang ini
  exactShare?: number;
  percentShare?: number;
  settled: boolean;
}

export interface SplitLineItem {
  id: string;
  label: string;
  amount: number; // subtotal item (sebelum pajak/diskon)
  assignedParticipantIds: string[];
}

export interface SplitBillDraft {
  id: string;
  title: string;
  merchant?: string;
  currency: "IDR";
  subtotal: number;
  taxPercent: number; // misal 10 untuk PB1
  servicePercent: number; // misal 5
  discountAmount: number; // voucher / promo
  mode: SplitMode;
  participants: SplitParticipant[];
  items: SplitLineItem[];
  createdAt: string;
}

export interface ParticipantBreakdown {
  participantId: string;
  name: string;
  itemsSubtotal: number;
  taxAndServiceShare: number;
  discountShare: number;
  totalOwed: number;
  paidAmount: number;
  netBalance: number; // positif = berhak terima, negatif = harus bayar
  settled: boolean;
}

export interface SettlementTransfer {
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  amount: number;
}

export interface SplitComputation {
  baseSubtotal: number;
  taxAmount: number;
  serviceAmount: number;
  grandTotal: number;
  breakdowns: ParticipantBreakdown[];
  transfers: SettlementTransfer[];
  isBalanced: boolean;
  diffFromGrandTotal: number;
}

const STORAGE_KEY = "rupitrack_split_bills_v1";

export function formatIdr(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  })
    .format(Math.round(amount))
    .replace("Rp", "Rp ");
}

export function computeSplitBill(draft: SplitBillDraft): SplitComputation {
  const participants = draft.participants.length
    ? draft.participants
    : [
        {
          id: "me",
          name: "Kamu",
          paidAmount: 0,
          settled: false,
        },
      ];

  const itemsSubtotal =
    draft.mode === "itemized" && draft.items.length > 0
      ? draft.items.reduce((acc, it) => acc + Math.max(0, Number(it.amount) || 0), 0)
      : Math.max(0, Number(draft.subtotal) || 0);

  const taxAmount = Math.round(itemsSubtotal * (Math.max(0, draft.taxPercent) / 100));
  const serviceAmount = Math.round(
    itemsSubtotal * (Math.max(0, draft.servicePercent) / 100)
  );
  const discountAmount = Math.max(0, Number(draft.discountAmount) || 0);
  const grandTotal = Math.max(0, itemsSubtotal + taxAmount + serviceAmount - discountAmount);

  const shareMap = new Map<string, number>();
  const itemShareMap = new Map<string, number>();
  participants.forEach((p) => {
    shareMap.set(p.id, 0);
    itemShareMap.set(p.id, 0);
  });

  if (draft.mode === "itemized" && draft.items.length > 0) {
    for (const item of draft.items) {
      const amt = Math.max(0, Number(item.amount) || 0);
      const targets = item.assignedParticipantIds.filter((id) => shareMap.has(id));
      const effectiveTargets = targets.length > 0 ? targets : participants.map((p) => p.id);
      const basePerPerson = Math.floor(amt / effectiveTargets.length);
      let remainder = amt - basePerPerson * effectiveTargets.length;

      effectiveTargets.forEach((id) => {
        const extra = remainder > 0 ? 1 : 0;
        if (remainder > 0) remainder -= 1;
        const add = basePerPerson + extra;
        itemShareMap.set(id, (itemShareMap.get(id) || 0) + add);
        shareMap.set(id, (shareMap.get(id) || 0) + add);
      });
    }
  } else if (draft.mode === "exact") {
    participants.forEach((p) => {
      shareMap.set(p.id, Math.max(0, Math.round(Number(p.exactShare) || 0)));
    });
  } else if (draft.mode === "percent") {
    const totalPct = participants.reduce(
      (acc, p) => acc + Math.max(0, Number(p.percentShare) || 0),
      0
    );
    const denom = totalPct > 0 ? totalPct : participants.length;
    let allocated = 0;
    participants.forEach((p, idx) => {
      if (idx === participants.length - 1) {
        shareMap.set(p.id, Math.max(0, itemsSubtotal - allocated));
      } else {
        const weight =
          totalPct > 0 ? Math.max(0, Number(p.percentShare) || 0) / denom : 1 / denom;
        const val = Math.round(itemsSubtotal * weight);
        allocated += val;
        shareMap.set(p.id, val);
      }
    });
  } else {
    // equal
    const count = participants.length;
    const base = Math.floor(itemsSubtotal / count);
    let rem = itemsSubtotal - base * count;
    participants.forEach((p) => {
      const extra = rem > 0 ? 1 : 0;
      if (rem > 0) rem -= 1;
      shareMap.set(p.id, base + extra);
    });
  }

  const rawItemTotal = Array.from(shareMap.values()).reduce((a, b) => a + b, 0);
  const feePool = taxAmount + serviceAmount;

  const breakdowns: ParticipantBreakdown[] = participants.map((p) => {
    const pItem = shareMap.get(p.id) || 0;
    const ratio = rawItemTotal > 0 ? pItem / rawItemTotal : 1 / participants.length;
    const taxAndServiceShare = Math.round(feePool * ratio);
    const discountShare = Math.round(discountAmount * ratio);
    const totalOwed = Math.max(0, pItem + taxAndServiceShare - discountShare);
    const paidAmount = Math.max(0, Number(p.paidAmount) || 0);
    const netBalance = paidAmount - totalOwed;

    return {
      participantId: p.id,
      name: p.name || "Peserta",
      itemsSubtotal: draft.mode === "itemized" ? itemShareMap.get(p.id) || 0 : pItem,
      taxAndServiceShare,
      discountShare,
      totalOwed,
      paidAmount,
      netBalance,
      settled: p.settled,
    };
  });

  // Koreksi pembulatan 1-2 rupiah ke peserta pertama agar total konsisten
  const computedSum = breakdowns.reduce((acc, b) => acc + b.totalOwed, 0);
  const diffFromGrandTotal = grandTotal - computedSum;
  if (breakdowns.length > 0 && diffFromGrandTotal !== 0 && Math.abs(diffFromGrandTotal) <= 5) {
    breakdowns[0].totalOwed = Math.max(0, breakdowns[0].totalOwed + diffFromGrandTotal);
    breakdowns[0].netBalance = breakdowns[0].paidAmount - breakdowns[0].totalOwed;
  }

  // Debt simplification (greedy matching creditors <-> debtors)
  const creditors = breakdowns
    .filter((b) => !b.settled && b.netBalance > 0)
    .map((b) => ({ id: b.participantId, name: b.name, amount: b.netBalance }))
    .sort((a, b) => b.amount - a.amount);

  const debtors = breakdowns
    .filter((b) => !b.settled && b.netBalance < 0)
    .map((b) => ({ id: b.participantId, name: b.name, amount: Math.abs(b.netBalance) }))
    .sort((a, b) => b.amount - a.amount);

  const transfers: SettlementTransfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const settleAmt = Math.min(debtor.amount, creditor.amount);
    if (settleAmt > 0) {
      transfers.push({
        fromId: debtor.id,
        fromName: debtor.name,
        toId: creditor.id,
        toName: creditor.name,
        amount: settleAmt,
      });
    }
    debtor.amount -= settleAmt;
    creditor.amount -= settleAmt;
    if (debtor.amount === 0) i += 1;
    if (creditor.amount === 0) j += 1;
  }

  const totalPaid = breakdowns.reduce((acc, b) => acc + b.paidAmount, 0);
  const isBalanced = Math.abs(totalPaid - grandTotal) <= 5;

  return {
    baseSubtotal: itemsSubtotal,
    taxAmount,
    serviceAmount,
    grandTotal,
    breakdowns,
    transfers,
    isBalanced,
    diffFromGrandTotal,
  };
}

export function buildWhatsAppSummary(
  draft: SplitBillDraft,
  comp: SplitComputation
): string {
  const lines: string[] = [
    `*SPLIT BILL: ${draft.title || "Patungan"}*${draft.merchant ? ` (${draft.merchant})` : ""}`,
    `Subtotal: ${formatIdr(comp.baseSubtotal)}`,
  ];
  if (comp.taxAmount > 0) lines.push(`Pajak (${draft.taxPercent}%): ${formatIdr(comp.taxAmount)}`);
  if (comp.serviceAmount > 0)
    lines.push(`Service (${draft.servicePercent}%): ${formatIdr(comp.serviceAmount)}`);
  if (draft.discountAmount > 0)
    lines.push(`Diskon/Voucher: -${formatIdr(draft.discountAmount)}`);
  lines.push(`*Total: ${formatIdr(comp.grandTotal)}*`, "");
  lines.push("*Rincian per orang:*");
  for (const b of comp.breakdowns) {
    lines.push(
      `• ${b.name}: ${formatIdr(b.totalOwed)} (talang: ${formatIdr(b.paidAmount)}) ${b.settled ? "✅" : ""}`
    );
  }
  if (comp.transfers.length > 0) {
    lines.push("", "*Rencana transfer (simplified):*");
    for (const t of comp.transfers) {
      lines.push(`→ ${t.fromName} transfer ${formatIdr(t.amount)} ke ${t.toName}`);
    }
  }
  return lines.join("\n");
}

export function loadSavedSplitBills(): SplitBillDraft[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SplitBillDraft[]) : [];
  } catch {
    return [];
  }
}

export function saveSplitBillToHistory(draft: SplitBillDraft): SplitBillDraft[] {
  const current = loadSavedSplitBills();
  const next = [draft, ...current.filter((d) => d.id !== draft.id)].slice(0, 20);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }
  return next;
}