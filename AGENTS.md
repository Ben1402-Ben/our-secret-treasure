# AGENTS.md — OUR SECRET TREASURE

> **Read `AGENTS.md` and `PROJECT_STATUS.md` before modifying any code.**  
> All AI coding agents (Antigravity, Codex, Claude Code, Cursor, etc.) MUST inspect existing implementations before creating new components, hooks, tables, or RPCs.

---

## 1. Project Purpose

**OUR SECRET TREASURE** is a private romantic vintage nautical treasure-hunting web application for two people — **Mie** (Player, iPhone-first mobile browser) and **her partner** (Game Master / Content Owner).

- **Creative Direction:** Premium vintage nautical adventure (*Sea of Thieves*-inspired world immersion: antique parchment, weathered oak, dark forest green, antique gold, sepia photography, brass compass, crimson wax seals, warm lantern glow, drifting sea fog). Never revert to generic SaaS cards or quiz forms.
- **Autonomy:** The entire player experience MUST be playable and solvable independently without requiring the administrator to be online.

## 2. Technology Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Framer Motion, React Router, Lucide Icons
- **Backend:** Supabase (PostgreSQL 17 with `FORCE ROW LEVEL SECURITY`, GoTrue Auth, PostgREST, Realtime, Private Storage)
- **Tooling:** `oxlint`, `tsc -b`, `tsx`

## 3. Repository Structure

```text
content/                 # Validated JSON content packages (demo + swap test)
docs/                    # Product spec, roadmap, architecture, import format, dev log
public/assets/           # Optimized vintage nautical artwork (lazy-loaded)
scripts/                 # Seed script, content validator, Phase 1-3 verification suites
src/
  components/auth/       # Role-based route protection
  components/game/       # MemoryCraftingWorkbench, CraftingArtGlyph, PuzzleRenderer, modals
  components/gm/         # Game Master-only components (route-split)
  components/vintage/    # Reusable parchment, brass compass, wax seal primitives
  components/world/      # Captain's Cabin, NauticalWorldMap, CompassNavDock, Journal/Satchel
  context/               # AuthContext
  hooks/                 # useGameRealtime (debounced, coalesced Realtime sync)
  lib/                   # supabase client, sound.ts (Web Audio), contentPackage.ts validator
  pages/                 # Route-split pages (PrivateGate, PlayerExpedition, ChapterPlay, GM)
  types/                 # Shared TypeScript interfaces
supabase/migrations/     # Additive, version-controlled SQL migrations (000001..000006)
```

## 4. Development & Verification Commands

```bash
# Local development
npm install
npx supabase start
npx supabase migration up --local
npm run db:seed-users        # Requires .env.local (see .env.example)
npm run dev                  # http://127.0.0.1:5173

# Mandatory verification gate before committing/merging
npm run validate:content     # JSON content package schema & solvability checks
npm run lint                 # oxlint (0 errors, 0 warnings)
npm run typecheck            # tsc -b --noEmit
npm run build                # Production bundle (dist/)
npm run verify:phase1        # Auth, FORCE RLS, role-escalation, Storage, Realtime (39/39)
npm run verify:phase2        # Game engine, hints, fragments, persistence (44/44)
npm run verify:phase3        # Living World, Memory Crafting, swap test, security (57/57)
```

## 5. Non-Negotiable Security Requirements

1. **Server-Side Authority:** All puzzle validation (`submit_puzzle_answer`), crafting shape checks (`assert_crafting_action_valid`), hint unlocks (`request_puzzle_hint`), fragment awards, map assembly (`place_map_fragment`, `complete_map_assembly`), and treasure relocation run server-side in PostgreSQL `SECURITY DEFINER` RPCs.
2. **Zero Secret Leakage:** Players must NEVER read `puzzle_secrets` (including `crafting_solution_json`), `game_session_secrets`, `treasure_locations`, `final_invitations` (while sealed), `puzzle_hints` (directly), `easter_eggs` (directly), `gm_audit_logs`, or direct `crafting_items` / `asset_registry` tables. Player receives scoped scene items/assets ONLY via `player_get_puzzle_workspace`.
3. **Never Trust Client Payloads:** Ignore client-reported inventory, attempt summaries, completion flags, or rewards.
4. **Private Storage & Clean Repo:** Keep Storage buckets `public = false`. Never commit `.env.local`, real personal photos, real meeting venues, or credentials.

## 6. Code Simplicity & Data-Driven Architecture

- **Follow KISS, DRY, and YAGNI.** Do not introduce new npm dependencies unless strictly justified.
- **No Parallel Engines:** Extend `submit_puzzle_answer` and `player_get_puzzle_workspace` rather than building competing engines.
- **No Unnecessary Refactoring:** Do not rewrite working components or split files solely to change line counts.
- **Data- & Asset-Driven Content:** Separate `crafting_items`, `asset_registry`, public `puzzles.crafting_config_json`, and server-only `puzzle_secrets.crafting_solution_json`. Use stable IDs independent of display names and image paths so puzzles and artwork can be swapped via JSON config (`docs/CONTENT_IMPORT_FORMAT.md`) with zero code edits.
- **Additive Migrations Only:** Never reset or edit existing applied migrations; always add a new timestamped migration.
- **Keep Bundles Lean:** Preserve route-level `React.lazy()` splitting so Game Master code is never downloaded on Player routes.

## 7. Multi-Agent Git Workflow

- **Branches:**
  - `main`: verified stable code only.
  - `feature/*`: new feature development.
  - `fix/*`: targeted bug fixes.
  - `audit/*`: independent security/code/performance reviews and hardening.
- **Rules:**
  - Always sync (`git fetch` / `git pull --ff-only`) with the latest relevant remote branch before starting work.
  - Use separate branches and `git worktree` when multiple agents operate concurrently.
  - **Never** force-push or overwrite another agent's work.
  - Require review and passing regression tests before merging substantial changes into `main`.
  - Use clear, descriptive commit messages.

## 8. Session Handoff & Status Update Rules

- `PROJECT_STATUS.md` is the **single source of truth** for live project state—do not maintain conflicting status copies elsewhere.
- Before ending any session:
  1. Update `PROJECT_STATUS.md` (commit hash, test results, blockers, exact next task).
  2. Record key architectural decisions in `docs/DEV_LOG.md`.
  3. Run all relevant verification commands (`validate:content`, `lint`, `typecheck`, `build`, `verify:phase1..3`).
  4. Commit completed work, push the working branch, and report branch name, commit hash, and next task.
