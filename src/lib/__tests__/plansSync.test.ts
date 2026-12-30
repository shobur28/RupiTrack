import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  fetchGoalsWithMigration,
  createGoalRemote,
  updateGoalCurrentRemote,
  deleteGoalRemote,
  fetchBillsWithMigration,
  createBillRemote,
  markBillPaidRemote,
  deleteBillRemote,
} from "@/lib/plansSync";
import { createClient } from "@/lib/supabase";

vi.mock("@/lib/supabase", () => ({
  createClient: vi.fn(),
}));

type MockChain = {
  select: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  order: ReturnType<typeof vi.fn>;
  insert: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
};

function makeSupabaseMock(handlers: {
  selectRows?: unknown[];
  selectError?: unknown;
  insertRows?: unknown[];
  insertSingleRow?: unknown;
  insertError?: unknown;
  updateError?: unknown;
  deleteError?: unknown;
}) {
  const chain: MockChain = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    order: vi.fn(async () => ({
      data: handlers.selectRows ?? [],
      error: handlers.selectError ?? null,
    })),
    insert: vi.fn((payload) => {
      const rows = Array.isArray(payload) ? payload : [payload];
      const enriched = rows.map((r, idx) => ({
        id: `row-${idx + 1}`,
        ...r,
      }));
      return {
        select: vi.fn(() => ({
          single: vi.fn(async () => ({
            data: handlers.insertSingleRow ?? enriched[0],
            error: handlers.insertError ?? null,
          })),
          then: undefined,
          // untuk insert batch di migrasi
          [Symbol.toStringTag]: "Promise",
          // kembalikan promise-like lewat mockResolvedValue di bawah jika perlu
        })),
      };
    }),
    update: vi.fn(() => ({
      eq: vi.fn(() => ({
        eq: vi.fn(async () => ({ error: handlers.updateError ?? null })),
      })),
    })),
    delete: vi.fn(() => ({
      eq: vi.fn(() => ({
        eq: vi.fn(async () => ({ error: handlers.deleteError ?? null })),
      })),
    })),
  };

  // Override insert.select agar mendukung `await supabase.from(...).insert(...).select(...)`
  chain.insert = vi.fn((payload) => {
    const rows = Array.isArray(payload) ? payload : [payload];
    const enriched = rows.map((r, idx) => ({ id: `row-${idx + 1}`, ...r }));
    const selectResult = Promise.resolve({
      data: handlers.insertRows ?? enriched,
      error: handlers.insertError ?? null,
    }) as Promise<{ data: unknown[]; error: unknown }> & {
      single: ReturnType<typeof vi.fn>;
    };
    selectResult.single = vi.fn(async () => ({
      data: handlers.insertSingleRow ?? enriched[0],
      error: handlers.insertError ?? null,
    }));
    return { select: vi.fn(() => selectResult) };
  });

  const from = vi.fn(() => chain);
  vi.mocked(createClient).mockReturnValue({ from } as unknown as ReturnType<
    typeof createClient
  >);
  return { from, chain };
}

describe("plansSync", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("memigrasikan goals dari localStorage sekali saat Supabase kosong", async () => {
    localStorage.setItem(
      "rupitrack_goals",
      JSON.stringify([{ id: "g-1", title: "Dana Darurat", target: 5000000, current: 1000000 }])
    );

    const { from } = makeSupabaseMock({
      selectRows: [],
      insertRows: [
        {
          id: "uuid-1",
          title: "Dana Darurat",
          target_amount: 5000000,
          current_amount: 1000000,
        },
      ],
    });

    const res = await fetchGoalsWithMigration("user-1");
    expect(res).toEqual([
      { id: "uuid-1", title: "Dana Darurat", target: 5000000, current: 1000000 },
    ]);
    expect(from).toHaveBeenCalledWith("saving_goals");
    expect(localStorage.getItem("rupitrack_plans_migrated_v1_goals_user-1")).toBe("1");
  });

  it("tidak memigrasikan ulang jika flag migrasi sudah diset", async () => {
    localStorage.setItem("rupitrack_plans_migrated_v1_goals_user-1", "1");
    localStorage.setItem(
      "rupitrack_goals",
      JSON.stringify([{ id: "g-1", title: "Lokal", target: 100000, current: 0 }])
    );

    const { chain } = makeSupabaseMock({ selectRows: [] });
    const res = await fetchGoalsWithMigration("user-1");

    expect(res).toEqual([]);
    expect(chain.insert).not.toHaveBeenCalled();
  });

  it("menangani JSON korup di localStorage tanpa crash", async () => {
    localStorage.setItem("rupitrack_bills", "{invalid-json");
    makeSupabaseMock({ selectRows: [] });

    const res = await fetchBillsWithMigration("user-2");
    expect(res).toEqual([]);
  });

  it("createGoalRemote & createBillRemote memetakan snake_case ke camelCase", async () => {
    makeSupabaseMock({
      insertSingleRow: {
        id: "goal-99",
        title: "PC Upgrade",
        target_amount: 12000000,
        current_amount: 2000000,
      },
    });

    const goal = await createGoalRemote("user-1", {
      title: "PC Upgrade",
      target: 12000000,
      current: 2000000,
    });
    expect(goal).toEqual({
      id: "goal-99",
      title: "PC Upgrade",
      target: 12000000,
      current: 2000000,
    });

    makeSupabaseMock({
      insertSingleRow: {
        id: "bill-99",
        name: "Spotify",
        amount: 54000,
        due_day: 25,
        last_paid_cycle: null,
      },
    });

    const bill = await createBillRemote("user-1", {
      name: "Spotify",
      amount: 54000,
      dueDay: 25,
    });
    expect(bill).toEqual({
      id: "bill-99",
      name: "Spotify",
      amount: 54000,
      dueDay: 25,
      lastPaidMonth: null,
    });
  });

  it("melempar error jika updateGoalCurrentRemote / markBillPaidRemote / delete gagal", async () => {
    makeSupabaseMock({ updateError: new Error("RLS denied") });
    await expect(updateGoalCurrentRemote("u1", "g1", 500000)).rejects.toThrow("RLS denied");

    makeSupabaseMock({ updateError: new Error("DB timeout") });
    await expect(markBillPaidRemote("u1", "b1", "2026-12")).rejects.toThrow("DB timeout");

    makeSupabaseMock({ deleteError: new Error("Delete failed") });
    await expect(deleteGoalRemote("u1", "g1")).rejects.toThrow("Delete failed");
    await expect(deleteBillRemote("u1", "b1")).rejects.toThrow("Delete failed");
  });
});