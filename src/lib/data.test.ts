import { beforeEach, describe, expect, it, vi } from "vitest";

// Minimal chainable stand-in for the Supabase query builder: every builder
// method returns the builder, and awaiting it resolves to `result`.
const calls: Array<[string, unknown[]]> = [];
let result: { data: unknown; error: unknown } = { data: [], error: null };

const builder: Record<string, unknown> = {};
for (const method of ["from", "select", "eq", "gte", "order", "maybeSingle", "single", "upsert", "update", "overrideTypes"]) {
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

  it("only sends ai_assisted when true, so an AI-assisted review stays marked after edits", async () => {
    const review = {
      employee_id: EMPLOYEE_ID,
      manager_id: "11111111-1111-4111-8111-111111111111",
      review_month: "2026-12-01",
      output_quality: 3,
      attendance: 1,
      teamwork: 3,
      comment: "Steady forklift work this month.",
    };
    result = { data: {}, error: null };
    await data.upsertReview({ ...review, ai_assisted: false });
    await data.upsertReview({ ...review, ai_assisted: true });
    const payloads = calls.filter(([method]) => method === "upsert").map(([, args]) => args[0] as Record<string, unknown>);
    expect(payloads[0]).not.toHaveProperty("ai_assisted");
    // Saving (creating or editing) always resets the comment's translations.
    expect(payloads[0]).toMatchObject({ translations: {} });
    expect(payloads[1]).toMatchObject({ translations: {} });
    expect(payloads[1]).toMatchObject({ ai_assisted: true });
    expect(calls).toContainEqual(["upsert", [payloads[1], { onConflict: "employee_id,review_month" }]]);
  });

  it("loads a review's text only together with the employee's id", async () => {
    const reviewId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    result = { data: null, error: null };
    expect(await data.getOwnReviewText(reviewId, EMPLOYEE_ID)).toBeNull();
    expect(calls).toContainEqual(["eq", ["id", reviewId]]);
    expect(calls).toContainEqual(["eq", ["employee_id", EMPLOYEE_ID]]);
    expect(String(calls.find(([m]) => m === "select")?.[1][0])).not.toContain("employee_response");
  });

  it("saves a review translation only for the owner and only if the review is unchanged", async () => {
    const reviewId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    result = { data: null, error: null };
    await data.saveReviewTranslations({ reviewId, employeeId: EMPLOYEE_ID, updatedAt: "2026-12-01T10:00:00+00:00", translations: { hi: "ठीक" } });
    expect(calls).toContainEqual(["update", [{ translations: { hi: "ठीक" } }]]);
    expect(calls).toContainEqual(["eq", ["employee_id", EMPLOYEE_ID]]);
    expect(calls).toContainEqual(["eq", ["updated_at", "2026-12-01T10:00:00+00:00"]]);
  });

  it("clears the summary's translations whenever a new summary is saved", async () => {
    result = { data: {}, error: null };
    await data.saveAiSummary({
      employee_id: EMPLOYEE_ID,
      summary: { headline: "x" },
      review_count: 6,
      source_updated_at: "2026-12-01T10:00:00.000Z",
    });
    const [payload, options] = calls.find(([m]) => m === "upsert")?.[1] as [Record<string, unknown>, unknown];
    expect(payload).toMatchObject({ employee_id: EMPLOYEE_ID, review_count: 6, translations: {} });
    expect(options).toEqual({ onConflict: "employee_id" });
  });

  it("wraps Supabase errors in a clean DataError", async () => {
    result = { data: null, error: { message: "relation does not exist", code: "42P01" } };
    const error = await data.getReviewsForMonth("2026-11-01").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(data.DataError);
    expect((error as Error).message).toBe("Database error: could not load reviews for month.");
    expect((error as Error).cause).toEqual(result.error);
  });
});
