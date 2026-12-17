import "server-only";

import type { PostgrestError } from "@supabase/supabase-js";
import { z } from "zod";

import { currentReviewMonth, reviewMonthSchema, shiftMonth } from "@/lib/month";
import { getSupabaseAdmin } from "@/lib/supabase";
import type { AiSummary, Person, Review, ReviewText, ReviewWithManager, Role } from "@/lib/types";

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

/** Employees who report to `managerId`, ordered by name. */
export async function getTeam(managerId: string): Promise<Person[]> {
  const id = parseInput(uuidSchema, managerId, "manager id");
  const result = await getSupabaseAdmin()
    .from("people")
    .select(PERSON_COLUMNS)
    .eq("manager_id", id)
    .eq("role", "employee")
    .order("name")
    .overrideTypes<Person[], { merge: false }>();
  return unwrap(result, "load team");
}

/**
 * Reviews for several employees between two months (inclusive), oldest first,
 * in ONE query (no N+1).
 */
export async function getReviewsForEmployees(
  employeeIds: string[],
  range: { from: string; to: string },
): Promise<Review[]> {
  const ids = parseInput(z.array(uuidSchema).max(500), employeeIds, "employee ids");
  const from = parseInput(reviewMonthSchema, range.from, "review month");
  const to = parseInput(reviewMonthSchema, range.to, "review month");
  if (ids.length === 0) return [];
  const result = await getSupabaseAdmin()
    .from("reviews")
    .select(REVIEW_COLUMNS)
    .in("employee_id", ids)
    .gte("review_month", from)
    .lte("review_month", to)
    .order("review_month")
    .overrideTypes<Review[], { merge: false }>();
  return unwrap(result, "load team reviews");
}

export interface ReviewUpsert {
  employee_id: string;
  manager_id: string;
  review_month: string;
  output_quality: number;
  attendance: number;
  teamwork: number;
  comment: string;
  /** True when the manager used an AI suggestion. Never set back to false once true. */
  ai_assisted?: boolean;
}

const reviewUpsertSchema = z.object({
  employee_id: uuidSchema,
  manager_id: uuidSchema,
  review_month: reviewMonthSchema,
  output_quality: z.number().int().min(1).max(5),
  attendance: z.number().int().min(1).max(5),
  teamwork: z.number().int().min(1).max(5),
  comment: z.string().trim().min(10).max(2000),
  ai_assisted: z.boolean().optional(),
});

/**
 * Creates or updates the single review for (employee_id, review_month).
 * Callers must have checked the manager's session and the editing rules first.
 */
export async function upsertReview(input: ReviewUpsert): Promise<Review> {
  const { ai_assisted, ...fields } = parseInput(reviewUpsertSchema, input, "review");
  // The upsert only updates the columns it sends, so ai_assisted is sent only when
  // true: a new review defaults to false, and an AI-assisted one stays marked.
  // Translations are always reset: an edited comment must never show a stale one.
  const row = { ...fields, translations: {}, ...(ai_assisted ? { ai_assisted: true } : {}) };
  const result = await getSupabaseAdmin()
    .from("reviews")
    .upsert(row, { onConflict: "employee_id,review_month" })
    .select(REVIEW_COLUMNS)
    .single()
    .overrideTypes<Review, { merge: false }>();
  return unwrap(result, "save the review");
}

/**
 * One employee's reviews with the reviewing manager's name, newest month first,
 * in one query. Pass ONLY the session user's id for employee pages.
 */
export async function getReviewsWithManager(employeeId: string): Promise<ReviewWithManager[]> {
  const id = parseInput(uuidSchema, employeeId, "employee id");
  const result = await getSupabaseAdmin()
    .from("reviews")
    .select(`${REVIEW_COLUMNS}, manager:people!reviews_manager_id_fkey(name)`)
    .eq("employee_id", id)
    .order("review_month", { ascending: false })
    .overrideTypes<Array<Review & { manager: { name: string } | null }>, { merge: false }>();
  return unwrap(result, "load your reviews").map(({ manager, ...review }) => ({
    ...review,
    manager_name: manager?.name ?? null,
  }));
}

export type AcknowledgeResult = "acknowledged" | "not_found" | "already_acknowledged";

const acknowledgeSchema = z.object({
  reviewId: uuidSchema,
  employeeId: uuidSchema,
  response: z.string().trim().max(500).nullable(),
});

/**
 * Marks a review as acknowledged by its employee, once. The update itself is
 * scoped to (id, employee_id = the session user) and only matches while
 * employee_ack_at is still null, so another person's review is never touched
 * and a double submit can't overwrite the first acknowledgement.
 */
