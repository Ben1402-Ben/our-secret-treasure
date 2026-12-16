# Roadmap — OUR SECRET TREASURE

> For live status, latest commit hash, and exact verification numbers, see [`PROJECT_STATUS.md`](../PROJECT_STATUS.md).

---

## Phase 1 — Foundation, Auth, Security & Realtime (Completed)
- Project architecture, vintage nautical design system, and Supabase local stack.
- Private URL + passphrase gate, Player/GM roles, `FORCE RLS` secret vaults, private Storage buckets, Realtime setup.
- Verification: `npm run verify:phase1`.

## Phase 2 — Core Game Engine (Completed)
- 3 Chapters, 12 trials, server-side answer validation (`submit_puzzle_answer`), progressive 3-tier hints, idempotent fragment awards, persistent progress, and base GM RPCs.
- Verification: `npm run verify:phase2`.

## Adventure UI Redesign (Completed)
- Immersive Captain's Cabin, Illustrated Nautical World Map, Twilight Harbor Cove, Compass Dock HUD, and Web Audio soundscape.

## Phase 3 — Living World & Memory Crafting Engine + Final Audit (Completed)
- Pan/pinch-to-zoom World Map, 12 landmarks, authoritative fog-of-war, Moving Treasure relocation mechanic, 3 physical fragments + Satchel inspection, server-validated Map Assembly, Sealed Final Sanctuary, 5 optional hidden discoveries, and Captain's Journal.
- Non-verbal point-and-click Memory Crafting Engine (`COLLECT`, `COMBINE`, `PLACE`, `SEQUENCE`, `CONNECT`, and multi-primitive trials) backed by `asset_registry`, `crafting_items`, and validated JSON content packages (`npm run validate:content`).
- Final audit hardening (`assert_crafting_action_valid`, scoped RLS on item/asset registries, 36 aligned crafting hints, reduced-motion & mobile touch targets).
- Verification: `npm run verify:phase3` & `PHASE3_FINAL_AUDIT.md`.

## Phase 4 — Lightweight Private Content Studio & Final Invitation Reveal (Next — Not Started)
- **Lightweight Private Content Studio:** Simple private authoring & JSON/asset import tools (reusing `validateContentPackage` and `gm_apply_crafting_puzzle_config` + private Supabase Storage uploads) so the owner can replace all `[DEMO]` trials, hints, discoveries, and artwork without touching code.
- **Final Sanctuary & Romantic Date Invitation Reveal:** Server-validated sanctuary unlock (available only after 3 chapters + assembled map) revealing the secret romantic date invitation with zero prior leakage.
- **Player Independence:** Keep the entire player journey 100% playable without an administrator needing to be online (avoid building an over-engineered real-time GM control center).
- **Release Readiness:** `npm run verify:phase4`, physical iPhone Safari QA, and owner-approved production deployment.
