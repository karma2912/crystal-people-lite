import { NextResponse } from "next/server";

import { SUMMARY_UNAVAILABLE_MESSAGE } from "@/lib/growth-summary";
import { getGrowthSummary, type GrowthSummaryResult } from "@/lib/growth-service";
import { getSession } from "@/lib/session";

// Above the ~30s AI budget in ai-structured.ts (12s primary + 12s fallback worst case).
export const maxDuration = 60;

export type GrowthSummaryResponse = GrowthSummaryResult;

/**
 * POST /api/ai/growth-summary — the signed-in employee's AI growth summary.
 * Takes no input at all: the employee is always the session user.
 * TODO(production): rate-limit per employee.
 */
export async function POST() {
  // JSON 401/403 rather than requireRole()'s redirect: this is called with fetch().
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ status: "unavailable", message: "Your session has expired. Please sign in again." }, { status: 401 });
  }
  if (session.role !== "employee") {
    return NextResponse.json({ status: "unavailable", message: "Growth summaries are for employees." }, { status: 403 });
  }

  try {
    const result = await getGrowthSummary(session.userId);
    return NextResponse.json<GrowthSummaryResponse>(result, { status: result.status === "unavailable" ? 503 : 200 });
  } catch (error) {
    console.error("growth summary failed:", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json<GrowthSummaryResponse>(
      { status: "unavailable", message: SUMMARY_UNAVAILABLE_MESSAGE },
      { status: 503 },
    );
  }
}
