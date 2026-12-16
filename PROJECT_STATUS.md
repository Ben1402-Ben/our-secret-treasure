# PROJECT_STATUS.md — Primary Handoff Document

> **Single source of truth for current project state.** Updated at the end of every development session.

## 1. Current State

- **Current Phase:** Phase 6 — Final Sanctuary & Private Invitation (**COMPLETE & VERIFIED — Awaiting Owner Review**)
- **Active Branch:** `phase6/final-sanctuary` (local only — NOT pushed until owner approves)
- **Base Commit:** `33dcb9d` (`phase5/production-readiness`)
- **Work In Progress:** None (clean local Phase 6 snapshot ready for review)

## 2. Completed Functionality

- **Phase 1 (Foundation & Security):** Private URL gate (`/hunt/:slug`), passphrase auth, Player vs. Game Master roles, `FORCE RLS` secret vaults, role-escalation trigger, private Storage buckets (`memories`, `map-fragments`, `letters`), Supabase Realtime.
- **Phase 2 (Game Engine):** 3 Chapters, 12 trials, progressive 3-tier hints, server-side `submit_puzzle_answer`, idempotent map fragment awards, persistent progress, basic GM RPCs.
- **Adventure UI Redesign:** Captain's Cabin (`CaptainsCabinScene.tsx`), Illustrated Nautical World Map (`NauticalWorldMap.tsx`), Twilight Harbor Cove (`ChapterPlayPage.tsx`), Compass Nav Dock (`CompassNavDock.tsx`), synthesized Web Audio (`src/lib/sound.ts`).
- **Phase 3 (Living World & Memory Crafting Engine + Final Audit):** Interactive pan/pinch-to-zoom map, 12 discoverable landmarks, authoritative fog-of-war, Moving Treasure relocation, 3 physical fragments + Satchel, server-validated Map Assembly, 5 hidden discovery types, Captain's Journal, and data-driven Memory Crafting Engine (`COLLECT`, `COMBINE`, `PLACE`, `SEQUENCE`, `CONNECT`).
- **Phase 4 (Lightweight Private Content Studio & Per-Trial Rewards):** `/gm/content` Content Studio (Puzzles, Items & Recipes, Assets, World & Memories, Import/Export, Preview & Publish), per-trial private Letter/Picture rewards in weathered pirate wooden frame (`PirateRewardFrame.tsx`, Trial 1 Letter & Trial 2 Picture demo), video upload/import removed, active-session publication guard, 1-click restore.
- **Phase 5 (Production Readiness):** Brute-force rate limiting on `verify_hunt_access_slug` (`rpc_rate_limits`), optional audio + reduced-motion haptics, private staging release guide (`docs/PRODUCTION_RELEASE_GUIDE.md`), release checklist (`PHASE5_RELEASE_CHECKLIST.md`).
- **Phase 6 (Final Sanctuary & Private Invitation):**
  - Server-enforced `player_open_final_sanctuary` RPC (requires 12/12 solved trials, 3/3 collected fragments, `final_map_assembled = true`, and `is_released = true`; serialized `FOR UPDATE` for safe concurrent calls; idempotent `sanctuary_opened` journal logging).
  - Wax-sealed private invitation presented inside weathered pirate wooden frame (`FinalInvitationCard.tsx`) via `MapAssemblyModal.tsx`, with persistent revisit after page reload or fresh sign-in without replaying.
  - Private Storage RLS predicate `player_can_read_invitation_image` guarding attached invitation pictures (`PNG`/`JPEG`/`WebP` only; video rejected).
  - Owner Content Studio `Final Invitation` tab (`InvitationStudioPanel.tsx`) with draft isolation, live isolated Owner Preview (never unlocks for Mie), Fictional Demo vs. Real mode toggle, and distinct explicit release confirmation (`p_confirm_release = true`).
  - Fictional demo invitation seeded and kept **disabled** (`is_released = false`) by default.

## 3. Latest Actual Verification Results

| Check | Command | Result |
| --- | --- | --- |
| Content Package Validator | `npm run validate:content` | **PASS** |
| Linter (`oxlint`) | `npm run lint` | **PASS** (0 errors, 0 warnings) |
| TypeScript | `npm run typecheck` | **PASS** |
| Production Build | `npm run build` | **PASS** |
| Phase 1 Suite | `npm run verify:phase1` | **39 / 39 PASS** |
| Phase 2 Suite | `npm run verify:phase2` | **44 / 44 PASS** |
| Phase 3 Suite | `npm run verify:phase3` | **57 / 57 PASS** |
| Phase 4 Suite | `npm run verify:phase4` | **24 / 24 PASS** |
| Phase 5 Suite | `npm run verify:phase5` | **10 / 10 PASS** |
| Phase 6 Suite | `npm run verify:phase6` | **14 / 14 PASS** |
| **Total Automated Assertions** | — | **188 / 188 PASS** |

## 4. Known Limitations & Pre-Release Items

- **Physical iPhone Safari Not Tested:** Mobile walkthrough (`390×844`) was verified in emulated Chromium with 0px horizontal overflow and 0 console errors; physical iPhone Safari verification should be done on a real device before live play.
- **Placeholder `[DEMO]` Content:** All 12 trials, rewards, and the Final Sanctuary invitation currently use fictional demo content (`is_released = false`). Real personal memories and the real invitation should only be entered by the owner via `/gm/content` when ready.
- **Local Branch Only:** `phase6/final-sanctuary` is kept local awaiting explicit owner approval to push to GitHub (`https://github.com/Ben1402-Ben/our-secret-treasure`) or deploy.

## 5. Relevant Phase 6 Source Files & Migrations

- **Frontend:** `src/components/game/FinalInvitationCard.tsx`, `src/components/world/MapAssemblyModal.tsx`, `src/components/world/NauticalWorldMap.tsx`, `src/components/gm/InvitationStudioPanel.tsx`, `src/components/gm/ContentStudio.tsx`, `src/types/database.ts`.
- **Verification:** `scripts/verify-phase6.ts`, `PHASE6_VERIFICATION_REPORT.md`.
- **Migrations (Additive):**
  - `supabase/migrations/20261216000012_phase6_final_sanctuary.sql`
  - `supabase/migrations/20261216000013_phase6_sanctuary_event_type.sql`
