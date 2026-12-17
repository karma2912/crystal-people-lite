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
| `npm test` | Unit tests (Vitest) |

## Environment

See `.env.example`. All variables are server-only and validated at startup by `src/lib/env.ts`.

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
- Next step with more time: a small evaluation set of example notes (vague notes, Hinglish, personal details, clear contradictions, mild negatives with a 3) run on every prompt change, so prompt edits are measured rather than spot-checked.
