import type { GenerateContentParameters } from "@google/genai";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { GeminiClient } from "@/lib/ai-structured";
import type { AiSummary, Person, Review, ReviewText } from "@/lib/types";

const EMPLOYEE_ID = "22222222-2222-4222-8222-222222222222";
const REVIEW_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

// In-memory stand-ins for the data layer.
let reviews: Review[];
let cached: AiSummary | null;
let reviewTexts: Map<string, ReviewText & { employee_id: string }>;
const saved = { summaries: [] as unknown[], reviewTranslations: [] as unknown[], summaryTranslations: [] as unknown[] };

vi.mock("@/lib/data", () => ({
  getReviewsForEmployee: async () => reviews,
  getPersonById: async (): Promise<Person> => ({
    id: EMPLOYEE_ID, name: "Sanjay Yadav", role: "employee", designation: "Forklift Operator",
    department: "Warehouse Operations", manager_id: null, preferred_language: "hi", created_at: null,
  }),
  getAiSummary: async () => cached,
  saveAiSummary: async (row: Record<string, unknown>) => {
    saved.summaries.push(row);
    return { ...row, translations: {}, generated_at: "2026-12-18T06:00:00.000Z" };
  },
  saveSummaryTranslations: async (input: unknown) => void saved.summaryTranslations.push(input),
  getOwnReviewText: async (reviewId: string, employeeId: string) => {
    const row = reviewTexts.get(reviewId);
    return row && row.employee_id === employeeId ? row : null;
  },
  saveReviewTranslations: async (input: unknown) => void saved.reviewTranslations.push(input),
}));

const { getGrowthSummary, translateForEmployee } = await import("@/lib/growth-service");

const summary = {
  headline: "Your forklift work is steady, but attendance has dropped.",
  improving: [],
  slipping: ["Attendance fell from 4 in Jul 2026 to 1 in Nov 2026."],
  focus_next_month: "Reach every 6 AM shift on time in January.",
  manager_themes: ["Punctuality"],
};

/** A fake Gemini client that records prompts and answers in order. */
function fakeClient(...answers: Array<string | Error>) {
  const prompts: GenerateContentParameters[] = [];
  const client: GeminiClient = {
    models: {
      generateContent: async (params) => {
        prompts.push(params);
        const answer = answers.shift() ?? new Error("no more answers");
        if (answer instanceof Error) throw answer;
        return { text: answer };
      },
    },
  };
  return { client, prompts };
}
const opts = (client: GeminiClient | null) => ({ client, model: "lite", fallbackModel: "flash", retryDelayMs: 0 });

function review(month: string, overrides: Partial<Review> = {}): Review {
  return {
    id: crypto.randomUUID(), employee_id: EMPLOYEE_ID, manager_id: "11111111-1111-4111-8111-111111111111",
    review_month: month, output_quality: 3, attendance: 2, teamwork: 3, overall: 2.67,
    comment: `Manager comment for ${month}.`, ai_assisted: false, employee_ack_at: "2026-10-07T05:30:00Z",
    employee_response: "PRIVATE: my mother is unwell", created_at: `${month}T10:00:00Z`, updated_at: `${month}T10:00:00Z`,
    ...overrides,
  };
}

beforeEach(() => {
  reviews = [review("2026-11-01"), review("2026-10-01"), review("2026-09-01")];
  cached = null;
  reviewTexts = new Map();
  saved.summaries.length = 0;
  saved.reviewTranslations.length = 0;
  saved.summaryTranslations.length = 0;
  vi.spyOn(console, "info").mockImplementation(() => {});
});

