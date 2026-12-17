import Link from "next/link";

import { Acknowledgement } from "@/components/acknowledgement";
import { AiAssistedBadge } from "@/components/ai-assisted-badge";
import { ScoreBadge } from "@/components/score-badge";
import { formatMonth } from "@/lib/month";
import { DIMENSIONS } from "@/lib/scores";
import type { Review } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Compact list of reviews, newest first. Doubles as the table view for the chart. */
export function ReviewTimeline({
  reviews,
  employeeId,
  selectedMonth,
}: {
  reviews: Review[];
  employeeId: string;
  selectedMonth: string;
}) {
  if (reviews.length === 0) {
    return <p className="text-sm text-muted-foreground">No past reviews yet.</p>;
  }
  return (
    <ol className="relative space-y-4 border-l pl-5">
      {reviews.map((review) => {
        const selected = review.review_month === selectedMonth;
        return (
          <li key={review.id} className="relative">
            <span
              aria-hidden
              className={cn(
                "absolute top-1.5 -left-[25px] size-2.5 rounded-full border-2 border-background ring-1",
                selected ? "bg-brand ring-brand" : "bg-muted-foreground/40 ring-border",
              )}
            />
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Link
                href={`/manager/review/${employeeId}?month=${review.review_month.slice(0, 7)}`}
                aria-current={selected ? "page" : undefined}
                className={cn("text-sm font-medium hover:underline", selected && "text-brand")}
              >
                {formatMonth(review.review_month)}
              </Link>
              <ScoreBadge overall={review.overall} />
              <span className="text-xs text-muted-foreground tabular-nums">
                {DIMENSIONS.map(({ key, label }) => `${label.split(" ")[0]} ${review[key]}`).join(" · ")}
              </span>
              {review.ai_assisted && <AiAssistedBadge audience="manager" />}
            </div>
            <p className="mt-1 line-clamp-3 text-sm text-muted-foreground">{review.comment}</p>
            <div className="mt-2">
              <Acknowledgement review={review} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}
