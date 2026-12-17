import "server-only";

import { Type, type Schema } from "@google/genai";

import { generateStructured, logOutcome, type StructuredOptions } from "@/lib/ai-structured";
import {
  getAiSummary,
  getOwnReviewText,
  getPersonById,
  getReviewsForEmployee,
  saveAiSummary,
  saveReviewTranslations,
  saveSummaryTranslations,
} from "@/lib/data";
import {
  buildGrowthSummaryMessages,
  growthSummarySchema,
  isSummaryFresh,
  MIN_REVIEWS_FOR_SUMMARY,
  NOT_ENOUGH_HISTORY_MESSAGE,
  parseGrowthSummary,
  summaryCacheKey,
  SUMMARY_UNAVAILABLE_MESSAGE,
  toSummaryReviews,
  type GrowthSummary,
} from "@/lib/growth-summary";
import {
  buildReviewTranslationMessages,
  buildSummaryTranslationMessages,
  parseSummaryTranslation,
  parseTextTranslation,
  reviewTranslationsSchema,
  summaryTranslationsSchema,
  TRANSLATION_UNAVAILABLE_MESSAGE,
  type TranslateRequest,
} from "@/lib/translation";

// Gemini structured-output schemas (server-only: keeps the SDK out of client bundles).
const GROWTH_SUMMARY_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    headline: { type: Type.STRING },
    improving: { type: Type.ARRAY, items: { type: Type.STRING }, maxItems: "2" },
    slipping: { type: Type.ARRAY, items: { type: Type.STRING }, maxItems: "2" },
    focus_next_month: { type: Type.STRING },
    manager_themes: { type: Type.ARRAY, items: { type: Type.STRING }, maxItems: "2" },
  },
  required: ["headline", "improving", "slipping", "focus_next_month", "manager_themes"],
  propertyOrdering: ["headline", "improving", "slipping", "focus_next_month", "manager_themes"],
};

const TEXT_TRANSLATION_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: { text: { type: Type.STRING } },
  required: ["text"],
};

// ---------------------------------------------------------------------------
// Growth summary

export type GrowthSummaryResult =
  | { status: "ready"; summary: GrowthSummary; reviewCount: number; generatedAt: string; cached: boolean; stale: boolean }
  | { status: "not_enough_history"; reviewCount: number; message: string }
  | { status: "unavailable"; message: string };

/**
 * The signed-in employee's growth summary. Fewer than 2 reviews: no AI call.
 * Cached per employee and reused while the review count and the newest review
 * edit (updated_at) are unchanged; otherwise regenerated and the cache replaced
 * (which clears its translations). If generation fails but an older summary
 * exists, that one is returned, marked stale, rather than nothing.
 */
export async function getGrowthSummary(employeeId: string, options: StructuredOptions = {}): Promise<GrowthSummaryResult> {
  const reviews = await getReviewsForEmployee(employeeId);
  if (reviews.length < MIN_REVIEWS_FOR_SUMMARY) {
    return { status: "not_enough_history", reviewCount: reviews.length, message: NOT_ENOUGH_HISTORY_MESSAGE };
  }

  const key = summaryCacheKey(reviews);
  const cached = await getAiSummary(employeeId);
  const cachedSummary = cached ? growthSummarySchema.safeParse(cached.summary) : null;
  if (cached && cachedSummary?.success && isSummaryFresh(cached, key)) {
    logOutcome("ai.growth_summary", { cache: "hit", reviews: reviews.length });
    return {
      status: "ready",
      summary: cachedSummary.data,
      reviewCount: cached.review_count,
      generatedAt: cached.generated_at,
      cached: true,
      stale: false,
    };
  }

  const person = await getPersonById(employeeId);
  const result = await generateStructured(
    {
      event: "ai.growth_summary",
      ...buildGrowthSummaryMessages({
        designation: person?.designation ?? null,
        department: person?.department ?? null,
        reviews: toSummaryReviews(reviews),
      }),
      responseSchema: GROWTH_SUMMARY_RESPONSE_SCHEMA,
      parse: parseGrowthSummary,
      logFields: { cache: cached ? "stale" : "miss" },
    },
    options,
  );

  if (!result.ok) {
    if (cached && cachedSummary?.success) {
      return {
        status: "ready",
        summary: cachedSummary.data,
        reviewCount: cached.review_count,
        generatedAt: cached.generated_at,
        cached: true,
        stale: true,
      };
    }
    return { status: "unavailable", message: SUMMARY_UNAVAILABLE_MESSAGE };
  }

  const saved = await saveAiSummary({ employee_id: employeeId, summary: result.value, ...key });
  return {
    status: "ready",
    summary: result.value,
    reviewCount: key.review_count,
    generatedAt: saved.generated_at,
    cached: false,
    stale: false,
  };
}

