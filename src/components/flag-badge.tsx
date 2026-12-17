import { AwardIcon, CalendarXIcon, ClockIcon, TrendingDownIcon, TriangleAlertIcon, type LucideIcon } from "lucide-react";

import type { Flag, FlagSeverity, FlagType } from "@/lib/insights";
import { cn } from "@/lib/utils";

export const FLAG_META: Record<FlagType, { label: string; icon: LucideIcon }> = {
  score_drop: { label: "Score drop", icon: TrendingDownIcon },
  attendance_concern: { label: "Attendance", icon: CalendarXIcon },
  sustained_decline: { label: "Declining", icon: TriangleAlertIcon },
  recognition: { label: "Recognition", icon: AwardIcon },
  overdue: { label: "Overdue", icon: ClockIcon },
};

export const SEVERITY_STYLE: Record<FlagSeverity, string> = {
  high: "border-red-200 bg-red-50 text-red-800",
  medium: "border-amber-200 bg-amber-50 text-amber-900",
  positive: "border-emerald-200 bg-emerald-50 text-emerald-800",
  info: "border-border bg-muted text-muted-foreground",
};

/** Icon + short label, coloured by severity. The full message is the tooltip and screen-reader text. */
export function FlagBadge({ flag, className }: { flag: Flag; className?: string }) {
  const { label, icon: Icon } = FLAG_META[flag.type];
  return (
    <span
      title={flag.message}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        SEVERITY_STYLE[flag.severity],
        className,
      )}
    >
      <Icon aria-hidden className="size-3" />
      {label}
      <span className="sr-only">: {flag.message}</span>
    </span>
  );
}
