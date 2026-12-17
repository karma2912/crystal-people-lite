import type { Metadata } from "next";

import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = { title: "Sign in" };

// Placeholder: the PIN login form is built in Phase 2.
export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Crystal People</CardTitle>
          <CardDescription>Monthly performance check-ins. Sign-in is coming soon.</CardDescription>
        </CardHeader>
      </Card>
    </main>
  );
}
