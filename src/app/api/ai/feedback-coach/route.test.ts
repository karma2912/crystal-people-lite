import { beforeEach, describe, expect, it, vi } from "vitest";

import type { CoachContext } from "@/lib/feedback-coach";
import { currentReviewMonth, shiftMonth } from "@/lib/month";
import type { Person, Review } from "@/lib/types";

const MANAGER_ID = "11111111-1111-4111-8111-111111111111";
const EMPLOYEE_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_TEAM_ID = "33333333-3333-4333-8333-333333333333";
const current = currentReviewMonth();

let session: { userId: string; role: "manager" | "employee"; name: string } | null;
const people = new Map<string, Person>();
let reviews: Review[];
const coachCalls: CoachContext[] = [];
let coachResult: { ok: true; suggestion: unknown } | { ok: false; error: string };

vi.mock("@/lib/session", () => ({ getSession: async () => session }));
vi.mock("@/lib/data", () => ({
  getPersonById: async (id: string) => people.get(id) ?? null,
  getReviewsForEmployee: async () => reviews,
}));
vi.mock("@/lib/coach", () => ({
  runFeedbackCoach: async (context: CoachContext) => {
    coachCalls.push(context);
    return coachResult;
  },
}));

const { POST } = await import("@/app/api/ai/feedback-coach/route");

function person(id: string, managerId: string, name: string): Person {
  return { id, name, role: "employee", designation: "Forklift Operator", department: "Warehouse Operations", manager_id: managerId, preferred_language: "en", created_at: null };
}
function review(month: string, comment: string): Review {
  return {
    id: crypto.randomUUID(), employee_id: EMPLOYEE_ID, manager_id: MANAGER_ID, review_month: month,
    output_quality: 3, attendance: 2, teamwork: 3, overall: 2.67, comment, ai_assisted: false,
    employee_ack_at: null, employee_response: null, created_at: "", updated_at: "",
  };
}
const body = (overrides: Record<string, unknown> = {}) => ({
  employeeId: EMPLOYEE_ID, month: current, output_quality: 3, attendance: 1, teamwork: 3, notes: "good with forklift", ...overrides,
});
const post = (payload: unknown) =>
  POST(new Request("http://localhost/api/ai/feedback-coach", {
    method: "POST",
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
  }));

beforeEach(() => {
  session = { userId: MANAGER_ID, role: "manager", name: "Ananya Sen" };
  people.clear();
  people.set(EMPLOYEE_ID, person(EMPLOYEE_ID, MANAGER_ID, "Sanjay Yadav"));
  people.set(OTHER_TEAM_ID, person(OTHER_TEAM_ID, "44444444-4444-4444-8444-444444444444", "Someone Else"));
  // Newest first, like getReviewsForEmployee: includes a saved current-month review and 4 older ones.
  reviews = [current, ...[1, 2, 3, 4].map((n) => shiftMonth(current, -n))].map((m) => review(m, `comment for ${m}`));
  coachCalls.length = 0;
  coachResult = { ok: true, suggestion: { suggested_comment: "x".repeat(30), action_items: ["a"], consistency_warnings: [], quality_flags: [] } };
});

describe("POST /api/ai/feedback-coach", () => {
  it("returns 401 without a session", async () => {
    session = null;
    expect((await post(body())).status).toBe(401);
    expect(coachCalls).toHaveLength(0);
  });

  it("rejects non-managers with 403", async () => {
    session = { userId: EMPLOYEE_ID, role: "employee", name: "Sanjay Yadav" };
    const response = await post(body());
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ ok: false, error: "Only managers can use the feedback coach." });
    expect(coachCalls).toHaveLength(0);
  });

  it("rejects another manager's employee with 404", async () => {
    const response = await post(body({ employeeId: OTHER_TEAM_ID }));
    expect(response.status).toBe(404);
    expect(coachCalls).toHaveLength(0);
  });

  it("rejects over-long notes with 400", async () => {
    const response = await post(body({ notes: "word ".repeat(400) }));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/under 1500 characters/);
    expect(coachCalls).toHaveLength(0);
  });

  it("rejects malformed JSON, missing scores and past months", async () => {
    expect((await post("{oops")).status).toBe(400);
    expect((await post(body({ teamwork: undefined }))).status).toBe(400);
    expect((await post(body({ month: shiftMonth(current, -1) }))).status).toBe(400);
    expect(coachCalls).toHaveLength(0);
  });

  it("builds context on the server: name from the DB, last 3 earlier reviews only", async () => {
    const response = await post({ ...body(), employee: { name: "Injected Name" }, history: [{ comment: "fake" }] });
    expect(response.status).toBe(200);
    const [context] = coachCalls;
    expect(context.employee.name).toBe("Sanjay Yadav");
    expect(context.history.map((h) => h.review_month)).toEqual([1, 2, 3].map((n) => shiftMonth(current, -n)));
    expect(context.scores).toEqual({ output_quality: 3, attendance: 1, teamwork: 3 });
    expect(context.notes).toBe("good with forklift");
  });

  it("returns the friendly error object (503) when the AI fails", async () => {
    coachResult = { ok: false, error: "AI suggestions are unavailable right now — you can still write and save the review." };
    const response = await post(body());
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ ok: false, error: coachResult.error });
  });
});
