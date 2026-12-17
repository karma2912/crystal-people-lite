import { NextResponse } from "next/server";
import { z } from "zod";

import { runFeedbackCoach } from "@/lib/coach";
import { getPersonById, getReviewsForEmployee } from "@/lib/data";
import { AI_UNAVAILABLE_MESSAGE, coachRequestSchema, type CoachSuggestion } from "@/lib/feedback-coach";
import { currentReviewMonth } from "@/lib/month";
import { getSession } from "@/lib/session";

const HISTORY_SIZE = 3;

// Room for one 25s call, one retry or fallback, and the 55s budget in coach.ts.
export const maxDuration = 60;

export type FeedbackCoachResponse =
  | { ok: true; suggestion: CoachSuggestion }
  | { ok: false; error: string };

function fail(status: number, error: string) {
  return NextResponse.json<FeedbackCoachResponse>({ ok: false, error }, { status });
}

/**
 * POST /api/ai/feedback-coach — AI suggestion for the review the manager is writing.
 * Manager only, own team only, current month only. Everything except the scores
 * and notes is fetched here from the database; the client never supplies context.
 * TODO(production): rate-limit per manager (each call costs Gemini quota).
 */
export async function POST(request: Request) {
  // JSON 401/403 rather than requireRole()'s redirect: this is called with fetch().
  const session = await getSession();
  if (!session) return fail(401, "Your session has expired. Please sign in again.");
  if (session.role !== "manager") return fail(403, "Only managers can use the feedback coach.");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(400, "The request was not valid JSON.");
  }
  const parsed = coachRequestSchema.safeParse(body);
  if (!parsed.success) {
    const { formErrors, fieldErrors } = z.flattenError(parsed.error);
    const message = fieldErrors.notes?.[0] ?? (Object.keys(fieldErrors).length ? "Choose all three scores first." : formErrors[0]);
    return fail(400, message ?? "The request was not valid.");
  }
  const input = parsed.data;
  if (input.month !== currentReviewMonth()) {
    return fail(400, "AI suggestions are only available for this month's review.");
  }

  let context;
  try {
    const employee = await getPersonById(input.employeeId);
    if (!employee || employee.role !== "employee" || employee.manager_id !== session.userId) {
      return fail(404, "This person isn't on your team.");
    }
    const history = (await getReviewsForEmployee(employee.id))
      .filter((review) => review.review_month < input.month)
      .slice(0, HISTORY_SIZE);
    context = {
      employee: { name: employee.name, designation: employee.designation, department: employee.department },
      month: input.month,
      scores: { output_quality: input.output_quality, attendance: input.attendance, teamwork: input.teamwork },
      history: history.map(({ review_month, output_quality, attendance, teamwork, comment }) => ({
        review_month,
        output_quality,
        attendance,
        teamwork,
        comment,
      })),
      notes: input.notes,
    };
  } catch (error) {
    console.error("feedback coach: could not load context:", error instanceof Error ? error.message : "unknown error");
    return fail(503, AI_UNAVAILABLE_MESSAGE);
  }

  const result = await runFeedbackCoach(context);
  return result.ok ? NextResponse.json<FeedbackCoachResponse>(result) : fail(503, result.error);
}
