import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  attendanceConcernFlag,
  getFlags,
  needsAttention,
  overdueFlag,
  recognitionFlag,
  reviewsUpTo,
  scoreDropFlag,
  sustainedDeclineFlag,
  type Flag,
  type ScoredReview,
} from "@/lib/insights";
import { currentReviewMonth, shiftMonth } from "@/lib/month";

import { createSeededDb } from "../../supabase/test-db";

/** Builds a history from [output_quality, attendance, teamwork] tuples, one month apart ending Nov 2026. */
function history(...scores: Array<[number, number, number]>): ScoredReview[] {
  return scores.map(([output_quality, attendance, teamwork], i) => ({
    review_month: shiftMonth("2026-11-01", i - (scores.length - 1)),
    output_quality,
    attendance,
    teamwork,
  }));
}

describe("reviewsUpTo", () => {
  it("keeps reviews up to and including the month, oldest first", () => {
    const reviews = history([3, 3, 3], [4, 4, 4], [5, 5, 5]).reverse();
    expect(reviewsUpTo(reviews, "2026-10-01").map((r) => r.review_month)).toEqual(["2026-09-01", "2026-10-01"]);
  });
});

describe("scoreDropFlag", () => {
  it("flags a drop of exactly 1.0 (boundary)", () => {
    // 4.67 -> 3.67: sums 14 -> 11
    const flag = scoreDropFlag(history([4, 5, 5], [2, 5, 4]));
    expect(flag).toMatchObject({ type: "score_drop", severity: "high" });
    expect(flag?.message).toBe("Overall score dropped from 4.67 to 3.67 in Nov 2026");
  });

  it("does not flag a drop just under 1.0", () => {
    // 4.00 -> 3.33: sums 12 -> 10
    expect(scoreDropFlag(history([4, 4, 4], [3, 4, 3]))).toBeNull();
  });

  it("does not flag an improvement or a single review", () => {
    expect(scoreDropFlag(history([2, 2, 2], [5, 5, 5]))).toBeNull();
    expect(scoreDropFlag(history([5, 5, 5]))).toBeNull();
    expect(scoreDropFlag([])).toBeNull();
  });

  it("compares with the previous REVIEWED month across a gap", () => {
    const gap: ScoredReview[] = [
      { review_month: "2026-07-01", output_quality: 5, attendance: 5, teamwork: 5 },
      { review_month: "2026-10-01", output_quality: 3, attendance: 4, teamwork: 4 },
    ];
    expect(scoreDropFlag(gap)?.type).toBe("score_drop");
  });
});

describe("attendanceConcernFlag", () => {
  it("flags attendance <= 2 in each of the last 2 months", () => {
    expect(attendanceConcernFlag(history([4, 4, 4], [3, 2, 3], [3, 1, 3]))?.message).toBe(
      "Attendance has been 2/5 or lower for 2 months in a row",
    );
  });

  it("counts the whole streak", () => {
    expect(attendanceConcernFlag(history([3, 2, 3], [3, 2, 3], [3, 1, 3]))?.message).toContain("for 3 months");
  });

  it("needs both of the last 2 months, not just one or an older pair", () => {
    expect(attendanceConcernFlag(history([4, 4, 4], [3, 1, 3]))).toBeNull();
    expect(attendanceConcernFlag(history([3, 2, 3], [3, 2, 3], [3, 3, 3]))).toBeNull();
    expect(attendanceConcernFlag(history([3, 3, 3], [3, 2, 3]))).toBeNull();
  });
});

describe("sustainedDeclineFlag", () => {
  it("flags 3 decreases in a row", () => {
    const flag = sustainedDeclineFlag(history([4, 4, 4], [3, 4, 3], [3, 3, 3], [2, 3, 2]));
    expect(flag).toMatchObject({ type: "sustained_decline", severity: "medium" });
    expect(flag?.message).toBe("Overall score has fallen 3 months in a row (4.00 → 2.33)");
  });

  it("does not flag 2 decreases, a flat month, or too little history", () => {
    expect(sustainedDeclineFlag(history([4, 4, 4], [3, 4, 3], [3, 3, 3]))).toBeNull();
    expect(sustainedDeclineFlag(history([4, 4, 4], [3, 4, 3], [3, 4, 3], [2, 3, 2]))).toBeNull();
    expect(sustainedDeclineFlag(history([4, 4, 4]))).toBeNull();
  });
});

