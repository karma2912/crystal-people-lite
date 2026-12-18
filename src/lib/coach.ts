import "server-only";

import { Type, type Schema } from "@google/genai";

import { AI_TEMPERATURE, generateStructured, type GeminiClient, type StructuredOptions } from "@/lib/ai-structured";
import {
  AI_UNAVAILABLE_MESSAGE,
  buildCoachMessages,
  finalizeCoachSuggestion,
  parseCoachOutput,
  type CoachContext,
  type CoachSuggestion,
} from "@/lib/feedback-coach";

export type CoachResult = { ok: true; suggestion: CoachSuggestion } | { ok: false; error: string };
export type CoachClient = GeminiClient;
export type CoachOptions = StructuredOptions;

/** Low temperature: the coach should follow its rules literally, not get creative. */
export const COACH_TEMPERATURE = AI_TEMPERATURE;

const MENTION_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    mentioned: { type: Type.BOOLEAN },
    sentiment: { type: Type.STRING, format: "enum", enum: ["positive", "negative", "neutral"] },
  },
  required: ["mentioned", "sentiment"],
  propertyOrdering: ["mentioned", "sentiment"],
};

// Gemini structured output: JSON mode + schema. The result is validated again with zod.
// The model extracts what the notes say per dimension; consistency warnings are
// computed from that in code (computeConsistencyWarnings), not by the model.
const COACH_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    suggested_comment: { type: Type.STRING, description: "60–120 words, English, addressed to the employee." },
    action_items: { type: Type.ARRAY, items: { type: Type.STRING }, minItems: "1", maxItems: "2" },
    dimension_mentions: {
      type: Type.OBJECT,
      properties: {
        output_quality: MENTION_SCHEMA,
        attendance: MENTION_SCHEMA,
        teamwork: MENTION_SCHEMA,
      },
      required: ["output_quality", "attendance", "teamwork"],
      propertyOrdering: ["output_quality", "attendance", "teamwork"],
    },
    quality_flags: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: ["suggested_comment", "action_items", "dimension_mentions", "quality_flags"],
  // Extract first, then write: the comment is written with the mentions already decided.
  propertyOrdering: ["dimension_mentions", "quality_flags", "suggested_comment", "action_items"],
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
        return parsed.ok ? { ok: true, value: finalizeCoachSuggestion(parsed.output, context) } : parsed;
      },
    },
    options,
  );
  return result.ok ? { ok: true, suggestion: result.value } : { ok: false, error: AI_UNAVAILABLE_MESSAGE };
}
