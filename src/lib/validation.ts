import { z } from "zod";

import { reviewMonthSchema } from "@/lib/month";

// Shared zod schemas. Always re-validate on the server, even if a client form uses them too.

/** A single review score: whole number from 1 to 5. */
export const scoreSchema = z.coerce.number().int().min(1).max(5);

export const COMMENT_MIN = 10;
export const COMMENT_MAX = 2000;

const scoreField = (label: string) => {
  const error = `Choose a score from 1 to 5 for ${label}.`;
  return z.coerce.number({ error }).int({ error }).min(1, { error }).max(5, { error });
};

/** The manager's review form, as submitted. manager_id is never part of it: it comes from the session. */
export const reviewFormSchema = z.object({
  employeeId: z.uuid({ error: "Unknown employee." }),
  month: reviewMonthSchema,
  output_quality: scoreField("Output Quality"),
  attendance: scoreField("Attendance"),
  teamwork: scoreField("Teamwork"),
  comment: z
    .string({ error: "Write a comment of at least 10 characters." })
    .trim()
    .min(COMMENT_MIN, { error: `Write a comment of at least ${COMMENT_MIN} characters.` })
    .max(COMMENT_MAX, { error: `Keep the comment under ${COMMENT_MAX} characters.` }),
  /** Hidden field set by the AI coach panel: exactly "true" or "false". */
  ai_assisted: z
    .enum(["true", "false"], { error: "Invalid AI-assisted flag." })
    .default("false")
    .transform((value) => value === "true"),
});

export type ReviewFormInput = z.infer<typeof reviewFormSchema>;

export const RESPONSE_MAX = 500;

/** Employee acknowledgement of a review. The response is optional; blank means none. */
export const acknowledgeFormSchema = z.object({
  reviewId: z.uuid({ error: "This review link is not valid." }),
  response: z
    .string()
    .trim()
    .max(RESPONSE_MAX, { error: `Keep your response to ${RESPONSE_MAX} characters or fewer.` })
    .transform((value) => (value === "" ? null : value)),
});
