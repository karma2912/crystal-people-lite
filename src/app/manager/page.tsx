import type { Metadata } from "next";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { requireRole } from "@/lib/session";

export const metadata: Metadata = { title: "Team dashboard" };

export default function ManagerPage() {
  return (
    <Suspense fallback={<WelcomeSkeleton />}>
      <Welcome />
    </Suspense>
  );
}

async function Welcome() {
  const session = await requireRole("manager");
  const firstName = session.name.split(" ")[0];
  return (
    <section className="space-y-1">
      <h1 className="text-2xl font-semibold tracking-tight">Welcome, {firstName}</h1>
      <p className="text-muted-foreground">Team dashboard coming in Phase 3.</p>
    </section>
  );
}

function WelcomeSkeleton() {
  return (
    <div className="space-y-2">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-5 w-72" />
    </div>
  );
}
