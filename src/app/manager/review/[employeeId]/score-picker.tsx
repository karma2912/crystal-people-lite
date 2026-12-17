"use client";

import { useId } from "react";

import { SCORE_LABELS, SCORES } from "@/lib/scores";
import { cn } from "@/lib/utils";

interface Props {
  name: string;
  label: string;
  value: number | null;
  onChange: (value: number) => void;
  lastMonth: number | null;
  error?: string;
  disabled?: boolean;
}

/**
 * Five large 1–5 options. Native radio inputs (visually hidden) give real
 * radio-group semantics and keyboard support: Tab into the group, arrow keys
 * to move between scores, visible focus ring on the selected/focused option.
 */
export function ScorePicker({ name, label, value, onChange, lastMonth, error, disabled }: Props) {
  const id = useId();
  return (
    <fieldset className="space-y-2" aria-describedby={`${id}-last ${id}-error`} aria-invalid={Boolean(error)}>
      <legend className="text-sm font-medium">{label}</legend>
      <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
        {SCORES.map((score) => (
          <label key={score} className="relative">
            <input
              type="radio"
              name={name}
              value={score}
              checked={value === score}
              onChange={() => onChange(score)}
              disabled={disabled}
              className="peer sr-only"
              aria-label={`${score} – ${SCORE_LABELS[score]}`}
            />
            <span
              aria-hidden
              className={cn(
                "flex h-full min-h-20 cursor-pointer flex-col items-center justify-start gap-1 rounded-lg border bg-background px-1 py-2 text-center transition-colors select-none",
                "hover:border-brand/50 hover:bg-brand-soft/40",
                "peer-checked:border-brand peer-checked:bg-brand peer-checked:text-white",
                "peer-focus-visible:ring-3 peer-focus-visible:ring-ring/60 peer-focus-visible:ring-offset-1",
                "peer-disabled:cursor-not-allowed peer-disabled:opacity-60",
                error && "border-destructive/50",
              )}
            >
              <span className="text-lg leading-none font-semibold tabular-nums">{score}</span>
              <span className="text-[10px] leading-tight opacity-80 sm:text-[11px]">{SCORE_LABELS[score]}</span>
            </span>
          </label>
        ))}
      </div>
      <div className="flex items-start justify-between gap-3 text-xs">
        <p id={`${id}-last`} className="text-muted-foreground">
          {lastMonth === null ? "No review last month" : `Last month: ${lastMonth} (${SCORE_LABELS[lastMonth]})`}
        </p>
        {error && (
          <p id={`${id}-error`} className="font-medium text-destructive">
            {error}
          </p>
        )}
      </div>
    </fieldset>
  );
}
