import { SparklesIcon } from "lucide-react";

import { Acknowledgement, formatDate } from "@/components/acknowledgement";
import { ScoreBadge } from "@/components/score-badge";
import { formatMonth } from "@/lib/month";
import { DIMENSIONS, SCORE_LABELS } from "@/lib/scores";
import type { ReviewWithManager } from "@/lib/types";

import { AcknowledgeForm } from "./acknowledge-form";

/** Vertical timeline of the employee's own reviews, newest first. */
export function EmployeeTimeline({ reviews }: { reviews: ReviewWithManager[] }) {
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
                {review.ai_assisted && (
                  <span
                    className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-800"
                    title="Your manager used the AI feedback coach to help word this comment."
                  >
                    <SparklesIcon aria-hidden className="size-3" /> AI-assisted
                  </span>
                )}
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
                <blockquote className="text-sm leading-relaxed break-words whitespace-pre-line">{review.comment}</blockquote>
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
