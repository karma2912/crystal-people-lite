"use client";

import { RotateCcwIcon, TriangleAlertIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

/** Friendly error panel for route error boundaries. Never shows raw error details. */
export function RouteError({ title, retry }: { title: string; retry: () => void }) {
  return (
    <div role="alert" className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-xl border bg-card p-8 text-center">
      <TriangleAlertIcon aria-hidden className="size-8 text-amber-600" />
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-sm text-muted-foreground">
        Something went wrong while loading this page. It may be a temporary connection problem.
      </p>
      <Button onClick={() => retry()} variant="outline">
        <RotateCcwIcon aria-hidden /> Try again
      </Button>
    </div>
  );
}
