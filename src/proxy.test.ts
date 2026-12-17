import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

import { SESSION_COOKIE, signSessionToken } from "@/lib/session-token";

const SECRET = "test-secret-that-is-at-least-32-characters-long";
vi.mock("@/lib/env", () => ({ getServerEnv: () => ({ SESSION_SECRET: SECRET }) }));

const { proxy } = await import("@/proxy");

const MANAGER = { userId: "11111111-1111-4111-8111-111111111111", role: "manager", name: "Ananya Sen" } as const;
const EMPLOYEE = { userId: "22222222-2222-4222-8222-222222222222", role: "employee", name: "Sanjay Yadav" } as const;

async function visit(path: string, token?: string) {
  const headers = token ? { cookie: `${SESSION_COOKIE}=${token}` } : undefined;
  const response = await proxy(new NextRequest(new URL(path, "http://localhost:3000"), { headers }));
  const location = response.headers.get("location");
  return location ? new URL(location).pathname : "next";
}

describe("proxy", () => {
  it("sends logged-out users to /login", async () => {
    expect(await visit("/")).toBe("/login");
    expect(await visit("/manager")).toBe("/login");
    expect(await visit("/employee/reviews")).toBe("/login");
    expect(await visit("/login")).toBe("next");
  });

  it("sends logged-in users from / and /login to their dashboard", async () => {
    const manager = await signSessionToken(MANAGER, SECRET);
    const employee = await signSessionToken(EMPLOYEE, SECRET);
    expect(await visit("/", manager)).toBe("/manager");
    expect(await visit("/login", manager)).toBe("/manager");
    expect(await visit("/", employee)).toBe("/employee");
    expect(await visit("/login", employee)).toBe("/employee");
  });

  it("keeps each role in its own area", async () => {
    const employee = await signSessionToken(EMPLOYEE, SECRET);
    expect(await visit("/manager", employee)).toBe("/employee");
    expect(await visit("/manager/reviews/new", employee)).toBe("/employee");
    expect(await visit("/employee", employee)).toBe("next");
    expect(await visit("/managerial", employee)).toBe("next"); // prefix match is per path segment
  });

  it("treats a tampered or foreign token as logged out", async () => {
    const forged = await signSessionToken(MANAGER, "attacker-secret-that-is-32-characters-long");
    expect(await visit("/manager", forged)).toBe("/login");
    expect(await visit("/manager", "garbage")).toBe("/login");
  });
});
