import { formatScore, scoreTone, type ScoreTone } from "@/lib/scores";
import { cn } from "@/lib/utils";

// Status colours (good / neutral / critical) always sit next to the number,
// so meaning never depends on colour alone.
const DOT: Record<ScoreTone, string> = {
  strong: "bg-[#0aac23]",
  steady: "bg-slate-400",
  low: "bg-[#dc3c3d]",
};

export function ScoreDot({ overall, className }: { overall: number | null; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-2.5 shrink-0 rounded-full",
        overall === null ? "border border-dashed border-muted-foreground/60 bg-transparent" : DOT[scoreTone(overall)],
        className,
      )}
    />
  );
}

/** Overall score as a pill: coloured dot + "4.3" (+ "out of 5" for screen readers). */
export function ScoreBadge({ overall, className }: { overall: number; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border bg-background px-2 py-0.5 text-xs font-semibold tabular-nums",
        className,
      )}
    >
      <ScoreDot overall={overall} />
      {formatScore(overall)}
      <span className="sr-only"> out of 5</span>
    </span>
  );
}