// ---------------------------------------------------------------------------
// Translation

export type TranslateResult =
  | { ok: true; kind: "review"; lang: string; text: string; cached: boolean }
  | { ok: true; kind: "summary"; lang: string; summary: GrowthSummary; cached: boolean }
  | { ok: false; status: number; error: string };

/**
 * Translates the employee's own review comment or growth summary. The text is
 * always loaded here from the database for this employee; the client only says
 * which item and which language. Cached in the row's translations jsonb.
 */
export async function translateForEmployee(
  employeeId: string,
  request: TranslateRequest,
  options: StructuredOptions = {},
): Promise<TranslateResult> {
  const { lang } = request;
  const logFields = { kind: request.kind, lang };

  if (request.kind === "review") {
    const review = await getOwnReviewText(request.reviewId, employeeId);
    if (!review) return { ok: false, status: 404, error: "We couldn't find that review on your timeline." };

    const translations = reviewTranslationsSchema.parse(review.translations);
    const hit = translations[lang];
    if (hit) {
      logOutcome("ai.translate", { ...logFields, cache: "hit" });
      return { ok: true, kind: "review", lang, text: hit, cached: true };
    }

    const result = await generateStructured(
      {
        event: "ai.translate",
        ...buildReviewTranslationMessages(review.comment, lang),
        responseSchema: TEXT_TRANSLATION_RESPONSE_SCHEMA,
        parse: parseTextTranslation,
        logFields: { ...logFields, cache: "miss" },
      },
      options,
    );
    if (!result.ok) return { ok: false, status: 503, error: TRANSLATION_UNAVAILABLE_MESSAGE };

    await saveReviewTranslations({
      reviewId: review.id,
      employeeId,
      updatedAt: review.updated_at,
      translations: { ...translations, [lang]: result.value.text },
    }).catch((error: unknown) => {
      // Not fatal: the employee still gets the translation, it just isn't cached.
      console.error("translate: could not cache:", error instanceof Error ? error.message : "unknown error");
    });
    return { ok: true, kind: "review", lang, text: result.value.text, cached: false };
  }

  const cached = await getAiSummary(employeeId);
  const summary = cached ? growthSummarySchema.safeParse(cached.summary) : null;
  if (!cached || !summary?.success) {
    return { ok: false, status: 404, error: "Your growth summary isn't ready yet." };
  }
  const translations = summaryTranslationsSchema.parse(cached.translations);
  const hit = translations[lang];
  if (hit) {
    logOutcome("ai.translate", { ...logFields, cache: "hit" });
    return { ok: true, kind: "summary", lang, summary: hit, cached: true };
  }

  const result = await generateStructured(
    {
      event: "ai.translate",
      ...buildSummaryTranslationMessages(summary.data, lang),
      responseSchema: GROWTH_SUMMARY_RESPONSE_SCHEMA,
      parse: (text) => parseSummaryTranslation(text, summary.data),
      logFields: { ...logFields, cache: "miss" },
    },
    options,
  );
  if (!result.ok) return { ok: false, status: 503, error: TRANSLATION_UNAVAILABLE_MESSAGE };

  await saveSummaryTranslations({
    employeeId,
    generatedAt: cached.generated_at,
    translations: { ...translations, [lang]: result.value },
  }).catch((error: unknown) => {
    console.error("translate: could not cache:", error instanceof Error ? error.message : "unknown error");
  });
  return { ok: true, kind: "summary", lang, summary: result.value, cached: false };
}
