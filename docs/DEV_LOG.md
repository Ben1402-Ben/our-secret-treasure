# Development Log — OUR SECRET TREASURE

## 2026-12-16 — Phase 1: Foundation, Security, Schema & Base Interfaces *(Complete)*

### Environment Inspection
- Verified clean workspace at `/home/antigravity`.
- Confirmed Node.js `v22.23.5`, npm `12.2.2`, Docker `29.10.0`, and Supabase CLI `3.6.0`.
- Started a real local Supabase stack (PostgreSQL 17, GoTrue Auth, PostgREST, Supabase Realtime, Private Supabase Storage, Kong Gateway) via Docker — zero mocked backend interactions.

### Completed Phase 1 Architecture & Features
1. **Project Initialization & Modular Structure** (`/home/antigravity/our-secret-treasure`):
   - Vite + React 19 + TypeScript + Tailwind CSS v4 + Framer Motion + React Router + Supabase JS v2.
   - Documentation suite: `docs/DEVELOPMENT_PLAN.md`, `docs/ARCHITECTURE.md`, `docs/DEV_LOG.md`, `README.md`.
2. **Vintage Design System & Heirloom Visual Assets**:
   - Antique parchment, dark forest velvet, antique brass/gold, crimson wax seal, and sepia ink tokens in `src/index.css`.
   - Bespoke generated heirloom artwork (`public/assets/compass.jpg`, `public/assets/wax-seal.jpg`, `public/assets/treasure-map.jpg`) and SVG compass favicon (`public/favicon.svg`).
   - Reusable vintage primitives: `ParchmentCard`, `WaxSealEmblem`, `BrassCompassBadge`, `OrnamentalDivider`, `HandwrittenLetter`.
3. **Production PostgreSQL Schema, RLS, Storage & Realtime** (`supabase/migrations/20261216000001_phase1_foundation.sql`):
   - 15 normalized tables covering the entire 3-chapter, 12-puzzle, 3-fragment, 3-tier-hint, wrong-answer relocation, Easter egg, live dispatch, audit log, and secret final invitation domain.
   - `FORCE ROW LEVEL SECURITY` enabled on every table.
   - Strict secret isolation: `puzzle_secrets`, `game_session_secrets`, `treasure_locations`, and `gm_audit_logs` have **zero** Player `SELECT` policies.
   - `final_invitations` is mathematically locked at the PostgreSQL RLS layer until `game_sessions.final_map_assembled = true AND game_sessions.invitation_unlocked = true`.
   - `puzzle_hints` only reveals hints unlocked in `player_hint_unlocks`; `easter_eggs` only reveals discovered records.
   - Role escalation blocked via `BEFORE UPDATE` trigger `prevent_profile_role_escalation` on `public.profiles`.
   - Three private (`public = false`) Supabase Storage buckets (`memories`, `map-fragments`, `letters`) with scoped RLS policies.
   - Supabase Realtime enabled strictly on player-safe tables (`game_sessions`, `chapters`, `puzzles`, `map_fragments`, `player_hint_unlocks`, `gm_dispatches`, `easter_eggs`).
4. **Authentication, Roles & Interfaces**:
   - Private URL + Password gate (`/`, `/hunt/:slug`) verified via `SECURITY DEFINER` RPC `verify_hunt_access_slug` + GoTrue password auth.
   - Dedicated Game Master login (`/gm/login`) with `game_master` role check.
   - Role-enforced route guard (`ProtectedRoute`).
   - iPhone-first Player Expedition Hub (`/expedition`) with handwritten welcome letter, live status banner, 3 chapters folio, map fragment satchel, and Realtime whispers.
   - Desktop & mobile Game Master Command Ledger (`/gm`) with real-time session controls (`Break Seal & Start`, `Pause`, `Reset to Sealed`, `Toggle Hints`), Private URL copier, Live Whisper broadcaster, and RLS-protected GM Secret Vault preview.

