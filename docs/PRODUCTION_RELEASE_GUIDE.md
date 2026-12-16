# Production Release & Private Staging Guide

**OUR SECRET TREASURE** — Operational Runbook (Phase 5 Production Readiness)

---

## 1. Environment Variables

Copy `.env.example` to `.env.local` (local/staging) or configure secret environment variables in your hosting provider (production). **Never** commit `.env.local` or expose `SUPABASE_SERVICE_ROLE_KEY` with a `VITE_` prefix.

| Variable | Scope | Description |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Client-safe | Supabase project URL (`https://<project-ref>.supabase.co` in production; `/supabase` via Vite proxy in local dev) |
| `VITE_SUPABASE_ANON_KEY` | Client-safe | Supabase publishable/anon key |
| `SUPABASE_URL` | Server/CLI scripts only | Direct Supabase URL for `seed-users.ts` and verification scripts |
| `SUPABASE_SERVICE_ROLE_KEY` | Server/CLI scripts only | Admin key used **only** by `npm run db:seed-users` — never in frontend |
| `SEED_PLAYER_EMAIL` | Seed script only | Player (Mie) Auth email |
| `SEED_PLAYER_PASSWORD` | Seed script only | Unique strong passphrase for Mie (rotate before production!) |
| `SEED_GM_EMAIL` | Seed script only | Owner/Admin Auth email |
| `SEED_GM_PASSWORD` | Seed script only | Unique strong password for Owner/Admin (rotate before production!) |
| `SEED_PRIVATE_SLUG` | Seed script only | Unique secret URL slug for `/hunt/<slug>` (rotate before production!) |

---

## 2. Additive Database Migrations (Order of Execution)

Apply all 11 additive migrations in timestamp order (`npx supabase db push` for linked production/staging, or `npx supabase migration up --local` locally):

1. `20261216000001_phase1_foundation.sql` — Core tables, roles, `FORCE RLS`, private Storage buckets (`memories`, `map-fragments`, `letters`).
2. `20261216000002_phase2_game_engine.sql` — 3 chapters, 12 trials, `submit_puzzle_answer`, 3-tier hints, fragments, GM RPCs.
3. `20261216000003_phase2_workspace_debounce.sql` — 60s `last_active_at` debounce.
4. `20261216000004_phase3_living_world.sql` — 12 landmarks, Moving Treasure spots, Map Assembly, 5 hidden discoveries.
5. `20261216000005_phase3_memory_crafting.sql` — `asset_registry`, `crafting_items`, 5 crafting primitives, scoped workspace loading.
6. `20261216000006_phase3_final_audit.sql` — `assert_crafting_action_valid`, closed direct Player `SELECT` on item/asset registries, aligned 36 hints.
7. `20261216000007_phase4_content_studio.sql` — `content_studio_state` (draft + 1-click rollback), GM export/publish/preview/delete RPCs.
8. `20261216000008_phase4_trial_rewards.sql` — Per-trial private letter/picture rewards (PNG/JPEG/WebP only; video removed) + Trial 1 & 2 demos.
9. `20261216000009_phase4_reward_storage_helper.sql` — `SECURITY DEFINER` Storage RLS predicate for solved trial reward images.
10. `20261216000010_phase5_production_hardening.sql` — `rpc_rate_limits` (`FORCE RLS`) + brute-force throttling on `verify_hunt_access_slug` (20 failed probes/60s).
11. `20261216000011_phase5_rate_limit_where_fix.sql` — `pg_safeupdate`-compliant `WHERE` clause in `gm_reset_rate_limits`.

---

## 3. Running a Private Staging Preview

```bash
# 1. Start local/staging Supabase & apply migrations
npx supabase start
npx supabase migration up --local

# 2. Seed staging accounts & Trial 2 demo picture
npm run db:seed-users

# 3. Build & serve production bundle locally for staging verification
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
```

- Player staging gate: `http://127.0.0.1:5173/hunt/<SEED_PRIVATE_SLUG>` (dev) or production staging URL.
- Owner Content Studio: `http://127.0.0.1:5173/gm/content`.

---

## 4. Backups & Restoration

- **Content Configuration Backup (JSON):** In `/gm/content` → **Import / Export** → **Download JSON Content Package**. Re-importable anytime via the same tab; excludes credentials, player progress, and final invitation.
- **1-Click Rollback:** Every atomic publish saves `previous_published_json` in `content_studio_state`. Use **Restore Previous Published Version** in `/gm/content` → **Preview & Publish**.
- **Full PostgreSQL Backup (Before Production Launch):**
  ```bash
  npx supabase db dump --local -f backup-$(date +%Y%m%d).sql
  # (Keep dump files outside git; *.dump and *.sql.gz are gitignored)
  ```
- **Private Storage Media Backup:** Download objects from private buckets `memories`, `map-fragments`, and `letters` via Supabase Dashboard or CLI before major content updates.

---

## 5. Pre-GitHub & Pre-Production Security Remediation

- **Historical Commit `4ce6ee4` (`scripts/seed-users.ts`):** Contained two local-dev demo fallback passwords (redacted here and removed from `HEAD`).
  - **Mandatory Action:** Generate brand-new, high-entropy passphrases and private URL slug for production.
  - **Optional (Requires Explicit Owner Approval):** Scrub commit `4ce6ee4` with `git filter-repo` before pushing to `https://github.com/Ben1402-Ben/our-secret-treasure` if you want zero trace of old local demo strings in Git history.
