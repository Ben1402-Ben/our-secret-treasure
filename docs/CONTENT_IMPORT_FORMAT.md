# Content Import Format (Schema `1.0.0`)

**OUR SECRET TREASURE — Living World & Memory Crafting Engine**

All puzzle scenes, items, visual assets, and secret recipes are separated from gameplay code so real personal memories and artwork can be imported without editing React or SQL logic.

## Package Structure

A valid JSON content package contains:

- `schema_version`: Must be `"1.0.0"`.
- `package_id`: Stable lowercase slug (`^[a-z0-9_-]+$`).
- `title`: Human-readable package label.
- `is_demo`: `true` for placeholder demo sets, `false` for personal production content.
- `assets[]`: Reusable visual/audio entries (`asset_id`, `asset_type`, `url`, `glyph_key`, `alt_text`, `is_demo`). Drop in transparent PNG/WebP URLs or Supabase Storage paths; `glyph_key` provides a lightweight fallback while artwork is pending.
- `items[]`: Stable item definitions (`item_id`, `display_name`, `description`, `asset_id`, `is_crafted_reward`, `is_demo`) independent of display names and file paths.
- `puzzles[]`:
  - `puzzle_number` (1–12), `title`, `prompt`
  - `crafting_config`: Public scene configuration (`primitives`, `scene_bg_asset_id`, `objective_hint`, `scene_objects`, `combine_slots`, `placement_slots`, `sequence_nodes`, `connect_pairs`, `reward_item_id`). Sent to the Player.
  - `crafting_solution`: Server-only authoritative key (`recipe_item_ids`, `expected_placements`, `expected_sequence`, `expected_connections`). Stored exclusively inside `public.puzzle_secrets` (`FORCE RLS`) and **never** sent to the Player.

## Supported Composable Primitives

| Primitive | Public Config Field | Server Solution Field |
| --- | --- | --- |
| `COLLECT` | `scene_objects[]` (`{ id, item_id, x, y }`) | Supplies collectible items for `COMBINE` / `PLACE` |
| `COMBINE` | `combine_slots` | `recipe_item_ids: string[]` (order-independent) |
| `PLACE` | `placement_slots[]` (`{ slot_id, label }`) | `expected_placements: Record<slot_id, item_id>` |
| `SEQUENCE` | `sequence_nodes[]` (`{ node_id, label, asset_id }`) | `expected_sequence: string[]` (exact order) |
| `CONNECT` | `connect_pairs: { left[], right[] }` | `expected_connections: [left_id, right_id][]` |

Multiple primitives can be combined in a single puzzle (for example Trial 12 uses `["COLLECT", "COMBINE", "PLACE"]`).

## Validation

Run the built-in validator before applying any package:

```bash
npm run validate:content
# or validate a custom file:
npx tsx scripts/validate-content-package.ts path/to/your-package.json
```

The validator checks:
1. Schema version and stable ID formatting (no duplicates).
2. Reference integrity for every `asset_id` and `item_id`.
3. Missing-asset detection.
4. **Recipe solvability** — guarantees every required ingredient, slot, sequence node, and connection pair is actually obtainable from the puzzle's `crafting_config`.

## Applying a Package (Zero Code Changes)

Game Masters can apply any validated puzzle entry via the server-side RPC `gm_apply_crafting_puzzle_config(...)`, which atomically upserts `asset_registry`, `crafting_items`, `puzzles.crafting_config_json`, and `puzzle_secrets.crafting_solution_json`. Sample packages are provided in:

- `content/demo-package-v1.json` (Coffee & Ocean Memory demo set)
- `content/alt-demo-package-v1.json` (Botanical Sachet swap verification set)
