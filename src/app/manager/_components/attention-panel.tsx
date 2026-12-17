import { AwardIcon, ChevronRightIcon, ShieldCheckIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";

import { FLAG_META, SEVERITY_STYLE } from "@/components/flag-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { needsAttention, type Flag } from "@/lib/insights";
import type { TeamRow } from "@/lib/team-overview";
import { cn } from "@/lib/utils";

interface Item {
  row: TeamRow;
  flag: Flag;
}

/** Rule-based insights: "Needs attention" (high, then medium) first, then "Recognition". */
export function AttentionPanel({ rows, className }: { rows: TeamRow[]; className?: string }) {
  const items = rows.flatMap((row) => row.flags.map((flag) => ({ row, flag })));
  const attention = items
    .filter(({ flag }) => needsAttention(flag))
    .sort((a, b) => Number(b.flag.severity === "high") - Number(a.flag.severity === "high"));
  const recognition = items.filter(({ flag }) => flag.severity === "positive");

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Team insights</CardTitle>
        <CardDescription>Simple, explainable rules over each person&apos;s recent reviews.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 md:grid-cols-2">
        <section aria-labelledby="needs-attention" className="space-y-2">
          <h3 id="needs-attention" className="flex items-center gap-1.5 text-sm font-medium">
            <TriangleAlertIcon aria-hidden className="size-4 text-red-700" />
            Needs attention <span className="text-muted-foreground">({attention.length})</span>
          </h3>
          {attention.length === 0 ? (
            <EmptyNote icon={<ShieldCheckIcon aria-hidden className="size-4" />}>Nothing worrying right now.</EmptyNote>
          ) : (
            <ItemList items={attention} />
          )}
        </section>
        <section aria-labelledby="recognition" className="space-y-2">
          <h3 id="recognition" className="flex items-center gap-1.5 text-sm font-medium">
            <AwardIcon aria-hidden className="size-4 text-emerald-700" />
            Recognition <span className="text-muted-foreground">({recognition.length})</span>
          </h3>
          {recognition.length === 0 ? (
            <EmptyNote>No 3-month streaks of 4.5+ yet.</EmptyNote>
          ) : (
            <ItemList items={recognition} />
          )}
        </section>
      </CardContent>
    </Card>
  );
}

function ItemList({ items }: { items: Item[] }) {
  return (
    <ul className="space-y-1.5">
      {items.map(({ row, flag }) => {
        const { label, icon: Icon } = FLAG_META[flag.type];
        return (
          <li key={`${row.id}-${flag.type}`}>
            <Link
              href={row.href}
              className="group flex items-start gap-2.5 rounded-lg border p-2.5 transition-colors outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span
                className={cn("mt-0.5 grid size-6 shrink-0 place-items-center rounded-md border", SEVERITY_STYLE[flag.severity])}
              >
                <Icon aria-hidden className="size-3.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">
                  {row.name} <span className="font-normal text-muted-foreground">· {label}</span>
                </span>
                <span className="block text-sm text-muted-foreground">{flag.message}</span>
              </span>
              <ChevronRightIcon
                aria-hidden
                className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
              />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function EmptyNote({ children, icon }: { children: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <p className="flex items-center gap-2 rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
      {icon}
      {children}
    </p>
  );
}
