# PROJECT_STATUS.md — Primary Handoff Document

> **Single source of truth for current project state.** Updated at the end of every development session.

## 1. Current State

- **Current Phase:** Phase 3 — Living World & Memory Crafting Engine (**COMPLETE & AUDITED**)
- **Active Branch:** `main`
- **Latest Verified Commit:** Updated upon final handoff commit (see Git log; Phase 3 audit verified at `e886d21`)
- **Work In Progress:** None (clean handoff snapshot; Phase 4 not started)

## 2. Completed Functionality

- **Phase 1 (Foundation & Security):** Private URL gate (`/hunt/:slug`), passphrase auth, Player vs. Game Master roles, `FORCE RLS` secret vaults, role-escalation trigger, private Storage buckets (`memories`, `map-fragments`, `letters`), Supabase Realtime.
- **Phase 2 (Game Engine):** 3 Chapters, 12 trials, progressive 3-tier hints, server-side `submit_puzzle_answer`, idempotent map fragment awards, persistent progress, basic GM RPCs.
- **Adventure UI Redesign:** Captain's Cabin (`CaptainsCabinScene.tsx`), Illustrated Nautical World Map (`NauticalWorldMap.tsx`), Twilight Harbor Cove (`ChapterPlayPage.tsx`), Compass Nav Dock (`CompassNavDock.tsx`), synthesized Web Audio (`src/lib/sound.ts`).
- **Phase 3 (Living World & Memory Crafting Engine + Final Audit):**
  - Interactive pan/pinch-to-zoom map, 12 discoverable landmarks, authoritative fog-of-war, **Moving Treasure** relocation on every valid wrong answer, 3 physical fragments + Satchel inspection, server-validated Map Assembly (`MapAssemblyModal.tsx`), **Sealed Final Sanctuary** (`final_invitations` 100% RLS-blocked), 5 hidden discovery types (`HiddenDiscoveryModal.tsx`), deduplicated Captain's Journal.
  - Non-verbal point-and-click escape-room workbench (`MemoryCraftingWorkbench.tsx` + `CraftingArtGlyph.tsx`) supporting `COLLECT`, `COMBINE`, `PLACE`, `SEQUENCE`, `CONNECT`, and multi-primitive Trial 12 (`COLLECT + COMBINE + PLACE`).
  - Data-driven `asset_registry` + `crafting_items` (direct Player `SELECT` blocked; scoped per-scene RPC loading), server-side `assert_crafting_action_valid`, validated JSON content packages (`src/lib/contentPackage.ts`, `npm run validate:content`), and zero-code swap RPC (`gm_apply_crafting_puzzle_config`).
  - All 36 `[DEMO]` progressive hints aligned to crafting trials; `<MotionConfig reducedMotion="user">`; `36px` mobile touch targets; zero horizontal overflow across `375×667`, `390×844`, `430×932`, and `1280×800`.

## 3. Latest Actual Verification Results

| Check | Command | Result |
| --- | --- | --- |
| Content Package Validator | `npm run validate:content` | **PASS** |
| Linter (`oxlint`) | `npm run lint` | **PASS** (0 errors, 0 warnings) |
| TypeScript | `npm run typecheck` | **PASS** |
| Production Build | `npm run build` | **PASS** (`dist/` 2.1 MB, entry JS 631.8 KB raw / 163.6 KB Brotli) |
| Phase 1 Suite | `npm run verify:phase1` | **39 / 39 PASS** |
| Phase 2 Suite | `npm run verify:phase2` | **44 / 44 PASS** |
| Phase 3 Suite | `npm run verify:phase3` | **57 / 57 PASS** |
| **Total Automated Assertions** | — | **140 / 140 PASS** |

## 4. Known Issues, Limitations & Blockers

- **GitHub Remote URL Pending:** No remote URL has been configured yet (placeholder `[INSERT PRIVATE GITHUB REPOSITORY URL]` provided). Local `main` branch and annotated tag `phase3-verified` are ready to push once the private remote URL is provided.
- **Historical Local Demo Fallback Strings:** Commit `4ce6ee4` (`scripts/seed-users.ts`) contained two local-only demo fallback passwords (now removed from `HEAD` and replaced with required env vars). Never reuse those local demo passwords in production.
- **Placeholder `[DEMO]` Content:** All 12 crafting trials, 36 hints, 5 hidden discoveries, and 3 map fragments use clearly labeled `[DEMO]` placeholders until replaced via Phase 4 Content Studio.
- **Mobile Testing Scope:** Verified in headless Chromium mobile simulation (`375×667`, `390×844`, `430×932`); physical iPhone Safari verification is still recommended before live play.

## 5. Approved Next Task (Phase 4 — NOT STARTED)

Build **Phase 4: Lightweight Private Content Studio & Final Sanctuary Invitation Reveal** on a new `feature/phase4-content-studio` branch:
1. Lightweight private Content Studio (extending `GameMasterDashboardPage.tsx`) for replacing `[DEMO]` items, artwork (private Storage uploads), recipes, hints, hidden discoveries, and final invitation details via validated JSON/config without editing gameplay source code.
2. Final Sanctuary unlock flow & cinematic romantic date invitation reveal (accessible only after all 3 chapters are completed and `final_map_assembled = true`; player experience remains 100% independent of admin availability).
3. Phase 4 verification suite (`npm run verify:phase4`) preserving 140/140 Phase 1–3 tests.

## 6. Relevant Source Files & Migrations

- **Core Frontend:** `src/App.tsx`, `src/pages/PlayerExpeditionPage.tsx`, `src/pages/ChapterPlayPage.tsx`, `src/pages/GameMasterDashboardPage.tsx`, `src/components/game/MemoryCraftingWorkbench.tsx`, `src/components/game/CraftingArtGlyph.tsx`, `src/components/game/PuzzleRenderer.tsx`, `src/components/game/MapAssemblyModal.tsx`, `src/components/game/HiddenDiscoveryModal.tsx`, `src/components/world/NauticalWorldMap.tsx`, `src/components/world/JournalAndSatchelDrawers.tsx`, `src/hooks/useGameRealtime.ts`, `src/lib/contentPackage.ts`.
- **Database Migrations (additive, in order):**
  1. `supabase/migrations/20261216000001_phase1_foundation.sql`
  2. `supabase/migrations/20261216000002_phase2_game_engine.sql`
  3. `supabase/migrations/20261216000003_phase2_workspace_debounce.sql`
  4. `supabase/migrations/20261216000004_phase3_living_world.sql`
  5. `supabase/migrations/20261216000005_phase3_memory_crafting.sql`
  6. `supabase/migrations/20261216000006_phase3_final_audit.sql`

## 7. Explicit Stop Conditions

- **Do NOT** start Phase 4 until explicitly instructed by the owner.
- **Do NOT** expose `final_invitations` while the Final Sanctuary is sealed.
- **Do NOT** reset or destructively modify existing migrations or production data.
- **Do NOT** build an elaborate real-time Game Master control center that makes player progress depend on admin availability.
- **Do NOT** deploy publicly without explicit owner approval.
