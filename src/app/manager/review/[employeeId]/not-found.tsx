import { UserXIcon } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

export default function EmployeeNotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-xl border bg-card p-8 text-center">
      <UserXIcon aria-hidden className="size-8 text-muted-foreground" />
      <h2 className="text-lg font-semibold">Employee not found</h2>
      <p className="text-sm text-muted-foreground">This person doesn&apos;t exist or isn&apos;t on your team.</p>
      <Link href="/manager" className={buttonVariants({ variant: "outline" })}>
        Back to team dashboard
      </Link>
    </div>
  );
}
