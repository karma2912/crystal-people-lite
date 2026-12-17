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
