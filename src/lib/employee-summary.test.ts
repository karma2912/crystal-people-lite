import { describe, expect, it } from "vitest";

import { dimensionStats, formatChange, latestScore, summarizeReviews } from "@/lib/employee-summary";

const CURRENT = "2026-12-01";

function review(month: string, output_quality: number, attendance: number, teamwork: number) {
  return { review_month: month, output_quality, attendance, teamwork };
}

describe("latestScore", () => {
  it("is null with no reviews", () => {
    expect(latestScore([])).toBeNull();
  });

  it("has no change for a single review", () => {
    expect(latestScore([review("2026-11-01", 4, 3, 4)])).toEqual({ month: "2026-11-01", overall: 3.67, change: null });
  });

  it("uses the newest review and the one before it, whatever the input order", () => {
    const result = latestScore([
      review("2026-09-01", 5, 5, 5),
      review("2026-11-01", 4, 4, 3), // 11 -> 3.67
      review("2026-10-01", 5, 5, 3), // 13 -> 4.33
    ]);
    expect(result).toEqual({ month: "2026-11-01", overall: 3.67, change: { previousMonth: "2026-10-01", delta: -0.67 } });
  });

  it("compares with the previous REVIEWED month across a gap", () => {
    const result = latestScore([review("2026-08-01", 3, 3, 3), review("2026-11-01", 4, 4, 4)]);
    expect(result?.change).toEqual({ previousMonth: "2026-08-01", delta: 1 });
  });

  it("reports zero change exactly", () => {
    expect(latestScore([review("2026-10-01", 4, 3, 5), review("2026-11-01", 5, 3, 4)])?.change?.delta).toBe(0);
  });
});

describe("formatChange", () => {
  it("formats a drop with an arrow, 2 decimals and the short month", () => {
    expect(formatChange({ previousMonth: "2026-10-01", delta: -0.67 }, "2026-11-01")).toBe("↓ 0.67 vs Oct");
  });
  it("formats a rise", () => {
    expect(formatChange({ previousMonth: "2026-10-01", delta: 1 }, "2026-11-01")).toBe("↑ 1.00 vs Oct");
  });
  it("adds the year when the previous review is in another year", () => {
    expect(formatChange({ previousMonth: "2025-12-01", delta: 0.33 }, "2026-01-01")).toBe("↑ 0.33 vs Dec 2025");
  });
  it("says no change", () => {
    expect(formatChange({ previousMonth: "2026-10-01", delta: 0 }, "2026-11-01")).toBe("No change vs Oct");
  });
});

describe("dimensionStats", () => {
  it("is empty with no reviews", () => {
    expect(dimensionStats([])).toEqual({ strongest: null, focus: null, balanced: false, basedOn: 0 });
  });

  it("averages only the last 3 reviews", () => {
    const stats = dimensionStats([
      review("2026-06-01", 1, 5, 1), // ignored: older than the last 3
      review("2026-09-01", 4, 2, 3),
      review("2026-10-01", 4, 2, 3),
      review("2026-11-01", 5, 1, 4),
    ]);
    expect(stats.basedOn).toBe(3);
    expect(stats.strongest).toMatchObject({ key: "output_quality", average: 4.33, description: "Exceeds expectations" });
    expect(stats.focus).toMatchObject({ key: "attendance", average: 1.67, description: "Below expectations" });
    expect(stats.balanced).toBe(false);
  });

  it("works with a single review", () => {
    const stats = dimensionStats([review("2026-11-01", 3, 5, 4)]);
    expect(stats.basedOn).toBe(1);
    expect(stats.strongest?.key).toBe("attendance");
    expect(stats.focus?.key).toBe("output_quality");
  });

  it("breaks ties in fixed dimension order", () => {
    // Output and Teamwork tie for strongest; Attendance and Teamwork can't both be lowest here.
    const tieHigh = dimensionStats([review("2026-11-01", 4, 3, 4)]);
    expect(tieHigh.strongest?.key).toBe("output_quality");
    expect(tieHigh.focus?.key).toBe("attendance");
    // Attendance and Teamwork tie for lowest.
    const tieLow = dimensionStats([review("2026-11-01", 5, 3, 3)]);
    expect(tieLow.focus?.key).toBe("attendance");
  });

  it("flags a balanced profile when all three averages are equal", () => {
    const stats = dimensionStats([review("2026-10-01", 4, 3, 5), review("2026-11-01", 4, 5, 3)]);
    expect(stats.balanced).toBe(true);
  });

  it("compares exact sums, not rounded averages", () => {
    // Sums 11, 10, 12 over 3 reviews -> 3.67, 3.33, 4.00.
    const stats = dimensionStats([
      review("2026-09-01", 4, 3, 4),
      review("2026-10-01", 4, 4, 4),
      review("2026-11-01", 3, 3, 4),
    ]);
    expect(stats.strongest?.key).toBe("teamwork");
    expect(stats.focus?.key).toBe("attendance");
  });
});

describe("summarizeReviews", () => {
  it("handles no reviews", () => {
    expect(summarizeReviews([], CURRENT)).toEqual({
      latest: null,
      strongest: null,
      focus: null,
      balanced: false,
      basedOn: 0,
      monthsReviewed: 0,
      nextCheckIn: CURRENT,
    });
  });

  it("shows the next check-in only while the current month is unreviewed", () => {
    const past = [review("2026-10-01", 4, 4, 4), review("2026-11-01", 4, 4, 4)];
    expect(summarizeReviews(past, CURRENT)).toMatchObject({ monthsReviewed: 2, nextCheckIn: CURRENT });
    expect(summarizeReviews([...past, review(CURRENT, 3, 3, 3)], CURRENT)).toMatchObject({
      monthsReviewed: 3,
      nextCheckIn: null,
    });
  });
});
