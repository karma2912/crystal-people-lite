"use client";

import { CalendarIcon, Loader2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Month picker that navigates to /manager?month=YYYY-MM. */
export function MonthSelect({ value, options }: { value: string; options: Array<{ value: string; label: string }> }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const labels = Object.fromEntries(options.map((option) => [option.value, option.label]));

  return (
    <div className="flex items-center gap-2">
      <Label htmlFor="month-select" className="sr-only">
        Review month
      </Label>
      <Select
        items={labels}
        value={value}
        onValueChange={(next) => {
          if (typeof next === "string" && next !== value) {
            startTransition(() => router.push(`/manager?month=${next}`));
          }
        }}
      >
        <SelectTrigger id="month-select" className="h-9 min-w-48" aria-busy={isPending}>
          {isPending ? <Loader2Icon className="animate-spin" /> : <CalendarIcon />}
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
