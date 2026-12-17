import { CheckCheckIcon } from "lucide-react";

import type { Review } from "@/lib/types";
import { cn } from "@/lib/utils";

const dateFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

/** '2026-10-07T05:30:00Z' -> '7 Oct 2026' (India time). */
export function formatDate(iso: string): string {
  return dateFormat.format(new Date(iso));
}

/** "Acknowledged on <date>" + the employee's response. Renders nothing if not acknowledged. */
export function Acknowledgement({
  review,
  className,
}: {
  review: Pick<Review, "employee_ack_at" | "employee_response">;
  className?: string;
}) {
  if (!review.employee_ack_at) return null;
  return (
    <div className={cn("space-y-1 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900", className)}>
      <p className="flex items-center gap-1.5 font-medium">
        <CheckCheckIcon aria-hidden className="size-4" />
        Acknowledged on {formatDate(review.employee_ack_at)}
      </p>
      {review.employee_response && (
        <p className="break-words whitespace-pre-line italic">&ldquo;{review.employee_response}&rdquo;</p>
      )}
    </div>
  );
}
