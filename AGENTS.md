# OUR SECRET TREASURE — AI Agent & Phase Roadmap Guide

> **Read this file first.** It is the single source of truth for any AI coding agent (ChatGPT/Codex, Antigravity, Claude Code, Cursor, etc.) or engineer continuing work on **OUR SECRET TREASURE**.

---

## 1. Project Overview & Locked Product Requirements

**OUR SECRET TREASURE** is a private romantic vintage nautical treasure-hunting web app for two people:

- **Player:** Mie (iPhone-first mobile web experience, plus desktop).
- **Game Master:** Her partner (desktop & mobile control dashboard).
- **Aesthetic:** Premium vintage nautical adventure (inspired by *Sea of Thieves* world immersion — antique parchment, dark forest green, antique gold, sepia photography, brass compass, crimson wax seals, warm lantern glow, drifting sea fog). **Never** revert to generic SaaS cards or quiz forms.
- **Difficulty & Target Pacing:** Hard (~45 minutes target, no forced fail timer).
- **Access:** Private URL (`/hunt/:slug`) + passphrase.
- **Structure:** 3 Chapters → 12 Data-Driven Memory Crafting Trials → 3 Collectible Map Fragments → Interactive Map Assembly → Sealed Final Sanctuary → Secret Romantic Date Invitation (Phase 4).
- **Tech Stack:** React 19, TypeScript, Vite, Tailwind CSS v4, Framer Motion, Supabase (PostgreSQL 17 with `FORCE RLS`, GoTrue Auth, PostgREST, Realtime, Private Storage).

---

## 2. Phase Roadmap & Current Status

### Phase 1 — Foundation, Auth, Security & Realtime — ✅ COMPLETED (`39/39 PASS`)
- Project scaffolding, vintage nautical design system, and Supabase local stack.
- Private URL gate (`/hunt/:slug`) + passphrase authentication and role separation (`player` vs `game_master`).
- `FORCE RLS` vaults (`puzzle_secrets`, `game_session_secrets`, `treasure_locations`, `final_invitations`, `puzzle_hints`, `easter_eggs`, `gm_audit_logs`), role-escalation trigger defense, private Storage buckets (`memories`, `map-fragments`, `letters`), and live Supabase Realtime.
- Migration: `supabase/migrations/20261216000001_phase1_foundation.sql`.
- Verification: `npm run verify:phase1`.

### Phase 2 — Game Engine — ✅ COMPLETED (`44/44 PASS`)
- 3 Chapters (*The First Footprint*, *The Lost Memories*, *The Little Things*), 12 trials, progressive 3-tier hints, server-side `submit_puzzle_answer`, idempotent map fragment awards, persistent progress across refreshes/re-logins, and basic GM content management RPCs.
- Migrations: `20261216000002_phase2_game_engine.sql`, `20261216000003_phase2_workspace_debounce.sql`.
- Verification: `npm run verify:phase2`.

### Adventure UI Redesign — ✅ COMPLETED
- Replaced dashboard-style UI with 3 immersive environments: **Captain's Cabin** (`CaptainsCabinScene.tsx`), **Illustrated Nautical World Map** (`NauticalWorldMap.tsx`), and **Twilight Harbor Cove** (`ChapterPlayPage.tsx`), plus **Compass Nav Dock** (`CompassNavDock.tsx`) and synthesized Web Audio (`src/lib/sound.ts`).

### Phase 3 — Living World & Memory Crafting Engine + Final Audit — ✅ COMPLETED (`57/57 PASS`)
- **Living World:** Touch pan/pinch-to-zoom nautical map with normalized coordinates, 12 discoverable landmarks, authoritative fog-of-war, **Moving Treasure** mechanic (every valid wrong answer relocates the fictional treasure marker without touching real GM locations), 3 physical map fragments with Leather Satchel inspection, server-validated Map Assembly (`MapAssemblyModal.tsx`), **Sealed Final Sanctuary** (`final_invitations` remains 100% RLS-blocked), 5 optional hidden discovery types (`HiddenDiscoveryModal.tsx`), and deduplicated chronological Captain's Journal.
- **Memory Crafting Engine:** Non-verbal, point-and-click escape room (`MemoryCraftingWorkbench.tsx` + `CraftingArtGlyph.tsx`) supporting 5 composable primitives (`COLLECT`, `COMBINE`, `PLACE`, `SEQUENCE`, `CONNECT`) and multi-primitive trials (Trial 12: `COLLECT + COMBINE + PLACE`).
- **Data-Driven Content & Asset Registry:** `asset_registry` and `crafting_items` tables (direct Player `SELECT` blocked by RLS; scoped per-scene loading via `player_get_puzzle_workspace`), validated JSON content package format (`src/lib/contentPackage.ts`, `npm run validate:content`, `content/demo-package-v1.json`, `content/alt-demo-package-v1.json`, `docs/CONTENT_IMPORT_FORMAT.md`), and zero-code swap RPC (`gm_apply_crafting_puzzle_config`).
- **Final Audit Hardening:** Server-side `assert_crafting_action_valid` rejects forged/cross-scene/duplicate/incomplete payloads with zero relocation penalty; all 36 `[DEMO]` progressive hints aligned to crafting trials; `<MotionConfig reducedMotion="user">` enabled; `36px` mobile touch targets verified across `375×667`, `390×844`, `430×932`, and `1280×800` with zero horizontal overflow.
- Migrations: `20261216000004_phase3_living_world.sql`, `20261216000005_phase3_memory_crafting.sql`, `20261216000006_phase3_final_audit.sql`.
- Verification: `npm run verify:phase3` + full audit report in `PHASE3_FINAL_AUDIT.md`.

