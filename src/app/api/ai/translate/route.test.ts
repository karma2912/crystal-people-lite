import { beforeEach, describe, expect, it, vi } from "vitest";

import type { TranslateRequest } from "@/lib/translation";

const EMPLOYEE_ID = "22222222-2222-4222-8222-222222222222";
const REVIEW_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
let session: { userId: string; role: "manager" | "employee"; name: string } | null;
const calls: Array<[string, TranslateRequest]> = [];

vi.mock("@/lib/session", () => ({ getSession: async () => session }));
vi.mock("@/lib/growth-service", () => ({
  translateForEmployee: async (employeeId: string, request: TranslateRequest) => {
    calls.push([employeeId, request]);
    return request.kind === "review" && request.reviewId !== REVIEW_ID
      ? { ok: false, status: 404, error: "We couldn't find that review on your timeline." }
      : { ok: true, kind: "review", lang: request.lang, text: "अनुवाद", cached: false };
  },
}));

const { POST } = await import("@/app/api/ai/translate/route");

const post = (payload: unknown) =>
  POST(new Request("http://localhost/api/ai/translate", {
    method: "POST",
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
  }));

beforeEach(() => {
  session = { userId: EMPLOYEE_ID, role: "employee", name: "Sanjay Yadav" };
  calls.length = 0;
});

describe("POST /api/ai/translate", () => {
  it("rejects a signed-out user and a manager", async () => {
    session = null;
    expect((await post({ kind: "summary", lang: "hi" })).status).toBe(401);
    session = { userId: "11111111-1111-4111-8111-111111111111", role: "manager", name: "Ananya Sen" };
    expect((await post({ kind: "summary", lang: "hi" })).status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it("refuses unsupported languages and bad input", async () => {
    for (const payload of [
      { kind: "summary", lang: "ta" },
      { kind: "summary", lang: "en" },
      { kind: "review", lang: "hi" },
      { kind: "review", reviewId: "not-a-uuid", lang: "hi" },
      { kind: "text", text: "translate this for me", lang: "hi" },
      "{not json",
    ]) {
      const response = await post(payload);
      expect(response.status, JSON.stringify(payload)).toBe(400);
    }
    expect((await (await post({ kind: "summary", lang: "ta" })).json()).error).toBe("Unsupported language.");
    expect(calls).toHaveLength(0);
  });

  it("passes the session user's id, never one from the body, and ignores client text", async () => {
    await post({ kind: "review", reviewId: REVIEW_ID, lang: "bn", employeeId: "99999999-9999-4999-8999-999999999999", text: "x" });
    expect(calls).toEqual([[EMPLOYEE_ID, { kind: "review", reviewId: REVIEW_ID, lang: "bn" }]]);
  });

  it("returns 404 for another employee's review", async () => {
    const response = await post({ kind: "review", reviewId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", lang: "hi" });
    expect(response.status).toBe(404);
  });
});
