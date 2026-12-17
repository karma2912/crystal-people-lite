import { NextResponse, type NextRequest } from "next/server";

import { getServerEnv } from "@/lib/env";
import { dashboardFor, SESSION_COOKIE, verifySessionToken } from "@/lib/session-token";
import type { Role } from "@/lib/types";

// Lightweight routing guard: verifies the JWT signature/expiry only (no DB call).
// It is NOT the security boundary: every protected page, server action and
// route handler still calls requireRole(), which also re-checks the DB.

const PROTECTED_AREAS: ReadonlyArray<{ prefix: string; role: Role }> = [
  { prefix: "/manager", role: "manager" },
  { prefix: "/employee", role: "employee" },
];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const session = await verifySessionToken(
    request.cookies.get(SESSION_COOKIE)?.value,
    getServerEnv().SESSION_SECRET,
  );
  const redirectTo = (path: string) => NextResponse.redirect(new URL(path, request.url));

  if (pathname === "/") {
    return redirectTo(session ? dashboardFor(session.role) : "/login");
  }

  if (pathname === "/login") {
    return session ? redirectTo(dashboardFor(session.role)) : NextResponse.next();
  }

  const area = PROTECTED_AREAS.find(
    ({ prefix }) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  if (area) {
    if (!session) return redirectTo("/login");
    if (session.role !== area.role) return redirectTo(dashboardFor(session.role));
  }

  return NextResponse.next();
}

export const config = {
  // Skip API routes (they check the session themselves), Next internals and static files.
  matcher: ["/((?!api/|_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpe?g|gif|webp|ico|txt|xml)$).*)"],
};
