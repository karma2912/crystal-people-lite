"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getPersonById, upsertReview } from "@/lib/data";
import { currentReviewMonth, formatMonth } from "@/lib/month";
import { REVIEW_LOCKED_MESSAGE } from "@/lib/scores";
import { requireRole } from "@/lib/session";
import { reviewFormSchema } from "@/lib/validation";

type FieldName = "output_quality" | "attendance" | "teamwork" | "comment";

export interface SaveReviewState {
  status: "idle" | "error" | "success";
  message: string | null;
  fieldErrors: Partial<Record<FieldName, string>>;
  redirectTo?: string;
}

/**
 * Create or update the selected employee's review for the CURRENT month.
 * Enforced here, not just in the UI: manager role, own team only, current month
 * only, zod-validated input, manager_id taken from the session.
 */
export async function saveReview(_previous: SaveReviewState, formData: FormData): Promise<SaveReviewState> {
  const session = await requireRole("manager");

  const parsed = reviewFormSchema.safeParse({
    employeeId: formData.get("employeeId"),
    month: formData.get("month"),
    output_quality: formData.get("output_quality") ?? undefined,
    attendance: formData.get("attendance") ?? undefined,
    teamwork: formData.get("teamwork") ?? undefined,
    comment: formData.get("comment"),
    ai_assisted: formData.get("ai_assisted") ?? undefined,
  });
  if (!parsed.success) {
    const { fieldErrors } = z.flattenError(parsed.error);
    return {
      status: "error",
      message:
        fieldErrors.employeeId || fieldErrors.month || fieldErrors.ai_assisted
          ? "This review link is not valid."
          : "Please fix the highlighted fields.",
      fieldErrors: {
        output_quality: fieldErrors.output_quality?.[0],
        attendance: fieldErrors.attendance?.[0],
        teamwork: fieldErrors.teamwork?.[0],
        comment: fieldErrors.comment?.[0],
      },
    };
  }
  const input = parsed.data;

  const current = currentReviewMonth();
  if (input.month !== current) {
    return {
      status: "error",
      message: `${REVIEW_LOCKED_MESSAGE} Only ${formatMonth(current)} can be edited.`,
      fieldErrors: {},
    };
  }

  try {
    const employee = await getPersonById(input.employeeId);
    if (!employee || employee.role !== "employee" || employee.manager_id !== session.userId) {
      return { status: "error", message: "This person isn't on your team.", fieldErrors: {} };
    }

    await upsertReview({
      employee_id: employee.id,
      manager_id: session.userId,
      review_month: input.month,
      output_quality: input.output_quality,
      attendance: input.attendance,
      teamwork: input.teamwork,
      comment: input.comment,
      ai_assisted: input.ai_assisted,
    });

    revalidatePath("/manager", "layout");
    return {
      status: "success",
      message: `Review saved for ${employee.name}`,
      fieldErrors: {},
      redirectTo: `/manager?month=${input.month.slice(0, 7)}`,
    };
  } catch (error) {
    console.error("saveReview failed:", error instanceof Error ? error.message : "unknown error");
    return {
      status: "error",
      message: "We couldn't save this review. Please try again in a moment.",
      fieldErrors: {},
    };
  }
}
