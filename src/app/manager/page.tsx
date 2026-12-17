import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { currentReviewMonth, formatMonth, lastNMonths, parseMonthParam } from "@/lib/month";
import { requireRole } from "@/lib/session";
import { getTeamOverview } from "@/lib/team-overview";

import { AttentionPanel } from "./_components/attention-panel";
import { MonthSelect } from "./_components/month-select";
import { ReviewProgress } from "./_components/review-progress";
import { TeamTable } from "./_components/team-table";

export const metadata: Metadata = { title: "Team dashboard" };

/** Months the dashboard offers: the current month and the 6 before it. */
const MONTH_OPTIONS = 7;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function ManagerPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}

async function Dashboard({ searchParams }: { searchParams: SearchParams }) {
  const session = await requireRole("manager");
  const { month: monthParam } = await searchParams;

  const current = currentReviewMonth();
  const months = lastNMonths(MONTH_OPTIONS, current).reverse(); // newest first
  const requested = parseMonthParam(monthParam);
  const month = requested && months.includes(requested) ? requested : current;

  const overview = await getTeamOverview(session.userId, month, current);
  const isCurrent = month === current;

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Team dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Monthly check-ins for {formatMonth(month)}
            {isCurrent ? " · current month" : " · past months are read-only"}
          </p>
        </div>
        <MonthSelect
          value={month.slice(0, 7)}
          options={months.map((m) => ({
            value: m.slice(0, 7),
            label: m === current ? `${formatMonth(m)} (current)` : formatMonth(m),
          }))}
        />
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <ReviewProgress reviewed={overview.reviewed} total={overview.total} monthLabel={formatMonth(month)} />
        <AttentionPanel rows={overview.rows} className="lg:col-span-2" />
      </div>

      <TeamTable rows={overview.rows} isCurrentMonth={isCurrent} monthLabel={formatMonth(month)} />
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy aria-label="Loading team dashboard">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-64" />
        </div>
        <Skeleton className="h-9 w-48" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Skeleton className="h-36 rounded-xl" />
        <Skeleton className="h-36 rounded-xl lg:col-span-2" />
      </div>
      <Card>
        <CardHeader>
          <Skeleton className="h-9 w-full max-w-md" />
        </CardHeader>
        <CardContent className="space-y-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