describe("getGrowthSummary", () => {
  it("with fewer than 2 reviews returns the friendly state and makes no AI call", async () => {
    reviews = [review("2026-11-01")];
    const { client, prompts } = fakeClient(JSON.stringify(summary));
    const result = await getGrowthSummary(EMPLOYEE_ID, opts(client));
    expect(result).toEqual({
      status: "not_enough_history",
      reviewCount: 1,
      message: "Not enough history yet — your summary appears after your second check-in.",
    });
    expect(prompts).toHaveLength(0);
  });

  it("generates, caches with the review count and newest updated_at, and never sends employee responses", async () => {
    reviews[0] = review("2026-11-01", { updated_at: "2026-12-03T09:15:00+00:00" });
    const { client, prompts } = fakeClient(JSON.stringify(summary));
    const result = await getGrowthSummary(EMPLOYEE_ID, opts(client));
    expect(result).toMatchObject({ status: "ready", summary, reviewCount: 3, cached: false, stale: false });
    expect(prompts).toHaveLength(1);
    expect(JSON.stringify(prompts[0])).not.toContain("PRIVATE");
    expect(JSON.stringify(prompts[0])).not.toContain("unwell");
    expect(prompts[0].contents).toContain("Manager comment for 2026-11-01.");
    expect(prompts[0].config?.temperature).toBe(0.2);
    expect(saved.summaries).toEqual([
      { employee_id: EMPLOYEE_ID, summary, review_count: 3, source_updated_at: "2026-12-03T09:15:00.000Z" },
    ]);
  });

  it("returns the cached summary with no AI call when nothing changed", async () => {
    cached = {
      employee_id: EMPLOYEE_ID, summary, review_count: 3, source_updated_at: "2026-11-01T10:00:00+00:00",
      translations: {}, generated_at: "2026-12-10T06:00:00+00:00",
    };
    const { client, prompts } = fakeClient(JSON.stringify(summary));
    const result = await getGrowthSummary(EMPLOYEE_ID, opts(client));
    expect(result).toEqual({ status: "ready", summary, reviewCount: 3, generatedAt: "2026-12-10T06:00:00+00:00", cached: true, stale: false });
    expect(prompts).toHaveLength(0);
    expect(saved.summaries).toHaveLength(0);
  });

  it.each([
    ["a new review was added", { review_count: 2 }],
    ["a review was edited", { source_updated_at: "2026-10-15T10:00:00+00:00" }],
  ])("regenerates when %s", async (_, change) => {
    cached = {
      employee_id: EMPLOYEE_ID, summary: { ...summary, headline: "Old headline." }, review_count: 3,
      source_updated_at: "2026-11-01T10:00:00+00:00", translations: { hi: summary }, generated_at: "2026-12-10T06:00:00+00:00",
      ...change,
    };
    const { client, prompts } = fakeClient(JSON.stringify(summary));
    const result = await getGrowthSummary(EMPLOYEE_ID, opts(client));
    expect(prompts).toHaveLength(1);
    expect(result).toMatchObject({ status: "ready", summary, cached: false });
    expect(saved.summaries).toHaveLength(1);
  });

  it("when the AI fails, returns the friendly error (or the older summary marked stale)", async () => {
    const failing = () => fakeClient(new Error("boom"), new Error("boom")).client;
    expect(await getGrowthSummary(EMPLOYEE_ID, opts(failing()))).toEqual({
      status: "unavailable",
      message: "Your AI growth summary is unavailable right now — your full timeline is below.",
    });
    expect(await getGrowthSummary(EMPLOYEE_ID, opts(null))).toMatchObject({ status: "unavailable" });

    cached = {
      employee_id: EMPLOYEE_ID, summary, review_count: 2, source_updated_at: "2026-11-01T10:00:00+00:00",
      translations: {}, generated_at: "2026-12-10T06:00:00+00:00",
    };
    expect(await getGrowthSummary(EMPLOYEE_ID, opts(failing()))).toMatchObject({ status: "ready", summary, stale: true });
    expect(saved.summaries).toHaveLength(0);
  });

  it("falls back to the second model when the output is malformed", async () => {
    const { client, prompts } = fakeClient("not json", JSON.stringify(summary));
    expect(await getGrowthSummary(EMPLOYEE_ID, opts(client))).toMatchObject({ status: "ready", summary });
    expect(prompts.map((p) => p.model)).toEqual(["lite", "flash"]);
  });
});

