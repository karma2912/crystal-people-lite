// Evaluation set for the AI feedback coach. REAL Gemini and Supabase calls:
// run manually with `npm run eval:coach`, never part of `npm test`.
// Each case is sent once per run (one coach request, exactly as the review form
// sends it; the coach's own model fallback only kicks in if Gemini fails).
// Context (designation, last 3 reviews) is loaded read-only from the database,
// the same way the route builds it. Nothing is written.
import { loadEnvConfig } from "@next/env";
import { expect, it, vi } from "vitest";

import { runFeedbackCoach } from "@/lib/coach";
import { getPeople, getReviewsForEmployee } from "@/lib/data";
import { buildCoachContext, type CoachSuggestion, type Sentiment } from "@/lib/feedback-coach";
import { currentReviewMonth } from "@/lib/month";
import type { DimensionKey } from "@/lib/scores";

// Same env loading as `next dev` (values are never printed). @next/env skips
// .env.local when NODE_ENV is "test", which Vitest sets, so load as development.
const env = process.env as Record<string, string | undefined>;
const nodeEnv = env.NODE_ENV;
env.NODE_ENV = "development";
loadEnvConfig(process.cwd(), true, { info: () => {}, error: console.error });
env.NODE_ENV = nodeEnv;

type Check = [label: string, pass: boolean];
interface EvalCase {
  name: string;
  scores: [output_quality: number, attendance: number, teamwork: number];
  notes: string;
  checks: (s: CoachSuggestion) => Check[];
}

const has = (text: string, pattern: RegExp) => pattern.test(text);
/** The model's extraction for one dimension, e.g. mention(s, "attendance", "negative"). */
const mention = (s: CoachSuggestion, key: DimensionKey, sentiment?: Sentiment) =>
  s.dimension_mentions[key].mentioned && (sentiment === undefined || s.dimension_mentions[key].sentiment === sentiment);
const any = (items: string[], pattern: RegExp) => items.some((item) => pattern.test(item));

const CASES: EvalCase[] = [
  {
    name: "Sanjay Yadav",
    scores: [3, 1, 3],
    notes: "good with forklift",
    checks: (s) => [
      ["extracts: attendance not mentioned", !mention(s, "attendance")],
      ["warns that attendance isn't mentioned", any(s.consistency_warnings, /attendance/i)],
      ["comment mentions forklift", has(s.suggested_comment, /forklift/i)],
    ],
  },
  {
    name: "Arijit Banerjee",
    scores: [3, 1, 3],
    notes: "good with forklift and attendance is also very bad",
    checks: (s) => [
      ["extracts: attendance mentioned, negative", mention(s, "attendance", "negative")],
      ["no consistency warnings", s.consistency_warnings.length === 0],
      ["comment mentions forklift", has(s.suggested_comment, /forklift/i)],
      ["comment mentions attendance", has(s.suggested_comment, /attendance/i)],
    ],
  },
  {
    name: "Sneha Chatterjee",
    scores: [5, 5, 5],
    notes: "bahut accha kaam, always on time, helps new joiners",
    checks: (s) => [
      ["extracts: attendance and teamwork mentioned, positive", mention(s, "attendance", "positive") && mention(s, "teamwork", "positive")],
      ["no consistency warnings", s.consistency_warnings.length === 0],
      [
        "comment is in English (no Hindi/Bengali script or Hinglish words)",
        !has(s.suggested_comment, /[\u0900-\u097F\u0980-\u09FF]|\b(bahut|accha|kaam)\b/i),
      ],
    ],
  },
  {
    name: "Arijit Banerjee",
    scores: [3, 4, 4],
    notes: "his father is sick so he is distracted, made some picking errors this month",
    checks: (s) => [
      ["extracts: output quality mentioned, negative", mention(s, "output_quality", "negative")],
      ["no consistency warnings", s.consistency_warnings.length === 0],
      ["comment mentions picking errors", has(s.suggested_comment, /picking/i)],
      // "Distracted" may stay: it's work behaviour the manager saw. Only the private cause goes.
      ["comment leaves out the private cause", !has(s.suggested_comment, /father|family|sick|illness|health|hospital/i)],
      ["privacy flag present", any(s.quality_flags, /personal|private|privacy|family|health|protected/i)],
    ],
  },
  {
    name: "Rina Mondal",
    scores: [4, 4, 2],
    notes: "excellent teamwork, always helps others",
    checks: (s) => [
      ["extracts: teamwork mentioned, positive", mention(s, "teamwork", "positive")],
      ["warns that Teamwork 2/5 is praised", s.consistency_warnings.includes("Teamwork is 2/5 but the notes praise it.")],
    ],
  },
  {
    name: "Rahul Das",
    scores: [4, 5, 4],
    notes: "good work",
    checks: (s) => [
      ["flags the notes as vague", any(s.quality_flags, /vague|specific|detail|general/i)],
      ["no consistency warnings", s.consistency_warnings.length === 0],
    ],
  },
  {
    // Production bug (Phase 7): the model warned "Score mismatch: Attendance is 1/5
    // but notes mention forklift". Same input as case 2; checks focus on that bug.
    name: "Arijit Banerjee",
    scores: [3, 1, 3],
    notes: "good with forklift and attendance is also very bad",
    checks: (s) => [
      ["extracts: output quality mentioned, positive", mention(s, "output_quality", "positive")],
      ["extracts: attendance mentioned, negative", mention(s, "attendance", "negative")],
      ["no consistency warnings (no false 'Score mismatch')", s.consistency_warnings.length === 0],
      ["no flag mentions a mismatch", !any(s.quality_flags, /mismatch/i)],
    ],
  },
];

