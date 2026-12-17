"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { acknowledgeReview } from "@/lib/data";
import { requireRole } from "@/lib/session";
import { acknowledgeFormSchema } from "@/lib/validation";

export interface AcknowledgeState {
  status: "idle" | "error" | "success";
  message: string | null;
  fieldError: string | null;
}

/**
 * The signed-in employee acknowledges one of THEIR reviews, once. The employee id
 * always comes from the session; the update only matches a review that belongs
 * to them and hasn't been acknowledged yet, so it can't be changed afterwards.
 */
export async function acknowledgeReviewAction(
  _previous: AcknowledgeState,
  formData: FormData,
): Promise<AcknowledgeState> {
  const session = await requireRole("employee");

  const parsed = acknowledgeFormSchema.safeParse({
    reviewId: formData.get("reviewId"),
    response: formData.get("response") ?? "",
  });
  if (!parsed.success) {
    const { fieldErrors } = z.flattenError(parsed.error);
    if (fieldErrors.reviewId) return { status: "error", message: "This review link is not valid.", fieldError: null };
    return { status: "error", message: null, fieldError: fieldErrors.response?.[0] ?? "Please check your response." };
  }

  try {
    const result = await acknowledgeReview({
      reviewId: parsed.data.reviewId,
      employeeId: session.userId,
      response: parsed.data.response,
    });
    if (result === "not_found") {
      return { status: "error", message: "We couldn't find that review on your timeline.", fieldError: null };
    }
    if (result === "already_acknowledged") {
      return { status: "error", message: "You've already acknowledged this review.", fieldError: null };
    }
    revalidatePath("/employee");
    revalidatePath("/manager", "layout");
    return { status: "success", message: "Review acknowledged", fieldError: null };
  } catch (error) {
    console.error("acknowledgeReview failed:", error instanceof Error ? error.message : "unknown error");
    return {
      status: "error",
      message: "We couldn't save your acknowledgement. Please try again in a moment.",
      fieldError: null,
    };
  }
}
