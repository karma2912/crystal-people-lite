import { ArrowLeftIcon, LockIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ScoreHistoryChart } from "@/components/score-history-chart";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getPersonById, getReviewsForEmployee } from "@/lib/data";
import { currentReviewMonth, formatMonth, parseMonthParam, previousMonth, shiftMonth } from "@/lib/month";
import { REVIEW_LOCKED_MESSAGE } from "@/lib/scores";
import { requireRole } from "@/lib/session";

import { ReviewDetails } from "./review-details";
import { ReviewForm } from "./review-form";
import { ReviewTimeline } from "./review-timeline";

export const metadata: Metadata = { title: "Review" };

interface Props {
  params: Promise<{ employeeId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default function ReviewPage(props: Props) {
  return (
    <Suspense fallback={<ReviewSkeleton />}>
      <ReviewContent {...props} />
    </Suspense>
  );
}

async function ReviewContent({ params, searchParams }: Props) {
  const session = await requireRole("manager");
  const [{ employeeId }, { month: monthParam }] = await Promise.all([params, searchParams]);

  // 404 for a malformed id, an unknown id, a manager, or someone outside this manager's team.
  const employee = await getPersonById(employeeId);
  if (!employee || employee.role !== "employee" || employee.manager_id !== session.userId) notFound();

  const current = currentReviewMonth();
  const requested = parseMonthParam(monthParam);
  const month = requested && requested <= current ? requested : current;
  const editable = month === current;

  const reviews = await getReviewsForEmployee(employee.id); // newest first
  const review = reviews.find((r) => r.review_month === month) ?? null;
  const lastMonth = reviews.find((r) => r.review_month === previousMonth(month)) ?? null;

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Link
          href={`/manager?month=${(month >= shiftMonth(current, -6) ? month : current).slice(0, 7)}`}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon aria-hidden className="size-4" /> Team dashboard
        </Link>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{employee.name}</h1>
            <p className="text-sm text-muted-foreground">
              {[employee.designation, employee.department].filter(Boolean).join(" · ")}
            </p>
          </div>
          <Badge variant={editable ? "default" : "secondary"} className="gap-1">
            {!editable && <LockIcon aria-hidden className="size-3" />}
            {formatMonth(month)}
            {editable ? " · current month" : " · locked"}
          </Badge>
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{editable ? (review ? "Edit review" : "Write review") : "Review"}</CardTitle>
            <CardDescription>
              {editable
                ? `Score ${employee.name.split(" ")[0]} for ${formatMonth(month)} and leave specific, actionable feedback.`
                : `${formatMonth(month)} (read-only)`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {editable ? (
              <ReviewForm
                employeeId={employee.id}
                employeeName={employee.name}
                month={month}
                initial={
                  review
                    ? {
                        output_quality: review.output_quality,
                        attendance: review.attendance,
                        teamwork: review.teamwork,
                        comment: review.comment,
                        ai_assisted: review.ai_assisted,
                      }
                    : null
                }
                lastMonth={
                  lastMonth
                    ? {
                        output_quality: lastMonth.output_quality,
                        attendance: lastMonth.attendance,
                        teamwork: lastMonth.teamwork,
                      }
                    : null
                }
              />
            ) : (
              <div className="space-y-4">
                <p className="flex items-center gap-2 rounded-lg border bg-muted/50 p-3 text-sm text-muted-foreground">
                  <LockIcon aria-hidden className="size-4 shrink-0" />
                  {REVIEW_LOCKED_MESSAGE}
                </p>
                {review ? (
                  <ReviewDetails review={review} />
                ) : (
                  <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                    No review was recorded for {formatMonth(month)}.
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Score history</CardTitle>
              <CardDescription>Each dimension over time (1–5).</CardDescription>
            </CardHeader>
            <CardContent>
              {reviews.length === 0 ? (
                <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                  No reviews yet. The chart appears after the first review.
                </p>
              ) : (
                <ScoreHistoryChart
                  points={[...reviews].reverse().map((r) => ({
                    month: formatMonth(r.review_month),
                    output_quality: r.output_quality,
                    attendance: r.attendance,
                    teamwork: r.teamwork,
                  }))}
                />
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Past reviews</CardTitle>
              <CardDescription>Newest first, with the employee&apos;s acknowledgements.</CardDescription>
            </CardHeader>
            <CardContent>
              <ReviewTimeline reviews={reviews} employeeId={employee.id} selectedMonth={month} />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function ReviewSkeleton() {
  return (
    <div className="space-y-6" aria-busy aria-label="Loading review">
      <div className="space-y-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-72" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-[34rem] rounded-xl" />
        <div className="space-y-6">
          <Skeleton className="h-72 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      </div>
    </div>
  );
}
