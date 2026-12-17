import { beforeEach, describe, expect, it, vi } from "vitest";

const EMPLOYEE_ID = "22222222-2222-4222-8222-222222222222";
let session: { userId: string; role: "manager" | "employee"; name: string } | null;
const calls: string[] = [];
let outcome: unknown;

vi.mock("@/lib/session", () => ({ getSession: async () => session }));
vi.mock("@/lib/growth-service", () => ({
  getGrowthSummary: async (employeeId: string) => {
    calls.push(employeeId);
    if (outcome instanceof Error) throw outcome;
    return outcome;
  },
}));

const { POST } = await import("@/app/api/ai/growth-summary/route");

beforeEach(() => {
  session = { userId: EMPLOYEE_ID, role: "employee", name: "Sanjay Yadav" };
  calls.length = 0;
  outcome = { status: "not_enough_history", reviewCount: 1, message: "Not enough history yet" };
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/ai/growth-summary", () => {
  it("rejects a signed-out user and a manager", async () => {
    session = null;
    expect((await POST()).status).toBe(401);
    session = { userId: "11111111-1111-4111-8111-111111111111", role: "manager", name: "Ananya Sen" };
    expect((await POST()).status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it("always uses the session user's id", async () => {
    const response = await POST();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(outcome);
    expect(calls).toEqual([EMPLOYEE_ID]);
  });

  it("returns 503 with a friendly message when the AI or database fails", async () => {
    outcome = { status: "unavailable", message: "unavailable" };
    expect((await POST()).status).toBe(503);
    outcome = new Error("db down");
    const response = await POST();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      status: "unavailable",
      message: "Your AI growth summary is unavailable right now — your full timeline is below.",
    });
  });
});