### Verification Results & Issues Caught/Resolved
- **Automated Backend/Security Suite (`npm run verify:phase1`)**: **39 / 39 passed** (anon isolation, private slug RPC, wrong password rejection, Player & GM login, strict RLS zero-leakage across all 7 secret/locked tables, role-escalation trigger denial, GM RPC denial for Player, private Storage buckets, live Realtime broadcast GM → Player).
- **Issues Caught & Fixed During Live Testing**:
  1. Explicitly synced `supabase.realtime.setAuth(access_token)` before subscribing to RLS-protected `postgres_changes` channels so Realtime delivers authenticated CDC events reliably.
  2. Added Vite same-origin `/supabase` HTTP + WebSocket proxy in `vite.config.ts` and dynamic relative-URL resolution in `src/lib/supabase.ts` to eliminate local/preview CORS errors while keeping cloud Supabase URLs drop-in compatible.
  3. Added `/favicon.svg` to eliminate browser 404 warnings and refined `#unseal-expedition-btn` typography to stay single-line at 390px iPhone viewport width.
  4. Reused already-verified private slug metadata on login submit to eliminate a redundant RPC roundtrip.
- **Live Browser Verification (iPhone `390×844` + Desktop `1280×800`)**: **All checks passed** with zero console errors, zero horizontal overflow, verified Player `/gm` redirect guard, verified zero secret leakage in DOM, and verified live GM `SEALED → ACTIVE → SEALED` state transitions.

### Remaining Scope (Scheduled for Subsequent Phases)
- **Phase 2**: Interactive 12-puzzle solving engine, server-side answer verification RPC, 3-tier hint unlock timers & GM overrides, and automatic/manual wrong-answer treasure relocation.
- **Phase 3**: Map fragment unlock ceremonies, Supabase Storage media upload/signed-URL gallery, Easter Egg discovery triggers, and GM content editor.
- **Phase 4**: Touch-friendly final map assembly workbench and wax-sealed secret date invitation reveal + live RSVP.
- **Phase 5**: Rate limiting, audio/haptic polish, and production Supabase Cloud + hosting deployment.

---

## 2026-12-16 — Phase 2: Game Engine, Server Validation, Progressive Hints, Fragments & GM Content Manager *(Complete)*

### Database Migrations & Seed Updates
- Added [`supabase/migrations/20261216000002_phase2_game_engine.sql`](../supabase/migrations/20261216000002_phase2_game_engine.sql):
  - Extended existing `chapters` (`theme`, `description`, `is_active`), `puzzles` (all 6 types `MULTIPLE_CHOICE`, `TEXT_INPUT`, `IMAGE_QUESTION`, `LOGIC_PUZZLE`, `TIMELINE_ORDER`, `PERSONAL_MEMORY`, `story_intro`, `instructions`, `difficulty`, `points`, `media_url`, `media_caption`, `options_json`, `wrong_feedback`, `decoy_clue`, `success_feedback`, `unlock_requirement`, `is_active`), `puzzle_secrets` (`correct_option_id`, `expected_order`), `puzzle_hints` (`is_active`, `created_by_gm`), and `puzzle_attempts` (`submitted_payload`, `feedback_shown`).
  - Added `player_progress` and `game_events` with `FORCE ROW LEVEL SECURITY` and Realtime publication.
  - Created authoritative `SECURITY DEFINER` RPCs: `normalize_puzzle_answer`, `player_enter_expedition`, `player_get_puzzle_workspace`, `submit_puzzle_answer`, `request_puzzle_hint`, `gm_get_puzzle_admin_bundle`, `gm_update_chapter`, `gm_update_puzzle_and_secret`, `gm_upsert_puzzle_hint`, and `gm_reorder_chapter_puzzles` (with deferrable unique constraints).
- Added [`supabase/migrations/20261216000003_phase2_workspace_debounce.sql`](../supabase/migrations/20261216000003_phase2_workspace_debounce.sql) to debounce `last_active_at` writes inside `player_get_puzzle_workspace` (60s window), eliminating Realtime feedback cascades.
- Updated [`supabase/seed.sql`](../supabase/seed.sql) with the 3 Phase 2 Chapters (**Chapter 1: The First Footprint**, **Chapter 2: The Lost Memories**, **Chapter 3: The Little Things**) and 12 clearly labeled editable-placeholder puzzles covering all 6 puzzle types + 36 progressive hints + 3 unique Map Fragments.

### Frontend & UI Modules Added
- [`src/components/game/PuzzleRenderer.tsx`](../src/components/game/PuzzleRenderer.tsx): Single reusable puzzle engine for all 6 puzzle types, sepia media framing, touch-friendly iPhone timeline reordering, wrong-answer & narrative decoy clue feedback, and attempt ledger.
- [`src/components/game/ProgressiveHintsPanel.tsx`](../src/components/game/ProgressiveHintsPanel.tsx): 3-tier progressive hint UI enforcing Level 1 → Level 2 → Level 3 ordering.
- [`src/components/game/FragmentAwardModal.tsx`](../src/components/game/FragmentAwardModal.tsx): Heirloom Framer Motion reward ceremony for Fragments 1–3.
- [`src/pages/ChapterPlayPage.tsx`](../src/pages/ChapterPlayPage.tsx): iPhone-first chapter & 4-trial gameplay screen with locked-chapter guard and live workspace loading.
- [`src/components/gm/GmContentManager.tsx`](../src/components/gm/GmContentManager.tsx): Authorized GM Content, Server-Only Answer Key, Puzzle Reorder, and 3-Tier Hints editor integrated into `GameMasterDashboardPage`.

