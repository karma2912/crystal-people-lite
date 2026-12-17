import "server-only";

import type { PostgrestError } from "@supabase/supabase-js";
import { z } from "zod";

import { currentReviewMonth, reviewMonthSchema, shiftMonth } from "@/lib/month";
import { getSupabaseAdmin } from "@/lib/supabase";
import type { Person, Review, Role } from "@/lib/types";

// Small typed query helpers. They do NOT check who is asking: callers must
// check the session role first and, for employees, pass only the session user id.

// pin_hash is deliberately left out: only verifyLogin (src/lib/auth.ts) reads it.
export const PERSON_COLUMNS = "id, name, role, designation, department, manager_id, preferred_language, created_at";
const REVIEW_COLUMNS =
  "id, employee_id, manager_id, review_month, output_quality, attendance, teamwork, overall, comment, " +
  "ai_assisted, employee_ack_at, employee_response, created_at, updated_at";

const uuidSchema = z.uuid();
const monthsSchema = z.number().int().min(1).max(36);

/** A database call failed. The message is safe to show; details are in `cause`. */
export class DataError extends Error {
  constructor(action: string, cause?: PostgrestError) {
    super(`Database error: could not ${action}.`, { cause });
    this.name = "DataError";
    // Server log only: code + message (never request details or keys).
    console.error(`[data] could not ${action}:`, cause ? `${cause.code ?? "?"} ${cause.message}` : "no data");
  }
}

function unwrap<T>(result: { data: T | null; error: PostgrestError | null }, action: string): T {
  if (result.error) throw new DataError(action, result.error);
  if (result.data === null) throw new DataError(action);
  return result.data;
}

function parseInput<T>(schema: z.ZodType<T>, value: unknown, label: string): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new Error(`Invalid ${label}.`);
  return parsed.data;
}

/** All people (optionally only one role), ordered by name. */
export async function getPeople(options: { role?: Role } = {}): Promise<Person[]> {
  let query = getSupabaseAdmin().from("people").select(PERSON_COLUMNS).order("name");
  if (options.role) query = query.eq("role", parseInput(z.enum(["manager", "employee"]), options.role, "role"));
  return unwrap(await query.overrideTypes<Person[], { merge: false }>(), "load people");
}

/** One person by id, or null if not found (or the id is not a valid uuid). */
export async function getPersonById(id: string): Promise<Person | null> {
  if (!uuidSchema.safeParse(id).success) return null;
  const result = await getSupabaseAdmin()
    .from("people")
    .select(PERSON_COLUMNS)
    .eq("id", id)
    .maybeSingle()
    .overrideTypes<Person | null, { merge: false }>();
  if (result.error) throw new DataError("load person", result.error);
  return result.data;
}

/** All reviews for one employee, newest month first. */
export async function getReviewsForEmployee(employeeId: string): Promise<Review[]> {
  const id = parseInput(uuidSchema, employeeId, "employee id");
  const result = await getSupabaseAdmin()
    .from("reviews")
    .select(REVIEW_COLUMNS)
    .eq("employee_id", id)
    .order("review_month", { ascending: false })
    .overrideTypes<Review[], { merge: false }>();
  return unwrap(result, "load reviews for employee");
}

/** All reviews for one month ('YYYY-MM-01'). */
export async function getReviewsForMonth(month: string): Promise<Review[]> {
  const reviewMonth = parseInput(reviewMonthSchema, month, "review month");
  const result = await getSupabaseAdmin()
    .from("reviews")
    .select(REVIEW_COLUMNS)
    .eq("review_month", reviewMonth)
    .order("created_at")
    .overrideTypes<Review[], { merge: false }>();
  return unwrap(result, "load reviews for month");
}

/**
 * Reviews for everyone from the current month (Asia/Kolkata) and the `months`
 * months before it, oldest month first. E.g. months = 6 in Dec 2026 covers Jun–Dec 2026.
 */
export async function getRecentReviewsForAll(months: number): Promise<Review[]> {
  const count = parseInput(monthsSchema, months, "number of months");
  const from = shiftMonth(currentReviewMonth(), -count);
  const result = await getSupabaseAdmin()
    .from("reviews")
    .select(REVIEW_COLUMNS)
    .gte("review_month", from)
    .order("review_month")
    .order("employee_id")
    .overrideTypes<Review[], { merge: false }>();
  return unwrap(result, "load recent reviews");
}
