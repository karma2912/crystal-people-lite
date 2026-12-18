import "server-only";

import { ApiError, ThinkingLevel, type GenerateContentParameters, type Schema } from "@google/genai";

import { getGemini, getGeminiFallbackModel, getGeminiModel } from "@/lib/ai";
import type { ParsedJson } from "@/lib/ai-json";

/** The part of the Gemini client we use: lets tests pass a fake. */
export interface GeminiClient {
  models: {
    generateContent(
      params: GenerateContentParameters,
    ): Promise<{ text?: string | undefined; usageMetadata?: { thoughtsTokenCount?: number } }>;
  };
}

export interface StructuredOptions {
  client?: GeminiClient | null;
  model?: string;
  fallbackModel?: string;
  timeoutMs?: number;
  retryDelayMs?: number;
  /** Upper bound for the whole request, across retries and the fallback. */
  budgetMs?: number;
}

export interface StructuredRequest<T> {
  /** Log event name, e.g. "ai.feedback_coach". */
  event: string;
  systemInstruction: string;
  contents: string;
  responseSchema: Schema;
  parse: (text: string | undefined) => ParsedJson<T>;
  /** Extra metadata for the log line (e.g. language). Never user text. */
  logFields?: Record<string, string>;
}

export type StructuredResult<T> = { ok: true; value: T; model: string } | { ok: false };

/** Per call: short enough that a slow primary still leaves the fallback a full attempt. */
export const AI_CALL_TIMEOUT_MS = 12_000;
/** Whole request, across the retry and the fallback: users see a failure within about 30 s. */
export const AI_BUDGET_MS = 30_000;
const RETRY_DELAY_MS = 1_000;
const MIN_ATTEMPT_MS = 2_000;

/** Low temperature for every AI feature: follow the rules literally, don't get creative. */
export const AI_TEMPERATURE = 0.2;

/**
 * Flash-Lite models don't think by default, so they get no thinking config
 * (thinking off). Flash models get LOW, the lowest level we have seen them
 * accept (gemini-3.8-flash rejected MINIMAL with a 400).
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

/** Metadata only: never prompts, notes, comments or the model's text. */
export function logOutcome(event: string, fields: Record<string, string | number | boolean | undefined>) {
  console.info(JSON.stringify({ event, ...fields }));
}

async function callOnce(
  client: GeminiClient,
  model: string,
  request: StructuredRequest<unknown>,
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
        contents: request.contents,
        config: {
          systemInstruction: request.systemInstruction,
          responseMimeType: "application/json",
          responseSchema: request.responseSchema,
          temperature: AI_TEMPERATURE,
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
 * One structured (JSON + schema) Gemini call with the app's reliability policy.
 * Never throws. Primary model first; a 429 (quota) or 503 (overloaded) goes
 * straight to the fallback model, which has its own free-tier quota, and so does
 * a timeout. Only other 5xx errors get one retry, on the PRIMARY model; the
 * fallback gets a single attempt. Unusable output or other errors also move on
 * to the fallback. Worst case: 12 s primary + 12 s fallback, within the ~30 s cap.
 */
export async function generateStructured<T>(
  request: StructuredRequest<T>,
  options: StructuredOptions = {},
): Promise<StructuredResult<T>> {
  const started = Date.now();
  const timeoutMs = options.timeoutMs ?? AI_CALL_TIMEOUT_MS;
  const retryDelayMs = options.retryDelayMs ?? RETRY_DELAY_MS;
  const deadline = started + (options.budgetMs ?? AI_BUDGET_MS);

  let client: GeminiClient | null = null;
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
    logOutcome(request.event, { ...request.logFields, ok: false, reason: "not_configured", latencyMs: 0 });
    return { ok: false };
  }

  const path: string[] = [];
  let calls = 0;

  for (const [index, model] of models.entries()) {
    // One retry on the primary only; the fallback is the last resort, so it gets one attempt.
    const maxAttempts = index === 0 ? 2 : 1;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const remaining = deadline - Date.now();
      if (remaining < MIN_ATTEMPT_MS) {
        path.push(`${model}:no_time`);
        break;
      }
      calls += 1;
      let text: string | undefined;
      let thoughtTokens = 0;
      try {
        ({ text, thoughtTokens } = await callOnce(client, model, request, Math.min(timeoutMs, remaining)));
      } catch (error) {
        const { kind, label } = classify(error);
        path.push(`${model}:${label}`);
        if (kind === "server_error" && attempt < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
          continue; // one retry on the same model
        }
        break; // timeout, 429, 503, other 4xx, a failed retry, or the fallback failed: next model / give up
      }
      const parsed = request.parse(text);
      if (parsed.ok) {
        path.push(`${model}:ok`);
        logOutcome(request.event, {
          ...request.logFields,
          ok: true,
          model,
          fallbackUsed: model !== models[0],
          path: path.join(" > "),
          calls,
          thoughtTokens,
          latencyMs: Date.now() - started,
        });
        return { ok: true, value: parsed.value, model };
      }
      path.push(`${model}:${parsed.reason}`);
      break; // unusable output: next model
    }
  }

  logOutcome(request.event, { ...request.logFields, ok: false, reason: "all_models_failed", path: path.join(" > "), calls, latencyMs: Date.now() - started });
  return { ok: false };
}
