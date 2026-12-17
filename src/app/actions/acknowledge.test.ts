import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AcknowledgeResult } from "@/lib/data";

const EMPLOYEE_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_EMPLOYEE_ID = "33333333-3333-4333-8333-333333333333";
const OWN_REVIEW = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ACKED_REVIEW = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const OTHERS_REVIEW = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

// A tiny in-memory stand-in for the reviews table, applying the same rules as the
// real acknowledgeReview: match (id, employee_id) and employee_ack_at is null.
type Row = { employee_id: string; employee_ack_at: string | null; employee_response: string | null };
let rows: Map<string, Row>;
const calls: Array<{ reviewId: string; employeeId: string; response: string | null }> = [];
let dbFails = false;

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/session", () => ({
  requireRole: async (role: string) => {
    if (role !== "employee") throw new Error("unexpected role");
    return { userId: EMPLOYEE_ID, role: "employee", name: "Sanjay Yadav" };
  },
}));
vi.mock("@/lib/data", () => ({
  acknowledgeReview: async (input: { reviewId: string; employeeId: string; response: string | null }) => {
    if (dbFails) throw new Error("Database error: could not acknowledge the review.");
    calls.push(input);
    const row = rows.get(input.reviewId);
    let result: AcknowledgeResult;
    if (!row || row.employee_id !== input.employeeId) result = "not_found";
    else if (row.employee_ack_at) result = "already_acknowledged";
    else {
      row.employee_ack_at = new Date().toISOString();
      row.employee_response = input.response;
      result = "acknowledged";
    }
    return result;
  },
}));

const { acknowledgeReviewAction } = await import("@/app/actions/acknowledge");

const idle = { status: "idle" as const, message: null, fieldError: null };

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

beforeEach(() => {
  dbFails = false;
  calls.length = 0;
  rows = new Map([
    [OWN_REVIEW, { employee_id: EMPLOYEE_ID, employee_ack_at: null, employee_response: null }],
    [ACKED_REVIEW, { employee_id: EMPLOYEE_ID, employee_ack_at: "2026-10-07T05:30:00Z", employee_response: "Noted." }],
    [OTHERS_REVIEW, { employee_id: OTHER_EMPLOYEE_ID, employee_ack_at: null, employee_response: null }],
  ]);
});

describe("acknowledgeReviewAction", () => {
  it("acknowledges the employee's own review with a trimmed response", async () => {
    const state = await acknowledgeReviewAction(idle, form({ reviewId: OWN_REVIEW, response: "  Thanks, will do.  " }));
    expect(state).toEqual({ status: "success", message: "Review acknowledged", fieldError: null });
    expect(rows.get(OWN_REVIEW)).toMatchObject({ employee_response: "Thanks, will do." });
    expect(rows.get(OWN_REVIEW)?.employee_ack_at).not.toBeNull();
  });

  it("stores no response when it is left blank", async () => {
    const state = await acknowledgeReviewAction(idle, form({ reviewId: OWN_REVIEW, response: "   " }));
    expect(state.status).toBe("success");
    expect(rows.get(OWN_REVIEW)?.employee_response).toBeNull();
  });

  it("always uses the session user, ignoring any employeeId in the form", async () => {
    await acknowledgeReviewAction(idle, form({ reviewId: OWN_REVIEW, employeeId: OTHER_EMPLOYEE_ID, response: "" }));
    expect(calls).toEqual([{ reviewId: OWN_REVIEW, employeeId: EMPLOYEE_ID, response: null }]);
  });

  it("refuses another employee's review and leaves it untouched", async () => {
    const state = await acknowledgeReviewAction(idle, form({ reviewId: OTHERS_REVIEW, response: "forged" }));
    expect(state).toEqual({
      status: "error",
      message: "We couldn't find that review on your timeline.",
      fieldError: null,
    });
    expect(rows.get(OTHERS_REVIEW)).toEqual({ employee_id: OTHER_EMPLOYEE_ID, employee_ack_at: null, employee_response: null });
  });

  it("refuses to change an acknowledgement once made", async () => {
    const state = await acknowledgeReviewAction(idle, form({ reviewId: ACKED_REVIEW, response: "Changed my mind" }));
    expect(state.message).toBe("You've already acknowledged this review.");
    expect(rows.get(ACKED_REVIEW)).toMatchObject({ employee_ack_at: "2026-10-07T05:30:00Z", employee_response: "Noted." });
  });

  it("refuses a second submit of the same acknowledgement", async () => {
    await acknowledgeReviewAction(idle, form({ reviewId: OWN_REVIEW, response: "First" }));
    const second = await acknowledgeReviewAction(idle, form({ reviewId: OWN_REVIEW, response: "Second" }));
    expect(second.status).toBe("error");
    expect(rows.get(OWN_REVIEW)?.employee_response).toBe("First");
  });

  it("accepts exactly 500 characters and rejects 501 without touching the database", async () => {
    const ok = await acknowledgeReviewAction(idle, form({ reviewId: OWN_REVIEW, response: "a".repeat(500) }));
    expect(ok.status).toBe("success");

    rows.get(OWN_REVIEW)!.employee_ack_at = null;
    calls.length = 0;
    const tooLong = await acknowledgeReviewAction(idle, form({ reviewId: OWN_REVIEW, response: "a".repeat(501) }));
    expect(tooLong).toEqual({
      status: "error",
      message: null,
      fieldError: "Keep your response to 500 characters or fewer.",
    });
    expect(calls).toHaveLength(0);
  });

  it("rejects a malformed review id", async () => {
    const state = await acknowledgeReviewAction(idle, form({ reviewId: "not-a-uuid", response: "" }));
    expect(state.message).toBe("This review link is not valid.");
    expect(calls).toHaveLength(0);
  });

  it("returns a plain-English error when the database fails", async () => {
    dbFails = true;
    const state = await acknowledgeReviewAction(idle, form({ reviewId: OWN_REVIEW, response: "" }));
    expect(state.message).toBe("We couldn't save your acknowledgement. Please try again in a moment.");
  });
});
