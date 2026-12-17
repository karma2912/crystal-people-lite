import { beforeEach, describe, expect, it, vi } from "vitest";

// Minimal chainable stand-in for the Supabase query builder: every builder
// method returns the builder, and awaiting it resolves to `result`.
const calls: Array<[string, unknown[]]> = [];
let result: { data: unknown; error: unknown } = { data: [], error: null };

const builder: Record<string, unknown> = {};
for (const method of ["from", "select", "eq", "gte", "order", "maybeSingle", "overrideTypes"]) {
  builder[method] = (...args: unknown[]) => {
    calls.push([method, args]);
    return builder;
  };
}
builder.then = (resolve: (value: unknown) => unknown) => resolve(result);

vi.mock("@/lib/supabase", () => ({ getSupabaseAdmin: () => builder }));

const data = await import("@/lib/data");

const EMPLOYEE_ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

beforeEach(() => {
  calls.length = 0;
  result = { data: [], error: null };
});

describe("data layer", () => {
  it("never selects pin_hash for people", async () => {
    await data.getPeople();
    const select = calls.find(([method]) => method === "select");
    expect(String(select?.[1][0])).not.toContain("pin_hash");
  });

  it("filters reviews by the given employee id, newest first", async () => {
    await data.getReviewsForEmployee(EMPLOYEE_ID);
    expect(calls).toContainEqual(["eq", ["employee_id", EMPLOYEE_ID]]);
    expect(calls).toContainEqual(["order", ["review_month", { ascending: false }]]);
  });

  it("rejects invalid input before querying", async () => {
    await expect(data.getReviewsForEmployee("1 or 1=1")).rejects.toThrow("Invalid employee id.");
    await expect(data.getReviewsForMonth("2026-12-15")).rejects.toThrow("Invalid review month.");
    await expect(data.getRecentReviewsForAll(0)).rejects.toThrow("Invalid number of months.");
    expect(calls).toHaveLength(0);
  });

  it("returns null for a malformed person id without querying", async () => {
    expect(await data.getPersonById("not-a-uuid")).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it("wraps Supabase errors in a clean DataError", async () => {
    result = { data: null, error: { message: "relation does not exist", code: "42P01" } };
    const error = await data.getReviewsForMonth("2026-11-01").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(data.DataError);
    expect((error as Error).message).toBe("Database error: could not load reviews for month.");
    expect((error as Error).cause).toEqual(result.error);
  });
});
