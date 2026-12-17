import "server-only";

import bcrypt from "bcryptjs";
import { z } from "zod";

import { DataError, PERSON_COLUMNS } from "@/lib/data";
import { getSupabaseAdmin } from "@/lib/supabase";
import type { Person } from "@/lib/types";

/** Demo data only: every seeded user's PIN. Used server-side by the demo buttons. */
export const DEMO_PIN = "1234";

/** The two accounts behind the "Demo access for reviewers" buttons. */
export const DEMO_ACCOUNTS = {
  manager: "Ananya Sen",
  employee: "Sanjay Yadav",
} as const;

export type DemoAccount = keyof typeof DEMO_ACCOUNTS;

const loginSchema = z.object({
  personId: z.uuid(),
  pin: z.string().regex(/^\d{4}$/),
});

// Compared against when the person doesn't exist, so a wrong id takes as long
// as a wrong PIN and response times don't reveal which ids are valid.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-pin", 6);

/**
 * Checks a person's PIN. The ONLY place that reads people.pin_hash.
 * Returns the person (without pin_hash) or null for any failure: bad input,
 * unknown person or wrong PIN look identical to the caller.
 */
export async function verifyLogin(personId: string, pin: string): Promise<Person | null> {
  const parsed = loginSchema.safeParse({ personId, pin });
  if (!parsed.success) return null;

  const { data, error } = await getSupabaseAdmin()
    .from("people")
    .select(`${PERSON_COLUMNS}, pin_hash`)
    .eq("id", parsed.data.personId)
    .maybeSingle()
    .overrideTypes<(Person & { pin_hash: string }) | null, { merge: false }>();
  if (error) throw new DataError("verify login", error);

  const pinMatches = await bcrypt.compare(parsed.data.pin, data?.pin_hash ?? DUMMY_HASH);
  if (!data || !pinMatches) return null;

  return {
    id: data.id,
    name: data.name,
    role: data.role,
    designation: data.designation,
    department: data.department,
    manager_id: data.manager_id,
    preferred_language: data.preferred_language,
    created_at: data.created_at,
  };
}

/** Looks up the id of a demo account by its fixed name and role (never from client input). */
export async function getDemoAccountId(account: DemoAccount): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from("people")
    .select("id")
    .eq("name", DEMO_ACCOUNTS[account])
    .eq("role", account)
    .limit(1)
    .maybeSingle()
    .overrideTypes<{ id: string } | null, { merge: false }>();
  if (error) throw new DataError("load demo account", error);
  return data?.id ?? null;
}
