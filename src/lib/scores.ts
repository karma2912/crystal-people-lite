// The 1–5 review scale and the three dimensions. Shared by server and client.

export const DIMENSIONS = [
  { key: "output_quality", label: "Output Quality" },
  { key: "attendance", label: "Attendance" },
  { key: "teamwork", label: "Teamwork" },
] as const;

export type DimensionKey = (typeof DIMENSIONS)[number]["key"];

export const SCORE_LABELS: Record<number, string> = {
  1: "Needs significant improvement",
  2: "Below expectations",
  3: "Meets expectations",
  4: "Exceeds expectations",
  5: "Exceptional",
};

export const SCORES = [1, 2, 3, 4, 5] as const;

export const REVIEW_LOCKED_MESSAGE = "Past reviews are locked to keep the record trustworthy.";

/** Visual tone for an overall score. Always shown together with the number itself. */
export type ScoreTone = "strong" | "steady" | "low";

export function scoreTone(overall: number): ScoreTone {
  if (overall >= 4) return "strong";
  if (overall >= 3) return "steady";
  return "low";
}

export function formatScore(overall: number): string {
  return overall.toFixed(1);
}
