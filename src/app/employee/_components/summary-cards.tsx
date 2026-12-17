import { CalendarCheckIcon, TargetIcon, TrophyIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { formatChange, type EmployeeSummary } from "@/lib/employee-summary";
import { formatMonth } from "@/lib/month";
import { formatScore } from "@/lib/scores";
import { cn } from "@/lib/utils";

export function SummaryCards({ summary }: { summary: EmployeeSummary }) {
  const { latest, strongest, focus, balanced, basedOn } = summary;
  const window = basedOn === 1 ? "your latest review" : `your last ${basedOn} reviews`;

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <SummaryCard title="Latest overall score">
        {latest && (
          <>
            <p className="flex items-baseline gap-1">
              <span className="text-3xl font-semibold tabular-nums">{formatScore(latest.overall)}</span>
              <span className="text-sm text-muted-foreground">/ 5 · {formatMonth(latest.month)}</span>
            </p>
            {latest.change ? (
              <ChangeLine delta={latest.change.delta} text={formatChange(latest.change, latest.month)} />
            ) : (
              <p className="text-sm text-muted-foreground">Your first review</p>
            )}
          </>
        )}
      </SummaryCard>

      <SummaryCard title="Strongest area" icon={<TrophyIcon aria-hidden className="size-4 text-emerald-700" />}>
        {strongest && (
          <>
            <p className="text-lg font-semibold">{balanced ? "Evenly balanced" : strongest.label}</p>
            <p className="text-sm text-muted-foreground">
              {balanced
                ? `All three average ${formatScore(strongest.average)} over ${window}.`
                : `Averaging ${formatScore(strongest.average)} (${strongest.description.toLowerCase()}) over ${window}.`}
            </p>
          </>
        )}
      </SummaryCard>

      <SummaryCard title="Focus area" icon={<TargetIcon aria-hidden className="size-4 text-amber-700" />}>
        {focus && (
          <>
            <p className="text-lg font-semibold">{balanced ? "No single gap" : focus.label}</p>
            <p className="text-sm text-muted-foreground">
              {balanced
                ? "Keep all three steady."
                : `Averaging ${formatScore(focus.average)} (${focus.description.toLowerCase()}) over ${window}.`}
            </p>
          </>
        )}
      </SummaryCard>

      <SummaryCard title="Check-ins" icon={<CalendarCheckIcon aria-hidden className="size-4 text-[var(--brand)]" />}>
        <p className="flex items-baseline gap-1">
          <span className="text-3xl font-semibold tabular-nums">{summary.monthsReviewed}</span>
          <span className="text-sm text-muted-foreground">{summary.monthsReviewed === 1 ? "month" : "months"} reviewed</span>
        </p>
        <p className="text-sm text-muted-foreground">
          {summary.nextCheckIn ? `Next check-in: ${formatMonth(summary.nextCheckIn)}` : "This month's review is in"}
        </p>
      </SummaryCard>
    </div>
  );
}

function SummaryCard({ title, icon, children }: { title: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <Card>
      <CardContent className="space-y-1.5">
        <h2 className="flex items-center gap-1.5 text-sm text-muted-foreground">
          {icon}
          {title}
        </h2>
        {children}
      </CardContent>
    </Card>
  );
}

function ChangeLine({ delta, text }: { delta: number; text: string }) {
  return (
    <p
      className={cn(
        "text-sm font-medium tabular-nums",
        delta > 0 ? "text-emerald-700" : delta < 0 ? "text-red-700" : "text-muted-foreground",
      )}
    >
      {text}
    </p>
  );
}
