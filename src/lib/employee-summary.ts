// Pure summary calculations for the employee dashboard. No I/O: safe to unit test.

import { formatMonth } from "@/lib/month";
import { DIMENSIONS, SCORE_LABELS, type DimensionKey } from "@/lib/scores";
import type { Review } from "@/lib/types";

type ScoredReview = Pick<Review, "review_month" | "output_quality" | "attendance" | "teamwork">;

export interface LatestScore {
  month: string;
  overall: number;
  /** Change vs the previous review, or null for a first review. */
  change: { previousMonth: string; delta: number } | null;
}

export interface DimensionStat {
  key: DimensionKey;
  label: string;
  /** Average over the reviews considered, 2 decimals. */
  average: number;
  /** Plain-English label for the rounded average, e.g. "Exceeds expectations". */
  description: string;
}

export interface EmployeeSummary {
  latest: LatestScore | null;
  /** Based on the last `basedOn` reviews (up to 3). Null with no reviews. */
  strongest: DimensionStat | null;
  focus: DimensionStat | null;
  /** True when all three dimensions average the same, so there is no clear focus area. */
  balanced: boolean;
  basedOn: number;
  monthsReviewed: number;
  /** The current month, when it hasn't been reviewed yet. */
  nextCheckIn: string | null;
}

export const SUMMARY_WINDOW = 3;

const total = (r: ScoredReview) => r.output_quality + r.attendance + r.teamwork;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Newest month first, without mutating the input. */
function newestFirst<T extends ScoredReview>(reviews: readonly T[]): T[] {
  return [...reviews].sort((a, b) => b.review_month.localeCompare(a.review_month));
}

export function latestScore(reviews: readonly ScoredReview[]): LatestScore | null {
  const [latest, previous] = newestFirst(reviews);
  if (!latest) return null;
  return {
    month: latest.review_month,
    overall: round2(total(latest) / 3),
    // Integer totals avoid float noise: (13 - 15) / 3 = -0.67 exactly as shown.
    change: previous
      ? { previousMonth: previous.review_month, delta: round2((total(latest) - total(previous)) / 3) }
      : null,
  };
}

/**
 * Strongest and focus (lowest) dimension by average over the last 3 reviews.
 * Ties resolve in the fixed order Output Quality, Attendance, Teamwork, so the
 * result is stable; when all three are equal the summary is "balanced".
 */
export function dimensionStats(reviews: readonly ScoredReview[]) {
  const window = newestFirst(reviews).slice(0, SUMMARY_WINDOW);
  if (window.length === 0) return { strongest: null, focus: null, balanced: false, basedOn: 0 };

  const stats: DimensionStat[] = DIMENSIONS.map(({ key, label }) => {
    const sum = window.reduce((acc, r) => acc + r[key], 0);
    const average = round2(sum / window.length);
    return { key, label, average, description: SCORE_LABELS[Math.round(sum / window.length)] };
  });

  // Compare exact sums (same window size), not rounded averages.
  const sums = DIMENSIONS.map(({ key }) => window.reduce((acc, r) => acc + r[key], 0));
  const max = Math.max(...sums);
  const min = Math.min(...sums);
  return {
    strongest: stats[sums.indexOf(max)],
    focus: stats[sums.indexOf(min)],
    balanced: max === min,
    basedOn: window.length,
  };
}

export function summarizeReviews(reviews: readonly ScoredReview[], currentMonth: string): EmployeeSummary {
  const months = new Set(reviews.map((r) => r.review_month));
  return {
    latest: latestScore(reviews),
    ...dimensionStats(reviews),
    monthsReviewed: months.size,
    nextCheckIn: months.has(currentMonth) ? null : currentMonth,
  };
}

/** "↓ 0.67 vs Oct" / "↑ 1.00 vs Sep 2025" / "No change vs Oct". Year shown only when it differs. */
export function formatChange(change: NonNullable<LatestScore["change"]>, latestMonth: string): string {
  const [monthName, year] = formatMonth(change.previousMonth).split(" ");
  const label = latestMonth.slice(0, 4) === change.previousMonth.slice(0, 4) ? monthName : `${monthName} ${year}`;
  if (change.delta === 0) return `No change vs ${label}`;
  return `${change.delta > 0 ? "↑" : "↓"} ${Math.abs(change.delta).toFixed(2)} vs ${label}`;
}
