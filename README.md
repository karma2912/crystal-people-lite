# Crystal People (Lite)

Monthly performance check-ins for Crystal Group. Managers score team members (1–5) on Output Quality, Attendance and Teamwork with a written comment; employees see their own history as a timeline.

## Getting started

```bash
npm install
cp .env.example .env.local   # then fill in real values
npm run dev
```

Open http://localhost:3000.

## Database (Supabase)

In the Supabase dashboard, open **SQL Editor** and run these files in order, each as its own query:

1. `supabase/schema.sql`: tables, constraints, indexes, trigger, RLS (safe to re-run)
2. `supabase/seed.sql`: demo data; wipes and recreates it (safe to re-run)
3. `supabase/verify.sql`: optional read-only sanity checks

**Upgrading a database created before the growth summary?** Run `supabase/migration_002.sql` once (safe to re-run). It adds the translation columns and the summary cache key; a fresh setup from `schema.sql` already includes them.

RLS is enabled on every table with no policies: the app reads and writes only from the server with the secret key, so the public anon/publishable key can access nothing.

### Demo logins

Seed data only: **every user's PIN is `1234`**. Manager: Ananya Sen (Operations Manager). Employees: 20 warehouse staff reporting to her, with 6 months of review history; the current month is left unreviewed so the manager has work to do.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript (`tsc --noEmit`) |
| `npm test` | Unit tests (Vitest); never calls real APIs |
| `npm run eval:coach` | Manual evaluation of the AI coach on 6 fixed cases: **real Gemini calls** (one per case), reads context from Supabase, writes nothing |

## Environment

See `.env.example`. All variables are server-only and validated at startup by `src/lib/env.ts`.

## AI features

Two AI features, both server-side only (Gemini via `@google/genai`), both optional: without a key, or when Gemini is down, the app works fully and says the AI part is unavailable.

## AI Feedback Coach

On the review form, the manager writes rough notes and clicks **Improve with AI**. Gemini (via `@google/genai`, server-side only) suggests a clearer comment plus 1–2 goals, and flags mismatches between the scores and the notes. The manager decides: nothing changes until they click **Use this**, and reviews written that way are marked **AI-assisted** for the employee.

| Variable | Default | Notes |
| --- | --- | --- |
| `GEMINI_API_KEY` | none | Optional. Without it the coach shows "unavailable" and reviews still save. |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Primary. Flash-Lite, thinking off: fast, and a much larger free-tier daily quota than Flash. |
| `GEMINI_FALLBACK_MODEL` | `gemini-3.6-flash` | Used when the primary returns 429 (quota) or 503, or gives unusable output. Separate quota. |

Each call times out after 25 s; 5xx errors and timeouts get one retry, a 429 goes straight to the fallback, and the whole request is capped at 55 s. If both models fail, the manager sees "AI suggestions are unavailable right now — you can still write and save the review." Logs contain metadata only (model, path, latency), never notes or output.

### Known limitations

- The small model occasionally adds a mild extra consistency warning, for example flagging a few errors next to a 3/5 even though the prompt says that isn't a mismatch. The temperature is kept low (0.2) to reduce this. The manager stays in control: warnings are advice, and they can ignore one and save.
- The coach never judges the notes against the employee's job title: the supervisor knows the job better. The prompt says so, and a deterministic filter after the model answers drops any warning or flag that mentions the role or designation (the privacy flag is always kept).
- `npm run eval:coach` runs a small evaluation set on every prompt change, so prompt edits are measured rather than spot-checked: an unmentioned low score, notes that match a low score, Hinglish, personal details, a clear contradiction and vague notes. Each case is sent once and checked with simple keyword rules (PASS/FAIL per check, then e.g. "5/6 passed"). With more time: more cases, several runs per case to measure variance, and checking that no warning is a false alarm.

## AI Growth Summary and Hindi/Bengali reading

**Why:** the timeline shows raw monthly scores, but employees — many of them warehouse staff more comfortable in Hindi or Bengali — rarely connect the dots across months. A short, honest summary of what's improving, what's slipping and one thing to focus on turns history into a next step; reading it in their own language makes it actually understood.

**What the employee sees:** a "Your growth summary" card at the top of their page: a headline, *Improving*, *Needs attention*, *Focus next month* and *What your manager keeps mentioning*, labelled "AI-generated — based only on your manager's reviews". An English / हिन्दी / বাংলা toggle (English by default, their preferred language highlighted), and "Read in हिन्दी / বাংলা" on every timeline comment.

**How it works:**
- `POST /api/ai/growth-summary` (employee only, no input: always the session user). Fewer than 2 reviews → "Not enough history yet", no AI call.
- Only the manager's reviews go to the model (month, 3 scores, overall, comment). The employee's own responses are never sent: they can contain personal matters.
- Cached in `ai_summaries`, keyed by the number of reviews and the newest `reviews.updated_at`. A new or edited review regenerates it; otherwise every visit is served from the cache with no AI call. `updated_at` only moves when the manager's content changes (scores, comment), so acknowledgements and translations don't invalidate the cache.
- `POST /api/ai/translate` takes only `{ kind, reviewId?, lang }`. The server loads the text itself, checks it belongs to the session user, and caches the translation in the row's `translations` jsonb. Arbitrary text from the client is never translated. Saving a review clears its translations; regenerating a summary clears the summary's.
- Same reliability policy as the coach (fallback model, timeouts, temperature 0.2, metadata-only logs, including whether it was a cache hit). If generation fails but an older summary exists, that one is shown and marked as not refreshed.
