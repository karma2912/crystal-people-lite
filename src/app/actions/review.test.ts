import { beforeEach, describe, expect, it, vi } from "vitest";

import { currentReviewMonth, previousMonth } from "@/lib/month";
import type { Person } from "@/lib/types";

const MANAGER_ID = "11111111-1111-4111-8111-111111111111";
const EMPLOYEE_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_TEAM_ID = "33333333-3333-4333-8333-333333333333";

const people = new Map<string, Person>();
const upserts: unknown[] = [];
let upsertFails = false;

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/session", () => ({
  requireRole: async (role: string) => {
    if (role !== "manager") throw new Error("unexpected role");
    return { userId: MANAGER_ID, role: "manager", name: "Ananya Sen" };
  },
}));
vi.mock("@/lib/data", () => ({
  getPersonById: async (id: string) => people.get(id) ?? null,
  upsertReview: async (row: unknown) => {
    if (upsertFails) throw new Error("Database error: could not save the review.");
    upserts.push(row);
    return row;
  },
}));

const { saveReview } = await import("@/app/actions/review");

const idle = { status: "idle" as const, message: null, fieldErrors: {} };

function form(fields: Record<string, string | undefined>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) if (value !== undefined) data.set(key, value);
  return data;
}

function validFields(overrides: Record<string, string | undefined> = {}) {
  return {
    employeeId: EMPLOYEE_ID,
    month: currentReviewMonth(),
    output_quality: "4",
    attendance: "3",
    teamwork: "5",
    comment: "  Solid month: FIFO rotation on the dairy racks was spot on.  ",
    ...overrides,
  };
}

function person(id: string, managerId: string | null, role: Person["role"] = "employee"): Person {
  return {
    id,
    name: id === EMPLOYEE_ID ? "Sanjay Yadav" : "Someone Else",
    role,
    designation: null,
    department: null,
    manager_id: managerId,
    preferred_language: "en",
    created_at: null,
  };
}

beforeEach(() => {
  people.clear();
  upserts.length = 0;
  upsertFails = false;
  people.set(EMPLOYEE_ID, person(EMPLOYEE_ID, MANAGER_ID));
  people.set(OTHER_TEAM_ID, person(OTHER_TEAM_ID, "44444444-4444-4444-8444-444444444444"));
});

describe("saveReview", () => {
  it("upserts a valid current-month review with manager_id from the session", async () => {
    const result = await saveReview(idle, form({ ...validFields(), manager_id: "attacker-supplied" }));
    expect(result).toMatchObject({ status: "success", message: "Review saved for Sanjay Yadav" });
    expect(result.redirectTo).toBe(`/manager?month=${currentReviewMonth().slice(0, 7)}`);
    expect(upserts).toEqual([
      {
        employee_id: EMPLOYEE_ID,
        manager_id: MANAGER_ID,
        review_month: currentReviewMonth(),
        output_quality: 4,
        attendance: 3,
        teamwork: 5,
        comment: "Solid month: FIFO rotation on the dairy racks was spot on.",
        ai_assisted: false,
      },
    ]);
  });

  it("saves ai_assisted = true when the AI coach suggestion was used", async () => {
    const result = await saveReview(idle, form(validFields({ ai_assisted: "true" })));
    expect(result.status).toBe("success");
    expect(upserts).toEqual([expect.objectContaining({ ai_assisted: true })]);
  });

  it("only accepts exactly 'true' or 'false' for ai_assisted", async () => {
    for (const value of ["yes", "1", "TRUE", ""]) {
      const result = await saveReview(idle, form(validFields({ ai_assisted: value })));
      expect(result).toMatchObject({ status: "error", message: "This review link is not valid." });
    }
    expect(upserts).toHaveLength(0);
  });

  it("rejects a past month on the server", async () => {
    const result = await saveReview(idle, form(validFields({ month: previousMonth(currentReviewMonth()) })));
    expect(result.status).toBe("error");
    expect(result.message).toContain("Past reviews are locked");
    expect(upserts).toHaveLength(0);
  });

  it("rejects employees outside the manager's team, managers and unknown ids", async () => {
    people.set(MANAGER_ID, person(MANAGER_ID, null, "manager"));
    for (const id of [OTHER_TEAM_ID, MANAGER_ID, "55555555-5555-4555-8555-555555555555"]) {
      const result = await saveReview(idle, form(validFields({ employeeId: id })));
      expect(result).toMatchObject({ status: "error", message: "This person isn't on your team." });
    }
    expect(upserts).toHaveLength(0);
  });

  it("returns plain-English field errors for missing scores and a short comment", async () => {
    const result = await saveReview(
      idle,
      form(validFields({ output_quality: undefined, attendance: "7", comment: "ok" })),
    );
    expect(result.status).toBe("error");
    expect(result.message).toBe("Please fix the highlighted fields.");
    expect(result.fieldErrors).toEqual({
      output_quality: "Choose a score from 1 to 5 for Output Quality.",
      attendance: "Choose a score from 1 to 5 for Attendance.",
      teamwork: undefined,
      comment: "Write a comment of at least 10 characters.",
    });
    expect(upserts).toHaveLength(0);
  });

  it("rejects a tampered month or employee id", async () => {
    for (const fields of [validFields({ month: "2026-12-15" }), validFields({ employeeId: "1 or 1=1" })]) {
      const result = await saveReview(idle, form(fields));
      expect(result).toMatchObject({ status: "error", message: "This review link is not valid." });
    }
  });

  it("shows a friendly message when the database fails", async () => {
    upsertFails = true;
    const result = await saveReview(idle, form(validFields()));
    expect(result).toMatchObject({
      status: "error",
      message: "We couldn't save this review. Please try again in a moment.",
    });
  });
});
