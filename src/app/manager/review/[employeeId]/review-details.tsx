import { Acknowledgement } from "@/components/acknowledgement";
import { AiAssistedBadge } from "@/components/ai-assisted-badge";
import { ScoreBadge } from "@/components/score-badge";
import { DIMENSIONS, SCORE_LABELS } from "@/lib/scores";
import type { Review } from "@/lib/types";

/** Read-only view of one saved review. */
export function ReviewDetails({ review }: { review: Review }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">Overall</span>
        <ScoreBadge overall={review.overall} />
        {review.ai_assisted && <AiAssistedBadge audience="manager" />}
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
