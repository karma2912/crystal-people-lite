import "server-only";

import { jwtVerify, SignJWT } from "jose";
import { z } from "zod";

import type { Role } from "@/lib/types";

// Pure JWT helpers (no Next.js APIs, no DB), shared by session.ts and proxy.ts.
// The secret is always passed in by the caller from the validated server env.

export const SESSION_COOKIE = "cp_session";
export const SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 hours
export const SESSION_ISSUER = "crystal-people";
export const SESSION_AUDIENCE = "crystal-people:web";

export interface SessionPayload {
  userId: string;
  role: Role;
  name: string;
}

const payloadSchema = z.object({
  userId: z.uuid(),
  role: z.enum(["manager", "employee"]),
  name: z.string().min(1),
});

function keyFrom(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

/** Where each role lands after login. */
export function dashboardFor(role: Role): "/manager" | "/employee" {
  return role === "manager" ? "/manager" : "/employee";
}

export async function signSessionToken(
  payload: SessionPayload,
  secret: string,
  options: { now?: Date; ttlSeconds?: number } = {},
): Promise<string> {
  const issuedAt = Math.floor((options.now ?? new Date()).getTime() / 1000);
  return new SignJWT({ userId: payload.userId, role: payload.role, name: payload.name })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + (options.ttlSeconds ?? SESSION_TTL_SECONDS))
    .setIssuer(SESSION_ISSUER)
    .setAudience(SESSION_AUDIENCE)
    .sign(keyFrom(secret));
}

/**
 * Verifies signature (HS256 only), expiry, issuer and audience, then the payload
 * shape. Returns null for a missing, tampered, expired or malformed token. Never throws.
 */
export async function verifySessionToken(
  token: string | undefined,
  secret: string,
  options: { now?: Date } = {},
): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, keyFrom(secret), {
      algorithms: ["HS256"],
      issuer: SESSION_ISSUER,
      audience: SESSION_AUDIENCE,
      currentDate: options.now,
    });
    const parsed = payloadSchema.safeParse(payload);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