describe("recognitionFlag", () => {
  it("flags overall >= 4.5 in each of the last 3 months", () => {
    expect(recognitionFlag(history([5, 5, 4], [5, 4, 5], [5, 5, 5]))).toMatchObject({
      type: "recognition",
      severity: "positive",
    });
  });

  it("treats 4.33 as below the bar and needs 3 months", () => {
    expect(recognitionFlag(history([5, 4, 4], [5, 5, 5], [5, 5, 5]))).toBeNull(); // 4.33 first
    expect(recognitionFlag(history([5, 5, 5], [5, 5, 5]))).toBeNull();
  });
});

describe("overdueFlag", () => {
  const reviews = history([4, 4, 4]);

  it("flags a missing review only for the current month", () => {
    expect(overdueFlag(reviews, "2026-12-01", "2026-12-01")).toMatchObject({
      type: "overdue",
      severity: "info",
      message: "No review yet for Dec 2026",
    });
    expect(overdueFlag(reviews, "2026-10-01", "2026-12-01")).toBeNull();
    expect(overdueFlag(reviews, "2026-11-01", "2026-11-01")).toBeNull();
  });
});

describe("getFlags", () => {
  it("uses reviews up to the selected month and sorts most severe first", () => {
    const reviews = history([5, 5, 5], [5, 5, 5], [5, 5, 4], [3, 2, 3], [3, 2, 3]);
    // As of Nov: attendance concern (high); Sep was still a 3-month 4.5+ streak.
    expect(getFlags(reviews, "2026-11-01", "2026-12-01").map((f) => f.type)).toEqual(["attendance_concern"]);
    expect(getFlags(reviews, "2026-09-01", "2026-12-01").map((f) => f.type)).toEqual(["recognition"]);
    expect(getFlags(reviews, "2026-12-01", "2026-12-01").map((f) => f.type)).toEqual([
      "attendance_concern",
      "overdue",
    ]);
  });

  it("gives a new joiner with 1-2 reviews no false flags", () => {
    expect(getFlags(history([3, 5, 4]), "2026-11-01", "2026-12-01")).toEqual([]);
    expect(getFlags(history([3, 5, 4], [4, 5, 4]), "2026-11-01", "2026-12-01")).toEqual([]);
  });

  it("returns nothing (but overdue) with no history", () => {
    expect(getFlags([], "2026-12-01", "2026-12-01").map((f) => f.type)).toEqual(["overdue"]);
  });
});

describe("rules on the seeded stories (supabase/seed.sql)", () => {
  let db: PGlite;
  const flagsByName = new Map<string, Flag[]>();
  // Flag types per person, without the "overdue" flag everyone has this month.
  const types = (name: string) =>
    flagsByName
      .get(name)
      ?.filter((flag) => flag.type !== "overdue")
      .map((flag) => flag.type);
  const current = currentReviewMonth();

  beforeAll(async () => {
    db = await createSeededDb();
    const { rows } = await db.query<ScoredReview & { name: string }>(`
      select p.name, r.review_month::text as review_month, r.output_quality, r.attendance, r.teamwork
        from public.reviews r join public.people p on p.id = r.employee_id`);
    const grouped = Map.groupBy(rows, (row) => row.name);
    for (const [name, reviews] of grouped) flagsByName.set(name, getFlags(reviews, current, current));
  }, 60_000);

  afterAll(async () => {
    await db?.close();
  });

  it.each(["Sanjay Yadav", "Rina Mondal"])("%s gets Attendance concern", (name) => {
    expect(types(name)).toContain("attendance_concern");
  });

  it("Arijit Banerjee gets Score drop", () => {
    expect(types("Arijit Banerjee")).toContain("score_drop");
  });

  it("Subhajit Paul gets Sustained decline", () => {
    expect(types("Subhajit Paul")).toContain("sustained_decline");
  });

  it.each(["Sneha Chatterjee", "Debasish Roy", "Kavita Sharma"])("%s gets Recognition", (name) => {
    expect(types(name)).toEqual(["recognition"]);
  });

  it("Ayesha Khatun (new joiner) gets no false flags", () => {
    expect(types("Ayesha Khatun")).toEqual([]);
  });

  it("flags nobody else as needing attention", () => {
    const flagged = [...flagsByName]
      .filter(([, flags]) => flags.some(needsAttention))
      .map(([name]) => name)
      .sort();
    expect(flagged).toEqual(["Arijit Banerjee", "Rina Mondal", "Sanjay Yadav", "Subhajit Paul"]);
  });

  it("marks all 20 employees overdue for the (unreviewed) current month", () => {
    expect(flagsByName.size).toBe(20);
    for (const flags of flagsByName.values()) expect(flags.at(-1)?.type).toBe("overdue");
  });
});
