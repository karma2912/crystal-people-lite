import "server-only";

import { ApiError, ThinkingLevel, Type, type GenerateContentParameters, type Schema } from "@google/genai";

import { getGemini, getGeminiFallbackModel, getGeminiModel } from "@/lib/ai";
import {
  AI_UNAVAILABLE_MESSAGE,
  buildCoachMessages,
  parseCoachOutput,
  type CoachContext,
  type CoachSuggestion,
} from "@/lib/feedback-coach";

export type CoachResult = { ok: true; suggestion: CoachSuggestion } | { ok: false; error: string };

/** The part of the Gemini client we use: lets tests pass a fake. */
export interface CoachClient {
  models: {
    generateContent(
      params: GenerateContentParameters,
    ): Promise<{ text?: string | undefined; usageMetadata?: { thoughtsTokenCount?: number } }>;
  };
}

export interface CoachOptions {
  client?: CoachClient | null;
  model?: string;
  fallbackModel?: string;
  timeoutMs?: number;
  retryDelayMs?: number;
  /** Upper bound for the whole request, across retries and the fallback. */
  budgetMs?: number;
}

const TIMEOUT_MS = 25_000;
const BUDGET_MS = 55_000;
const RETRY_DELAY_MS = 1_000;
const MIN_ATTEMPT_MS = 2_000;

/** Low temperature: the coach should follow its rules literally, not get creative. */
export const COACH_TEMPERATURE = 0.2;

// Gemini structured output: JSON mode + schema. The result is validated again with zod.
const RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    suggested_comment: { type: Type.STRING, description: "60–120 words, English, addressed to the employee." },
    action_items: { type: Type.ARRAY, items: { type: Type.STRING }, minItems: "1", maxItems: "2" },
    consistency_warnings: { type: Type.ARRAY, items: { type: Type.STRING } },
    quality_flags: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: ["suggested_comment", "action_items", "consistency_warnings", "quality_flags"],
  propertyOrdering: ["consistency_warnings", "quality_flags", "suggested_comment", "action_items"],
};

/**
 * A short rewrite needs little reasoning. Flash-Lite models don't think by default,
 * so they get no thinking config (thinking off). Flash models get LOW, the lowest
 * level we have seen them accept (gemini-3.8-flash rejected MINIMAL with a 400).
 */
function thinkingFor(model: string): GenerateContentParameters["config"] {
  return /flash-lite/i.test(model) ? {} : { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } };
}

class TimeoutError extends Error {
  constructor() {
    super("Gemini request timed out");
  }
}

type Failure = "rate_limited" | "unavailable" | "server_error" | "timeout" | "rejected" | "error";

function classify(error: unknown): { kind: Failure; label: string } {
  if (error instanceof TimeoutError) return { kind: "timeout", label: "timeout" };
  if (error instanceof ApiError) {
    if (error.status === 429) return { kind: "rate_limited", label: "429" };
    if (error.status === 503) return { kind: "unavailable", label: "503" };
    if (error.status >= 500) return { kind: "server_error", label: String(error.status) };
    return { kind: "rejected", label: String(error.status) };
  }
  return { kind: "error", label: "error" };
}

/** Metadata only: never the notes, the prompt or the model's text. */
function logOutcome(fields: Record<string, string | number | boolean | undefined>) {
  console.info(JSON.stringify({ event: "ai.feedback_coach", ...fields }));
}

async function callOnce(
  client: CoachClient,
  model: string,
  messages: { systemInstruction: string; contents: string },
  timeoutMs: number,
): Promise<{ text: string | undefined; thoughtTokens: number }> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new TimeoutError());
    }, timeoutMs);
  });
  try {
    const response = await Promise.race([
      client.models.generateContent({
        model,
        contents: messages.contents,
        config: {
          systemInstruction: messages.systemInstruction,
          responseMimeType: "application/json",
          responseSchema: RESPONSE_SCHEMA,
          temperature: COACH_TEMPERATURE,
          ...thinkingFor(model),
          abortSignal: controller.signal,
        },
      }),
      timeout,
    ]);
    return { text: response.text, thoughtTokens: response.usageMetadata?.thoughtsTokenCount ?? 0 };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Asks Gemini for a suggested comment, goals and consistency checks. Never throws:
 * any failure becomes a friendly error so the review form keeps working.
 *
 * Primary model first. A 429 (quota) or 503 (overloaded) goes straight to the
 * fallback model, which has its own free-tier quota: retrying the same model on a
 * 429 only burns quota. Other 5xx errors and timeouts get one retry on the same
 * model first. Bad output or other errors also move on to the fallback.
 */
export async function runFeedbackCoach(context: CoachContext, options: CoachOptions = {}): Promise<CoachResult> {
  const started = Date.now();
  const timeoutMs = options.timeoutMs ?? TIMEOUT_MS;
  const retryDelayMs = options.retryDelayMs ?? RETRY_DELAY_MS;
  const deadline = started + (options.budgetMs ?? BUDGET_MS);

  let client: CoachClient | null = null;
  let models: string[] = [];
  try {
    client = options.client !== undefined ? options.client : getGemini();
    const primary = options.model ?? getGeminiModel();
    const fallback = options.fallbackModel ?? getGeminiFallbackModel();
    models = [...new Set([primary, fallback])];
  } catch {
    client = null;
  }
  if (!client) {
    logOutcome({ ok: false, reason: "not_configured", latencyMs: 0 });
    return { ok: false, error: AI_UNAVAILABLE_MESSAGE };
  }

  const messages = buildCoachMessages(context);
  const path: string[] = [];
  let calls = 0;

  for (const model of models) {
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      const remaining = deadline - Date.now();
      if (remaining < MIN_ATTEMPT_MS) {
        path.push(`${model}:no_time`);
        break;
      }
      calls += 1;
      let text: string | undefined;
      let thoughtTokens = 0;
      try {
        ({ text, thoughtTokens } = await callOnce(client, model, messages, Math.min(timeoutMs, remaining)));
      } catch (error) {
        const { kind, label } = classify(error);
        path.push(`${model}:${label}`);
        if ((kind === "server_error" || kind === "timeout") && attempt === 1) {
          await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
          continue; // one retry on the same model
        }
        break; // 429, 503, other 4xx, second failure: next model
      }
      const parsed = parseCoachOutput(text);
      if (parsed.ok) {
        path.push(`${model}:ok`);
        logOutcome({
          ok: true,
          model,
          fallbackUsed: model !== models[0],
          path: path.join(" > "),
          calls,
          thoughtTokens,
          latencyMs: Date.now() - started,
        });
        return { ok: true, suggestion: parsed.suggestion };
      }
      path.push(`${model}:${parsed.reason}`);
      break; // bad output: next model
    }
  }

  logOutcome({ ok: false, reason: "all_models_failed", path: path.join(" > "), calls, latencyMs: Date.now() - started });
  return { ok: false, error: AI_UNAVAILABLE_MESSAGE };
}
