import { Acknowledgement, formatDate } from "@/components/acknowledgement";
import { AiAssistedBadge } from "@/components/ai-assisted-badge";
import { ScoreBadge } from "@/components/score-badge";
import { formatMonth } from "@/lib/month";
import { DIMENSIONS, SCORE_LABELS } from "@/lib/scores";
import type { Person, ReviewWithManager } from "@/lib/types";

import { AcknowledgeForm } from "./acknowledge-form";
import { ReviewComment } from "./review-comment";

/** Vertical timeline of the employee's own reviews, newest first. */
export function EmployeeTimeline({
  reviews,
  preferredLanguage,
}: {
  reviews: ReviewWithManager[];
  preferredLanguage: Person["preferred_language"];
}) {
  return (
    <ol className="relative space-y-5 border-l border-border pl-5 sm:pl-6">
      {reviews.map((review) => {
        const monthLabel = formatMonth(review.review_month);
        return (
          <li key={review.id} className="relative">
            <span
              aria-hidden
              className="absolute top-5 -left-[1.6875rem] size-3 rounded-full border-2 border-background bg-[var(--brand)] ring-1 ring-[var(--brand)] sm:-left-[1.9375rem]"
            />
            <article
              aria-labelledby={`review-${review.id}`}
              className="space-y-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:p-5"
            >
              <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <h3 id={`review-${review.id}`} className="text-base font-semibold">
                  {monthLabel}
                </h3>
                <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  Overall <ScoreBadge overall={review.overall} />
                </span>
                {review.ai_assisted && <AiAssistedBadge audience="employee" />}
              </header>

              <ul className="space-y-2.5">
                {DIMENSIONS.map(({ key, label }) => {
                  const score = review[key];
                  return (
                    <li key={key} className="grid grid-cols-[7rem_1fr] items-center gap-x-3 gap-y-1 text-sm sm:grid-cols-[8rem_6rem_1fr]">
                      <span className="text-muted-foreground">{label}</span>
                      <span aria-hidden className="h-2 overflow-hidden rounded-full bg-muted sm:order-none">
                        <span
                          className="block h-full rounded-full bg-[var(--brand)]"
                          style={{ width: `${(score / 5) * 100}%` }}
                        />
                      </span>
                      <span className="col-span-2 font-medium sm:col-span-1">
                        <span className="tabular-nums">{score}</span> · {SCORE_LABELS[score]}
                      </span>
                    </li>
                  );
                })}
              </ul>

              <figure className="space-y-1.5">
                {/* Keyed by updated_at: an edited comment never shows an old translation. */}
                <ReviewComment
                  key={review.updated_at}
                  reviewId={review.id}
                  comment={review.comment}
                  preferredLanguage={preferredLanguage}
                />
                <figcaption className="text-xs text-muted-foreground">
                  {review.manager_name ?? "Your manager"} · reviewed on {formatDate(review.created_at)}
                </figcaption>
              </figure>

              {review.employee_ack_at ? (
                <Acknowledgement review={review} />
              ) : (
                <AcknowledgeForm reviewId={review.id} monthLabel={monthLabel} />
              )}
            </article>
          </li>
        );
      })}
    </ol>
  );
}
