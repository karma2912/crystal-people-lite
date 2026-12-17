import { describe, expect, it } from "vitest";

import {
  currentReviewMonth,
  formatMonth,
  isReviewMonth,
  lastNMonths,
  parseMonthParam,
  previousMonth,
  shiftMonth,
} from "@/lib/month";

describe("currentReviewMonth", () => {
  it("returns the first day of the month in Asia/Kolkata", () => {
    expect(currentReviewMonth(new Date("2026-12-17T08:00:00Z"))).toBe("2026-12-01");
  });

  it("rolls over at IST midnight: 31 Dec 23:00 UTC is already 1 Jan in India", () => {
    expect(currentReviewMonth(new Date("2026-12-31T23:00:00Z"))).toBe("2027-01-01");
  });

  it("is still the old month just before IST midnight (18:29 UTC)", () => {
    expect(currentReviewMonth(new Date("2026-12-31T18:29:59Z"))).toBe("2026-12-01");
    expect(currentReviewMonth(new Date("2026-12-31T18:30:00Z"))).toBe("2027-01-01");
  });
});

describe("formatMonth", () => {
  it("formats as short month and year", () => {
    expect(formatMonth("2026-12-01")).toBe("Dec 2026");
    expect(formatMonth("2027-01-01")).toBe("Jan 2027");
  });

  it("rejects malformed months", () => {
    expect(() => formatMonth("2026-12")).toThrow();
    expect(() => formatMonth("2026-12-15")).toThrow();
  });
});

describe("previousMonth / shiftMonth", () => {
  it("handles year boundaries", () => {
    expect(previousMonth("2027-01-01")).toBe("2026-12-01");
    expect(previousMonth("2026-03-01")).toBe("2026-02-01");
    expect(shiftMonth("2026-11-01", 3)).toBe("2027-02-01");
    expect(shiftMonth("2026-12-01", -12)).toBe("2025-12-01");
  });
});

describe("lastNMonths", () => {
  it("returns n months ending with `until`, oldest first", () => {
    expect(lastNMonths(3, "2027-01-01")).toEqual(["2026-11-01", "2026-12-01", "2027-01-01"]);
  });

  it("returns an empty list for 0 and rejects bad n", () => {
    expect(lastNMonths(0, "2026-12-01")).toEqual([]);
    expect(() => lastNMonths(-1)).toThrow();
    expect(() => lastNMonths(1.5)).toThrow();
  });

  it("defaults to ending at the current month", () => {
    const months = lastNMonths(6);
    expect(months).toHaveLength(6);
    expect(months[5]).toBe(currentReviewMonth());
  });
});

describe("parseMonthParam", () => {
  it("accepts YYYY-MM and returns the review month", () => {
    expect(parseMonthParam("2026-12")).toBe("2026-12-01");
    expect(parseMonthParam(" 2026-01 ")).toBe("2026-01-01");
  });

  it.each([
    "2026-13",
    "2026-00",
    "2026-1",
    "26-12",
    "2026-12-01",
    "1999-12",
    "2101-01",
    "abcd-ef",
    "",
  ])("rejects %j", (value) => {
    expect(parseMonthParam(value)).toBeNull();
  });

  it("rejects non-strings", () => {
    expect(parseMonthParam(undefined)).toBeNull();
    expect(parseMonthParam(["2026-12"])).toBeNull();
    expect(parseMonthParam(202612)).toBeNull();
  });
});

describe("isReviewMonth", () => {
  it("only accepts first-of-month dates", () => {
    expect(isReviewMonth("2026-12-01")).toBe(true);
    expect(isReviewMonth("2026-12-02")).toBe(false);
    expect(isReviewMonth("2026-12")).toBe(false);
  });
});
