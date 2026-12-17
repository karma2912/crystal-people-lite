import { NextResponse } from "next/server";
import { z } from "zod";

import { translateForEmployee, type TranslateResult } from "@/lib/growth-service";
import { getSession } from "@/lib/session";
import { translateRequestSchema, TRANSLATION_UNAVAILABLE_MESSAGE } from "@/lib/translation";

export const maxDuration = 60;

export type TranslateResponse = TranslateResult;

function fail(status: number, error: string) {
  return NextResponse.json<TranslateResponse>({ ok: false, status, error }, { status });
}

/**
 * POST /api/ai/translate — { kind: "summary" | "review", reviewId?, lang: "hi" | "bn" }.
 * Employee only. The server loads the text itself and checks it belongs to the
 * session user; arbitrary text from the client is never accepted.
 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return fail(401, "Your session has expired. Please sign in again.");
  if (session.role !== "employee") return fail(403, "Translations are for employees.");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(400, "The request was not valid JSON.");
  }
  const parsed = translateRequestSchema.safeParse(body);
  if (!parsed.success) {
    const { fieldErrors, formErrors } = z.flattenError(parsed.error) as {
      fieldErrors: Record<string, string[] | undefined>;
      formErrors: string[];
    };
    return fail(400, fieldErrors.lang?.[0] ?? fieldErrors.reviewId?.[0] ?? formErrors[0] ?? "The request was not valid.");
  }

  try {
    const result = await translateForEmployee(session.userId, parsed.data);
    return NextResponse.json<TranslateResponse>(result, { status: result.ok ? 200 : result.status });
  } catch (error) {
    console.error("translate failed:", error instanceof Error ? error.message : "unknown error");
    return fail(503, TRANSLATION_UNAVAILABLE_MESSAGE);
  }
}
