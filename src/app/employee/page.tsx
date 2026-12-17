import { InboxIcon } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { ScoreHistoryChart } from "@/components/score-history-chart";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getPersonById, getReviewsWithManager } from "@/lib/data";
import { summarizeReviews } from "@/lib/employee-summary";
import { currentReviewMonth, formatMonth } from "@/lib/month";
import { requireRole } from "@/lib/session";

import { EmployeeTimeline } from "./_components/employee-timeline";
import { GrowthSummaryCard } from "./_components/growth-summary";
import { SummaryCards } from "./_components/summary-cards";

export const metadata: Metadata = { title: "My timeline" };

export default function EmployeePage() {
  return (
    <Suspense fallback={<EmployeeSkeleton />}>
      <EmployeeDashboard />
    </Suspense>
  );
}

async function EmployeeDashboard() {
  const session = await requireRole("employee");
  // Always the session user's own reviews: never an id from the URL or a form.
  const [reviews, person] = await Promise.all([getReviewsWithManager(session.userId), getPersonById(session.userId)]);
  const preferredLanguage = person?.preferred_language ?? "en";
  const current = currentReviewMonth();
  const summary = summarizeReviews(reviews, current);
  const firstName = session.name.split(" ")[0];

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Welcome, {firstName}</h1>
        <p className="text-muted-foreground">Your monthly check-ins and your manager&apos;s feedback.</p>
      </header>

      {/* Phase 6: Growth Summary, fetched client-side so the timeline renders at once. */}
      <div id="ai-growth-summary-slot">
        {reviews.length > 0 && <GrowthSummaryCard preferredLanguage={preferredLanguage} />}
      </div>

      {reviews.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
            <InboxIcon aria-hidden className="size-8 text-muted-foreground" />
            <p className="font-medium">No check-ins yet</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              Your first check-in will appear here after your manager&apos;s review
              {summary.nextCheckIn ? ` for ${formatMonth(summary.nextCheckIn)}` : ""}.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <SummaryCards summary={summary} />
          <div className="grid items-start gap-6 lg:grid-cols-5">
            <Card className="lg:sticky lg:top-6 lg:order-2 lg:col-span-2">
              <CardHeader>
                <CardTitle>Your trend</CardTitle>
                <CardDescription>Each dimension over time (1–5).</CardDescription>
              </CardHeader>
              <CardContent>
                <ScoreHistoryChart
                  points={[...reviews].reverse().map((r) => ({
                    month: formatMonth(r.review_month),
                    output_quality: r.output_quality,
                    attendance: r.attendance,
                    teamwork: r.teamwork,
                  }))}
                />
              </CardContent>
            </Card>
            <section aria-labelledby="timeline-heading" className="space-y-4 lg:order-1 lg:col-span-3">
              <div>
                <h2 id="timeline-heading" className="text-lg font-semibold">
                  Timeline
                </h2>
                <p className="text-sm text-muted-foreground">
                  Newest first. Acknowledge each review to let your manager know you&apos;ve read it.
                </p>
              </div>
              <EmployeeTimeline reviews={reviews} preferredLanguage={preferredLanguage} />
            </section>
          </div>
        </>
      )}
    </div>
  );
}

function EmployeeSkeleton() {
  return (
    <div className="space-y-6" aria-busy aria-label="Loading your timeline">
      <div className="space-y-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-5 w-80 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-56 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-80 rounded-xl lg:col-span-2" />
      </div>
    </div>
  );
}
