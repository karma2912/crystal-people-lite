// Shared, pure helper for structured AI output: JSON.parse + zod. Never throws.

import type { z } from "zod";

export type ParsedJson<T> = { ok: true; value: T } | { ok: false; reason: "malformed_json" | "invalid_shape" };

export function parseJsonWith<S extends z.ZodType>(schema: S, text: string | undefined | null): ParsedJson<z.output<S>> {
  let json: unknown;
  try {
    json = JSON.parse(text ?? "");
  } catch {
    return { ok: false, reason: "malformed_json" };
  }
  const parsed = schema.safeParse(json);
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false, reason: "invalid_shape" };
}

/** Strips anything that could open or close one of our data delimiters early. */
export function asPromptData(text: string, tags: readonly string[]): string {
  const pattern = new RegExp(`<\\/?\\s*(${tags.join("|")})\\s*>`, "gi");
  return text.replace(pattern, "");
}
