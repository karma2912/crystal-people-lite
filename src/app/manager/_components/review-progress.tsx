import { CheckCircle2Icon } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

export function ReviewProgress({ reviewed, total, monthLabel }: { reviewed: number; total: number; monthLabel: string }) {
  const percent = total === 0 ? 0 : Math.round((reviewed / total) * 100);
  const done = total > 0 && reviewed === total;
  return (
    <Card>
      <CardHeader>
        <CardDescription>Reviews completed</CardDescription>
        <CardTitle className="flex items-baseline gap-2 text-3xl font-semibold tabular-nums">
          {reviewed}
          <span className="text-base font-normal text-muted-foreground">of {total}</span>
          {done && <CheckCircle2Icon aria-label="All done" className="size-5 self-center text-emerald-600" />}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <Progress value={percent} aria-label={`${reviewed} of ${total} reviewed for ${monthLabel}`} />
        <p className="text-sm text-muted-foreground">
          {reviewed} of {total} reviewed for {monthLabel}
        </p>
      </CardContent>
    </Card>
  );
}
