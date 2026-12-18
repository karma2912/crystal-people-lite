"use client";

import { AlertCircleIcon, LanguagesIcon, LoaderCircleIcon, RefreshCwIcon, SparklesIcon } from "lucide-react";
import { useEffect, useState } from "react";

import type { GrowthSummaryResponse } from "@/app/api/ai/growth-summary/route";
import type { TranslateResponse } from "@/app/api/ai/translate/route";
import { formatDate } from "@/components/acknowledgement";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { GrowthSummary as Summary } from "@/lib/growth-summary";
import { SUMMARY_LABELS, TRANSLATION_UNAVAILABLE_MESSAGE, type TranslationLang } from "@/lib/translation";
import type { Person } from "@/lib/types";
import { cn } from "@/lib/utils";

import { nativeName, orderedLanguages } from "./language";

type Lang = "en" | TranslationLang;
type Ready = Extract<GrowthSummaryResponse, { status: "ready" }>;
type State = { status: "loading" } | GrowthSummaryResponse;

const UNAVAILABLE: State = {
  status: "unavailable",
  message: "Your AI growth summary is unavailable right now — your full timeline is below.",
};

/**
 * "Your growth summary": loaded after the page so the timeline renders at once.
 * The server decides everything (session user, cache, AI call); this only asks.
 */
export function GrowthSummaryCard({ preferredLanguage }: { preferredLanguage: Person["preferred_language"] }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const loading = state.status === "loading";

  useEffect(() => {
    if (!loading) return;
    // Runs again if the page is hidden and shown mid-load (Next keeps it in an <Activity>).
    const controller = new AbortController();
    fetch("/api/ai/growth-summary", { method: "POST", signal: controller.signal })
      .then(async (response) => {
        const body = (await response.json().catch(() => null)) as GrowthSummaryResponse | null;
        setState(body && "status" in body ? body : UNAVAILABLE);
      })
      .catch(() => {
        if (!controller.signal.aborted) setState(UNAVAILABLE);
      });
    return () => controller.abort();
  }, [loading]);

  return (
    <Card aria-busy={loading} aria-labelledby="growth-summary-heading">
      <CardHeader className="gap-1">
        <CardTitle id="growth-summary-heading" className="flex items-center gap-2">
          <SparklesIcon aria-hidden className="size-4 text-violet-700" />
          Your growth summary
        </CardTitle>
        <CardDescription>AI-generated — based only on your manager&apos;s reviews.</CardDescription>
      </CardHeader>
      <CardContent>
        {state.status === "loading" && <SummarySkeleton />}
        {state.status === "not_enough_history" && <p className="text-sm text-muted-foreground">{state.message}</p>}
        {state.status === "unavailable" && (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <p role="status" className="flex items-center gap-2 text-muted-foreground">
              <AlertCircleIcon aria-hidden className="size-4 shrink-0 text-amber-600" />
              {state.message}
            </p>
            <Button variant="outline" size="sm" onClick={() => setState({ status: "loading" })}>
              <RefreshCwIcon aria-hidden /> Try again
            </Button>
          </div>
        )}
        {state.status === "ready" && (
          // Keyed by generation time: a regenerated summary starts with no translations.
          <ReadySummary key={state.generatedAt} result={state} preferredLanguage={preferredLanguage} />
        )}
      </CardContent>
    </Card>
  );
}

