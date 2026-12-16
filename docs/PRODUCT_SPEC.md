# Product Specification — OUR SECRET TREASURE

## 1. Core Concept

**OUR SECRET TREASURE** is a private, romantic, non-verbal point-and-click vintage nautical treasure hunt built for two people:

- **Player:** Mie (iPhone-first mobile web experience; also supports desktop).
- **Content Owner / Game Master:** Her partner.
- **Target Duration:** ~45 minutes (design pacing target, not a stressful countdown timer).
- **Difficulty:** Hard, yet always solvable via 3-tier progressive hints **without requiring an administrator to be online**.
- **Access:** Private URL (`/hunt/:slug`) + secret passphrase.

## 2. Visual & Experiential Direction

Inspired by *Sea of Thieves* world immersion blended with a warm, romantic vintage keepsake aesthetic:
- **Environments:** Captain's Cabin (desk, lantern, brass compass, wax-sealed letter), Illustrated Nautical World Map (3 islands + sealed eastern sanctuary), and Twilight Harbor Cove (interactive memory crafting scenes).
- **Materials:** Antique parchment, weathered oak, dark forest green, antique gold, sepia photography, crimson wax seals, warm lantern glow, drifting sea fog, and synthesized Web Audio feedback.
- **Navigation:** Minimal Compass Dock (`Cabin`, `Chart`, `Journal`, `Satchel`) that never crowds the viewport.

## 3. Gameplay Architecture

- **3 Chapters (Islands) & 12 Primary Trials (4 per chapter):**
  - Island I — *The First Footprint* (beginning of the relationship)
  - Island II — *The Lost Memories* (shared trips, dates, funny moments)
  - Island III — *The Little Things* (habits, preferences, dreams, future plans)
- **Memory Crafting Engine:** Data-driven, point-and-click escape-room trials built from 5 composable primitives: `COLLECT`, `COMBINE`, `PLACE`, `SEQUENCE`, and `CONNECT` (combinable in multi-primitive trials).
- **Living World Mechanics:**
  - Interactive pan/pinch-to-zoom chart with normalized coordinates and 12 discoverable landmarks.
  - Authoritative fog-of-war that lifts permanently as chapters are completed.
  - **Moving Treasure:** Every valid wrong answer relocates the fictional treasure marker on the chart without consuming items, soft-locking progress, or ever exposing/modifying real meeting details.
  - **3-Tier Progressive Hints:** Level 1 (theme), Level 2 (supporting detail), Level 3 (near-solution guidance), unlocked sequentially server-side.
  - **Optional Hidden Discoveries:** 5 configurable memory types (`OLD_LETTER`, `FORGOTTEN_PHOTO`, `BOTTLE_MESSAGE`, `SECRET_CHEST`, `GOLDEN_STAR`) logged in the Captain's Journal.
  - **3 Physical Map Fragments & Map Assembly:** Completing each chapter awards 1 unique fragment; collecting all 3 unlocks the Chart Table assembly interaction leading to the **Final Sanctuary**.
- **Final Reward (Phase 4):** Unlocking the Final Sanctuary reveals the secret romantic date invitation. Until unlocked, invitation data is 100% blocked by PostgreSQL `FORCE RLS`.

## 4. Data-Driven Content & Phase 4 Scope

- All puzzles, items, recipes, artwork, hints, and discoveries are separated from gameplay code using stable IDs (`docs/CONTENT_IMPORT_FORMAT.md`).
- **Phase 4 (Lightweight Private Content Studio):** A simple, private authoring & import interface allowing the owner to swap `[DEMO]` content, upload private artwork/photos to Supabase Storage, edit hints/recipes, and configure the Final Sanctuary invitation—**not** an elaborate real-time Game Master control center. Player gameplay remains 100% self-sufficient regardless of administrator availability.
