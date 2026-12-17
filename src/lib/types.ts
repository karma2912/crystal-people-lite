// Row types matching the database columns in supabase/schema.sql (snake_case).
// Timestamps and dates arrive from Supabase as ISO strings.

export type Role = "manager" | "employee";
export type Language = "en" | "hi" | "bn";

/**
 * A row of public.people WITHOUT pin_hash. The hash is never selected for
 * normal reads; only the login flow reads it, server-side.
 */
export interface Person {
  id: string;
  name: string;
  role: Role;
  designation: string | null;
  department: string | null;
  manager_id: string | null;
  preferred_language: Language;
  created_at: string | null;
}

/** A row of public.reviews. */
export interface Review {
  id: string;
  employee_id: string;
  manager_id: string;
  /** First day of the month, 'YYYY-MM-01'. */
  review_month: string;
  output_quality: number;
  attendance: number;
  teamwork: number;
  /** Generated column: average of the three scores, 2 decimals. */
  overall: number;
  comment: string;
  ai_assisted: boolean;
  employee_ack_at: string | null;
  employee_response: string | null;
  created_at: string;
  updated_at: string;
}

/** A row of public.ai_summaries. `summary` and `translations` are jsonb: validate with zod before use. */
export interface AiSummary {
  employee_id: string;
  summary: unknown;
  review_count: number;
  /** Newest reviews.updated_at the summary was built from (cache key, with review_count). */
  source_updated_at: string;
  translations: unknown;
  generated_at: string;
}

/** The fields the translate route needs from one of the employee's own reviews. */
export interface ReviewText {
  id: string;
  comment: string;
  translations: unknown;
  updated_at: string;
}

/** A review plus the reviewing manager's name (for the employee timeline). */
export interface ReviewWithManager extends Review {
  manager_name: string | null;
}
