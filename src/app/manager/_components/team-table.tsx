"use client";

import { SearchIcon, UsersIcon } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { FlagBadge } from "@/components/flag-badge";
import { ScoreBadge, ScoreDot } from "@/components/score-badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { needsAttention } from "@/lib/insights";
import { formatScore } from "@/lib/scores";
import type { TeamRow } from "@/lib/team-overview";
import { cn } from "@/lib/utils";

type Filter = "all" | "pending" | "attention";

interface Props {
  rows: TeamRow[];
  isCurrentMonth: boolean;
  monthLabel: string;
}

export function TeamTable({ rows, isCurrentMonth, monthLabel }: Props) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const counts = useMemo(
    () => ({
      all: rows.length,
      pending: rows.filter((row) => row.overall === null).length,
      attention: rows.filter((row) => row.flags.some(needsAttention)).length,
    }),
    [rows],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return rows.filter((row) => {
      if (q && !row.name.toLocaleLowerCase().includes(q)) return false;
      if (filter === "pending") return row.overall === null;
      if (filter === "attention") return row.flags.some(needsAttention);
      return true;
    });
  }, [rows, query, filter]);

  const filters: Array<{ value: Filter; label: string }> = [
    { value: "all", label: "All" },
    { value: "pending", label: isCurrentMonth ? "Pending" : "Not reviewed" },
    { value: "attention", label: "Needs attention" },
  ];

  return (
    <Card>
      <CardHeader className="gap-4">
        <CardTitle>Team · {monthLabel}</CardTitle>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs">
            <SearchIcon aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by name"
              aria-label="Search team by name"
              className="h-9 pl-8"
            />
          </div>
          <div role="group" aria-label="Filter team" className="inline-flex w-full rounded-lg border bg-muted/50 p-0.5 sm:w-auto">
            {filters.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={filter === option.value}
                onClick={() => setFilter(option.value)}
                className={cn(
                  "flex-1 rounded-md px-3 py-1.5 text-sm whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:flex-none",
                  filter === option.value
                    ? "bg-background font-medium text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {option.label} <span className="tabular-nums text-muted-foreground">{counts[option.value]}</span>
              </button>
            ))}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {visible.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
            <UsersIcon aria-hidden className="size-6" />
            {rows.length === 0 ? "No one reports to you yet." : "No team members match this search or filter."}
          </div>
        ) : (
          <>
            {/* Desktop: table */}
            <Table className="hidden md:table">
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead>Last 3 months</TableHead>
                  <TableHead>{monthLabel}</TableHead>
                  <TableHead>Flags</TableHead>
                  <TableHead className="text-right">
                    <span className="sr-only">Action</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <div className="font-medium">{row.name}</div>
                      <div className="text-xs text-muted-foreground">{row.designation}</div>
                    </TableCell>
                    <TableCell>
                      <Trend trend={row.trend} />
                    </TableCell>
                    <TableCell>
                      <Status row={row} isCurrentMonth={isCurrentMonth} />
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <Flags row={row} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Action row={row} isCurrentMonth={isCurrentMonth} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            {/* Mobile: cards */}
            <ul className="space-y-3 md:hidden">
              {visible.map((row) => (
                <li key={row.id} className="space-y-3 rounded-lg border p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-medium">{row.name}</div>
                      <div className="text-xs text-muted-foreground">{row.designation}</div>
                    </div>
                    <Status row={row} isCurrentMonth={isCurrentMonth} />
                  </div>
                  <Trend trend={row.trend} />
                  <Flags row={row} />
                  <Action row={row} isCurrentMonth={isCurrentMonth} className="w-full" />
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Trend({ trend }: { trend: TeamRow["trend"] }) {
  const summary = trend
    .map((point) => `${point.label}: ${point.overall === null ? "no review" : formatScore(point.overall)}`)
    .join(", ");
  return (
    <div className="flex items-center gap-2.5" aria-label={`Last 3 months. ${summary}`} role="img">
      {trend.map((point) => (
        <span key={point.month} title={`${point.label}: ${point.overall === null ? "no review" : formatScore(point.overall)}`} className="inline-flex items-center gap-1">
          <ScoreDot overall={point.overall} />
          <span className="text-xs tabular-nums text-muted-foreground">
            {point.overall === null ? "–" : formatScore(point.overall)}
          </span>
        </span>
      ))}
    </div>
  );
}

function Status({ row, isCurrentMonth }: { row: TeamRow; isCurrentMonth: boolean }) {
  if (row.overall !== null) {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm">
        <span className="text-muted-foreground">Reviewed</span>
        <ScoreBadge overall={row.overall} />
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex rounded-full border px-2 py-0.5 text-xs font-medium",
        isCurrentMonth ? "border-brand/30 bg-brand-soft/60 text-brand" : "text-muted-foreground",
      )}
    >
      {isCurrentMonth ? "Pending" : "Not reviewed"}
    </span>
  );
}

function Flags({ row }: { row: TeamRow }) {
  // "Overdue" is already shown as the Pending status.
  const flags = row.flags.filter((flag) => flag.type !== "overdue");
  if (flags.length === 0) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {flags.map((flag) => (
        <FlagBadge key={flag.type} flag={flag} />
      ))}
    </div>
  );
}

function Action({ row, isCurrentMonth, className }: { row: TeamRow; isCurrentMonth: boolean; className?: string }) {
  const isReview = isCurrentMonth && row.overall === null;
  return (
    <Link
      href={row.href}
      aria-label={`${isReview ? "Review" : "View"} ${row.name}`}
      className={cn(buttonVariants({ variant: isReview ? "default" : "outline", size: "sm" }), className)}
    >
      {isReview ? "Review" : "View"}
    </Link>
  );
}
