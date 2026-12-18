import { LogOutIcon } from "lucide-react";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { logout } from "@/app/actions/auth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Wordmark } from "@/components/wordmark";
import { requireRole } from "@/lib/session";
import { dashboardFor } from "@/lib/session-token";
import type { Role } from "@/lib/types";

/** Shared top bar + content area for the /manager and /employee areas. */
export function AppShell({ role, children }: { role: Role; children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-20 border-b bg-background/85 backdrop-blur supports-backdrop-filter:bg-background/70">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-3 px-4">
          <Link href={dashboardFor(role)} aria-label="Crystal People home">
            <Wordmark size="sm" />
          </Link>
          <Suspense fallback={<Skeleton className="h-8 w-44" />}>
            <UserMenu role={role} />
          </Suspense>
        </div>
      </header>
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</div>
    </div>
  );
}

async function UserMenu({ role }: { role: Role }) {
  const session = await requireRole(role);
  return (
    <div className="flex min-w-0 items-center gap-2 sm:gap-3">
      {/* First name only on phones so the top bar fits on one line at 390px. */}
      <span className="max-w-24 truncate text-sm font-medium sm:hidden">{session.name.split(" ")[0]}</span>
      <span className="hidden text-sm font-medium sm:inline">{session.name}</span>
      <Badge variant={role === "manager" ? "default" : "secondary"}>
        {role === "manager" ? "Manager" : "Employee"}
      </Badge>
      <form action={logout}>
        <Button type="submit" variant="ghost" size="sm" aria-label="Log out">
          <LogOutIcon />
          <span className="hidden sm:inline">Log out</span>
        </Button>
      </form>
    </div>
  );
}
