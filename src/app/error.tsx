"use client";

import { RouteError } from "@/components/route-error";

/** Catch-all error boundary (e.g. the sign-in page when the database is unreachable). */
export default function AppError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <RouteError title="This page couldn't load" retry={retry} />
    </main>
  );
}