export async function acknowledgeReview(input: {
  reviewId: string;
  employeeId: string;
  response: string | null;
}): Promise<AcknowledgeResult> {
  const { reviewId, employeeId, response } = parseInput(acknowledgeSchema, input, "acknowledgement");
  const supabase = getSupabaseAdmin();

  const updated = await supabase
    .from("reviews")
    .update({ employee_ack_at: new Date().toISOString(), employee_response: response || null })
    .eq("id", reviewId)
    .eq("employee_id", employeeId)
    .is("employee_ack_at", null)
    .select("id")
    .maybeSingle();
  if (updated.error) throw new DataError("acknowledge the review", updated.error);
  if (updated.data) return "acknowledged";

  // Nothing updated: either it isn't this employee's review, or it was already acknowledged.
  const existing = await supabase
    .from("reviews")
    .select("id")
    .eq("id", reviewId)
    .eq("employee_id", employeeId)
    .maybeSingle();
  if (existing.error) throw new DataError("acknowledge the review", existing.error);
  return existing.data ? "already_acknowledged" : "not_found";
}

// ---------------------------------------------------------------------------
// AI growth summary cache and translations. Callers pass the session user's id.

const AI_SUMMARY_COLUMNS = "employee_id, summary, review_count, source_updated_at, translations, generated_at";

export async function getAiSummary(employeeId: string): Promise<AiSummary | null> {
  const id = parseInput(uuidSchema, employeeId, "employee id");
  const result = await getSupabaseAdmin()
    .from("ai_summaries")
    .select(AI_SUMMARY_COLUMNS)
    .eq("employee_id", id)
    .maybeSingle()
    .overrideTypes<AiSummary | null, { merge: false }>();
  if (result.error) throw new DataError("load the growth summary", result.error);
  return result.data;
}

const aiSummaryUpsertSchema = z.object({
  employee_id: uuidSchema,
  summary: z.record(z.string(), z.unknown()),
  review_count: z.number().int().min(0),
  source_updated_at: z.iso.datetime({ offset: true }),
});

/** Stores a freshly generated summary and clears its translations. */
export async function saveAiSummary(input: z.input<typeof aiSummaryUpsertSchema>): Promise<AiSummary> {
  const row = parseInput(aiSummaryUpsertSchema, input, "growth summary");
  const result = await getSupabaseAdmin()
    .from("ai_summaries")
    .upsert({ ...row, translations: {}, generated_at: new Date().toISOString() }, { onConflict: "employee_id" })
    .select(AI_SUMMARY_COLUMNS)
    .single()
    .overrideTypes<AiSummary, { merge: false }>();
  return unwrap(result, "save the growth summary");
}

/**
 * Saves the summary's translations, only if the summary is still the one that was
 * translated (same generated_at), so a regenerated summary never gets a stale one.
 */
export async function saveSummaryTranslations(input: {
  employeeId: string;
  generatedAt: string;
  translations: Record<string, unknown>;
}): Promise<void> {
  const id = parseInput(uuidSchema, input.employeeId, "employee id");
  const result = await getSupabaseAdmin()
    .from("ai_summaries")
    .update({ translations: input.translations })
    .eq("employee_id", id)
    .eq("generated_at", input.generatedAt);
  if (result.error) throw new DataError("save the summary translation", result.error);
}

/** One review's comment and translations, only if it belongs to this employee. */
export async function getOwnReviewText(reviewId: string, employeeId: string): Promise<ReviewText | null> {
  const ids = parseInput(z.object({ reviewId: uuidSchema, employeeId: uuidSchema }), { reviewId, employeeId }, "review");
  const result = await getSupabaseAdmin()
    .from("reviews")
    .select("id, comment, translations, updated_at")
    .eq("id", ids.reviewId)
    .eq("employee_id", ids.employeeId)
    .maybeSingle()
    .overrideTypes<ReviewText | null, { merge: false }>();
  if (result.error) throw new DataError("load the review", result.error);
  return result.data;
}

/**
 * Saves a review's translations, scoped to the employee and only if the review
 * hasn't been edited since it was read (same updated_at): a manager's edit in the
 * meantime must not get the old comment's translation.
 */
export async function saveReviewTranslations(input: {
  reviewId: string;
  employeeId: string;
  updatedAt: string;
  translations: Record<string, string>;
}): Promise<void> {
  const ids = parseInput(
    z.object({ reviewId: uuidSchema, employeeId: uuidSchema }),
    { reviewId: input.reviewId, employeeId: input.employeeId },
    "review",
  );
  const result = await getSupabaseAdmin()
    .from("reviews")
    .update({ translations: input.translations })
    .eq("id", ids.reviewId)
    .eq("employee_id", ids.employeeId)
    .eq("updated_at", input.updatedAt);
  if (result.error) throw new DataError("save the review translation", result.error);
}
