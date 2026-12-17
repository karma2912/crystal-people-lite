"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { DEMO_PIN, getDemoAccountId, verifyLogin } from "@/lib/auth";
import { createSession, deleteSession } from "@/lib/session";
import { dashboardFor } from "@/lib/session-token";
import type { Person } from "@/lib/types";

export interface LoginState {
  error: string | null;
}

// One generic message for every failure, so the form never reveals whether
// a person exists or which part was wrong.
const INVALID_LOGIN = "Invalid name or PIN";
const UNAVAILABLE = "Sign-in is unavailable right now. Please try again.";

const credentialsSchema = z.object({
  personId: z.string().max(64),
  pin: z.string().max(16),
});
const demoSchema = z.enum(["manager", "employee"]);

/**
 * Sign in with a person + PIN, or (when the form sends `demo`) as one of the two
 * fixed demo accounts. For demo logins the PIN is supplied here on the server,
 * never by the client, and still goes through the normal PIN check.
 *
 * TODO(production): rate-limit login attempts per IP and per account (e.g. a
 * Vercel KV / Upstash counter with a short lockout). A 4-digit PIN is
 * brute-forceable without it.
 */
export async function login(_previous: LoginState, formData: FormData): Promise<LoginState> {
  let person: Person | null;
  try {
    const demo = formData.get("demo");
    if (demo !== null) {
      const account = demoSchema.safeParse(demo);
      if (!account.success) return { error: INVALID_LOGIN };
      const demoId = await getDemoAccountId(account.data);
      person = demoId ? await verifyLogin(demoId, DEMO_PIN) : null;
    } else {
      const credentials = credentialsSchema.safeParse({
        personId: formData.get("personId"),
        pin: formData.get("pin"),
      });
      if (!credentials.success) return { error: INVALID_LOGIN };
      person = await verifyLogin(credentials.data.personId, credentials.data.pin);
    }
  } catch (error) {
    console.error("login failed:", error instanceof Error ? error.message : "unknown error");
    return { error: UNAVAILABLE };
  }

  if (!person) return { error: INVALID_LOGIN };

  await createSession(person);
  redirect(dashboardFor(person.role));
}

/** Available to any visitor: clearing your own cookie needs no role check. */
export async function logout(): Promise<void> {
  await deleteSession();
  redirect("/login");
}
