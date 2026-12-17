import "server-only";

import { GoogleGenAI } from "@google/genai";

import { getServerEnv } from "@/lib/env";

let client: GoogleGenAI | undefined;

/**
 * Server-only Gemini client (official @google/genai SDK), or null when
 * GEMINI_API_KEY isn't set: AI features are optional and must degrade gracefully.
 */
export function getGemini(): GoogleGenAI | null {
  const apiKey = getServerEnv().GEMINI_API_KEY;
  if (!apiKey) return null;
  client ??= new GoogleGenAI({ apiKey });
  return client;
}

/** Model id from GEMINI_MODEL, falling back to DEFAULT_GEMINI_MODEL. */
export function getGeminiModel(): string {
  return getServerEnv().GEMINI_MODEL;
}

/** Used when the primary model is rate-limited or unavailable (GEMINI_FALLBACK_MODEL). */
export function getGeminiFallbackModel(): string {
  return getServerEnv().GEMINI_FALLBACK_MODEL;
}
