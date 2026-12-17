import "server-only";

import { getReviewsForEmployees, getTeam } from "@/lib/data";
import { getFlags, type Flag } from "@/lib/insights";
import { formatMonth, lastNMonths, shiftMonth } from "@/lib/month";

/** How far back the dashboard reads history for trends and flags. */
const HISTORY_MONTHS = 12;

export interface TeamRow {
  id: string;
  name: string;
  designation: string | null;
  /** Selected month and the 2 before it, oldest first. */
  trend: Array<{ month: string; label: string; overall: number | null }>;
  /** Overall score for the selected month, or null if not reviewed. */
  overall: number | null;
  flags: Flag[];
  href: string;
}

export interface TeamOverview {
  rows: TeamRow[];
  reviewed: number;
  total: number;
}

/** Everything the manager dashboard needs for one month, in 2 queries. */
export async function getTeamOverview(managerId: string, month: string, currentMonth: string): Promise<TeamOverview> {
  const team = await getTeam(managerId);
  const reviews = await getReviewsForEmployees(
    team.map((person) => person.id),
    { from: shiftMonth(month, -(HISTORY_MONTHS - 1)), to: month },
  );

  const byEmployee = Map.groupBy(reviews, (review) => review.employee_id);
  const trendMonths = lastNMonths(3, month);
  const monthParam = month.slice(0, 7);

  const rows = team.map((person): TeamRow => {
    const history = byEmployee.get(person.id) ?? [];
    const byMonth = new Map(history.map((review) => [review.review_month, review]));
    return {
      id: person.id,
      name: person.name,
      designation: person.designation,
      trend: trendMonths.map((m) => ({
        month: m,
        label: formatMonth(m),
        overall: byMonth.get(m)?.overall ?? null,
      })),
      overall: byMonth.get(month)?.overall ?? null,
      flags: getFlags(history, month, currentMonth),
      href: `/manager/review/${person.id}?month=${monthParam}`,
    };
  });

  return { rows, reviewed: rows.filter((row) => row.overall !== null).length, total: rows.length };
}
