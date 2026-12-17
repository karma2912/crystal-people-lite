import "server-only";

import { cookies } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";

import { getPersonById } from "@/lib/data";
import { getServerEnv } from "@/lib/env";
import {
  dashboardFor,
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  signSessionToken,
  verifySessionToken,
  type SessionPayload,
} from "@/lib/session-token";
import type { Person, Role } from "@/lib/types";

export type Session = SessionPayload;

/** Route handler that clears a cookie whose user no longer exists, then goes to /login. */
export const SIGN_OUT_PATH = "/api/auth/signout";

/** Signs a session for `person` and sets it as an httpOnly cookie. Server actions / route handlers only. */
export async function createSession(person: Pick<Person, "id" | "role" | "name">): Promise<void> {
  const token = await signSessionToken(
    { userId: person.id, role: person.role, name: person.name },
    getServerEnv().SESSION_SECRET,
  );
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

/** Removes the session cookie. Server actions / route handlers only. */
export async function deleteSession(): Promise<void> {
  (await cookies()).delete({ name: SESSION_COOKIE, path: "/" });
}

type SessionResult =
  | { status: "valid"; session: Session }
  | { status: "none" } // no cookie, or a missing/invalid/expired token
  | { status: "stale" } // validly signed token, but the user no longer exists
  | { status: "error"; error: unknown }; // couldn't check the DB (outage, aborted prerender)

/** Reads + verifies the cookie, then re-reads the person from the DB. Deduplicated per request. */
const resolveSession = cache(async (): Promise<SessionResult> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const payload = await verifySessionToken(token, getServerEnv().SESSION_SECRET);
  if (!payload) return { status: "none" };

  // Only hit the DB for a real request: prefetch prerenders can read cookies
  // but abort fetches, which must never look like "user deleted".
  await connection();
  try {
    const person = await getPersonById(payload.userId);
    if (!person) return { status: "stale" };
    return { status: "valid", session: { userId: person.id, role: person.role, name: person.name } };
  } catch (error) {
    unstable_rethrow(error);
    return { status: "error", error };
  }
});

/**
 * The current session, or null if the cookie is missing, invalid, expired, or
 * the user no longer exists (or can't be checked right now). Re-reads the person
 * from the DB so a deleted user can't keep using an old cookie, and name/role
 * always reflect the DB. Never throws (except Next.js control-flow signals).
 */
export async function getSession(): Promise<Session | null> {
  try {
    const result = await resolveSession();
    return result.status === "valid" ? result.session : null;
  } catch (error) {
    unstable_rethrow(error);
    console.error("getSession failed:", error instanceof Error ? error.message : "unknown error");
    return null;
  }
}

/**
 * Returns the session if the user has `role`. Otherwise redirects: to /login if
 * not logged in, via sign-out (clearing the cookie) if the user was deleted, or
 * to the user's own dashboard if the role is wrong. If the DB can't be reached it
 * throws instead, so an outage shows an error rather than logging everyone out.
 * Call it in every protected page, server action and route handler.
 */
export async function requireRole(role: Role): Promise<Session> {
  const result = await resolveSession();
  if (result.status === "error") throw result.error;
  if (result.status === "stale") redirect(SIGN_OUT_PATH);
  if (result.status === "none") redirect("/login");
  if (result.session.role !== role) redirect(dashboardFor(result.session.role));
  return result.session;
}
