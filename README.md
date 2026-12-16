# OUR SECRET TREASURE

A private romantic vintage nautical treasure-hunting web application crafted for two people — **Mie** (Player, iPhone-first) and **her partner** (Content Owner / Game Master).

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Framer Motion, React Router, Lucide Icons
- **Backend:** Supabase (PostgreSQL 17 with `FORCE ROW LEVEL SECURITY`, GoTrue Auth, PostgREST, Realtime, Private Storage)

## Local Installation & Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   ```bash
   cp .env.example .env.local
   ```
   Fill in your local Supabase URL, anon key, service-role key (from `npx supabase status`), and local seed passwords in `.env.local`. Never commit `.env.local`.

3. **Start local Supabase & apply migrations**
   ```bash
   npx supabase start
   npx supabase migration up --local
   ```
   All schema, RLS policies, RPCs, and `[DEMO]` seed data live in additive migrations under `supabase/migrations/`.

4. **Seed local Player & Game Master accounts**
   ```bash
   npm run db:seed-users
   ```

5. **Run the development server**
   ```bash
   npm run dev
   ```

## Development & Verification Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite dev server (`http://127.0.0.1:5173`, proxies `/supabase`) |
| `npm run validate:content` | Validate JSON content packages (schema, IDs, assets, solvability) |
| `npm run lint` | Run `oxlint` static analysis |
| `npm run typecheck` | Run TypeScript strict typecheck (`tsc -b --noEmit`) |
| `npm run build` | Build production bundle into `dist/` |
| `npm run verify:phase1` | Phase 1 Auth, FORCE RLS, Private Storage & Realtime checks |
| `npm run verify:phase2` | Phase 2 Game Engine, hints, fragments & persistence checks |
| `npm run verify:phase3` | Phase 3 Living World, Memory Crafting, zero-code swap & security checks |

## Project Documentation

- **[AGENTS.md](AGENTS.md)** — Multi-agent engineering rules, security constraints, and Git workflow.
- **[PROJECT_STATUS.md](PROJECT_STATUS.md)** — Primary handoff document (current phase, test results, next task).
- **[docs/PRODUCT_SPEC.md](docs/PRODUCT_SPEC.md)** — Locked product requirements and gameplay design.
- **[docs/ROADMAP.md](docs/ROADMAP.md)** — Phase 1–4 delivery roadmap.
- **[PHASE3_FINAL_AUDIT.md](PHASE3_FINAL_AUDIT.md)** — Latest security, performance, gameplay, and mobile audit.
- **[docs/CONTENT_IMPORT_FORMAT.md](docs/CONTENT_IMPORT_FORMAT.md)** — JSON schema v1.0.0 for zero-code puzzle & asset replacement.
- **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** — System architecture and database security model.
- **[docs/DEV_LOG.md](docs/DEV_LOG.md)** — Chronological development log.
