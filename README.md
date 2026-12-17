# Crystal People (Lite)

Monthly performance check-ins for Crystal Group. Managers score team members (1–5) on Output Quality, Attendance and Teamwork with a written comment; employees see their own history as a timeline.

## Getting started

```bash
npm install
cp .env.example .env.local   # then fill in real values
npm run dev
```

Open http://localhost:3000.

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
