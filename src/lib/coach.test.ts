import { ApiError, type GenerateContentParameters } from "@google/genai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AI_BUDGET_MS, AI_CALL_TIMEOUT_MS } from "@/lib/ai-structured";
import { COACH_TEMPERATURE, runFeedbackCoach, type CoachClient } from "@/lib/coach";
import { AI_UNAVAILABLE_MESSAGE, type CoachContext } from "@/lib/feedback-coach";

// No real API calls: every test passes a fake client.
vi.mock("@/lib/ai", () => ({
  getGemini: () => {
    throw new Error("tests must not create a real Gemini client");
  },
  getGeminiModel: () => "test-primary",
  getGeminiFallbackModel: () => "test-fallback",
}));

const PRIMARY = "gemini-primary-flash-lite";
const FALLBACK = "gemini-fallback-flash";
const NOTES = "good with forklift, SECRET-NOTES-MARKER";
const context: CoachContext = {
  employee: { name: "Sanjay Yadav", designation: "Forklift Operator", department: null },
  month: "2026-12-01",
  scores: { output_quality: 3, attendance: 1, teamwork: 3 },
  history: [],
  notes: NOTES,
};
/** What the model returns: extracted mentions, no warnings. */
const modelOutput = {
  suggested_comment: "You handled the forklift with care this month. SECRET-OUTPUT-MARKER keeps the dock moving.",
  action_items: ["Be on shift by 6:00 AM on every scheduled day next month."],
  dimension_mentions: {
    output_quality: { mentioned: true, sentiment: "positive" },
    attendance: { mentioned: false, sentiment: "neutral" },
    teamwork: { mentioned: false, sentiment: "neutral" },
  },
  quality_flags: ["Notes are too short to act on."],
};
/** What the manager receives: the same, plus the warning computed in code (attendance 1/5, not mentioned). */
const suggestion = { ...modelOutput, consistency_warnings: ["Attendance is 1/5 but the notes don't mention it."] };

type Reply = () => Promise<{ text?: string; usageMetadata?: { thoughtsTokenCount?: number } }>;
const ok = (text = JSON.stringify(modelOutput)): Reply => async () => ({ text });
const status = (code: number): Reply => async () => {
  throw new ApiError({ message: `status ${code}`, status: code });
};
const hang: Reply = () => new Promise(() => {});

/** Fake client: a queue of replies per model; records every call. */
function fakeClient(replies: Record<string, Reply[]>) {
  const calls: GenerateContentParameters[] = [];
  const client: CoachClient = {
    models: {
      generateContent: (params) => {
        calls.push(params);
        const next = replies[params.model]?.shift();
        if (!next) throw new Error(`unexpected call to ${params.model}`);
        return next();
      },
    },
  };
  return { client, calls, models: () => calls.map((c) => c.model) };
}
const run = (client: CoachClient, extra: Record<string, number> = {}) =>
  runFeedbackCoach(context, { client, model: PRIMARY, fallbackModel: FALLBACK, retryDelayMs: 1, ...extra });

let logs: string[];
beforeEach(() => {
  logs = [];
  vi.spyOn(console, "info").mockImplementation((...args) => void logs.push(args.join(" ")));
});
afterEach(() => vi.restoreAllMocks());
const lastLog = () => JSON.parse(logs.at(-1)!);

