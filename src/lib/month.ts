import { z } from "zod";

// Review months are stored as the first day of the month: 'YYYY-MM-01'.
// "Current month" is always decided in India time (Asia/Kolkata), not UTC.

export const REVIEW_TIME_ZONE = "Asia/Kolkata";

const REVIEW_MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])-01$/;
const MONTH_PARAM_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
const MIN_YEAR = 2000;
const MAX_YEAR = 2100;

/** zod schema for a stored review month, 'YYYY-MM-01'. */
export const reviewMonthSchema = z.string().regex(REVIEW_MONTH_RE, "Expected a month as YYYY-MM-01");

export function isReviewMonth(value: unknown): value is string {
  return reviewMonthSchema.safeParse(value).success;
}

function toYearMonth(month: string): { year: number; month: number } {
  const match = REVIEW_MONTH_RE.exec(month);
  if (!match) throw new Error(`Invalid review month: expected YYYY-MM-01`);
  return { year: Number(match[1]), month: Number(match[2]) };
}

function fromYearMonth(year: number, month: number): string {
  // Date.UTC normalises overflow, e.g. month 0 -> December of the previous year.
  const date = new Date(Date.UTC(year, month - 1, 1));
  const y = String(date.getUTCFullYear()).padStart(4, "0");
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}-01`;
}

/** First day of the current month in Asia/Kolkata, as 'YYYY-MM-01'. */
export function currentReviewMonth(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: REVIEW_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  return fromYearMonth(year, month);
}

/** Moves a review month by `delta` months (negative = earlier). */
export function shiftMonth(month: string, delta: number): string {
  const { year, month: m } = toYearMonth(month);
  return fromYearMonth(year, m + delta);
}

/** The month before `month`. */
export function previousMonth(month: string): string {
  return shiftMonth(month, -1);
}

/**
 * The `n` months ending with `until` (inclusive), oldest first.
 * lastNMonths(3, '2026-12-01') -> ['2026-10-01', '2026-11-01', '2026-12-01']
 */
export function lastNMonths(n: number, until: string = currentReviewMonth()): string[] {
  if (!Number.isInteger(n) || n < 0) throw new Error("n must be a non-negative integer");
  return Array.from({ length: n }, (_, i) => shiftMonth(until, i - (n - 1)));
}

/** '2026-12-01' -> 'Dec 2026'. Pass a locale (e.g. 'hi-IN', 'bn-IN') to localise. */
export function formatMonth(month: string, locale = "en-US"): string {
  const { year, month: m } = toYearMonth(month);
  return new Intl.DateTimeFormat(locale, { month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(year, m - 1, 1)),
  );
}

/**
 * Parses a 'YYYY-MM' URL/search param into a review month 'YYYY-MM-01'.
 * Returns null for anything else (wrong format, out-of-range year, non-string).
 */
export function parseMonthParam(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = MONTH_PARAM_RE.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  if (year < MIN_YEAR || year > MAX_YEAR) return null;
  return `${match[1]}-${match[2]}-01`;
}