---

### Phase 4 — Final Sanctuary Reveal, Live GM Control Center & Personal Content Import — ⏳ NEXT (NOT STARTED)

Execute Phase 4 in this recommended order:

1. **Final Sanctuary Unlock & Secret Romantic Date Invitation Reveal**
   - Build the final server-validated sanctuary challenge / unlock gate (accessible **only** after all 3 chapters are completed and `final_map_assembled = true`).
   - Add an authoritative server-side unlock transition that sets `invitation_unlocked = true` (or GM-triggered release) so RLS exposes `final_invitations` **only** once legitimately unlocked.
   - Design a cinematic vintage parchment + wax-seal invitation reveal experience (date, time, venue, dress code, personal letter, RSVP/keepsake view) with zero prior leakage.
2. **Real-Time Game Master Live Control Center**
   - Extend `GameMasterDashboardPage.tsx` with live expedition telemetry (current chapter/trial, wrong attempts, fictional treasure spot, hints used, discovered landmarks/easter eggs).
   - Live GM interventions over Supabase Realtime: send romantic whispers/dispatches, approve/push custom hints, trigger hidden easter eggs/memories on demand, pause/resume or reset test sessions safely.
3. **Personal Content & Asset Import Workflow**
   - Build a GM import UI (or CLI + UI flow) using `validateContentPackage` + `gm_apply_crafting_puzzle_config` + private Supabase Storage uploads so the owner can replace all `[DEMO]` placeholder trials, hints, photos, audio memories, and final invitation details without editing source code.
4. **Phase 4 Verification, Physical iPhone Safari QA & Production Deployment**
   - Create `npm run verify:phase4` while preserving 100% of `verify:phase1` (39/39), `verify:phase2` (44/44), and `verify:phase3` (57/57).
   - Test on a physical iPhone Safari browser (gestures, safe areas, audio unlock, Realtime reconnect).
   - Deploy to production Supabase + hosting **only** with explicit owner approval and real credentials.

---

## 3. Non-Negotiable Engineering & Security Rules

1. **Additive Migrations Only:** Never reset or destructively alter existing migrations (`supabase/migrations/20261216000001`–`000006`). Always add new timestamped migrations.
2. **Single Unified Engine:** Extend `submit_puzzle_answer` and `player_get_puzzle_workspace`; do not create a parallel game engine.
3. **Server-Side Authority & Zero Leakage:**
   - Never expose `puzzle_secrets` (including `crafting_solution_json`), `final_invitations` (while sealed), `treasure_locations`, `game_session_secrets`, `gm_audit_logs`, or direct `crafting_items`/`asset_registry` tables to the Player.
   - Never trust client-supplied inventory, summaries, completion flags, or rewards.
   - Never commit `.env.local`, real personal memories, or real meeting venues into git without explicit owner approval.
4. **KISS, DRY, YAGNI:** Keep the bundle lean (currently `dist/` 2.1 MB, entry JS 163.6 KB Brotli) and keep Game Master code route-split from Player routes.

---

## 4. Quick Start & Verification Commands

```bash
# 1. Start local Supabase & apply migrations
npx supabase start
npx supabase migration up --local

# 2. Seed local demo users (requires .env.local — copy from .env.example)
npm run db:seed-users

# 3. Run dev server
npm run dev

# 4. Run full quality & regression gate (baseline: 140/140 PASS)
npm run validate:content
npm run lint
npm run typecheck
npm run build
npm run verify:phase1   # 39/39 PASS
npm run verify:phase2   # 44/44 PASS
npm run verify:phase3   # 57/57 PASS
```

---

## 5. Key Reference Files

- `PHASE3_FINAL_AUDIT.md` — Latest security, bundle, gameplay, and mobile audit report.
- `docs/CONTENT_IMPORT_FORMAT.md` — JSON schema v1.0.0 for zero-code puzzle/asset replacement.
- `docs/ARCHITECTURE.md` — System and database architecture overview.
- `docs/DEV_LOG.md` — Chronological development log.
- `src/components/game/MemoryCraftingWorkbench.tsx` — Reusable 5-primitive crafting UI.
- `src/hooks/useGameRealtime.ts` — Debounced, coalesced Realtime state hook.
