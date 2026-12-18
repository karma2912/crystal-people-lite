import { buildReviewsCsv, exportFilename } from "@/lib/csv-export";
import { getReviewsForEmployees, getTeam } from "@/lib/data";
import { parseMonthParam } from "@/lib/month";
import { requireRole } from "@/lib/session";

/**
 * GET /api/manager/export?month=YYYY-MM — the selected month's reviews for the
 * signed-in manager's own team, as a CSV download. Signed-out users go to
 * /login; employees go to their own page (requireRole redirects).
 */
export async function GET(request: Request) {
  const session = await requireRole("manager");
  const month = parseMonthParam(new URL(request.url).searchParams.get("month"));
  if (!month) {
    return new Response("Choose a month as YYYY-MM.", { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }

  try {
    // Only this manager's team: the team comes from the session, never the URL.
    const team = await getTeam(session.userId);
    const reviews = await getReviewsForEmployees(
      team.map((person) => person.id),
      { from: month, to: month },
    );
    return new Response(buildReviewsCsv(team, reviews, month), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${exportFilename(month)}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("csv export failed:", error instanceof Error ? error.message : "unknown error");
    return new Response("The export is unavailable right now. Please try again.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}
