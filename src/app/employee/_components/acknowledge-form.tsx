"use client";

import { CheckIcon } from "lucide-react";
import { useActionState, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { acknowledgeReviewAction, type AcknowledgeState } from "@/app/actions/acknowledge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RESPONSE_MAX } from "@/lib/validation";
import { cn } from "@/lib/utils";

const idle: AcknowledgeState = { status: "idle", message: null, fieldError: null };

/**
 * "Acknowledge" button that opens a small inline form with an optional response.
 * On success the server re-renders the timeline, which then shows the
 * acknowledgement in place of this form.
 */
export function AcknowledgeForm({ reviewId, monthLabel }: { reviewId: string; monthLabel: string }) {
  // Toast from the action itself, not an effect: on success the server re-renders the
  // timeline and this form unmounts in the same update, so an effect would never run.
  const [state, formAction, isPending] = useActionState(async (previous: AcknowledgeState, formData: FormData) => {
    const next = await acknowledgeReviewAction(previous, formData);
    if (next.status === "success") toast.success(`Acknowledged your ${monthLabel} review`);
    return next;
  }, idle);
  const [open, setOpen] = useState(false);
  const [response, setResponse] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const id = useId();

  // Next.js keeps visited pages mounted but hidden (<Activity>): forget old results
  // and half-typed input when the page is hidden, so coming back shows a clean form.
  const [dismissed, setDismissed] = useState<AcknowledgeState | null>(null);
  useLayoutEffect(() => () => setDismissed(state), [state]);
  useLayoutEffect(
    () => () => {
      setOpen(false);
      setResponse("");
    },
    [],
  );
  const result = state === dismissed ? idle : state;

  useEffect(() => {
    if (open) textareaRef.current?.focus();
  }, [open]);

  const busy = isPending || result.status === "success";
  const length = response.trim().length;
  const tooLong = length > RESPONSE_MAX;

  if (!open) {
    return (
      <Button variant="outline" size="sm" onClick={() => setOpen(true)} aria-expanded={false} aria-controls={`${id}-form`}>
        <CheckIcon aria-hidden /> Acknowledge
      </Button>
    );
  }

  return (
    <form id={`${id}-form`} action={formAction} className="space-y-2 rounded-lg border bg-muted/40 p-3">
      <input type="hidden" name="reviewId" value={reviewId} />
      <Label htmlFor={`${id}-response`}>
        Your response <span className="font-normal text-muted-foreground">(optional)</span>
      </Label>
      <Textarea
        ref={textareaRef}
        id={`${id}-response`}
        name="response"
        rows={3}
        value={response}
        onChange={(event) => setResponse(event.target.value)}
        placeholder="e.g. Thanks — I'll be on time for the 6 AM unloading from now on."
        aria-invalid={tooLong || Boolean(result.fieldError)}
        aria-describedby={`${id}-count ${id}-error`}
        disabled={busy}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <p id={`${id}-error`} className="text-destructive" role={result.fieldError || result.message ? "alert" : undefined}>
          {result.fieldError ?? (result.status === "error" ? result.message : null)}
        </p>
        <p id={`${id}-count`} className={cn("ml-auto tabular-nums", tooLong ? "text-destructive" : "text-muted-foreground")}>
          {length} / {RESPONSE_MAX}
        </p>
      </div>
      <p className="text-xs text-muted-foreground">Once acknowledged, this can&apos;t be changed.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={busy || tooLong}>
          {busy ? "Saving…" : "Confirm acknowledgement"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={busy}
          onClick={() => {
            setOpen(false);
            setResponse("");
          }}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
