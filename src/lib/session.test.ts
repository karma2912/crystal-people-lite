import { SignJWT } from "jose";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  SESSION_AUDIENCE,
  SESSION_COOKIE,
  SESSION_ISSUER,
  signSessionToken,
  verifySessionToken,
  type SessionPayload,
} from "@/lib/session-token";
import type { Person } from "@/lib/types";

const SECRET = "test-secret-that-is-at-least-32-characters-long";
const MANAGER: SessionPayload = { userId: "11111111-1111-4111-8111-111111111111", role: "manager", name: "Ananya Sen" };
const EMPLOYEE: SessionPayload = { userId: "22222222-2222-4222-8222-222222222222", role: "employee", name: "Sanjay Yadav" };

// --- Next.js and DB mocks for getSession / requireRole ----------------------
const cookieJar = new Map<string, string>();
const people = new Map<string, Person>();
let dbDown = false;

class RedirectSignal extends Error {
  constructor(readonly path: string) {
    super(`NEXT_REDIRECT ${path}`);
  }
}

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookieJar.has(name) ? { name, value: cookieJar.get(name) } : undefined),
    has: (name: string) => cookieJar.has(name),
    set: (name: string, value: string) => cookieJar.set(name, value),
    delete: (opts: { name: string }) => cookieJar.delete(opts.name),
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new RedirectSignal(path);
  },
  unstable_rethrow: (error: unknown) => {
    if (error instanceof RedirectSignal) throw error;
  },
}));
vi.mock("@/lib/env", () => ({ getServerEnv: () => ({ SESSION_SECRET: SECRET }) }));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("@/lib/data", () => ({
  getPersonById: async (id: string) => {
    if (dbDown) throw new Error("Database error: could not load person.");
    return people.get(id) ?? null;
  },
}));

const { createSession, getSession, requireRole, SIGN_OUT_PATH } = await import("@/lib/session");

function person(p: SessionPayload): Person {
  return {
    id: p.userId,
    name: p.name,
    role: p.role,
    designation: null,
    department: null,
    manager_id: null,
    preferred_language: "en",
    created_at: null,
  };
}

async function redirectOf(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
    return undefined;
  } catch (error) {
    if (error instanceof RedirectSignal) return error.path;
    throw error;
  }
}

beforeEach(() => {
  cookieJar.clear();
  people.clear();
  dbDown = false;
  people.set(MANAGER.userId, person(MANAGER));
  people.set(EMPLOYEE.userId, person(EMPLOYEE));
});

describe("session tokens", () => {
  it("round-trips sign -> verify", async () => {
    const token = await signSessionToken(MANAGER, SECRET);
    expect(await verifySessionToken(token, SECRET)).toEqual(MANAGER);
  });

  it("rejects a tampered payload", async () => {
    const [header, , signature] = (await signSessionToken(EMPLOYEE, SECRET)).split(".");
    const forged = Buffer.from(JSON.stringify({ ...EMPLOYEE, role: "manager" })).toString("base64url");
    expect(await verifySessionToken(`${header}.${forged}.${signature}`, SECRET)).toBeNull();
  });

  it("rejects a token signed with another secret", async () => {
    const token = await signSessionToken(MANAGER, "another-secret-that-is-also-32-characters!!");
    expect(await verifySessionToken(token, SECRET)).toBeNull();
  });

  it("rejects an expired token", async () => {
    const nineHoursAgo = new Date(Date.now() - 9 * 60 * 60 * 1000);
    const token = await signSessionToken(MANAGER, SECRET, { now: nineHoursAgo });
    expect(await verifySessionToken(token, SECRET)).toBeNull();
  });

  it("is valid for 8 hours", async () => {
    const issued = new Date("2026-12-17T08:00:00Z");
    const token = await signSessionToken(MANAGER, SECRET, { now: issued });
    expect(await verifySessionToken(token, SECRET, { now: new Date("2026-12-17T15:59:00Z") })).toEqual(MANAGER);
    expect(await verifySessionToken(token, SECRET, { now: new Date("2026-12-17T16:01:00Z") })).toBeNull();
  });

  it("rejects wrong issuer/audience, bad payloads and garbage", async () => {
    const key = new TextEncoder().encode(SECRET);
    const wrongAudience = await new SignJWT({ ...MANAGER })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer(SESSION_ISSUER)
      .setAudience("someone-else")
      .setExpirationTime("1h")
      .sign(key);
    const badPayload = await new SignJWT({ userId: "not-a-uuid", role: "admin", name: "x" })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer(SESSION_ISSUER)
      .setAudience(SESSION_AUDIENCE)
      .setExpirationTime("1h")
      .sign(key);
    expect(await verifySessionToken(wrongAudience, SECRET)).toBeNull();
    expect(await verifySessionToken(badPayload, SECRET)).toBeNull();
    expect(await verifySessionToken("not.a.jwt", SECRET)).toBeNull();
    expect(await verifySessionToken(undefined, SECRET)).toBeNull();
  });
});

describe("getSession", () => {
  it("returns null without a cookie", async () => {
    expect(await getSession()).toBeNull();
  });

  it("returns the session from a cookie set by createSession", async () => {
    await createSession(person(MANAGER));
    expect(cookieJar.has(SESSION_COOKIE)).toBe(true);
    expect(await getSession()).toEqual(MANAGER);
  });

  it("returns null when the user no longer exists", async () => {
    cookieJar.set(SESSION_COOKIE, await signSessionToken(EMPLOYEE, SECRET));
    people.delete(EMPLOYEE.userId);
    expect(await getSession()).toBeNull();
  });
});

describe("requireRole", () => {
  it("returns the session for the right role", async () => {
    cookieJar.set(SESSION_COOKIE, await signSessionToken(EMPLOYEE, SECRET));
    expect(await requireRole("employee")).toEqual(EMPLOYEE);
  });

  it("redirects to /login when not logged in", async () => {
    expect(await redirectOf(requireRole("manager"))).toBe("/login");
  });

  it("redirects an employee away from manager pages to their own dashboard", async () => {
    cookieJar.set(SESSION_COOKIE, await signSessionToken(EMPLOYEE, SECRET));
    expect(await redirectOf(requireRole("manager"))).toBe("/employee");
  });

  it("redirects a manager away from employee pages to their own dashboard", async () => {
    cookieJar.set(SESSION_COOKIE, await signSessionToken(MANAGER, SECRET));
    expect(await redirectOf(requireRole("employee"))).toBe("/manager");
  });

  it("clears the cookie (via sign-out) when the user was deleted", async () => {
    cookieJar.set(SESSION_COOKIE, await signSessionToken(EMPLOYEE, SECRET));
    people.delete(EMPLOYEE.userId);
    expect(await redirectOf(requireRole("employee"))).toBe(SIGN_OUT_PATH);
  });

  it("throws (does not sign the user out) when the DB can't be reached", async () => {
    cookieJar.set(SESSION_COOKIE, await signSessionToken(MANAGER, SECRET));
    dbDown = true;
    await expect(requireRole("manager")).rejects.toThrow("could not load person");
    expect(await getSession()).toBeNull(); // getSession itself never throws
    expect(cookieJar.has(SESSION_COOKIE)).toBe(true);
  });

  it("uses the role from the DB, not the token", async () => {
    cookieJar.set(SESSION_COOKIE, await signSessionToken(EMPLOYEE, SECRET));
    people.set(EMPLOYEE.userId, { ...person(EMPLOYEE), role: "manager" });
    expect((await requireRole("manager")).role).toBe("manager");
  });
});