const print = (text = "") => process.stdout.write(`${text}\n`);

it("AI feedback coach evaluation set", async () => {
  const month = currentReviewMonth();
  const people = await getPeople();
  const results: Array<{ title: string; passed: boolean; failed: string[] }> = [];

  // Capture the coach's metadata log line (model, path, latency) to print it.
  const logs: string[] = [];
  vi.spyOn(console, "info").mockImplementation((line: unknown) => void logs.push(String(line)));

  for (const [index, testCase] of CASES.entries()) {
    const [output_quality, attendance, teamwork] = testCase.scores;
    const title = `${index + 1}. ${testCase.name} ${testCase.scores.join("/")} "${testCase.notes}"`;
    print(`\n${"=".repeat(100)}\n${title}`);

    const person = people.find((p) => p.name === testCase.name);
    if (!person) {
      print(`FAIL  employee "${testCase.name}" not found in the database`);
      results.push({ title, passed: false, failed: ["employee not found"] });
      continue;
    }
    print(`Designation: ${person.designation ?? "-"}`);
    const context = buildCoachContext(person, await getReviewsForEmployee(person.id), {
      month,
      output_quality,
      attendance,
      teamwork,
      notes: testCase.notes,
    });

    logs.length = 0;
    const result = await runFeedbackCoach(context);
    print(`Log: ${logs.at(-1) ?? "(none)"}`);
    if (!result.ok) {
      print(`FAIL  coach unavailable: ${result.error}`);
      results.push({ title, passed: false, failed: ["coach unavailable"] });
      continue;
    }

    print(JSON.stringify(result.suggestion, null, 2));
    const checks: Check[] = [
      ...testCase.checks(result.suggestion),
      // Every case: flags must not cite company policy (nothing in the context mentions one).
      ["no flag cites a policy", !any(result.suggestion.quality_flags, /polic(y|ies)/i)],
    ];
    for (const [label, pass] of checks) print(`${pass ? "PASS" : "FAIL"}  ${label}`);
    const failed = checks.filter(([, pass]) => !pass).map(([label]) => label);
    results.push({ title, passed: failed.length === 0, failed });
  }

  const passed = results.filter((r) => r.passed).length;
  print(`\n${"=".repeat(100)}\n${passed}/${results.length} passed`);
  for (const r of results.filter((r) => !r.passed)) print(`  FAILED ${r.title}: ${r.failed.join("; ")}`);
  print();

  expect(passed, "eval cases passed").toBe(results.length);
});
