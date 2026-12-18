import { CompassIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Wordmark } from "@/components/wordmark";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-16 text-center">
      <Wordmark />
      <div className="flex max-w-md flex-col items-center gap-3 rounded-xl border bg-card p-8">
        <CompassIcon aria-hidden className="size-8 text-muted-foreground" />
        <h1 className="text-lg font-semibold">Page not found</h1>
        <p className="text-sm text-muted-foreground">
          This page doesn&apos;t exist or has moved. Head back to your dashboard to continue.
        </p>
        {/* "/" sends signed-in users to their dashboard and everyone else to sign in. */}
        <Link href="/" className={buttonVariants({ variant: "outline" })}>
          Go to my dashboard
        </Link>
      </div>
    </main>
  );
}
