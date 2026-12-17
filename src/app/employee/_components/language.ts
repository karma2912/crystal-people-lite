import { LANGUAGE_INFO, TRANSLATION_LANGS, type TranslationLang } from "@/lib/translation";
import type { Person } from "@/lib/types";

/** Hindi and Bengali, with the employee's preferred one first. */
export function orderedLanguages(preferred: Person["preferred_language"]): TranslationLang[] {
  return [...TRANSLATION_LANGS].sort((a, b) => Number(b === preferred) - Number(a === preferred));
}

export function nativeName(lang: TranslationLang): string {
  return LANGUAGE_INFO[lang].native;
}