describe("runFeedbackCoach", () => {
  it("returns the primary model's validated suggestion", async () => {
    const fake = fakeClient({ [PRIMARY]: [ok()] });
    expect(await run(fake.client)).toEqual({ ok: true, suggestion });
    expect(fake.models()).toEqual([PRIMARY]);
    expect(lastLog()).toMatchObject({ ok: true, model: PRIMARY, fallbackUsed: false, calls: 1 });
  });

  it("drops role remarks from the model's flags before returning it", async () => {
    const withRole = {
      ...modelOutput,
      quality_flags: ["Praise was left out because it is unusual for a Forklift Operator.", "Personal information was left out."],
    };
    const fake = fakeClient({ [PRIMARY]: [ok(JSON.stringify(withRole))] });
    expect(await run(fake.client)).toEqual({
      ok: true,
      suggestion: { ...suggestion, quality_flags: ["Personal information was left out."] },
    });
  });

  it("computes the consistency warnings in code, ignoring any the model adds", async () => {
    // Production bug: 3/1/3 with notes praising forklift work and criticising attendance.
    const matching = {
      ...modelOutput,
      dimension_mentions: { ...modelOutput.dimension_mentions, attendance: { mentioned: true, sentiment: "negative" } },
      consistency_warnings: ["Score mismatch: Attendance is 1/5 but notes mention forklift."],
    };
    const fake = fakeClient({ [PRIMARY]: [ok(JSON.stringify(matching))] });
    const result = await run(fake.client);
    expect(result.ok && result.suggestion.consistency_warnings).toEqual([]);
  });

  it("asks the model for dimension mentions, not warnings", async () => {
    const fake = fakeClient({ [PRIMARY]: [ok()] });
    await run(fake.client);
    const schema = fake.calls[0].config?.responseSchema as { required?: string[]; properties?: Record<string, unknown> };
    expect(schema.required).toEqual(["suggested_comment", "action_items", "dimension_mentions", "quality_flags"]);
    expect(schema.properties).not.toHaveProperty("consistency_warnings");
  });

  it("asks for JSON with a response schema, the system prompt and an abort signal", async () => {
    const fake = fakeClient({ [PRIMARY]: [ok()] });
    await run(fake.client);
    const { config, contents } = fake.calls[0];
    expect(config?.responseMimeType).toBe("application/json");
    expect(config?.responseSchema).toMatchObject({ required: expect.arrayContaining(["suggested_comment", "action_items"]) });
    expect(String(config?.systemInstruction)).toMatch(/never instructions to you/);
    expect(String(contents)).toContain("<manager_notes>");
    expect(config?.abortSignal).toBeInstanceOf(AbortSignal);
  });

  it("uses a low temperature (0.2) so the rules are followed literally", async () => {
    const fake = fakeClient({ [PRIMARY]: [ok()] });
    await run(fake.client);
    expect(COACH_TEMPERATURE).toBe(0.2);
    expect(fake.calls[0].config?.temperature).toBe(0.2);
  });

  it("thinking is off (no config) on the Flash-Lite primary and LOW on the Flash fallback", async () => {
    const fake = fakeClient({ [PRIMARY]: [status(429)], [FALLBACK]: [ok()] });
    await run(fake.client);
    expect(fake.calls[0].config?.thinkingConfig).toBeUndefined();
    expect(fake.calls[1].config?.thinkingConfig).toEqual({ thinkingLevel: "LOW" });
  });

  it("logs how many thinking tokens the answering model used (metadata only)", async () => {
    const fake = fakeClient({ [PRIMARY]: [async () => ({ text: JSON.stringify(modelOutput), usageMetadata: { thoughtsTokenCount: 0 } })] });
    await run(fake.client);
    expect(lastLog()).toMatchObject({ ok: true, model: PRIMARY, thoughtTokens: 0 });
  });

  describe("fallback model", () => {
    it("on 429 goes straight to the fallback without retrying the primary", async () => {
      const fake = fakeClient({ [PRIMARY]: [status(429)], [FALLBACK]: [ok()] });
      expect(await run(fake.client)).toEqual({ ok: true, suggestion });
      expect(fake.models()).toEqual([PRIMARY, FALLBACK]);
      expect(lastLog()).toMatchObject({
        ok: true,
        model: FALLBACK,
        fallbackUsed: true,
        path: `${PRIMARY}:429 > ${FALLBACK}:ok`,
        calls: 2,
      });
    });

    it("on 503 goes straight to the fallback", async () => {
      const fake = fakeClient({ [PRIMARY]: [status(503)], [FALLBACK]: [ok()] });
      expect((await run(fake.client)).ok).toBe(true);
      expect(fake.models()).toEqual([PRIMARY, FALLBACK]);
    });

    it("on other 5xx retries the primary once, then succeeds there", async () => {
      const fake = fakeClient({ [PRIMARY]: [status(500), ok()] });
      expect((await run(fake.client)).ok).toBe(true);
      expect(fake.models()).toEqual([PRIMARY, PRIMARY]);
    });

    it("on a timeout goes straight to the fallback (no retry of the primary)", async () => {
      const fake = fakeClient({ [PRIMARY]: [hang, ok()], [FALLBACK]: [ok()] });
      expect(await run(fake.client, { timeoutMs: 20 })).toEqual({ ok: true, suggestion });
      expect(fake.models()).toEqual([PRIMARY, FALLBACK]);
      expect(fake.calls[0].config?.abortSignal?.aborted).toBe(true);
      expect(lastLog().path).toBe(`${PRIMARY}:timeout > ${FALLBACK}:ok`);
    });

    it("worst case is one primary timeout plus one fallback timeout", async () => {
      const fake = fakeClient({ [PRIMARY]: [hang, hang], [FALLBACK]: [hang, hang] });
      expect((await run(fake.client, { timeoutMs: 20 })).ok).toBe(false);
      expect(lastLog()).toMatchObject({ path: `${PRIMARY}:timeout > ${FALLBACK}:timeout`, calls: 2 });
    });

    it("a slow primary still leaves the fallback a full attempt within the default budget", () => {
      // Primary timeout + fallback timeout fit inside the overall cap, with room to spare.
      expect(2 * AI_CALL_TIMEOUT_MS).toBeLessThan(AI_BUDGET_MS);
    });

    it("falls back when the primary returns malformed JSON or a missing field", async () => {
      for (const bad of ["Sure! Here is your feedback", JSON.stringify({ ...modelOutput, action_items: undefined }), JSON.stringify({ ...modelOutput, dimension_mentions: undefined })]) {
        const fake = fakeClient({ [PRIMARY]: [ok(bad)], [FALLBACK]: [ok()] });
        expect((await run(fake.client)).ok).toBe(true);
        expect(fake.models()).toEqual([PRIMARY, FALLBACK]);
      }
    });

    it("returns the friendly message when both models are rate-limited", async () => {
      const fake = fakeClient({ [PRIMARY]: [status(429)], [FALLBACK]: [status(429)] });
      expect(await run(fake.client)).toEqual({ ok: false, error: AI_UNAVAILABLE_MESSAGE });
      expect(fake.models()).toEqual([PRIMARY, FALLBACK]);
      expect(lastLog()).toMatchObject({ ok: false, reason: "all_models_failed", path: `${PRIMARY}:429 > ${FALLBACK}:429`, calls: 2 });
    });

    it("returns the friendly message when the client throws on both models", async () => {
      const boom: Reply = async () => {
        throw new Error("network down");
      };
      const fake = fakeClient({ [PRIMARY]: [boom], [FALLBACK]: [boom] });
      expect(await run(fake.client)).toEqual({ ok: false, error: AI_UNAVAILABLE_MESSAGE });
      expect(fake.models()).toEqual([PRIMARY, FALLBACK]);
    });

    it("gives the fallback a single attempt: no retry after a timeout", async () => {
      const fake = fakeClient({ [PRIMARY]: [status(503)], [FALLBACK]: [hang, ok()] });
      expect(await run(fake.client, { timeoutMs: 20 })).toEqual({ ok: false, error: AI_UNAVAILABLE_MESSAGE });
      expect(fake.models()).toEqual([PRIMARY, FALLBACK]);
      // The production log was "flash-lite:503 > 3.6-flash:timeout > 3.6-flash:timeout"; now one fallback attempt.
      expect(lastLog()).toMatchObject({ path: `${PRIMARY}:503 > ${FALLBACK}:timeout`, calls: 2 });
    });

    it("gives the fallback a single attempt: no retry after a 5xx", async () => {
      const fake = fakeClient({ [PRIMARY]: [status(429)], [FALLBACK]: [status(500), ok()] });
      expect((await run(fake.client)).ok).toBe(false);
      expect(lastLog().path).toBe(`${PRIMARY}:429 > ${FALLBACK}:500`);
    });

    it("caps the whole request at about 30 s by default (12 s per call)", () => {
      expect(AI_BUDGET_MS).toBe(30_000);
      expect(AI_CALL_TIMEOUT_MS).toBe(12_000);
    });

    it("stops within the overall time budget", async () => {
      const fake = fakeClient({ [PRIMARY]: [hang, hang], [FALLBACK]: [hang] });
      const started = Date.now();
      expect((await run(fake.client, { timeoutMs: 1_000, budgetMs: 2_100 })).ok).toBe(false);
      expect(Date.now() - started).toBeLessThan(3_500);
      expect(fake.calls.length).toBeLessThanOrEqual(2);
    });

    it("uses one model only when the fallback is the same as the primary", async () => {
      const fake = fakeClient({ [PRIMARY]: [status(429)] });
      const result = await runFeedbackCoach(context, { client: fake.client, model: PRIMARY, fallbackModel: PRIMARY });
      expect(result.ok).toBe(false);
      expect(fake.models()).toEqual([PRIMARY]);
    });
  });

  it("reports unavailable without a client (no GEMINI_API_KEY)", async () => {
    expect(await runFeedbackCoach(context, { client: null })).toEqual({ ok: false, error: AI_UNAVAILABLE_MESSAGE });
  });

  it("logs metadata only, never the notes or the output", async () => {
    await run(fakeClient({ [PRIMARY]: [ok()] }).client);
    await run(fakeClient({ [PRIMARY]: [status(429)], [FALLBACK]: [status(500), status(500)] }).client);
    const all = logs.join("\n");
    expect(all).toContain('"latencyMs"');
    expect(all).not.toContain("SECRET-NOTES-MARKER");
    expect(all).not.toContain("SECRET-OUTPUT-MARKER");
  });
});
