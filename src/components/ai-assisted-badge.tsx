import { SparklesIcon } from "lucide-react";

import { cn } from "@/lib/utils";

/** Transparency marker: the manager used an AI suggestion when writing this comment. */
export function AiAssistedBadge({ audience, className }: { audience: "employee" | "manager"; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-violet-800",
        className,
      )}
      title={
        audience === "employee"
          ? "Your manager used the AI feedback coach to help word this comment."
          : "The comment was written with help from the AI feedback coach."
      }
    >
      <SparklesIcon aria-hidden className="size-3" /> AI-assisted
    </span>
  );
}
