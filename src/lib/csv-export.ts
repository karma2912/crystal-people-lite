// Manager CSV export: pure builder (no I/O), unit-tested. The route handler in
// src/app/api/manager/export loads the data for the manager's own team.

import { formatMonth } from "@/lib/month";
import type { Person, Review } from "@/lib/types";

export const CSV_HEADERS = [
  "Employee",
  "Designation",
  "Month",
  "Output Quality",
  "Attendance",
  "Teamwork",
  "Overall",
  "Comment",
  "AI-assisted",
  "Acknowledged on",
  "Employee response",
] as const;

/** Byte-order mark so Excel opens the file as UTF-8 (Hindi/Bengali text shows correctly). */
export const UTF8_BOM = "\uFEFF";

const dateFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }); // YYYY-MM-DD

/**
 * One CSV cell (RFC 4180): quoted when it holds a comma, quote or line break,
 * with quotes doubled. Text starting with = + - @ (or a tab / carriage return)
 * gets a leading apostrophe so a spreadsheet never runs it as a formula: the
 * comments and employee responses are free text written by people.
 */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function csvRow(values: ReadonlyArray<string | number | null | undefined>): string {
  return values.map(csvCell).join(",");
}

export function exportFilename(month: string): string {
  return `crystal-people-${month.slice(0, 7)}.csv`;
}

/**
 * The CSV for one month: a row per review, sorted by employee name. Only reviews
 * of the given team members are included. An empty month gives just the header.
 */
export function buildReviewsCsv(
  team: ReadonlyArray<Pick<Person, "id" | "name" | "designation">>,
  reviews: ReadonlyArray<Review>,
  month: string,
): string {
  const people = new Map(team.map((person) => [person.id, person]));
  const rows = reviews
    .filter((review) => review.review_month === month && people.has(review.employee_id))
    .map((review) => ({ review, person: people.get(review.employee_id)! }))
    .sort((a, b) => a.person.name.localeCompare(b.person.name))
    .map(({ review, person }) =>
      csvRow([
        person.name,
        person.designation,
        formatMonth(review.review_month),
        review.output_quality,
        review.attendance,
        review.teamwork,
        Number(review.overall).toFixed(2),
        review.comment,
        review.ai_assisted ? "Yes" : "No",
        review.employee_ack_at ? dateFormat.format(new Date(review.employee_ack_at)) : null,
        review.employee_response,
      ]),
    );
  // CRLF line endings, as RFC 4180 and Excel expect.
  return UTF8_BOM + [csvRow(CSV_HEADERS), ...rows].join("\r\n") + "\r\n";
}