function ReadySummary({ result, preferredLanguage }: { result: Ready; preferredLanguage: Person["preferred_language"] }) {
  const [lang, setLang] = useState<Lang>("en");
  const [translations, setTranslations] = useState<Partial<Record<TranslationLang, Summary>>>({});
  const [pending, setPending] = useState<TranslationLang | null>(null);
  const [error, setError] = useState<{ lang: TranslationLang; message: string } | null>(null);

  async function choose(next: Lang) {
    setError(null);
    if (next === "en" || translations[next]) {
      setLang(next);
      return;
    }
    setPending(next);
    try {
      const response = await fetch("/api/ai/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "summary", lang: next }),
      });
      const body = (await response.json().catch(() => null)) as TranslateResponse | null;
      if (body?.ok && body.kind === "summary") {
        setTranslations((current) => ({ ...current, [next]: body.summary }));
        setLang(next);
      } else {
        setError({ lang: next, message: body && !body.ok ? body.error : TRANSLATION_UNAVAILABLE_MESSAGE });
      }
    } catch {
      setError({ lang: next, message: TRANSLATION_UNAVAILABLE_MESSAGE });
    } finally {
      setPending(null);
    }
  }

  const summary = lang === "en" ? result.summary : (translations[lang] ?? result.summary);
  const shown: Lang = lang === "en" || translations[lang] ? lang : "en";
  const labels = SUMMARY_LABELS[shown];
  const options: Lang[] = ["en", ...orderedLanguages(preferredLanguage)];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <LanguagesIcon aria-hidden className="size-4 text-muted-foreground" />
        <div role="group" aria-label="Summary language" className="flex flex-wrap gap-1.5">
          {options.map((option) => {
            const preferred = option !== "en" && option === preferredLanguage;
            return (
              <Button
                key={option}
                size="sm"
                variant={shown === option ? "default" : "outline"}
                aria-pressed={shown === option}
                disabled={pending !== null}
                onClick={() => void choose(option)}
                className={cn(preferred && shown !== option && "border-[var(--brand)] text-[var(--brand)]")}
                lang={option}
              >
                {pending === option && <LoaderCircleIcon aria-hidden className="animate-spin" />}
                {option === "en" ? "English" : preferred ? `Read in ${nativeName(option)}` : nativeName(option)}
              </Button>
            );
          })}
        </div>
        {pending && (
          <span role="status" className="text-xs text-muted-foreground">
            Translating…
          </span>
        )}
      </div>
      {error && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="status" className="text-sm text-amber-700">
            {error.message}
          </p>
          <Button variant="outline" size="sm" disabled={pending !== null} onClick={() => void choose(error.lang)}>
            <RefreshCwIcon aria-hidden /> Try again
          </Button>
        </div>
      )}

      <div lang={shown} className="space-y-4">
        <p className="text-base font-medium leading-relaxed">{summary.headline}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Section title={labels.improving} tone="positive" items={summary.improving} />
          <Section
            title={labels.slipping}
            tone="attention"
            items={summary.slipping}
            empty={labels.nothingSlipping}
          />
          <Section title={labels.focus} tone="focus" items={[summary.focus_next_month]} />
          <Section title={labels.themes} tone="neutral" items={summary.manager_themes} />
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        AI-generated from {result.reviewCount} reviews · updated {formatDate(result.generatedAt)}
        {result.stale && " · couldn't refresh just now, showing your last summary"}
        {shown !== "en" && " · translated by AI"}
      </p>
    </div>
  );
}

const TONES = {
  positive: "border-l-emerald-500",
  attention: "border-l-amber-500",
  focus: "border-l-[var(--brand)]",
  neutral: "border-l-slate-300",
} as const;

function Section({ title, items, tone, empty }: { title: string; items: string[]; tone: keyof typeof TONES; empty?: string }) {
  if (items.length === 0 && !empty) return null;
  return (
    <section className={cn("space-y-1.5 border-l-4 pl-3", TONES[tone])}>
      <h3 className="text-sm font-semibold">{title}</h3>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="space-y-1 text-sm leading-relaxed">
          {items.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SummarySkeleton() {
  return (
    <div className="space-y-4" aria-label="Loading your growth summary">
      <Skeleton className="h-7 w-64" />
      <Skeleton className="h-5 w-full max-w-xl" />
      <div className="grid gap-4 sm:grid-cols-2">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-16" />
        ))}
      </div>
    </div>
  );
}