describe("translateForEmployee", () => {
  beforeEach(() => {
    reviewTexts.set(REVIEW_ID, {
      id: REVIEW_ID, employee_id: EMPLOYEE_ID, comment: "Attendance was 1/5 this month.", translations: {},
      updated_at: "2026-12-01T10:00:00+00:00",
    });
  });

  it("refuses another employee's review without calling the AI", async () => {
    const { client, prompts } = fakeClient(JSON.stringify({ text: "x" }));
    const result = await translateForEmployee("99999999-9999-4999-8999-999999999999", { kind: "review", reviewId: REVIEW_ID, lang: "hi" }, opts(client));
    expect(result).toEqual({ ok: false, status: 404, error: "We couldn't find that review on your timeline." });
    expect(prompts).toHaveLength(0);
  });

  it("translates the comment loaded from the database and caches it", async () => {
    const { client, prompts } = fakeClient(JSON.stringify({ text: "इस महीने हाज़िरी 1/5 रही।" }));
    const result = await translateForEmployee(EMPLOYEE_ID, { kind: "review", reviewId: REVIEW_ID, lang: "hi" }, opts(client));
    expect(result).toEqual({ ok: true, kind: "review", lang: "hi", text: "इस महीने हाज़िरी 1/5 रही।", cached: false });
    expect(prompts[0].contents).toContain("Attendance was 1/5 this month.");
    expect(saved.reviewTranslations).toEqual([
      { reviewId: REVIEW_ID, employeeId: EMPLOYEE_ID, updatedAt: "2026-12-01T10:00:00+00:00", translations: { hi: "इस महीने हाज़िरी 1/5 रही।" } },
    ]);
  });

  it("returns a cached translation with no AI call", async () => {
    reviewTexts.get(REVIEW_ID)!.translations = { bn: "এই মাসে উপস্থিতি 1/5।" };
    const { client, prompts } = fakeClient();
    const result = await translateForEmployee(EMPLOYEE_ID, { kind: "review", reviewId: REVIEW_ID, lang: "bn" }, opts(client));
    expect(result).toEqual({ ok: true, kind: "review", lang: "bn", text: "এই মাসে উপস্থিতি 1/5।", cached: true });
    expect(prompts).toHaveLength(0);
  });

  it("translates the cached summary, keeps existing languages, and reuses it next time", async () => {
    const hindi = { ...summary, headline: "आपका काम ठीक है।", slipping: ["हाज़िरी गिरी।"], manager_themes: ["समय पर आना"] };
    cached = {
      employee_id: EMPLOYEE_ID, summary, review_count: 3, source_updated_at: "2026-11-01T10:00:00+00:00",
      translations: { bn: summary }, generated_at: "2026-12-10T06:00:00+00:00",
    };
    const { client, prompts } = fakeClient(JSON.stringify(hindi));
    expect(await translateForEmployee(EMPLOYEE_ID, { kind: "summary", lang: "hi" }, opts(client))).toEqual({
      ok: true, kind: "summary", lang: "hi", summary: hindi, cached: false,
    });
    expect(saved.summaryTranslations).toEqual([
      { employeeId: EMPLOYEE_ID, generatedAt: "2026-12-10T06:00:00+00:00", translations: { bn: summary, hi: hindi } },
    ]);

    cached.translations = { hi: hindi };
    expect(await translateForEmployee(EMPLOYEE_ID, { kind: "summary", lang: "hi" }, opts(client))).toMatchObject({ cached: true });
    expect(prompts).toHaveLength(1);
  });

  it("has nothing to translate before a summary exists, and fails friendly when the AI does", async () => {
    expect(await translateForEmployee(EMPLOYEE_ID, { kind: "summary", lang: "hi" }, opts(fakeClient().client))).toMatchObject({ ok: false, status: 404 });
    const { client } = fakeClient(new Error("down"), new Error("down"));
    expect(await translateForEmployee(EMPLOYEE_ID, { kind: "review", reviewId: REVIEW_ID, lang: "hi" }, opts(client))).toEqual({
      ok: false, status: 503, error: "Translation is unavailable right now — the English version is shown.",
    });
    expect(saved.reviewTranslations).toHaveLength(0);
  });
});
