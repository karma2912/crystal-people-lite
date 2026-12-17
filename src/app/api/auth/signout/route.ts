import { NextResponse, type NextRequest } from "next/server";

import { deleteSession } from "@/lib/session";

// Public on purpose: signing out needs no session. requireRole() redirects here
// when a cookie is still validly signed but its user no longer exists, so the
// stale cookie is cleared (pages can't modify cookies) and the proxy doesn't
// bounce the user away from /login. The normal Log out button uses a server action.
export async function GET(request: NextRequest) {
  await deleteSession();
  return NextResponse.redirect(new URL("/login", request.url), 303);
}
