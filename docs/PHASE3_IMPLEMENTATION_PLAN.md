# OUR SECRET TREASURE — Phase 3 Implementation Plan
## THE LIVING WORLD: Interactive Nautical Exploration, Moving Treasure & Map Fragment Assembly

---

## 1. Pre-Implementation Repository Audit

### 1.1 Documentation & Baseline Verified
- Inspected `docs/ARCHITECTURE.md`, `docs/DEVELOPMENT_PLAN.md`, `docs/VISUAL_REDESIGN_PLAN.md`, `docs/DEV_LOG.md`, and `supabase/migrations/20261216000001–000003`.
- Note: `AGENTS.md`, `PRODUCT_SPEC.md`, and `IMPLEMENTATION_PLAN.md` remain absent from the repository; `DEVELOPMENT_PLAN.md`, `ARCHITECTURE.md`, `VISUAL_REDESIGN_PLAN.md`, and the approved Phase 3 brief serve as the authoritative specification.
- Reproduced baseline checks before editing: `oxlint` (0 errors/warnings), `tsc -b --noEmit` (PASS), `vite build` (PASS), `verify:phase1` (39/39 PASS), `verify:phase2` (44/44 PASS).

### 1.2 Feature Inventory Audit
| Area | Status Before Phase 3 | Phase 3 Extension Plan |
| :--- | :--- | :--- |
| **Captain's Cabin & Private Gate** | Implemented (`PrivateGatePage.tsx`, `CaptainsCabinScene.tsx`, `AtmosphereLayer.tsx`) | Preserve; embed optional hidden discovery relic (*The Old Letter*) and dynamic Brass Compass bearing toward fictional treasure. |
| **Nautical World Map** | Partially implemented (`NauticalWorldMap.tsx` — static 3 islands + fog overlay) | Extend with pointer drag panning, mobile pinch-to-zoom, desktop zoom `+/−` & reset controls, normalized coordinate system (`0–100%`), 12 discoverable landmarks (4 per island) linked to trials/clues, animated travel route, and live fictional Moving Treasure marker. |
| **Dynamic Fog of War** | Partially implemented (locked vs active vs completed) | Extend with authoritative 6-state island progression (`undiscovered`, `locked`, `available`, `discovered`, `in_progress`, `completed`), smooth fog clearing transitions, and crimson/lighthouse completion marks. |
| **Moving Treasure Mechanic** | Schema stub only (`game_sessions.relocation_count`, `puzzle_attempts.triggered_relocation`) | Wire directly into existing `submit_puzzle_answer` RPC! Every valid incorrect answer atomically relocates the **fictional** chart treasure to a strictly different predefined map spot, records a `treasure_relocated` event + nautical whisper, persists across refreshes & tabs via Realtime, and rotates the Brass Compass needle. Never touches `treasure_locations` or `final_invitations`. |
| **Three Physical Map Fragments** | Implemented basic collection + modal (`FragmentAwardModal.tsx`, `map_fragments`) | Update titles to *Fragment I — The Beginning of Us*, *Fragment II — The Memories We Keep*, *Fragment III — The Little Things That Matter*; add full-size inspection modal inside the Leather Satchel with enlarged artwork, inscriptions, and silhouettes for uncollected pieces. |
| **Map Assembly & Sealed Sanctuary** | Not yet implemented (`game_sessions.final_map_assembled` unused) | Build dedicated Chart Table Map Assembly workbench (drag-and-drop + accessible tap-to-place + gentle snap + soundscape + golden illumination) validated server-side via `complete_map_assembly` RPC; illuminates route to the **Sealed Final Sanctuary** while keeping `invitation_unlocked = false` and `final_invitations` 100% RLS-blocked. |
| **Hidden Discoveries & Easter Eggs** | Table exists (`easter_eggs`) with 3 stub rows | Extend `easter_eggs` non-destructively to support 5 configurable discovery types (*The Old Letter*, *The Forgotten Photograph*, *The Bottle Message*, *The Secret Chest*, *The Golden Star*) placed across Cabin & Islands, server-gated via `discover_world_artifact` RPC (idempotent, chapter-gated, demo-labeled, private media protected). |
| **Journal & Satchel Evolution** | Basic drawers (`JournalAndSatchelDrawers.tsx`) | Evolve Journal to display chronological nautical logbook entries for all 8 world events + Lantern Whispers; organize Satchel into Map Fragments (inspectable + Launch Assembly CTA when 3/3), Discovered Letters, Memory Artifacts, Collected Clues, and the Sealed Final Sanctuary relic. |

---

## 2. Additive Database & Security Architecture (Non-Destructive)

Migration file: `supabase/migrations/20261216000004_phase3_living_world.sql` (applied via `supabase migration up --local` — **no database reset**).

1. **`game_sessions` additive columns**:
   - `fictional_treasure_spot_id text NOT NULL DEFAULT 'lantern_shoals'`
   - `fictional_treasure_label text NOT NULL DEFAULT 'Lantern Shoals'`
   - `fictional_treasure_x numeric NOT NULL DEFAULT 32`
   - `fictional_treasure_y numeric NOT NULL DEFAULT 66`
   - `fictional_treasure_whisper text NOT NULL DEFAULT 'The brass needle hums softly toward Lantern Shoals.'`
   - `map_assembled_at timestamptz`
