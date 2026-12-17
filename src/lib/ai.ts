import "server-only";

import { GoogleGenAI } from "@google/genai";

import { getServerEnv } from "@/lib/env";

let client: GoogleGenAI | undefined;

/** Server-only Gemini client (official @google/genai SDK). */
export function getGemini(): GoogleGenAI {
  client ??= new GoogleGenAI({ apiKey: getServerEnv().GEMINI_API_KEY });
  return client;
}

/** Model id from GEMINI_MODEL, falling back to DEFAULT_GEMINI_MODEL. */
export function getGeminiModel(): string {
  return getServerEnv().GEMINI_MODEL;
}
