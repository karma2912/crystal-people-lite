"use client";

import { LoaderCircleIcon, RefreshCwIcon } from "lucide-react";
import { useState } from "react";

import type { TranslateResponse } from "@/app/api/ai/translate/route";
import { TRANSLATION_UNAVAILABLE_MESSAGE, type TranslationLang } from "@/lib/translation";
import type { Person } from "@/lib/types";

import { nativeName, orderedLanguages } from "./language";

/**
 * The manager's comment, with "Read in हिन्दी / বাংলা". Only the review id and the
 * language go to the server; it loads the comment itself and checks ownership.
 */
export function ReviewComment({
  reviewId,
  comment,
  preferredLanguage,
}: {
  reviewId: string;
  comment: string;
  preferredLanguage: Person["preferred_language"];
}) {
  const [shown, setShown] = useState<TranslationLang | null>(null);
  const [translations, setTranslations] = useState<Partial<Record<TranslationLang, string>>>({});
  const [pending, setPending] = useState<TranslationLang | null>(null);
  const [error, setError] = useState<{ lang: TranslationLang; message: string } | null>(null);

  async function read(lang: TranslationLang) {
    setError(null);
    if (translations[lang]) {
      setShown(lang);
      return;
    }
    setPending(lang);
    try {
      const response = await fetch("/api/ai/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "review", reviewId, lang }),
      });
      const body = (await response.json().catch(() => null)) as TranslateResponse | null;
      if (body?.ok && body.kind === "review") {
        setTranslations((current) => ({ ...current, [lang]: body.text }));
        setShown(lang);
      } else {
        setError({ lang, message: body && !body.ok ? body.error : TRANSLATION_UNAVAILABLE_MESSAGE });
      }
    } catch {
      setError({ lang, message: TRANSLATION_UNAVAILABLE_MESSAGE });
    } finally {
      setPending(null);
    }
  }

  const text = shown ? translations[shown] : comment;
  const linkClass =
    "inline-flex items-center gap-1 rounded-sm font-medium text-[var(--brand)] underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60";

  return (
    <div className="space-y-1.5">
      <blockquote lang={shown ?? "en"} className="text-sm leading-relaxed break-words whitespace-pre-line">
        {text}
      </blockquote>
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
        {shown ? (
          <>
            <span>Translated by AI ·</span>
            <button type="button" className={linkClass} onClick={() => setShown(null)}>
              Show original
            </button>
          </>
        ) : (
          <>
            <span>Read in</span>
            {orderedLanguages(preferredLanguage).map((lang, index) => (
              <span key={lang} className="inline-flex items-center gap-1.5">
                {index > 0 && <span aria-hidden>/</span>}
                <button
                  type="button"
                  lang={lang}
                  className={linkClass}
                  disabled={pending !== null}
                  onClick={() => void read(lang)}
                  aria-label={`Read this comment in ${lang === "hi" ? "Hindi" : "Bengali"}`}
                >
                  {pending === lang && <LoaderCircleIcon aria-hidden className="size-3 animate-spin" />}
                  {nativeName(lang)}
                </button>
              </span>
            ))}
            {pending && <span role="status">Translating…</span>}
          </>
        )}
      </div>
      {error && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <p role="status" className="text-amber-700">
            {error.message}
          </p>
          <button
            type="button"
            className={linkClass}
            disabled={pending !== null}
            onClick={() => void read(error.lang)}
            aria-label={`Try the ${error.lang === "hi" ? "Hindi" : "Bengali"} translation again`}
          >
            {pending === error.lang ? (
              <LoaderCircleIcon aria-hidden className="size-3 animate-spin" />
            ) : (
              <RefreshCwIcon aria-hidden className="size-3" />
            )}
            Try again
          </button>
        </div>
      )}
    </div>
  );
}