2. **`fictional_treasure_spots` (player-safe predefined chart coordinates)** — 6 fictional archipelago coordinates strictly within map bounds (`x: 15..85`, `y: 22..78`), completely separate from GM-only `treasure_locations`.
3. **`world_landmarks` + `player_landmark_discoveries`** — 12 normalized-coordinate landmarks (4 per island) linking naturally to the 12 existing trials and island lore; idempotent discovery via `discover_world_landmark(p_landmark_key)` RPC.
4. **`easter_eggs` additive columns** — `discovery_type`, `environment_zone`, `required_chapter_number`, `map_x`, `map_y`, `media_type`, `is_active`, plus idempotent upsert of the 5 clearly-labeled `[DEMO]` discovery artifacts and `discover_world_artifact(p_trigger_code)` RPC.
5. **`map_fragments` metadata alignment** — Update fragment titles to the locked Phase 3 titles (`Fragment I — The Beginning of Us`, `Fragment II — The Memories We Keep`, `Fragment III — The Little Things That Matter`) and add `place_map_fragment` + `complete_map_assembly` `SECURITY DEFINER` RPCs (requiring all 3 collected fragments, never setting `invitation_unlocked = true`).
6. **`submit_puzzle_answer` extension** — On every genuine wrong answer (excluding invalid/empty/locked/already-solved requests), atomically selects a new `fictional_treasure_spots` row with `spot_key <> current_spot`, updates `game_sessions`, increments `relocation_count`, sets `puzzle_attempts.triggered_relocation = true`, logs a `treasure_relocated` event in `game_events`, and returns the new fictional spot + nautical whisper.
7. **Security Invariants Preserved**:
   - `FORCE ROW LEVEL SECURITY` on all new & existing tables.
   - `puzzle_secrets`, `game_session_secrets`, `treasure_locations`, `gm_audit_logs`, and `final_invitations` remain **0-row inaccessible** to the Player (even after completing Map Assembly!).
   - Undiscovered `easter_eggs` remain hidden from direct `SELECT` by Player via RLS; `player_get_available_discoveries` returns only safe beacon metadata (key, zone, coordinates, discovered flag) without leaking undiscovered story text or private media paths.

---

## 3. Regression Risk Mitigation
- Preserve all existing DOM IDs tested in Phase 1 & Phase 2 (`#player-password-input`, `#unseal-expedition-btn`, `#enter-expedition-btn`, `#map-island-1..3`, `#open-chapter-1..3-link`, `#mc-option-*`, `#puzzle-text-answer-input`, `#puzzle-submit-btn`, `#fragment-award-modal`, `#nav-satchel-btn`, `#nav-journal-btn`, `#gm-*`).
- Update `gm_update_session_status(..., 'sealed')` to cleanly reset Phase 3 state (`fictional_treasure_spot_id`, `map_assembled_at`, `player_landmark_discoveries`, `easter_eggs`, `map_fragments.placed_*`) so automated verification suites and GM resets stay deterministic.
- Verify `verify:phase1` (39/39), `verify:phase2` (44/44), new `verify:phase3`, `oxlint`, `tsc`, `vite build`, and live 6-viewport mobile/desktop walkthroughs.

---

## 4. Final Scope Update — LIVING WORLD & MEMORY CRAFTING ENGINE

### 4.1 Gameplay Evolution
- Evolve all 12 primary trials from quiz/form-based inputs into a **non-verbal, point-and-click romantic escape room** while preserving the existing `submit_puzzle_answer` RPC, Phase 1 security, Phase 2 regression compatibility, and Phase 3 Living World features.
- Support five reusable, composable interaction primitives inside a single data-driven workbench (`MemoryCraftingWorkbench.tsx`):
  1. `COLLECT` — Discover and gather hidden objects from the illustrated scene into the player's crafting tray.
  2. `COMBINE` — Combine gathered ingredients into a crafted memory relic (e.g. `coffee_beans` + `hot_water` + `empty_cup` → `brewed_coffee`, `water_bucket` + `beach_sand` + `seashell` → `ocean_memory`, optical parts → `telescope_memory`).
  3. `SEQUENCE` — Activate or arrange discovered symbols/objects in chronological order.
  4. `PLACE` — Place collected items onto target environmental slots.
  5. `CONNECT` — Link corresponding nautical symbols/objects into pairs.
- Multiple primitives may be combined within a single puzzle configuration (e.g. `COLLECT + COMBINE + PLACE`).

### 4.2 Data-Driven Schema & Asset Registry (`20261216000005_phase3_memory_crafting.sql`)
- `public.asset_registry`: Reusable asset table (`asset_id`, `asset_type`, `url`, `glyph_key`, `alt_text`, `is_demo`) allowing PNG/WebP/photo/audio replacement without code edits. Only assets referenced by the active puzzle are returned by `player_get_puzzle_workspace`.
- `public.crafting_items`: Stable `item_id` definitions decoupled from display names and image paths.
- `public.puzzles.crafting_config_json`: Public scene/object/slot configuration (zero solution data).
- `public.puzzle_secrets.crafting_solution_json`: Server-only authoritative recipes, sequences, placements, and connections (`FORCE RLS`, zero Player access).
- `public.submit_puzzle_answer`: Extended with optional `p_crafting_action jsonb DEFAULT NULL` (backward-compatible with Phase 2). Wrong committed crafting actions trigger the existing Moving Treasure relocation; no network calls fire during drag/pointer movement.
- `public.gm_apply_crafting_puzzle_config`: GM-only RPC to swap a puzzle's crafting configuration, items, assets, and server-only recipe without touching application code.

### 4.3 Validated JSON Content Import Format
- Versioned JSON schema (`schema_version: "1.0.0"`), stable IDs, reference validation, missing-asset checks, and recipe solvability verification implemented in `src/lib/contentPackage.ts` with sample packages (`content/demo-package-v1.json`, `content/alt-demo-package-v1.json`) and documentation (`docs/CONTENT_IMPORT_FORMAT.md`).