### Bugs Caught & Fixed During Live E2E Testing
1. **Realtime Feedback Remount Loop**: Fixed `ChapterPlayPage` effect dependency on object reference `chapter` -> primitive `chapterId`/`chapterStatus`, kept `PuzzleRenderer` mounted across refreshes, and debounced `last_active_at` writes in `player_get_puzzle_workspace`.
2. **Transient 406 on Profiles Query**: Switched `AuthContext.loadProfile` from `.single()` to `.maybeSingle()`, eliminating HTTP `406` during auth transitions.
3. **Zero Seed Literals in Client Bundle**: Sanitized GM input placeholders so production `dist/` grep scan returns 100% clean.

### Verification Results
- `npm run lint` (`oxlint`): **0 errors, 0 warnings** (26 files, 116 rules).
- `npm run typecheck` & `npm run build`: **PASS**.
- `npm run verify:phase1`: **39 / 39 PASS** (zero Phase 1 regressions).
- `npm run verify:phase2`: **44 / 44 PASS** (all 13 required Phase 2 test scenarios passed).
- Live Browser E2E (iPhone `390×844` + Desktop `1280×800`): **ALL PASS**, zero console errors, zero horizontal overflow.

---

## 2026-12-16 — Visual Direction Overhaul: Immersive Nautical Adventure World *(Complete — Still at Phase 2)*

### Architectural & Visual Transformation
- Replaced generic SaaS dashboard cards, KPI strips, and sticky app headers on the Player side with three bespoke Sea-of-Thieves-inspired romantic adventure environments (zero copyrighted assets; Game Master `/gm` kept practical and visually distinct):
  1. **The Voyage — Captain's Cabin Desk** (`PrivateGatePage.tsx`, `CaptainsCabinScene.tsx`): Full-bleed candlelit weathered oak ship desk (`/assets/cabin-desk.jpg`), flickering lantern vignette & floating embers (`AtmosphereLayer.tsx`), wax-sealed folded envelope & handwritten letter, and interactive desk artifacts (Inspect Compass, Lantern Whispers, Leather Satchel).
  2. **The World Map — Illustrated Nautical Archipelago** (`NauticalWorldMap.tsx`): Full-bleed hand-painted archipelago sea chart (`/assets/world-map.jpg`) with three distinct illustrated islands aligned to Chapters 1–3, dotted golden sea route, animated drifting sea-fog covering locked islands that clears upon completion, and an above-the-fold parchment Island Scroll Banner.
  3. **The Discovery — Context-Specific Tactile Puzzle Artifacts & Sound** (`ChapterPlayPage.tsx`, `PuzzleRenderer.tsx`, `ProgressiveHintsPanel.tsx`, `FragmentAwardModal.tsx`, `src/lib/sound.ts`):
     - `MULTIPLE_CHOICE` → Illustrated Nautical Medallion Plaques.
     - `TEXT_INPUT` → Wax-Sealed Handwritten Note with ink baseline input.
     - `IMAGE_QUESTION` → Museum Archival Photograph Plate.
     - `LOGIC_PUZZLE` → Dark Obsidian & Brass Cipher Tablet.
     - `PERSONAL_MEMORY` → Tilted Sepia Keepsake Postcard (`/assets/sepia-keepsake.jpg`).
     - `TIMELINE_ORDER` → Draggable Torn Diary Slips on Hemp Rope (`Framer Motion Reorder` + touch Up/Down pins).
     - Synthesized Web Audio soundscape (parchment rustle, brass clicks, wrong-answer knock, discovery chord, fragment fanfare) with persistent mute toggle.
- Replaced top SaaS navigation with a minimal floating timber & brass **Compass Navigation Dock** (`CompassNavDock.tsx`: Cabin • Chart • Journal • Satchel) and stitched-parchment **Journal & Satchel Drawers** (`JournalAndSatchelDrawers.tsx`).

