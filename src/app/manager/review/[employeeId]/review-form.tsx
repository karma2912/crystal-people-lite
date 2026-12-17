"use client";

import { Loader2Icon, SaveIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { saveReview, type SaveReviewState } from "@/app/actions/review";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DIMENSIONS, type DimensionKey } from "@/lib/scores";
import { cn } from "@/lib/utils";
import { COMMENT_MAX, COMMENT_MIN } from "@/lib/validation";

import { ScorePicker } from "./score-picker";

type Scores = Record<DimensionKey, number | null>;

interface Props {
  employeeId: string;
  employeeName: string;
  /** 'YYYY-MM-01', always the current month (the server re-checks). */
  month: string;
  initial: (Record<DimensionKey, number> & { comment: string }) | null;
  lastMonth: Record<DimensionKey, number> | null;
}

const idle: SaveReviewState = { status: "idle", message: null, fieldErrors: {} };

export function ReviewForm({ employeeId, employeeName, month, initial, lastMonth }: Props) {
  const router = useRouter();
  const [state, formAction, isPending] = useActionState(saveReview, idle);
  // Controlled fields, so nothing is lost when React resets the form after a failed save.
  const [scores, setScores] = useState<Scores>({
    output_quality: initial?.output_quality ?? null,
    attendance: initial?.attendance ?? null,
    teamwork: initial?.teamwork ?? null,
  });
  const [comment, setComment] = useState(initial?.comment ?? "");

  // Next.js keeps visited pages mounted but hidden (<Activity>) and re-runs their
  // effects when they're shown again. Handle each save result exactly once...
  const handled = useRef<SaveReviewState | null>(null);
  useEffect(() => {
    if (state.status === "success" && state.redirectTo && handled.current !== state) {
      handled.current = state;
      toast.success(state.message ?? `Review saved for ${employeeName}`);
      router.push(state.redirectTo);
    }
  }, [state, router, employeeName]);
  // ...and forget it when the page is hidden, so coming back shows a usable form
  // rather than a stuck "Saving…" button or an old error.
  const [dismissed, setDismissed] = useState<SaveReviewState | null>(null);
  useLayoutEffect(() => () => setDismissed(state), [state]);
  const result = state === dismissed ? idle : state;

  const saved = result.status === "success";
  const busy = isPending || saved;
  const length = comment.trim().length;
  const commentError = result.fieldErrors.comment;

  return (
    <form action={formAction} className="space-y-6" noValidate>
      <input type="hidden" name="employeeId" value={employeeId} />
      <input type="hidden" name="month" value={month} />

      {DIMENSIONS.map(({ key, label }) => (
        <ScorePicker
          key={key}
          name={key}
          label={label}
          value={scores[key]}
          onChange={(value) => setScores((previous) => ({ ...previous, [key]: value }))}
          lastMonth={lastMonth?.[key] ?? null}
          error={result.fieldErrors[key]}
          disabled={busy}
        />
      ))}

      <div className="space-y-2">
        {/* Phase 5: Feedback Coach */}
        <div id="ai-coach-slot" />

        <Label htmlFor="comment">Comment</Label>
        <Textarea
          id="comment"
          name="comment"
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          rows={6}
          maxLength={COMMENT_MAX}
          disabled={busy}
          placeholder="What went well, what to improve, and one concrete next step."
          aria-invalid={Boolean(commentError)}
          aria-describedby="comment-count comment-error"
        />
        <div className="flex items-start justify-between gap-3 text-xs">
          <p id="comment-error" className="font-medium text-destructive">
            {commentError}
          </p>
          <p
            id="comment-count"
            aria-live="polite"
            className={cn("shrink-0 tabular-nums", length < COMMENT_MIN ? "text-muted-foreground" : "text-emerald-700")}
          >
            {length < COMMENT_MIN ? `${length} / ${COMMENT_MIN} characters minimum` : `${length} characters`}
          </p>
        </div>
      </div>

      {result.status === "error" && result.message && (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {result.message}
        </p>
      )}

      <Button type="submit" size="lg" disabled={busy} aria-busy={busy} className="w-full sm:w-auto">
        {busy ? <Loader2Icon className="animate-spin" /> : <SaveIcon />}
        {busy ? "Saving…" : initial ? "Update review" : "Submit review"}
      </Button>
    </form>
  );
}
