import { CheckCheckIcon } from "lucide-react";

import { ScoreBadge } from "@/components/score-badge";
import { DIMENSIONS, SCORE_LABELS } from "@/lib/scores";
import type { Review } from "@/lib/types";

const dateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

export function formatDate(iso: string): string {
  return dateFormat.format(new Date(iso));
}

/** Read-only view of one saved review. */
export function ReviewDetails({ review }: { review: Review }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">Overall</span>
        <ScoreBadge overall={review.overall} />
      </div>
      <dl className="grid gap-2 sm:grid-cols-3">
        {DIMENSIONS.map(({ key, label }) => (
          <div key={key} className="rounded-lg border p-3">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-lg font-semibold tabular-nums">
              {review[key]}
              <span className="text-sm font-normal text-muted-foreground">/5</span>
            </dd>
            <dd className="text-xs text-muted-foreground">{SCORE_LABELS[review[key]]}</dd>
          </div>
        ))}
      </dl>
      <figure className="space-y-1">
        <figcaption className="text-xs text-muted-foreground">Manager comment</figcaption>
        <blockquote className="text-sm leading-relaxed whitespace-pre-line">{review.comment}</blockquote>
      </figure>
      <Acknowledgement review={review} />
    </div>
  );
}

export function Acknowledgement({ review }: { review: Pick<Review, "employee_ack_at" | "employee_response"> }) {
  if (!review.employee_ack_at) return null;
  return (
    <div className="space-y-1 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
      <p className="flex items-center gap-1.5 font-medium">
        <CheckCheckIcon aria-hidden className="size-4" />
        Acknowledged on {formatDate(review.employee_ack_at)}
      </p>
      {review.employee_response && <p className="italic">&ldquo;{review.employee_response}&rdquo;</p>}
    </div>
  );
}
