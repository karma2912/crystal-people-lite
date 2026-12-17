"use client";

import { Loader2Icon, MessageSquareWarningIcon, SaveIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { saveReview, type SaveReviewState } from "@/app/actions/review";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { LOW_SCORE_SOFT_CHECK_MESSAGE, needsLowScoreExplanation } from "@/lib/feedback-coach";
import { DIMENSIONS, type DimensionKey } from "@/lib/scores";
import { cn } from "@/lib/utils";
import { COMMENT_MAX, COMMENT_MIN } from "@/lib/validation";

import { FeedbackCoach } from "./feedback-coach";
import { ScorePicker } from "./score-picker";

type Scores = Record<DimensionKey, number | null>;

interface Props {
  employeeId: string;
  employeeName: string;
  /** 'YYYY-MM-01', always the current month (the server re-checks). */
  month: string;
  initial: (Record<DimensionKey, number> & { comment: string; ai_assisted: boolean }) | null;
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
  // True once the manager used an AI suggestion (and always for a review saved as
  // AI-assisted: the server never clears the mark either).
  const [usedSuggestion, setUsedSuggestion] = useState(false);
  const aiAssisted = Boolean(initial?.ai_assisted) || usedSuggestion;

  // Non-AI soft check: low scores with a short comment ask for confirmation once.
  const [softCheckOpen, setSoftCheckOpen] = useState(false);
  const bypassSoftCheck = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const commentRef = useRef<HTMLTextAreaElement>(null);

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

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    if (bypassSoftCheck.current) {
      bypassSoftCheck.current = false;
      return;
    }
    if (needsLowScoreExplanation(scores, comment)) {
      event.preventDefault();
      setSoftCheckOpen(true);
    }
  }

  return (
    <form ref={formRef} action={formAction} onSubmit={onSubmit} className="space-y-6" noValidate>
      <input type="hidden" name="employeeId" value={employeeId} />
      <input type="hidden" name="month" value={month} />
      <input type="hidden" name="ai_assisted" value={aiAssisted ? "true" : "false"} />

      {DIMENSIONS.map(({ key, label }) => (
        <ScorePicker
          key={key}
          name={key}
          label={label}
          value={scores[key]}
          onChange={(value) => {
            setScores((previous) => ({ ...previous, [key]: value }));
            setSoftCheckOpen(false);
          }}
          lastMonth={lastMonth?.[key] ?? null}
          error={result.fieldErrors[key]}
          disabled={busy}
        />
      ))}

      <div className="space-y-2">
        <div id="ai-coach-slot">
          <FeedbackCoach
            employeeId={employeeId}
            month={month}
            scores={scores}
            notes={comment}
            disabled={busy}
            onUse={(suggested) => {
              setComment(suggested);
              setUsedSuggestion(true);
              setSoftCheckOpen(false);
            }}
            onUndo={(originalNotes) => {
              setComment(originalNotes);
              setUsedSuggestion(false);
            }}
          />
        </div>

        <Label htmlFor="comment">Comment</Label>
        <Textarea
          ref={commentRef}
          id="comment"
          name="comment"
          value={comment}
          onChange={(event) => {
            setComment(event.target.value);
            setSoftCheckOpen(false);
          }}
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

      {softCheckOpen && !busy && (
        <div role="alert" className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          <p className="flex items-start gap-2 font-medium">
            <MessageSquareWarningIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-700" />
            {LOW_SCORE_SOFT_CHECK_MESSAGE}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setSoftCheckOpen(false);
                bypassSoftCheck.current = true;
                formRef.current?.requestSubmit();
              }}
            >
              Save anyway
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setSoftCheckOpen(false);
                commentRef.current?.focus();
              }}
            >
              Keep editing
            </Button>
          </div>
        </div>
      )}

      <Button type="submit" size="lg" disabled={busy} aria-busy={busy} className="w-full sm:w-auto">
        {busy ? <Loader2Icon className="animate-spin" /> : <SaveIcon />}
        {busy ? "Saving…" : initial ? "Update review" : "Submit review"}
      </Button>
    </form>
  );
}
