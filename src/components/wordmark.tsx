import { SnowflakeIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export function Wordmark({ size = "md", className }: { size?: "sm" | "md" | "lg"; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-tight whitespace-nowrap", className)}>
      <span
        aria-hidden
        className={cn(
          "grid place-items-center rounded-lg bg-linear-to-br from-brand to-brand-teal text-white shadow-sm",
          size === "sm" && "size-7 [&_svg]:size-4",
          size === "md" && "size-9 [&_svg]:size-5",
          size === "lg" && "size-11 [&_svg]:size-6",
        )}
      >
        <SnowflakeIcon />
      </span>
      <span className={cn(size === "sm" && "text-base", size === "md" && "text-lg", size === "lg" && "text-2xl")}>
        Crystal <span className="text-brand">People</span>
      </span>
    </span>
  );
}
