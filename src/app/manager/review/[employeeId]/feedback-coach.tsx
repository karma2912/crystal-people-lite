"use client";

import { CheckCircle2Icon, InfoIcon, Loader2Icon, SparklesIcon, TriangleAlertIcon, Undo2Icon } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import type { FeedbackCoachResponse } from "@/app/api/ai/feedback-coach/route";
import { Button } from "@/components/ui/button";
import {
  AI_UNAVAILABLE_MESSAGE,
  canRequestCoach,
  NOTES_MAX,
  NOTES_MIN_WORDS,
  suggestionToComment,
  type CoachSuggestion,
} from "@/lib/feedback-coach";
import { DIMENSIONS, type DimensionKey } from "@/lib/scores";

type Scores = Record<DimensionKey, number | null>;

type CoachState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; suggestion: CoachSuggestion; basis: { scores: Scores; notes: string } }
  | { status: "applied"; originalNotes: string };

interface Props {
  employeeId: string;
  month: string;
  scores: Scores;
  /** The comment box text: the manager's rough notes. */
  notes: string;
  disabled: boolean;
  /** Replace the comment box text and mark the review AI-assisted. */
  onUse: (comment: string) => void;
  /** Put the original notes back and drop the AI-assisted mark. */
  onUndo: (originalNotes: string) => void;
}

/**
 * AI Feedback Coach: turns the manager's rough notes into a clear comment with
 * goals, and flags score/notes mismatches. It only suggests; nothing changes in
 * the form until the manager clicks "Use this".
 */
export function FeedbackCoach({ employeeId, month, scores, notes, disabled, onUse, onUndo }: Props) {
  const [state, setState] = useState<CoachState>({ status: "idle" });
  const request = useRef<AbortController | null>(null);

  // Next.js keeps visited pages mounted but hidden (<Activity>): cancel any request
  // and start clean when the page is hidden, rather than showing a stale suggestion.
  useLayoutEffect(
    () => () => {
      request.current?.abort();
      setState({ status: "idle" });
    },
    [],
  );
  useEffect(() => () => request.current?.abort(), []);

  const ready = canRequestCoach(scores, notes);
  const loading = state.status === "loading";

  async function improve() {
    if (!ready || loading) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const basis = { scores: { ...scores }, notes };
    setState({ status: "loading" });
    try {
      const response = await fetch("/api/ai/feedback-coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ employeeId, month, ...scores, notes }),
        signal: controller.signal,
      });
      const data = (await response.json().catch(() => null)) as FeedbackCoachResponse | null;
      if (controller.signal.aborted) return;
      if (data?.ok) setState({ status: "ready", suggestion: data.suggestion, basis });
      else setState({ status: "error", message: data?.error ?? AI_UNAVAILABLE_MESSAGE });
    } catch {
      if (!controller.signal.aborted) setState({ status: "error", message: AI_UNAVAILABLE_MESSAGE });
    }
  }

  const stale =
    state.status === "ready" &&
    (state.basis.notes !== notes || DIMENSIONS.some(({ key }) => state.basis.scores[key] !== scores[key]));

  return (
    <section aria-labelledby="coach-heading" className="space-y-3 rounded-xl border border-violet-200 bg-violet-50/40 p-3 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-0.5">
          <h3 id="coach-heading" className="flex items-center gap-1.5 text-sm font-semibold">
            <SparklesIcon aria-hidden className="size-4 text-violet-700" /> AI Feedback Coach
          </h3>
          <p className="text-xs text-muted-foreground">
            Jot rough notes in the comment box (any style, Hinglish is fine), then let AI check them against the scores
            and suggest clearer wording.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={improve}
          disabled={disabled || !ready || loading}
          aria-describedby="coach-hint"
          className="border-violet-300 bg-background"
        >
          {loading ? <Loader2Icon aria-hidden className="animate-spin" /> : <SparklesIcon aria-hidden />}
          {loading ? "Improving…" : "Improve with AI"}
        </Button>
      </div>

      <p id="coach-hint" className="text-xs text-muted-foreground" aria-live="polite">
        {loading
          ? "Asking the AI coach… this usually takes a few seconds."
          : !ready
            ? notes.trim().length > NOTES_MAX
              ? `AI suggestions work on notes up to ${NOTES_MAX.toLocaleString("en-IN")} characters.`
              : `Choose all three scores and write at least ${NOTES_MIN_WORDS} words of notes to get a suggestion.`
            : null}
      </p>

      {state.status === "error" && (
        <p role="status" className="flex items-start gap-2 rounded-lg border bg-background p-3 text-sm text-muted-foreground">
          <InfoIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
          {state.message}
        </p>
      )}

      {state.status === "applied" && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-background p-3 text-sm">
          <p className="flex items-start gap-2">
            <CheckCircle2Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-emerald-700" />
            Suggestion added to the comment box. Edit it freely before saving; the review will be marked AI-assisted.
          </p>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled}
            onClick={() => {
              onUndo(state.originalNotes);
              setState({ status: "idle" });
            }}
          >
            <Undo2Icon aria-hidden /> Undo
          </Button>
        </div>
      )}

      {state.status === "ready" && (
        <div className="space-y-3 rounded-lg border bg-background p-3" aria-label="AI suggestion">
          <p className="text-xs font-medium text-violet-800">AI suggestion — review before saving</p>

          {state.suggestion.consistency_warnings.length + state.suggestion.quality_flags.length > 0 ? (
            <ul className="space-y-2" aria-label="Things to check">
              {state.suggestion.consistency_warnings.map((warning) => (
                <Callout key={`w-${warning}`} kind="Score mismatch" text={warning} />
              ))}
              {state.suggestion.quality_flags.map((flag) => (
                <Callout key={`q-${flag}`} kind="Notes" text={flag} />
              ))}
            </ul>
          ) : (
            <p className="flex items-center gap-1.5 text-xs text-emerald-800">
              <CheckCircle2Icon aria-hidden className="size-3.5" /> No mismatches found between the scores and your notes.
            </p>
          )}

          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">Suggested comment</p>
            <blockquote className="text-sm leading-relaxed whitespace-pre-line">{state.suggestion.suggested_comment}</blockquote>
            <p className="text-xs font-medium text-muted-foreground">Goals for next month</p>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {state.suggestion.action_items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>

          {stale && (
            <p className="text-xs text-amber-800">
              The scores or notes changed after this suggestion. Run it again for an up-to-date check.
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              disabled={disabled}
              onClick={() => {
                onUse(suggestionToComment(state.suggestion));
                setState({ status: "applied", originalNotes: state.basis.notes });
              }}
            >
              Use this
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={disabled} onClick={() => setState({ status: "idle" })}>
              Dismiss
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

function Callout({ kind, text }: { kind: string; text: string }) {
  return (
    <li className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-2.5 text-sm text-amber-950">
      <TriangleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-700" />
      <span>
        <span className="font-medium">{kind}:</span> {text}
      </span>
    </li>
  );
}
