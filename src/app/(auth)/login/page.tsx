import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Wordmark } from "@/components/wordmark";
import { getPeople } from "@/lib/data";

import { LoginPanel, type LoginPerson } from "./login-panel";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="relative flex flex-1 items-center justify-center overflow-hidden px-4 py-10 sm:py-16">
      {/* Subtle cold-chain backdrop */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60rem_30rem_at_50%_-10%,var(--color-brand-soft),transparent)]"
      />
      <div className="relative w-full max-w-md space-y-6">
        <header className="flex flex-col items-center gap-2 text-center">
          <Wordmark size="lg" />
          <p className="text-sm text-muted-foreground">Monthly performance check-ins</p>
        </header>
        <Suspense fallback={<LoginPanelSkeleton />}>
          <LoginPanelWithPeople />
        </Suspense>
      </div>
    </main>
  );
}

async function LoginPanelWithPeople() {
  await connection(); // request-time only: never prerender the people list at build time
  const people = await getPeople();
  const options: LoginPerson[] = people.map(({ id, name, designation, role }) => ({ id, name, designation, role }));
  return <LoginPanel people={options} />;
}

function LoginPanelSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-4 w-56" />
      </CardHeader>
      <CardContent className="space-y-4">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
      </CardContent>
    </Card>
  );
}
