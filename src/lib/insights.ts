// Deterministic "needs attention" rules for the manager dashboard.
// No AI on purpose: rules are instant, free and explainable. Pure functions
// (no I/O), so they're safe anywhere and easy to test.

import { formatMonth } from "@/lib/month";
import type { Review } from "@/lib/types";

export type FlagType = "score_drop" | "attendance_concern" | "sustained_decline" | "recognition" | "overdue";
export type FlagSeverity = "high" | "medium" | "positive" | "info";

export interface Flag {
  type: FlagType;
  severity: FlagSeverity;
  message: string;
}

export type ScoredReview = Pick<Review, "review_month" | "output_quality" | "attendance" | "teamwork">;

const SEVERITY_ORDER: Record<FlagSeverity, number> = { high: 0, medium: 1, positive: 2, info: 3 };

// Work with the integer sum of the three scores (= overall × 3) so thresholds
// like "dropped by 1.0" or ">= 4.5" are exact, with no floating-point surprises.
const total = (review: ScoredReview) => review.output_quality + review.attendance + review.teamwork;
const overall = (review: ScoredReview) => (total(review) / 3).toFixed(2);

/** Reviews up to and including `month`, oldest first. */
export function reviewsUpTo<T extends ScoredReview>(reviews: readonly T[], month: string): T[] {
  return reviews
    .filter((review) => review.review_month <= month)
    .sort((a, b) => a.review_month.localeCompare(b.review_month));
}

/** How many of the most recent reviews (counting back from the latest) satisfy `test`. */
function streakFromEnd(history: readonly ScoredReview[], test: (review: ScoredReview, index: number) => boolean) {
  let count = 0;
  for (let i = history.length - 1; i >= 0 && test(history[i], i); i -= 1) count += 1;
  return count;
}

/** Overall dropped by 1.0 or more vs the previous reviewed month. `history` is oldest first. */
export function scoreDropFlag(history: readonly ScoredReview[]): Flag | null {
  if (history.length < 2) return null;
  const latest = history[history.length - 1];
  const previous = history[history.length - 2];
  if (total(previous) - total(latest) < 3) return null;
  return {
    type: "score_drop",
    severity: "high",
    message: `Overall score dropped from ${overall(previous)} to ${overall(latest)} in ${formatMonth(latest.review_month)}`,
  };
}

/** Attendance 2/5 or lower in each of the last 2 (or more) reviewed months. */
export function attendanceConcernFlag(history: readonly ScoredReview[]): Flag | null {
  const months = streakFromEnd(history, (review) => review.attendance <= 2);
  if (months < 2) return null;
  return {
    type: "attendance_concern",
    severity: "high",
    message: `Attendance has been 2/5 or lower for ${months} months in a row`,
  };
}

/** Overall decreased in each of the last 3 (or more) reviewed months. */
export function sustainedDeclineFlag(history: readonly ScoredReview[]): Flag | null {
  const decreases = streakFromEnd(history, (review, i) => i > 0 && total(review) < total(history[i - 1]));
  if (decreases < 3) return null;
  const start = history[history.length - 1 - decreases];
  const latest = history[history.length - 1];
  return {
    type: "sustained_decline",
    severity: "medium",
    message: `Overall score has fallen ${decreases} months in a row (${overall(start)} → ${overall(latest)})`,
  };
}

/** Overall 4.5 or higher in each of the last 3 (or more) reviewed months. */
export function recognitionFlag(history: readonly ScoredReview[]): Flag | null {
  const months = streakFromEnd(history, (review) => total(review) >= 14); // 14 / 3 = 4.67; 13 / 3 = 4.33
  if (months < 3) return null;
  return {
    type: "recognition",
    severity: "positive",
    message: `Overall 4.5 or higher for ${months} months running — worth recognising`,
  };
}

/** No review yet for the selected month (only flagged while it is the current month). */
export function overdueFlag(reviews: readonly ScoredReview[], selectedMonth: string, currentMonth: string): Flag | null {
  if (selectedMonth !== currentMonth) return null;
  if (reviews.some((review) => review.review_month === selectedMonth)) return null;
  return { type: "overdue", severity: "info", message: `No review yet for ${formatMonth(selectedMonth)}` };
}

/**
 * All flags for one employee, most severe first. Uses the most recent reviews up
 * to and including `selectedMonth`, so on a not-yet-reviewed current month the
 * flags still reflect last month's data.
 */
export function getFlags(reviews: readonly ScoredReview[], selectedMonth: string, currentMonth: string): Flag[] {
  const history = reviewsUpTo(reviews, selectedMonth);
  return [
    scoreDropFlag(history),
    attendanceConcernFlag(history),
    sustainedDeclineFlag(history),
    recognitionFlag(history),
    overdueFlag(history, selectedMonth, currentMonth),
  ]
    .filter((flag): flag is Flag => flag !== null)
    .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

export function needsAttention(flag: Flag): boolean {
  return flag.severity === "high" || flag.severity === "medium";
}
