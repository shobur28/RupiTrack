"use client";

import { createClient } from "@/lib/supabase";

export interface SavingGoalRow {
  id: string;
  title: string;
  target: number;
  current: number;
}

export interface RecurringBillRow {
  id: string;
  name: string;
  amount: number;
  dueDay: number;
  lastPaidMonth: string | null;
}

const GOALS_LS_KEY = "rupitrack_goals";
const BILLS_LS_KEY = "rupitrack_bills";
const MIGRATION_FLAG_PREFIX = "rupitrack_plans_migrated_v1_";

function readLocalJson<T>(key: string): T[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeLocalJson<T>(key: string, value: T[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchGoalsWithMigration(userId: string): Promise<SavingGoalRow[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("saving_goals")
    .select("id, title, target_amount, current_amount")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) throw error;

  const migrationKey = `${MIGRATION_FLAG_PREFIX}goals_${userId}`;
  const alreadyMigrated =
    typeof window !== "undefined" && localStorage.getItem(migrationKey) === "1";

  if ((data?.length ?? 0) === 0 && !alreadyMigrated) {
    const legacyGoals = readLocalJson<SavingGoalRow>(GOALS_LS_KEY).filter(
      (g) => g.title && Number(g.target) > 0
    );
    if (legacyGoals.length > 0) {
      const { data: inserted } = await supabase
        .from("saving_goals")
        .insert(
          legacyGoals.map((g) => ({
            user_id: userId,
            title: g.title.trim(),
            target_amount: Number(g.target),
            current_amount: Math.max(0, Number(g.current || 0)),
          }))
        )
        .select("id, title, target_amount, current_amount");

      if (typeof window !== "undefined") localStorage.setItem(migrationKey, "1");
      if (inserted && inserted.length > 0) {
        const mapped = inserted.map((r) => ({
          id: r.id,
          title: r.title,
          target: Number(r.target_amount),
          current: Number(r.current_amount),
        }));
        writeLocalJson(GOALS_LS_KEY, mapped);
        return mapped;
      }
    }
    if (typeof window !== "undefined") localStorage.setItem(migrationKey, "1");
  }

  const mapped = (data ?? []).map((r) => ({
    id: r.id,
    title: r.title,
    target: Number(r.target_amount),
    current: Number(r.current_amount),
  }));
  writeLocalJson(GOALS_LS_KEY, mapped);
  return mapped;
}

export async function createGoalRemote(
  userId: string,
  payload: { title: string; target: number; current: number }
): Promise<SavingGoalRow> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("saving_goals")
    .insert({
      user_id: userId,
      title: payload.title.trim(),
      target_amount: payload.target,
      current_amount: payload.current,
    })
    .select("id, title, target_amount, current_amount")
    .single();

  if (error) throw error;
  return {
    id: data.id,
    title: data.title,
    target: Number(data.target_amount),
    current: Number(data.current_amount),
  };
}

export async function updateGoalCurrentRemote(
  userId: string,
  goalId: string,
  current: number
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from("saving_goals")
    .update({ current_amount: current, updated_at: new Date().toISOString() })
    .eq("id", goalId)
    .eq("user_id", userId);
  if (error) throw error;
}

export async function deleteGoalRemote(userId: string, goalId: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from("saving_goals")
    .delete()
    .eq("id", goalId)
    .eq("user_id", userId);
  if (error) throw error;
}

export async function fetchBillsWithMigration(userId: string): Promise<RecurringBillRow[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("recurring_bills")
    .select("id, name, amount, due_day, last_paid_cycle")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) throw error;

  const migrationKey = `${MIGRATION_FLAG_PREFIX}bills_${userId}`;
  const alreadyMigrated =
    typeof window !== "undefined" && localStorage.getItem(migrationKey) === "1";

  if ((data?.length ?? 0) === 0 && !alreadyMigrated) {
    const legacyBills = readLocalJson<RecurringBillRow>(BILLS_LS_KEY).filter(
      (b) => b.name && Number(b.amount) > 0
    );
    if (legacyBills.length > 0) {
      const { data: inserted } = await supabase
        .from("recurring_bills")
        .insert(
          legacyBills.map((b) => ({
            user_id: userId,
            name: b.name.trim(),
            amount: Number(b.amount),
            due_day: Math.min(31, Math.max(1, Number(b.dueDay || 1))),
            last_paid_cycle: b.lastPaidMonth ?? null,
          }))
        )
        .select("id, name, amount, due_day, last_paid_cycle");

      if (typeof window !== "undefined") localStorage.setItem(migrationKey, "1");
      if (inserted && inserted.length > 0) {
        const mapped = inserted.map((r) => ({
          id: r.id,
          name: r.name,
          amount: Number(r.amount),
          dueDay: Number(r.due_day),
          lastPaidMonth: r.last_paid_cycle,
        }));
        writeLocalJson(BILLS_LS_KEY, mapped);
        return mapped;
      }
    }
    if (typeof window !== "undefined") localStorage.setItem(migrationKey, "1");
  }

  const mapped = (data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    amount: Number(r.amount),
    dueDay: Number(r.due_day),
    lastPaidMonth: r.last_paid_cycle,
  }));
  writeLocalJson(BILLS_LS_KEY, mapped);
  return mapped;
}

export async function createBillRemote(
  userId: string,
  payload: { name: string; amount: number; dueDay: number }
): Promise<RecurringBillRow> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("recurring_bills")
    .insert({
      user_id: userId,
      name: payload.name.trim(),
      amount: payload.amount,
      due_day: payload.dueDay,
      last_paid_cycle: null,
    })
    .select("id, name, amount, due_day, last_paid_cycle")
    .single();

  if (error) throw error;
  return {
    id: data.id,
    name: data.name,
    amount: Number(data.amount),
    dueDay: Number(data.due_day),
    lastPaidMonth: data.last_paid_cycle,
  };
}

export async function markBillPaidRemote(
  userId: string,
  billId: string,
  cycleKey: string
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from("recurring_bills")
    .update({ last_paid_cycle: cycleKey, updated_at: new Date().toISOString() })
    .eq("id", billId)
    .eq("user_id", userId);
  if (error) throw error;
}

export async function deleteBillRemote(userId: string, billId: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from("recurring_bills")
    .delete()
    .eq("id", billId)
    .eq("user_id", userId);
  if (error) throw error;
}