### Verification & Polish Applied After Live Desktop + iPhone Walkthrough
- Fixed Trial solve advance race in `ChapterPlayPage.tsx` (pinning solved trial state so players enjoy the Discovery Unsealed banner and advance cleanly).
- Refined `NauticalWorldMap.tsx` above-the-fold framing (`sm:max-h-[52vh]`) and centered the pulsing golden beacon ring concentrically around the island medallion.
- Added `whitespace-nowrap` compact mobile label (`Chart`) on the island back link so 390px iPhone headers stay single-line.
- Confirmed `oxlint` (0 errors, 0 warnings), `typecheck` (0 errors), `vite build` (clean), `verify:phase2` (44/44 PASS), `verify:phase1` (39/39 PASS), and Desktop (`1280×800`) + iPhone (`390×844`) browser verification (0 console errors, 0 horizontal overflow).

---

## 2026-12-16 — Phase 3: THE LIVING WORLD (Interactive World Map, Moving Treasure, Map Assembly & Hidden Discoveries) *(Complete)*

- Applied non-destructive migration [`20261216000004_phase3_living_world.sql`](../supabase/migrations/20261216000004_phase3_living_world.sql) via `supabase migration up --local` (zero DB reset).
- Implemented pan/zoom/pinch-to-zoom Living Nautical World Map with 12 discoverable landmarks, animated fictional Moving Treasure marker, 5 configurable hidden discovery artifacts, Leather Satchel enlarged fragment inspection, server-validated Map Assembly workbench, and Sealed Final Sanctuary reveal.
- Post-walkthrough polish: elevated landmark pins to `z-25` to eliminate Island I label occlusion, set `AnimatePresence mode="wait"` on wrong-answer relocation alerts, and removed the 14-item truncation cap in Captain's Journal.
- Automated verification: `oxlint` (0 errors, 0 warnings), `typecheck` (PASS), `vite build` (PASS), `dist/` secret scan (CLEAN), `verify:phase3` (38/38 PASS), `verify:phase2` (44/44 PASS), `verify:phase1` (39/39 PASS), and full 25-step + 6-viewport live browser walkthrough (PASS, 0 console errors, 0 overflow).

## 2026-12-16 — Phase 3 Final Scope Update: Living World & Memory Crafting Engine
- Applied additive migration `20261216000005_phase3_memory_crafting.sql` (`asset_registry`, `crafting_items`, `puzzles.crafting_config_json`, server-only `puzzle_secrets.crafting_solution_json`, scoped `player_get_puzzle_workspace`, unified `submit_puzzle_answer`, and GM-only `gm_apply_crafting_puzzle_config`).
- Built reusable point-and-click `MemoryCraftingWorkbench.tsx` and `CraftingArtGlyph.tsx` supporting `COLLECT`, `COMBINE`, `PLACE`, `SEQUENCE`, `CONNECT`, and multi-primitive Trial 12 (`COLLECT + COMBINE + PLACE`).
- Added validated JSON content package schema (`src/lib/contentPackage.ts`), CLI validator (`npm run validate:content`), sample packages (`content/demo-package-v1.json`, `content/alt-demo-package-v1.json`), and `docs/CONTENT_IMPORT_FORMAT.md`.
- Extended `verify:phase3` to 51/51 PASS including Mandatory Acceptance Test #7 (zero-code content swap Coffee → Botanical Sachet → restored). Total suite: 134/134 PASS.
- Completed live Desktop (`1280×800`) and iPhone (`390×844`) browser walkthroughs with real screenshots and zero console errors or horizontal overflow.

## 2026-12-16 — Phase 3 Final Audit & Optimization Gate
- Applied additive migration `20261216000006_phase3_final_audit.sql`: added `assert_crafting_action_valid` inside `submit_puzzle_answer` (rejects forged/cross-scene/duplicate/incomplete payloads with zero relocation penalty, ignores client `summary`), dropped direct Player `SELECT` on `crafting_items` and `asset_registry`, and aligned all 36 `[DEMO]` progressive hints with the 12 Memory Crafting trials.
- Added `<MotionConfig reducedMotion="user">` in `src/App.tsx` and increased mobile satchel button touch targets (`min-h-[36px]`) in `MemoryCraftingWorkbench.tsx`.
- Expanded `verify:phase3` to **57/57 PASS** (**140/140** total across Phases 1–3) and verified zero horizontal overflow across `375×667`, `390×844`, `430×932`, and `1280×800`. Documented full evidence in `PHASE3_FINAL_AUDIT.md`.
