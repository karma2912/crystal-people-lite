import "server-only";

import { z } from "zod";

/**
 * Default Gemini model: the current stable Flash-Lite model
 * (https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite). Fast, no
 * thinking, good output for short rewrites, and a much larger free-tier daily
 * quota than the Flash models. Override with GEMINI_MODEL.
 */
export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

/**
 * Fallback when the primary model is rate-limited (429) or unavailable: a Flash
 * model with its own separate free-tier quota. Override with GEMINI_FALLBACK_MODEL.
 */
export const DEFAULT_GEMINI_FALLBACK_MODEL = "gemini-3.6-flash";

/** Looks like a Gemini model id, e.g. "gemini-3.5-flash-lite" or "models/gemini-3.5-flash-lite". */
const MODEL_ID = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;

const serverEnvSchema = z.object({
  SUPABASE_URL: z
    .url({ protocol: /^https?$/ })
    .refine((url) => !/\/rest\/v1\/?$/.test(url), {
      message: "must be the base project URL (https://<ref>.supabase.co), without /rest/v1",
    }),
  SUPABASE_SECRET_KEY: z
    .string()
    .min(1)
    .startsWith("sb_secret_", { message: "must be a Supabase secret key (sb_secret_...)" }),
  SESSION_SECRET: z
    .string()
    .min(32, { message: "must be at least 32 characters (e.g. `openssl rand -base64 32`)" }),
  // Optional: without it the AI Feedback Coach reports itself unavailable and
  // everything else (including saving reviews) keeps working.
  GEMINI_API_KEY: z.string().min(1).optional(),
  // A value that isn't a model id (e.g. a leftover placeholder) falls back to the
  // default with a warning, rather than breaking AI calls or the whole app.
  GEMINI_MODEL: z.string().regex(MODEL_ID).catch(DEFAULT_GEMINI_MODEL).default(DEFAULT_GEMINI_MODEL),
  GEMINI_FALLBACK_MODEL: z
    .string()
    .regex(MODEL_ID)
    .catch(DEFAULT_GEMINI_FALLBACK_MODEL)
    .default(DEFAULT_GEMINI_FALLBACK_MODEL),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

/**
 * Validates server env vars. On failure, throws an error that names each bad
 * variable and why, but never includes any of the values.
 */
export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  // Treat empty strings as missing so `FOO=` in an env file is reported clearly.
  const cleaned = Object.fromEntries(
    Object.entries(source).map(([key, value]) => [key, value === "" ? undefined : value]),
  );

  for (const [name, fallback] of [
    ["GEMINI_MODEL", DEFAULT_GEMINI_MODEL],
    ["GEMINI_FALLBACK_MODEL", DEFAULT_GEMINI_FALLBACK_MODEL],
  ] as const) {
    const value = cleaned[name];
    if (value !== undefined && !MODEL_ID.test(value)) {
      console.warn(`${name} is not a valid model id; using ${fallback} instead.`);
    }
  }

  const result = serverEnvSchema.safeParse(cleaned);
  if (result.success) return result.data;

  const problems = result.error.issues.map((issue) => {
    const name = String(issue.path[0] ?? "unknown");
    const reason = issue.code === "invalid_type" ? "is missing" : issue.message;
    return `  - ${name} ${reason}`;
  });

  throw new Error(
    `Invalid server environment variables:\n${problems.join("\n")}\n` +
      "Set them in .env.local (local dev) or in the Vercel project settings. See .env.example.",
  );
}

let cached: ServerEnv | undefined;

/** Validated server env, parsed once and cached. */
export function getServerEnv(): ServerEnv {
  cached ??= parseServerEnv(process.env);
  return cached;
}
