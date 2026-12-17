@AGENTS.md

# Crystal People (Lite)

Internal tool for Crystal Group (cold-chain logistics, Kolkata) to run monthly performance check-ins for 20 employees.

- **Manager**: scores each team member monthly (1–5) on Output Quality, Attendance and Teamwork, adds a written comment, submits the review.
- **Employee**: sees their own score history and manager feedback as a timeline.

## Stack

Next.js 16 (App Router, `src/`, Cache Components on) · TypeScript strict · Tailwind CSS v4 · shadcn/ui · Supabase Postgres via `@supabase/supabase-js` (sb_secret_ key) · Gemini via `@google/genai` (never `@google/generative-ai`) · Recharts · zod · jose (signed session cookies) · bcryptjs (PIN hashing) · Vitest · deployed on Vercel.

Next.js 16 renamed `middleware.ts` to `proxy.ts`. Check `node_modules/next/dist/docs/` before relying on older Next.js APIs.

## Layout

- `src/app/(auth)/login`, `src/app/manager`, `src/app/employee`, `src/app/api`: routes
- `src/lib/env.ts`: zod-validated server env (`getServerEnv()`); `supabase.ts`, `ai.ts`, `session.ts`, `auth.ts`, `data.ts`, `team-overview.ts`: server-only; `insights.ts`: pure rule-based flags (no I/O); `month.ts`, `scores.ts`, `validation.ts`: shared helpers and zod schemas; `utils.ts`: `cn`
- `src/app/actions/`: server actions (each calls `requireRole` itself)
- `src/components/ui`: shadcn components
- `supabase/schema.sql`, `supabase/seed.sql`: database; `scripts/`: one-off scripts; `docs/`: write-ups

## Rules

- All Supabase and Gemini calls happen server-side only (server components, server actions, route handlers). Any file touching secrets starts with `import "server-only"`.
- Never expose `SUPABASE_SECRET_KEY`, `GEMINI_API_KEY` or `SESSION_SECRET` to the client. No `NEXT_PUBLIC_` secrets.
- Never read, print, overwrite or commit `.env.local`.
- Validate every input with zod on the server. Check the session role on every server action and route handler, not just in the proxy/middleware.
- Employees can only ever access their own data: always query by the session user id, never by an id from the URL or request body.
- Prefer small, targeted edits over rewriting whole files.
- After each phase run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`, and fix all errors before committing.
- Commit at the end of each phase with a clear conventional commit message.
- Commit messages contain only the conventional commit message: no `Co-Authored-By` line and no "Generated with Claude Code" text.
