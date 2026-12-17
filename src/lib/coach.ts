import "server-only";

import { Type, type Schema } from "@google/genai";

import { AI_TEMPERATURE, generateStructured, type GeminiClient, type StructuredOptions } from "@/lib/ai-structured";
import {
  AI_UNAVAILABLE_MESSAGE,
  buildCoachMessages,
  dropRoleRemarks,
  parseCoachOutput,
  type CoachContext,
  type CoachSuggestion,
} from "@/lib/feedback-coach";

export type CoachResult = { ok: true; suggestion: CoachSuggestion } | { ok: false; error: string };
export type CoachClient = GeminiClient;
export type CoachOptions = StructuredOptions;

/** Low temperature: the coach should follow its rules literally, not get creative. */
export const COACH_TEMPERATURE = AI_TEMPERATURE;

// Gemini structured output: JSON mode + schema. The result is validated again with zod.
const COACH_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    suggested_comment: { type: Type.STRING, description: "60–120 words, English, addressed to the employee." },
    action_items: { type: Type.ARRAY, items: { type: Type.STRING }, minItems: "1", maxItems: "2" },
    consistency_warnings: { type: Type.ARRAY, items: { type: Type.STRING } },
    quality_flags: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: ["suggested_comment", "action_items", "consistency_warnings", "quality_flags"],
  propertyOrdering: ["consistency_warnings", "quality_flags", "suggested_comment", "action_items"],
};

/**
 * Asks Gemini for a suggested comment, goals and consistency checks. Never throws:
 * any failure becomes a friendly error so the review form keeps working. Model
 * fallback, retries and time limits come from generateStructured().
 */
export async function runFeedbackCoach(context: CoachContext, options: CoachOptions = {}): Promise<CoachResult> {
  const result = await generateStructured(
    {
      event: "ai.feedback_coach",
      ...buildCoachMessages(context),
      responseSchema: COACH_RESPONSE_SCHEMA,
      parse: (text) => {
        const parsed = parseCoachOutput(text);
        return parsed.ok ? { ok: true, value: dropRoleRemarks(parsed.suggestion, context.employee) } : parsed;
      },
    },
    options,
  );
  return result.ok ? { ok: true, suggestion: result.value } : { ok: false, error: AI_UNAVAILABLE_MESSAGE };
}
