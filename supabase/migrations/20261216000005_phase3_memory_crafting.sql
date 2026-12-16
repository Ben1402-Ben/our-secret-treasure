-- ============================================================================
-- OUR SECRET TREASURE — Phase 3 Final Scope Update
-- LIVING WORLD & MEMORY CRAFTING ENGINE (Additive, Non-Destructive Migration)
--   • Reusable asset_registry & crafting_items tables (stable IDs)
--   • Data-driven puzzles.crafting_config_json (public scene)
--   • Server-only puzzle_secrets.crafting_solution_json (FORCE RLS vault)
--   • Extends existing submit_puzzle_answer & player_get_puzzle_workspace RPCs
--   • GM-only gm_apply_crafting_puzzle_config RPC for zero-code content swaps
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Lightweight Reusable Asset Registry
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.asset_registry (
  asset_id text PRIMARY KEY,
  asset_type text NOT NULL CHECK (
    asset_type IN ('item_art', 'environment_bg', 'photo', 'audio', 'icon')
  ),
  url text,
  glyph_key text NOT NULL DEFAULT 'sparkle',
  alt_text text NOT NULL DEFAULT '',
  is_demo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_asset_registry_updated_at ON public.asset_registry;
CREATE TRIGGER trg_asset_registry_updated_at
  BEFORE UPDATE ON public.asset_registry
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.asset_registry ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asset_registry FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "asset_registry_select_auth" ON public.asset_registry;
CREATE POLICY "asset_registry_select_auth"
  ON public.asset_registry FOR SELECT TO authenticated
  USING (public.is_player() OR public.is_game_master());

DROP POLICY IF EXISTS "asset_registry_gm_all" ON public.asset_registry;
CREATE POLICY "asset_registry_gm_all"
  ON public.asset_registry FOR ALL TO authenticated
  USING (public.is_game_master())
  WITH CHECK (public.is_game_master());

-- ----------------------------------------------------------------------------
-- 2. Stable Item Definitions (Independent of Display Names & Image Paths)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crafting_items (
  item_id text PRIMARY KEY,
  display_name text NOT NULL,
  description text NOT NULL DEFAULT '',
  asset_id text REFERENCES public.asset_registry(asset_id) ON DELETE SET NULL,
  is_crafted_reward boolean NOT NULL DEFAULT false,
  is_demo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_crafting_items_updated_at ON public.crafting_items;
CREATE TRIGGER trg_crafting_items_updated_at
  BEFORE UPDATE ON public.crafting_items
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.crafting_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crafting_items FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "crafting_items_select_auth" ON public.crafting_items;
CREATE POLICY "crafting_items_select_auth"
  ON public.crafting_items FOR SELECT TO authenticated
  USING (public.is_player() OR public.is_game_master());

DROP POLICY IF EXISTS "crafting_items_gm_all" ON public.crafting_items;
CREATE POLICY "crafting_items_gm_all"
  ON public.crafting_items FOR ALL TO authenticated
  USING (public.is_game_master())
  WITH CHECK (public.is_game_master());

-- ----------------------------------------------------------------------------
-- 3. Additive Columns on Existing puzzles & puzzle_secrets
-- ----------------------------------------------------------------------------
ALTER TABLE public.puzzles
  ADD COLUMN IF NOT EXISTS crafting_config_json jsonb;

ALTER TABLE public.puzzle_secrets
  ADD COLUMN IF NOT EXISTS crafting_solution_json jsonb;

-- ----------------------------------------------------------------------------
-- 4. Seed Reusable Demo Assets & Items (Replaceable via Config/Import)
-- ----------------------------------------------------------------------------
INSERT INTO public.asset_registry (asset_id, asset_type, url, glyph_key, alt_text, is_demo) VALUES
  -- Environment Backgrounds (reusing optimized existing assets!)
  ('bg_cabin_desk', 'environment_bg', '/assets/cabin-desk.jpg', 'cabin', 'Lantern-lit oak captain desk', true),
  ('bg_island_cove', 'environment_bg', '/assets/island-cove.jpg', 'cove', 'Twilight harbor cove', true),
  ('bg_world_map', 'environment_bg', '/assets/world-map.jpg', 'map', 'Illustrated nautical archipelago', true),
  ('bg_sepia_keepsake', 'photo', '/assets/sepia-keepsake.jpg', 'photo', 'Sepia candlelit balcony photograph', true),
  ('photo_compass', 'photo', '/assets/compass.jpg', 'compass', 'Antique brass pocket compass on velvet', true),
  ('photo_treasure_map', 'photo', '/assets/treasure-map.jpg', 'map', 'Hand-drawn antique parchment chart', true),

  -- Item Artworks (clean replaceable SVG glyph keys; drop in PNG/WebP url anytime!)
  ('art_coffee_beans', 'item_art', NULL, 'coffee_beans', 'Roasted coffee beans pouch', true),
  ('art_hot_water', 'item_art', NULL, 'kettle', 'Steaming brass kettle', true),
  ('art_empty_cup', 'item_art', NULL, 'cup', 'Vintage porcelain cup', true),
  ('art_brewed_coffee', 'item_art', NULL, 'coffee_memory', 'Warm brewed coffee memory', true),
  ('art_decoy_spice', 'item_art', NULL, 'leaf', 'Dried cinnamon bark', true),

  ('art_brass_match', 'item_art', NULL, 'flame', 'Brass strike match', true),
  ('art_oil_flask', 'item_art', NULL, 'droplet', 'Amber lamp oil flask', true),
  ('art_glass_chimney', 'item_art', NULL, 'lantern', 'Curved lantern chimney', true),
  ('art_harbor_lantern', 'item_art', NULL, 'lantern_lit', 'Illuminated harbor lantern', true),

  ('art_compass_dial', 'item_art', NULL, 'compass', 'Engraved compass rose dial', true),
  ('art_blued_needle', 'item_art', NULL, 'needle', 'Magnetized steel needle', true),
  ('art_brass_lid', 'item_art', NULL, 'shield', 'Crested brass compass lid', true),
  ('art_calibrated_compass', 'item_art', NULL, 'compass', 'Calibrated heirloom compass', true),

  ('art_footprint_slip', 'item_art', NULL, 'scroll', 'Torn milestone diary slip', true),

  ('art_water_bucket', 'item_art', NULL, 'waves', 'Weathered seawater bucket', true),
  ('art_beach_sand', 'item_art', NULL, 'sand', 'Vial of golden beach sand', true),
  ('art_seashell', 'item_art', NULL, 'shell', 'Spiral ocean seashell', true),
  ('art_driftwood', 'item_art', NULL, 'anchor', 'Salt-bleached driftwood splinter', true),
  ('art_ocean_memory', 'item_art', NULL, 'ocean_memory', 'Crystallized Ocean Memory', true),

  ('art_menu_card', 'item_art', NULL, 'scroll', 'Folded sepia bistro menu', true),
  ('art_candle_taper', 'item_art', NULL, 'flame', 'Beeswax dinner taper', true),
  ('art_porcelain_plate', 'item_art', NULL, 'cup', 'Gilded ceramic setting', true),
  ('art_table_memory', 'item_art', NULL, 'sparkle', 'Candlelit Table Memory', true),

  ('art_detour_pin', 'item_art', NULL, 'compass', 'Cartographer detour marker', true),
  ('art_vinyl_record', 'item_art', NULL, 'disc', 'Crackling midnight vinyl record', true),
  ('art_brass_stylus', 'item_art', NULL, 'needle', 'Gramophone brass stylus', true),
  ('art_velvet_sleeve', 'item_art', NULL, 'scroll', 'Handwritten record sleeve', true),
  ('art_melody_memory', 'item_art', NULL, 'music', 'Midnight Melody Memory', true),

  ('art_matcha_whisk', 'item_art', NULL, 'leaf', 'Bamboo tea whisk', true),
  ('art_warm_milk', 'item_art', NULL, 'droplet', 'Steamed milk pitcher', true),
  ('art_ceramic_bowl', 'item_art', NULL, 'cup', 'Hand-thrown ceramic bowl', true),
  ('art_ritual_memory', 'item_art', NULL, 'coffee_memory', 'Quiet Ritual Memory', true),

  ('art_brass_lens', 'item_art', NULL, 'lens', 'Polished convex glass lens', true),
  ('art_copper_tube', 'item_art', NULL, 'telescope', 'Telescoping copper barrel', true),
  ('art_star_prism', 'item_art', NULL, 'star', 'Faceted starlight prism', true),
  ('art_rusted_gear', 'item_art', NULL, 'anchor', 'Corroded clockwork cog', true),
  ('art_telescope_memory', 'item_art', NULL, 'telescope_lit', 'Starlight Telescope Memory', true),

  ('art_wish_token', 'item_art', NULL, 'star', 'Gilded future wish medallion', true),
  ('art_sun_disc', 'item_art', NULL, 'star', 'Brass solar disc', true),
  ('art_moon_disc', 'item_art', NULL, 'compass', 'Silver lunar disc', true),
  ('art_tide_ring', 'item_art', NULL, 'waves', 'Engraved meridian ring', true),
  ('art_astrolabe_memory', 'item_art', NULL, 'telescope_lit', 'Sovereign Astrolabe Memory', true)
ON CONFLICT (asset_id) DO NOTHING;

INSERT INTO public.crafting_items (item_id, display_name, description, asset_id, is_crafted_reward, is_demo) VALUES
  -- Trial 1: Coffee Recipe [Demo]
  ('coffee_beans', 'Roasted Coffee Beans', 'A small burlap pouch fragrant with freshly roasted beans.', 'art_coffee_beans', false, true),
  ('hot_water', 'Steaming Brass Kettle', 'Kettle warmed over the cabin oil lamp.', 'art_hot_water', false, true),
  ('empty_cup', 'Empty Porcelain Cup', 'A delicate antique cup waiting to be filled.', 'art_empty_cup', false, true),
  ('cinnamon_bark', 'Dried Cinnamon Bark', 'A tempting spice stick—pleasant, yet not part of the pure brew.', 'art_decoy_spice', false, true),
  ('brewed_coffee', 'Coffee Memory [Demo]', 'A warm cup of coffee rises in fragrant steam—the spark of our first unhurried conversation.', 'art_brewed_coffee', true, true),

  -- Trial 2: Harbor Lantern Placement [Demo]
  ('brass_match', 'Brass Strike Match', 'Dry phosphorous match tucked inside a watertight tin.', 'art_brass_match', false, true),
  ('oil_flask', 'Amber Lamp Oil', 'Clear golden oil for a steady harbor flame.', 'art_oil_flask', false, true),
  ('glass_chimney', 'Curved Glass Chimney', 'Shields the lantern flame against sea gusts.', 'art_glass_chimney', false, true),
  ('lit_harbor_lantern', 'Harbor Lantern Memory [Demo]', 'Warm amber light spills across the wooden pier, illuminating the first footprint.', 'art_harbor_lantern', true, true),

  -- Trial 3: Compass Calibration Connect [Demo]
  ('brass_dial', 'Compass Rose Dial', 'Hand-etched 32-point cardinal ring.', 'art_compass_dial', false, true),
  ('blued_needle', 'Blued-Steel Needle', 'Balanced carefully on an agate pivot.', 'art_blued_needle', false, true),
  ('hinged_lid', 'Crested Brass Lid', 'Protects the glass dial through stormy crossings.', 'art_brass_lid', false, true),
  ('calibrated_compass', 'Calibrated Compass Memory [Demo]', 'The heirloom brass compass snaps smoothly to true north.', 'art_calibrated_compass', true, true),

  -- Trial 4: Sequence Reward
  ('first_footprint_seal', 'First Footprint Seal [Demo]', 'Four early milestones aligned in unbroken sequence.', 'art_footprint_slip', true, true),

  -- Trial 5: Ocean Memory Recipe [Demo]
  ('water_bucket', 'Seawater Bucket', 'Weathered oak pail filled with cool tidewater.', 'art_water_bucket', false, true),
  ('beach_sand', 'Golden Sand Vial', 'Fine shore sand sealed with cork.', 'art_beach_sand', false, true),
  ('seashell', 'Spiral Seashell', 'Holds the faint hush of waves inside its pearled coil.', 'art_seashell', false, true),
  ('driftwood_splinter', 'Bleached Driftwood', 'Weathered timber carried in by an unrelated current.', 'art_driftwood', false, true),
  ('ocean_memory', 'Ocean Memory [Demo]', 'Waves, shore, and shell converge into a shimmering coastal keepsake.', 'art_ocean_memory', true, true),

  -- Trial 6: Unforgettable Table Place [Demo]
  ('menu_card', 'Folded Bistro Menu', 'Hand-lettered evening menu kept as a souvenir.', 'art_menu_card', false, true),
  ('candle_taper', 'Beeswax Taper', 'Warm golden taper ready for the center candlestick.', 'art_candle_taper', false, true),
  ('porcelain_setting', 'Gilded Porcelain Cup', 'Set for two at the corner table.', 'art_porcelain_plate', false, true),
  ('candlelit_table_memory', 'Candlelit Table Memory [Demo]', 'The favorite table comes alive again in soft sepia candlelight.', 'art_table_memory', true, true),

  -- Trial 7: Detour Connect Reward
  ('detour_keepsake', 'Rainy Detour Keepsake [Demo]', 'Every wrong turn on that route led straight to our favorite laugh.', 'art_detour_pin', true, true),

  -- Trial 8: Midnight Vinyl Multi-Primitive (COLLECT + COMBINE)
  ('vinyl_record', 'Midnight Vinyl Disc', 'Soft jazz pressing worn smooth along the outer groove.', 'art_vinyl_record', false, true),
  ('brass_stylus', 'Brass Gramophone Stylus', 'Delicate needle poised to awaken the melody.', 'art_brass_stylus', false, true),
  ('velvet_sleeve', 'Handwritten Record Sleeve', 'Lined with midnight notes in the margin.', 'art_velvet_sleeve', false, true),
  ('midnight_melody_memory', 'Midnight Melody Memory [Demo]', 'Warm crackling notes fill the room like a quiet slow dance.', 'art_melody_memory', true, true),

  -- Trial 9: Quiet Ritual Combine [Demo]
  ('matcha_whisk', 'Bamboo Whisk', 'Fine carved tines for a smooth emerald froth.', 'art_matcha_whisk', false, true),
  ('warm_milk', 'Steamed Milk Pitcher', 'Velvety warmth poured from copper.', 'art_warm_milk', false, true),
  ('ceramic_bowl', 'Ceramic Tea Bowl', 'Hand-thrown stoneware that fits neatly in both palms.', 'art_ceramic_bowl', false, true),
  ('quiet_ritual_memory', 'Quiet Ritual Memory [Demo]', 'A small daily comfort crafted with unhurried care.', 'art_ritual_memory', true, true),

  -- Trial 10: Telescope Memory Recipe [Demo]
  ('brass_lens', 'Convex Glass Lens', 'Ground crystal lens that gathers distant starlight.', 'art_brass_lens', false, true),
  ('copper_tube', 'Telescoping Copper Barrel', 'Extends smoothly with a soft brass whisper.', 'art_copper_tube', false, true),
  ('star_prism', 'Starlight Prism', 'Aligns constellations cleanly through the eyepiece.', 'art_star_prism', false, true),
  ('rusted_cog', 'Corroded Clockwork Cog', 'An old sea-salted gear that does not fit optical instruments.', 'art_rusted_gear', false, true),
  ('telescope_memory', 'Telescope Memory [Demo]', 'Through aligned glass and copper, distant horizons come into warm focus.', 'art_telescope_memory', true, true),

  -- Trial 11: Horizon Sequence Reward
  ('horizon_promise_memory', 'Horizon Promise Memory [Demo]', 'Every quiet wish for tomorrow aligned in golden order.', 'art_wish_token', true, true),

  -- Trial 12: Sovereign Astrolabe Multi-Primitive (COLLECT + COMBINE + PLACE)
  ('sun_disc', 'Brass Solar Disc', 'Marks the warmth of our shared mornings.', 'art_sun_disc', false, true),
  ('moon_disc', 'Silver Lunar Disc', 'Marks our late-night conversations beneath quiet skies.', 'art_moon_disc', false, true),
  ('meridian_ring', 'Engraved Meridian Ring', 'Binds all three chapters into a single compass bearing.', 'art_tide_ring', false, true),
  ('sovereign_astrolabe_memory', 'Sovereign Astrolabe Memory [Demo]', 'Sun, moon, and meridian lock together—revealing the final fragment!', 'art_astrolabe_memory', true, true)
ON CONFLICT (item_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 5. Configure All 12 Primary Trials with Data-Driven Memory Crafting Recipes
--    (Zero code hardcoding; all 5 primitives COLLECT/COMBINE/SEQUENCE/PLACE/CONNECT!)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_p uuid[] := ARRAY[
    '44444444-4444-4444-8444-444444444401'::uuid,
    '44444444-4444-4444-8444-444444444402'::uuid,
    '44444444-4444-4444-8444-444444444403'::uuid,
    '44444444-4444-4444-8444-444444444404'::uuid,
    '44444444-4444-4444-8444-444444444405'::uuid,
    '44444444-4444-4444-8444-444444444406'::uuid,
    '44444444-4444-4444-8444-444444444407'::uuid,
    '44444444-4444-4444-8444-444444444408'::uuid,
    '44444444-4444-4444-8444-444444444409'::uuid,
    '44444444-4444-4444-8444-444444444410'::uuid,
    '44444444-4444-4444-8444-444444444411'::uuid,
    '44444444-4444-4444-8444-444444444412'::uuid
  ];
BEGIN
  -- Trial 1 (Vertical Slice #1): COLLECT + COMBINE -> Coffee Memory [Demo]
  UPDATE public.puzzles SET crafting_config_json = '{
    "primitives": ["COLLECT", "COMBINE"],
    "scene_bg_asset_id": "bg_cabin_desk",
    "objective_hint": "Search the lantern-lit desk for three brewing ingredients, then combine them in the crafting tray.",
    "scene_objects": [
      {"id": "obj_beans", "item_id": "coffee_beans", "x": 20, "y": 64},
      {"id": "obj_water", "item_id": "hot_water", "x": 46, "y": 36},
      {"id": "obj_cup", "item_id": "empty_cup", "x": 76, "y": 62},
      {"id": "obj_spice", "item_id": "cinnamon_bark", "x": 68, "y": 28}
    ],
    "combine_slots": 3,
    "reward_item_id": "brewed_coffee"
  }'::jsonb WHERE id = v_p[1];

  UPDATE public.puzzle_secrets SET crafting_solution_json = '{
    "recipe_item_ids": ["coffee_beans", "hot_water", "empty_cup"]
  }'::jsonb WHERE puzzle_id = v_p[1];

  -- Trial 2: COLLECT + PLACE -> Lit Harbor Lantern [Demo]
  UPDATE public.puzzles SET crafting_config_json = '{
    "primitives": ["COLLECT", "PLACE"],
    "scene_bg_asset_id": "bg_island_cove",
    "objective_hint": "Gather the lantern parts along the pier and place each component into its matching harbor housing.",
    "scene_objects": [
      {"id": "obj_oil", "item_id": "oil_flask", "x": 22, "y": 72},
      {"id": "obj_match", "item_id": "brass_match", "x": 52, "y": 64},
      {"id": "obj_chimney", "item_id": "glass_chimney", "x": 80, "y": 54}
    ],
    "placement_slots": [
      {"slot_id": "reservoir_slot", "label": "Oil Reservoir"},
      {"slot_id": "wick_slot", "label": "Wick Ignition"},
      {"slot_id": "hood_slot", "label": "Wind Shield"}
    ],
    "reward_item_id": "lit_harbor_lantern"
  }'::jsonb WHERE id = v_p[2];

  UPDATE public.puzzle_secrets SET crafting_solution_json = '{
    "expected_placements": {
      "reservoir_slot": "oil_flask",
      "wick_slot": "brass_match",
      "hood_slot": "glass_chimney"
    }
  }'::jsonb WHERE puzzle_id = v_p[2];

  -- Trial 3: CONNECT -> Compass Calibration [Demo]
  UPDATE public.puzzles SET crafting_config_json = '{
    "primitives": ["CONNECT"],
    "scene_bg_asset_id": "photo_compass",
    "objective_hint": "Link each brass compass component on the left to its matching nautical function on the right.",
    "connect_pairs": {
      "left": [
        {"id": "brass_dial", "label": "Compass Rose Dial", "item_id": "brass_dial"},
        {"id": "blued_needle", "label": "Blued-Steel Needle", "item_id": "blued_needle"},
        {"id": "hinged_lid", "label": "Crested Brass Lid", "item_id": "hinged_lid"}
      ],
      "right": [
        {"id": "protects_glass", "label": "Shields the Glass Face"},
        {"id": "marks_bearings", "label": "Marks 32 Cardinal Bearings"},
        {"id": "finds_north", "label": "Points to True North"}
      ]
    },
    "reward_item_id": "calibrated_compass"
  }'::jsonb WHERE id = v_p[3];

  UPDATE public.puzzle_secrets SET crafting_solution_json = '{
    "expected_connections": [
      ["brass_dial", "marks_bearings"],
      ["blued_needle", "finds_north"],
      ["hinged_lid", "protects_glass"]
    ]
  }'::jsonb WHERE puzzle_id = v_p[3];

  -- Trial 4: SEQUENCE -> Four Footprints in Sequence [Demo]
  UPDATE public.puzzles SET crafting_config_json = '{
    "primitives": ["SEQUENCE"],
    "scene_bg_asset_id": "bg_cabin_desk",
    "objective_hint": "Tap the four early-voyage relics in chronological order from first spark (1) to realization (4).",
    "sequence_nodes": [
      {"node_id": "step_3", "label": "Late-Night Walk Home", "asset_id": "art_footprint_slip"},
      {"node_id": "step_1", "label": "First Message & Spark", "asset_id": "art_footprint_slip"},
      {"node_id": "step_4", "label": "Knowing It Was Special", "asset_id": "art_footprint_slip"},
      {"node_id": "step_2", "label": "First Coffee Together", "asset_id": "art_footprint_slip"}
    ],
    "reward_item_id": "first_footprint_seal"
  }'::jsonb WHERE id = v_p[4];

  UPDATE public.puzzle_secrets SET crafting_solution_json = '{
    "expected_sequence": ["step_1", "step_2", "step_3", "step_4"]
  }'::jsonb WHERE puzzle_id = v_p[4];

  -- Trial 5: COLLECT + COMBINE -> Ocean Memory [Demo]
  UPDATE public.puzzles SET crafting_config_json = '{
    "primitives": ["COLLECT", "COMBINE"],
    "scene_bg_asset_id": "bg_island_cove",
    "objective_hint": "Gather three coastal elements along Crescent Cove and combine them to awaken the Ocean Memory.",
    "scene_objects": [
      {"id": "obj_bucket", "item_id": "water_bucket", "x": 22, "y": 66},
      {"id": "obj_sand", "item_id": "beach_sand", "x": 54, "y": 74},
      {"id": "obj_shell", "item_id": "seashell", "x": 78, "y": 56},
      {"id": "obj_drift", "item_id": "driftwood_splinter", "x": 38, "y": 32}
    ],
    "combine_slots": 3,
    "reward_item_id": "ocean_memory"
  }'::jsonb WHERE id = v_p[5];

  UPDATE public.puzzle_secrets SET crafting_solution_json = '{
    "recipe_item_ids": ["water_bucket", "beach_sand", "seashell"]
  }'::jsonb WHERE puzzle_id = v_p[5];

  -- Trial 6: COLLECT + PLACE -> Unforgettable Table [Demo]
  UPDATE public.puzzles SET crafting_config_json = '{
    "primitives": ["COLLECT", "PLACE"],
    "scene_bg_asset_id": "bg_sepia_keepsake",
    "objective_hint": "Collect the three dining keepsakes and arrange each piece in its place on the evening table.",
    "scene_objects": [
      {"id": "obj_menu", "item_id": "menu_card", "x": 20, "y": 60},
      {"id": "obj_candle", "item_id": "candle_taper", "x": 52, "y": 42},
      {"id": "obj_cup_tbl", "item_id": "porcelain_setting", "x": 78, "y": 68}
    ],
    "placement_slots": [
      {"slot_id": "center_holder", "label": "Brass Candlestick"},
      {"slot_id": "left_setting", "label": "Guest Place Setting"},
      {"slot_id": "folio_rest", "label": "Evening Menu Stand"}
    ],
    "reward_item_id": "candlelit_table_memory"
  }'::jsonb WHERE id = v_p[6];

  UPDATE public.puzzle_secrets SET crafting_solution_json = '{
    "expected_placements": {
      "center_holder": "candle_taper",
      "left_setting": "porcelain_setting",
      "folio_rest": "menu_card"
    }
  }'::jsonb WHERE puzzle_id = v_p[6];

  -- Trial 7: CONNECT -> Rainy-Day Detour [Demo]
  UPDATE public.puzzles SET crafting_config_json = '{
    "primitives": ["CONNECT"],
    "scene_bg_asset_id": "bg_world_map",
    "objective_hint": "Connect each unexpected moment on the left with the keepsake memory it created on the right.",
    "connect_pairs": {
      "left": [
        {"id": "sudden_rain", "label": "Sudden Downpour"},
        {"id": "wrong_turn", "label": "Unplanned Wrong Turn"},
        {"id": "late_lights", "label": "Closing Lanterns"}
      ],
      "right": [
        {"id": "hidden_gem", "label": "Discovered a Hidden Gem"},
        {"id": "shared_umbrella", "label": "One Shared Umbrella"},
        {"id": "lost_time", "label": "Forgot the Hour Talking"}
      ]
    },
    "reward_item_id": "detour_keepsake"
  }'::jsonb WHERE id = v_p[7];

  UPDATE public.puzzle_secrets SET crafting_solution_json = '{
    "expected_connections": [
      ["sudden_rain", "shared_umbrella"],
      ["wrong_turn", "hidden_gem"],
      ["late_lights", "lost_time"]
    ]
  }'::jsonb WHERE puzzle_id = v_p[7];

  -- Trial 8: COLLECT + COMBINE -> Midnight Vinyl [Demo]
  UPDATE public.puzzles SET crafting_config_json = '{
    "primitives": ["COLLECT", "COMBINE"],
    "scene_bg_asset_id": "bg_cabin_desk",
    "objective_hint": "Discover all three gramophone relics in the twilight alcove and combine them to play our midnight record.",
    "scene_objects": [
      {"id": "obj_vinyl", "item_id": "vinyl_record", "x": 24, "y": 54},
      {"id": "obj_stylus", "item_id": "brass_stylus", "x": 58, "y": 38},
      {"id": "obj_sleeve", "item_id": "velvet_sleeve", "x": 76, "y": 70}
    ],
    "combine_slots": 3,
    "reward_item_id": "midnight_melody_memory"
  }'::jsonb WHERE id = v_p[8];

  UPDATE public.puzzle_secrets SET crafting_solution_json = '{
    "recipe_item_ids": ["vinyl_record", "brass_stylus", "velvet_sleeve"]
  }'::jsonb WHERE puzzle_id = v_p[8];

  -- Trial 9: COLLECT + COMBINE -> Quiet Afternoon Ritual [Demo]
  UPDATE public.puzzles SET crafting_config_json = '{
    "primitives": ["COLLECT", "COMBINE"],
    "scene_bg_asset_id": "bg_sepia_keepsake",
    "objective_hint": "Gather the three tea-ritual objects from the balcony and combine them into Mie''s quiet comfort cup.",
    "scene_objects": [
      {"id": "obj_whisk", "item_id": "matcha_whisk", "x": 22, "y": 64},
      {"id": "obj_milk", "item_id": "warm_milk", "x": 50, "y": 40},
      {"id": "obj_bowl", "item_id": "ceramic_bowl", "x": 76, "y": 62}
    ],
    "combine_slots": 3,
    "reward_item_id": "quiet_ritual_memory"
  }'::jsonb WHERE id = v_p[9];

  UPDATE public.puzzle_secrets SET crafting_solution_json = '{
    "recipe_item_ids": ["matcha_whisk", "warm_milk", "ceramic_bowl"]
  }'::jsonb WHERE puzzle_id = v_p[9];

  -- Trial 10: COLLECT + COMBINE -> Telescope Memory [Demo]
  UPDATE public.puzzles SET crafting_config_json = '{
    "primitives": ["COLLECT", "COMBINE"],
    "scene_bg_asset_id": "bg_island_cove",
    "objective_hint": "Find the three optical components in the observatory and combine them to craft the Telescope Memory.",
    "scene_objects": [
      {"id": "obj_lens", "item_id": "brass_lens", "x": 18, "y": 54},
      {"id": "obj_tube", "item_id": "copper_tube", "x": 52, "y": 66},
      {"id": "obj_prism", "item_id": "star_prism", "x": 80, "y": 36},
      {"id": "obj_cog", "item_id": "rusted_cog", "x": 38, "y": 30}
    ],
    "combine_slots": 3,
    "reward_item_id": "telescope_memory"
  }'::jsonb WHERE id = v_p[10];

  UPDATE public.puzzle_secrets SET crafting_solution_json = '{
    "recipe_item_ids": ["brass_lens", "copper_tube", "star_prism"]
  }'::jsonb WHERE puzzle_id = v_p[10];

  -- Trial 11: SEQUENCE -> Steps Toward Tomorrow [Demo]
  UPDATE public.puzzles SET crafting_config_json = '{
    "primitives": ["SEQUENCE"],
    "scene_bg_asset_id": "photo_treasure_map",
    "objective_hint": "Illuminate the four golden wish medallions in order from tonight (1) to our far horizon (4).",
    "sequence_nodes": [
      {"node_id": "future_2", "label": "Unhurried Trip Somewhere New", "asset_id": "art_wish_token"},
      {"node_id": "future_4", "label": "Growing Old Leaving Secret Notes", "asset_id": "art_wish_token"},
      {"node_id": "future_1", "label": "Quiet Evening Together Tonight", "asset_id": "art_wish_token"},
      {"node_id": "future_3", "label": "Cozy Home of Shared Rituals", "asset_id": "art_wish_token"}
    ],
    "reward_item_id": "horizon_promise_memory"
  }'::jsonb WHERE id = v_p[11];

  UPDATE public.puzzle_secrets SET crafting_solution_json = '{
    "expected_sequence": ["future_1", "future_2", "future_3", "future_4"]
  }'::jsonb WHERE puzzle_id = v_p[11];

  -- Trial 12 (Multi-Primitive Showcase): COLLECT + COMBINE + PLACE -> Sovereign Astrolabe [Demo]
  UPDATE public.puzzles SET crafting_config_json = '{
    "primitives": ["COLLECT", "COMBINE", "PLACE"],
    "scene_bg_asset_id": "bg_cabin_desk",
    "objective_hint": "Gather all three celestial relics, bind them together in the tray, and seat each relic into the astrolabe ring.",
    "scene_objects": [
      {"id": "obj_sun", "item_id": "sun_disc", "x": 20, "y": 58},
      {"id": "obj_moon", "item_id": "moon_disc", "x": 50, "y": 34},
      {"id": "obj_ring", "item_id": "meridian_ring", "x": 80, "y": 60}
    ],
    "combine_slots": 3,
    "placement_slots": [
      {"slot_id": "dawn_mount", "label": "Solar Mount"},
      {"slot_id": "dusk_mount", "label": "Lunar Mount"},
      {"slot_id": "outer_ring", "label": "Meridian Ring"}
    ],
    "reward_item_id": "sovereign_astrolabe_memory"
  }'::jsonb WHERE id = v_p[12];

  UPDATE public.puzzle_secrets SET crafting_solution_json = '{
    "recipe_item_ids": ["sun_disc", "moon_disc", "meridian_ring"],
    "expected_placements": {
      "dawn_mount": "sun_disc",
      "dusk_mount": "moon_disc",
      "outer_ring": "meridian_ring"
    }
  }'::jsonb WHERE puzzle_id = v_p[12];
END $$;

-- ----------------------------------------------------------------------------
-- 6. Upgrade player_get_puzzle_workspace to Return Scoped Crafting Items & Assets
--    (Loads ONLY assets required for the current puzzle; ZERO secret solutions!)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.player_get_puzzle_workspace(p_puzzle_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_puzzle public.puzzles;
  v_chapter public.chapters;
  v_session public.game_sessions;
  v_hints jsonb;
  v_attempts jsonb;
  v_needed_item_ids text[];
  v_needed_asset_ids text[];
  v_items_json jsonb := '[]'::jsonb;
  v_assets_json jsonb := '[]'::jsonb;
BEGIN
  IF NOT (public.is_player() OR public.is_game_master()) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_puzzle FROM public.puzzles WHERE id = p_puzzle_id;
  IF NOT FOUND OR NOT v_puzzle.is_active THEN
    RAISE EXCEPTION 'Puzzle not found or inactive' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_chapter FROM public.chapters WHERE id = v_puzzle.chapter_id;
  SELECT * INTO v_session FROM public.game_sessions WHERE id = v_puzzle.session_id;

  IF public.is_player() THEN
    IF v_chapter.status = 'locked' OR v_puzzle.status = 'locked' THEN
      RAISE EXCEPTION 'Locked: Complete earlier trials before accessing this puzzle'
        USING ERRCODE = '42501';
    END IF;

    UPDATE public.player_progress
    SET last_active_at = now()
    WHERE session_id = v_puzzle.session_id
      AND player_id = auth.uid()
      AND last_active_at < now() - interval '60 seconds';
  END IF;

  -- Resolve ONLY the crafting_items & asset_registry rows required by this puzzle's scene!
  IF v_puzzle.crafting_config_json IS NOT NULL THEN
    SELECT ARRAY(
      SELECT DISTINCT val
      FROM (
        SELECT obj->>'item_id' AS val
        FROM jsonb_array_elements(COALESCE(v_puzzle.crafting_config_json->'scene_objects', '[]'::jsonb)) obj
        UNION ALL
        SELECT node->>'item_id' AS val
        FROM jsonb_array_elements(COALESCE(v_puzzle.crafting_config_json->'sequence_nodes', '[]'::jsonb)) node
        UNION ALL
        SELECT l->>'item_id' AS val
        FROM jsonb_array_elements(COALESCE(v_puzzle.crafting_config_json->'connect_pairs'->'left', '[]'::jsonb)) l
        UNION ALL
        SELECT r->>'item_id' AS val
        FROM jsonb_array_elements(COALESCE(v_puzzle.crafting_config_json->'connect_pairs'->'right', '[]'::jsonb)) r
        UNION ALL
        SELECT v_puzzle.crafting_config_json->>'reward_item_id' AS val
      ) s
      WHERE val IS NOT NULL AND val <> ''
    ) INTO v_needed_item_ids;

    SELECT COALESCE(jsonb_agg(to_jsonb(ci)), '[]'::jsonb)
    INTO v_items_json
    FROM public.crafting_items ci
    WHERE ci.item_id = ANY(COALESCE(v_needed_item_ids, '{}'::text[]));

    SELECT ARRAY(
      SELECT DISTINCT val
      FROM (
        SELECT ci.asset_id AS val
        FROM public.crafting_items ci
        WHERE ci.item_id = ANY(COALESCE(v_needed_item_ids, '{}'::text[]))
        UNION ALL
        SELECT v_puzzle.crafting_config_json->>'scene_bg_asset_id' AS val
        UNION ALL
        SELECT node->>'asset_id' AS val
        FROM jsonb_array_elements(COALESCE(v_puzzle.crafting_config_json->'sequence_nodes', '[]'::jsonb)) node
      ) a
      WHERE val IS NOT NULL AND val <> ''
    ) INTO v_needed_asset_ids;

    SELECT COALESCE(jsonb_agg(to_jsonb(ar)), '[]'::jsonb)
    INTO v_assets_json
    FROM public.asset_registry ar
    WHERE ar.asset_id = ANY(COALESCE(v_needed_asset_ids, '{}'::text[]));
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', ph.id,
        'tier', ph.tier,
        'title', ph.title,
        'is_unlocked', (phu.id IS NOT NULL),
        'requires_gm_approval', ph.requires_gm_approval,
        'unlocked_at', phu.unlocked_at,
        'content', CASE WHEN phu.id IS NOT NULL THEN ph.content ELSE NULL END
      )
      ORDER BY ph.tier ASC
    ),
    '[]'::jsonb
  )
  INTO v_hints
  FROM public.puzzle_hints ph
  LEFT JOIN public.player_hint_unlocks phu
    ON phu.hint_id = ph.id AND phu.session_id = v_puzzle.session_id
  WHERE ph.puzzle_id = v_puzzle.id
    AND ph.is_active = true;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', pa.id,
        'submitted_answer', pa.submitted_answer,
        'is_correct', pa.is_correct,
        'feedback_shown', pa.feedback_shown,
        'created_at', pa.created_at
      )
      ORDER BY pa.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_attempts
  FROM (
    SELECT * FROM public.puzzle_attempts
    WHERE puzzle_id = v_puzzle.id
      AND (public.is_game_master() OR player_id = auth.uid())
    ORDER BY created_at DESC
    LIMIT 10
  ) pa;

  RETURN jsonb_build_object(
    'puzzle', jsonb_build_object(
      'id', v_puzzle.id,
      'session_id', v_puzzle.session_id,
      'chapter_id', v_puzzle.chapter_id,
      'puzzle_number', v_puzzle.puzzle_number,
      'order_in_chapter', v_puzzle.order_in_chapter,
      'title', v_puzzle.title,
      'story_intro', v_puzzle.story_intro,
      'prompt', v_puzzle.prompt,
      'instructions', v_puzzle.instructions,
      'puzzle_type', v_puzzle.puzzle_type,
      'difficulty', v_puzzle.difficulty,
      'points', v_puzzle.points,
      'media_url', v_puzzle.media_url,
      'media_caption', v_puzzle.media_caption,
      'options_json', v_puzzle.options_json,
      'crafting_config_json', v_puzzle.crafting_config_json,
      'status', v_puzzle.status,
      'wrong_attempt_count', v_puzzle.wrong_attempt_count,
      'solved_at', v_puzzle.solved_at,
      'success_feedback', CASE WHEN v_puzzle.status = 'solved' THEN v_puzzle.success_feedback ELSE NULL END
    ),
    'crafting_items', v_items_json,
    'crafting_assets', v_assets_json,
    'hints_enabled', v_session.hints_enabled,
    'hints', v_hints,
    'attempts', v_attempts
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. Extend Existing submit_puzzle_answer with Authoritative Crafting Validation
--    (Single unified engine — optional 5th param p_crafting_action DEFAULT NULL!)
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.submit_puzzle_answer(uuid, text, text, text[]);

CREATE OR REPLACE FUNCTION public.submit_puzzle_answer(
  p_puzzle_id uuid,
  p_text_answer text DEFAULT NULL,
  p_option_id text DEFAULT NULL,
  p_timeline_order text[] DEFAULT NULL,
  p_crafting_action jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_puzzle public.puzzles;
  v_chapter public.chapters;
  v_session public.game_sessions;
  v_secret public.puzzle_secrets;
  v_is_correct boolean := false;
  v_normalized_input text;
  v_variant text;
  v_display_submission text;
  v_payload jsonb;
  v_next_puzzle public.puzzles;
  v_next_chapter public.chapters;
  v_next_chapter_first_puzzle public.puzzles;
  v_chapter_completed boolean := false;
  v_awarded_fragment public.map_fragments;
  v_expedition_completed boolean := false;
  v_remaining_in_chapter integer;
  v_next_spot public.fictional_treasure_spots;
  v_spot_count integer;
  v_target_order integer;
  v_current_order integer;
  -- Crafting validation locals
  v_sol jsonb;
  v_expected_recipe text[];
  v_submitted_recipe text[];
  v_expected_seq text[];
  v_submitted_seq text[];
  v_expected_places jsonb;
  v_submitted_places jsonb;
  v_expected_conns text[];
  v_submitted_conns text[];
  v_craft_ok boolean := true;
  v_checked_any boolean := false;
  v_reward_item public.crafting_items;
  v_reward_asset public.asset_registry;
BEGIN
  IF NOT public.is_player() THEN
    RAISE EXCEPTION 'Forbidden: Only the authenticated player may submit puzzle answers'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_puzzle FROM public.puzzles WHERE id = p_puzzle_id FOR UPDATE;
  IF NOT FOUND OR NOT v_puzzle.is_active THEN
    RAISE EXCEPTION 'Puzzle not found or inactive' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_chapter FROM public.chapters WHERE id = v_puzzle.chapter_id FOR UPDATE;
  SELECT * INTO v_session FROM public.game_sessions WHERE id = v_puzzle.session_id FOR UPDATE;

  IF v_session.status <> 'active' THEN
    RAISE EXCEPTION 'Expedition is not currently active (status: %)', v_session.status
      USING ERRCODE = 'P0001';
  END IF;

  IF v_chapter.status = 'locked' OR v_puzzle.status = 'locked' THEN
    RAISE EXCEPTION 'Locked: You cannot submit an answer for a locked puzzle'
      USING ERRCODE = '42501';
  END IF;

  IF v_puzzle.status = 'solved' THEN
    RETURN jsonb_build_object(
      'is_correct', true,
      'already_solved', true,
      'relocated', false,
      'feedback', v_puzzle.success_feedback,
      'points_awarded', 0,
      'chapter_completed', false,
      'awarded_fragment', NULL
    );
  END IF;

  SELECT * INTO v_secret FROM public.puzzle_secrets WHERE puzzle_id = v_puzzle.id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Puzzle answer key not configured on server';
  END IF;

  -- =========================================================================
  -- A. MEMORY CRAFTING ENGINE VALIDATION (when p_crafting_action is supplied)
  -- =========================================================================
  IF p_crafting_action IS NOT NULL THEN
    v_sol := v_secret.crafting_solution_json;
    IF v_sol IS NULL THEN
      RAISE EXCEPTION 'Crafting recipe not configured on server';
    END IF;

    v_payload := p_crafting_action;
    v_display_submission := COALESCE(
      p_crafting_action->>'summary',
      'Crafted action'
    );

    -- 1. COMBINE (order-independent exact set match)
    IF v_sol ? 'recipe_item_ids' THEN
      v_checked_any := true;
      SELECT ARRAY(SELECT elem FROM jsonb_array_elements_text(v_sol->'recipe_item_ids') elem ORDER BY elem)
        INTO v_expected_recipe;
      SELECT ARRAY(SELECT elem FROM jsonb_array_elements_text(COALESCE(p_crafting_action->'combined_item_ids', '[]'::jsonb)) elem ORDER BY elem)
        INTO v_submitted_recipe;

      IF COALESCE(array_length(v_submitted_recipe, 1), 0) = 0 THEN
        RAISE EXCEPTION 'Select ingredients in the crafting tray before combining';
      END IF;
      IF v_submitted_recipe IS DISTINCT FROM v_expected_recipe THEN
        v_craft_ok := false;
      END IF;
    END IF;

    -- 2. SEQUENCE (exact chronological order match)
    IF v_sol ? 'expected_sequence' THEN
      v_checked_any := true;
      SELECT ARRAY(SELECT elem FROM jsonb_array_elements_text(v_sol->'expected_sequence') elem)
        INTO v_expected_seq;
      SELECT ARRAY(SELECT elem FROM jsonb_array_elements_text(COALESCE(p_crafting_action->'sequence_ids', '[]'::jsonb)) elem)
        INTO v_submitted_seq;

      IF COALESCE(array_length(v_submitted_seq, 1), 0) = 0 THEN
        RAISE EXCEPTION 'Arrange the sequence before confirming';
      END IF;
      IF v_submitted_seq IS DISTINCT FROM v_expected_seq THEN
        v_craft_ok := false;
      END IF;
    END IF;

    -- 3. PLACE (exact slot_id -> item_id mapping match)
    IF v_sol ? 'expected_placements' THEN
      v_checked_any := true;
      v_expected_places := v_sol->'expected_placements';
      v_submitted_places := COALESCE(p_crafting_action->'placements', '{}'::jsonb);

      IF v_submitted_places = '{}'::jsonb THEN
        RAISE EXCEPTION 'Place the items into their slots before confirming';
      END IF;
      IF v_submitted_places IS DISTINCT FROM v_expected_places THEN
        v_craft_ok := false;
      END IF;
    END IF;

    -- 4. CONNECT (order-independent pair set match)
    IF v_sol ? 'expected_connections' THEN
      v_checked_any := true;
      SELECT ARRAY(
        SELECT (pair->>0) || '::' || (pair->>1)
        FROM jsonb_array_elements(v_sol->'expected_connections') pair
        ORDER BY 1
      ) INTO v_expected_conns;

      SELECT ARRAY(
        SELECT (pair->>0) || '::' || (pair->>1)
        FROM jsonb_array_elements(COALESCE(p_crafting_action->'connections', '[]'::jsonb)) pair
        ORDER BY 1
      ) INTO v_submitted_conns;

      IF COALESCE(array_length(v_submitted_conns, 1), 0) = 0 THEN
        RAISE EXCEPTION 'Connect the matching symbols before confirming';
      END IF;
      IF v_submitted_conns IS DISTINCT FROM v_expected_conns THEN
        v_craft_ok := false;
      END IF;
    END IF;

    v_is_correct := (v_checked_any AND v_craft_ok);

  -- =========================================================================
  -- B. LEGACY PHASE 2 VALIDATION (Preserved for 100% backward compatibility)
  -- =========================================================================
  ELSIF v_puzzle.puzzle_type = 'MULTIPLE_CHOICE' THEN
    IF trim(COALESCE(p_option_id, '')) = '' THEN
      RAISE EXCEPTION 'Please select an option before submitting';
    END IF;
    v_display_submission := trim(p_option_id);
    v_payload := jsonb_build_object('option_id', v_display_submission);
    v_is_correct := (lower(trim(p_option_id)) = lower(trim(COALESCE(v_secret.correct_option_id, ''))));

  ELSIF v_puzzle.puzzle_type = 'TIMELINE_ORDER' THEN
    IF p_timeline_order IS NULL OR COALESCE(array_length(p_timeline_order, 1), 0) = 0 THEN
      RAISE EXCEPTION 'Please arrange the timeline cards before submitting';
    END IF;
    v_display_submission := array_to_string(p_timeline_order, ' -> ');
    v_payload := jsonb_build_object('timeline_order', to_jsonb(p_timeline_order));
    v_is_correct := (p_timeline_order = v_secret.expected_order);

  ELSE
    IF trim(COALESCE(p_text_answer, '')) = '' THEN
      RAISE EXCEPTION 'Please enter your answer before submitting';
    END IF;
    v_display_submission := trim(p_text_answer);
    v_payload := jsonb_build_object('text_answer', v_display_submission);
    v_normalized_input := public.normalize_puzzle_answer(p_text_answer, v_secret.normalization_mode);

    IF v_secret.accepted_answers IS NOT NULL THEN
      FOREACH v_variant IN ARRAY v_secret.accepted_answers LOOP
        IF v_normalized_input = public.normalize_puzzle_answer(v_variant, v_secret.normalization_mode) THEN
          v_is_correct := true;
          EXIT;
        END IF;
      END LOOP;
    END IF;
  END IF;

  -- Record attempt
  INSERT INTO public.puzzle_attempts (
    session_id, puzzle_id, player_id, submitted_answer, submitted_payload,
    is_correct, triggered_relocation, feedback_shown
  ) VALUES (
    v_puzzle.session_id, v_puzzle.id, auth.uid(), v_display_submission, v_payload,
    v_is_correct, (NOT v_is_correct),
    CASE WHEN v_is_correct THEN v_puzzle.success_feedback ELSE v_puzzle.wrong_feedback END
  );

  INSERT INTO public.player_progress (
    session_id, player_id, current_chapter_id, current_puzzle_id, total_attempts, last_active_at
  ) VALUES (
    v_puzzle.session_id, auth.uid(), v_chapter.id, v_puzzle.id, 1, now()
  )
  ON CONFLICT (session_id, player_id) DO UPDATE
  SET total_attempts = player_progress.total_attempts + 1, last_active_at = now();

  -- WRONG ANSWER PATH: Relocate fictional chart treasure to strictly different spot!
  IF NOT v_is_correct THEN
    UPDATE public.puzzles
    SET wrong_attempt_count = wrong_attempt_count + 1
    WHERE id = v_puzzle.id
    RETURNING * INTO v_puzzle;

    SELECT count(*) INTO v_spot_count FROM public.fictional_treasure_spots;
    SELECT sort_order INTO v_current_order
    FROM public.fictional_treasure_spots
    WHERE spot_key = v_session.fictional_treasure_spot_id;

    v_current_order := COALESCE(v_current_order, 1);
    v_target_order := ((v_current_order - 1 + 1 + (v_session.relocation_count % GREATEST(1, v_spot_count - 2))) % v_spot_count) + 1;

    SELECT * INTO v_next_spot
    FROM public.fictional_treasure_spots
    WHERE sort_order = v_target_order
      AND spot_key <> v_session.fictional_treasure_spot_id
    LIMIT 1;

    IF v_next_spot.spot_key IS NULL THEN
      SELECT * INTO v_next_spot
      FROM public.fictional_treasure_spots
      WHERE spot_key <> v_session.fictional_treasure_spot_id
      ORDER BY sort_order ASC
      LIMIT 1;
    END IF;

    UPDATE public.game_sessions
    SET
      total_wrong_attempts = total_wrong_attempts + 1,
      relocation_count = relocation_count + 1,
      fictional_treasure_spot_id = v_next_spot.spot_key,
      fictional_treasure_label = v_next_spot.label,
      fictional_treasure_x = v_next_spot.map_x,
      fictional_treasure_y = v_next_spot.map_y,
      fictional_treasure_whisper = v_next_spot.compass_whisper
    WHERE id = v_puzzle.session_id
    RETURNING * INTO v_session;

    INSERT INTO public.game_events (
      session_id, player_id, chapter_id, puzzle_id, event_type, title, narrative, metadata
    ) VALUES (
      v_puzzle.session_id, auth.uid(), v_chapter.id, v_puzzle.id,
      'treasure_relocated',
      'The Tides Shifted: ' || v_next_spot.label,
      v_next_spot.relocation_message,
      jsonb_build_object(
        'spot_key', v_next_spot.spot_key,
        'label', v_next_spot.label,
        'map_x', v_next_spot.map_x,
        'map_y', v_next_spot.map_y,
        'relocation_count', v_session.relocation_count
      )
    );

    RETURN jsonb_build_object(
      'is_correct', false,
      'already_solved', false,
      'relocated', true,
      'feedback', v_puzzle.wrong_feedback,
      'decoy_clue', v_puzzle.decoy_clue,
      'relocation_message', v_next_spot.relocation_message,
      'treasure_spot', jsonb_build_object(
        'spot_key', v_next_spot.spot_key,
        'label', v_next_spot.label,
        'region_name', v_next_spot.region_name,
        'map_x', v_next_spot.map_x,
        'map_y', v_next_spot.map_y,
        'compass_whisper', v_next_spot.compass_whisper,
        'relocation_count', v_session.relocation_count
      ),
      'wrong_attempt_count', v_puzzle.wrong_attempt_count,
      'puzzle_status', v_puzzle.status
    );
  END IF;

  -- CORRECT ANSWER PATH
  UPDATE public.puzzles
  SET status = 'solved', solved_at = now()
  WHERE id = v_puzzle.id
  RETURNING * INTO v_puzzle;

  -- Resolve crafted memory reward if configured
  IF v_puzzle.crafting_config_json IS NOT NULL AND (v_puzzle.crafting_config_json->>'reward_item_id') IS NOT NULL THEN
    SELECT * INTO v_reward_item
    FROM public.crafting_items
    WHERE item_id = (v_puzzle.crafting_config_json->>'reward_item_id');

    IF v_reward_item.asset_id IS NOT NULL THEN
      SELECT * INTO v_reward_asset
      FROM public.asset_registry
      WHERE asset_id = v_reward_item.asset_id;
    END IF;
  END IF;

  UPDATE public.player_progress
  SET
    completed_puzzle_ids = CASE
      WHEN v_puzzle.id = ANY(completed_puzzle_ids) THEN completed_puzzle_ids
      ELSE array_append(completed_puzzle_ids, v_puzzle.id)
    END,
    total_points = total_points + v_puzzle.points,
    last_active_at = now()
  WHERE session_id = v_puzzle.session_id AND player_id = auth.uid();

  INSERT INTO public.game_events (
    session_id, player_id, chapter_id, puzzle_id, event_type, title, narrative, metadata
  ) VALUES (
    v_puzzle.session_id, auth.uid(), v_chapter.id, v_puzzle.id,
    'puzzle_solved',
    CASE WHEN v_reward_item.item_id IS NOT NULL
      THEN 'Memory Crafted: ' || v_reward_item.display_name
      ELSE 'Trial Unsealed: ' || v_puzzle.title
    END,
    COALESCE(NULLIF(v_reward_item.description, ''), v_puzzle.success_feedback),
    jsonb_build_object('points', v_puzzle.points, 'puzzle_number', v_puzzle.puzzle_number, 'reward_item_id', v_reward_item.item_id)
  );

  -- Unlock next puzzle or complete chapter & award unique Map Fragment
  SELECT * INTO v_next_puzzle
  FROM public.puzzles
  WHERE chapter_id = v_chapter.id AND is_active = true AND status = 'locked'
  ORDER BY order_in_chapter ASC
  LIMIT 1;

  IF v_next_puzzle.id IS NOT NULL THEN
    UPDATE public.puzzles SET status = 'active' WHERE id = v_next_puzzle.id;
    UPDATE public.player_progress
    SET current_puzzle_id = v_next_puzzle.id, last_active_at = now()
    WHERE session_id = v_puzzle.session_id AND player_id = auth.uid();
  ELSE
    SELECT count(*) INTO v_remaining_in_chapter
    FROM public.puzzles
    WHERE chapter_id = v_chapter.id AND is_active = true AND status <> 'solved';

    IF v_remaining_in_chapter = 0 AND v_chapter.status <> 'completed' THEN
      v_chapter_completed := true;
      UPDATE public.chapters SET status = 'completed', completed_at = now()
      WHERE id = v_chapter.id RETURNING * INTO v_chapter;

      UPDATE public.player_progress
      SET
        completed_chapter_ids = CASE
          WHEN v_chapter.id = ANY(completed_chapter_ids) THEN completed_chapter_ids
          ELSE array_append(completed_chapter_ids, v_chapter.id)
        END,
        last_active_at = now()
      WHERE session_id = v_puzzle.session_id AND player_id = auth.uid();

      UPDATE public.map_fragments
      SET is_collected = true, collected_at = now()
      WHERE session_id = v_puzzle.session_id
        AND chapter_id = v_chapter.id
        AND is_collected = false
      RETURNING * INTO v_awarded_fragment;

      INSERT INTO public.game_events (
        session_id, player_id, chapter_id, event_type, title, narrative, metadata
      ) VALUES (
        v_puzzle.session_id, auth.uid(), v_chapter.id,
        'chapter_completed',
        'Island ' || v_chapter.roman_numeral || ' Charted',
        'All trials on "' || v_chapter.title || '" have been conquered.',
        jsonb_build_object('chapter_number', v_chapter.chapter_number)
      );

      IF v_awarded_fragment.id IS NOT NULL THEN
        INSERT INTO public.game_events (
          session_id, player_id, chapter_id, event_type, title, narrative, metadata
        ) VALUES (
          v_puzzle.session_id, auth.uid(), v_chapter.id,
          'fragment_awarded',
          'Fragment Recovered: ' || v_awarded_fragment.title,
          v_awarded_fragment.inscription,
          jsonb_build_object('fragment_number', v_awarded_fragment.fragment_number)
        );
      END IF;

      SELECT * INTO v_next_chapter
      FROM public.chapters
      WHERE session_id = v_puzzle.session_id
        AND chapter_number = v_chapter.chapter_number + 1
        AND is_active = true
      LIMIT 1;

      IF v_next_chapter.id IS NOT NULL THEN
        UPDATE public.chapters
        SET status = 'active', unlocked_at = COALESCE(unlocked_at, now())
        WHERE id = v_next_chapter.id RETURNING * INTO v_next_chapter;

        SELECT * INTO v_next_chapter_first_puzzle
        FROM public.puzzles
        WHERE chapter_id = v_next_chapter.id AND is_active = true
        ORDER BY order_in_chapter ASC
        LIMIT 1;

        IF v_next_chapter_first_puzzle.id IS NOT NULL THEN
          UPDATE public.puzzles SET status = 'active'
          WHERE id = v_next_chapter_first_puzzle.id AND status = 'locked';
        END IF;

        UPDATE public.game_sessions
        SET current_chapter_number = v_next_chapter.chapter_number
        WHERE id = v_puzzle.session_id;

        UPDATE public.player_progress
        SET current_chapter_id = v_next_chapter.id,
            current_puzzle_id = v_next_chapter_first_puzzle.id,
            last_active_at = now()
        WHERE session_id = v_puzzle.session_id AND player_id = auth.uid();

        INSERT INTO public.game_events (
          session_id, player_id, chapter_id, event_type, title, narrative, metadata
        ) VALUES (
          v_puzzle.session_id, auth.uid(), v_next_chapter.id,
          'island_discovered',
          'Sea Fog Clears: Island ' || v_next_chapter.roman_numeral,
          'The mist parts to reveal "' || v_next_chapter.title || '" on your nautical chart.',
          jsonb_build_object('chapter_number', v_next_chapter.chapter_number)
        );
      ELSE
        v_expedition_completed := true;
        UPDATE public.game_sessions
        SET status = 'completed', completed_at = COALESCE(completed_at, now())
        WHERE id = v_puzzle.session_id;

        UPDATE public.player_progress
        SET current_puzzle_id = NULL, last_active_at = now()
        WHERE session_id = v_puzzle.session_id AND player_id = auth.uid();

        INSERT INTO public.game_events (
          session_id, player_id, chapter_id, event_type, title, narrative
        ) VALUES (
          v_puzzle.session_id, auth.uid(), v_chapter.id,
          'expedition_completed',
          'All Three Map Fragments Recovered',
          'All three pieces of the chart now rest in your Leather Satchel. Open the Chart Table to assemble them.'
        );
      END IF;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'is_correct', true,
    'already_solved', false,
    'relocated', false,
    'feedback', v_puzzle.success_feedback,
    'points_awarded', v_puzzle.points,
    'crafted_reward', CASE
      WHEN v_reward_item.item_id IS NOT NULL THEN jsonb_build_object(
        'item_id', v_reward_item.item_id,
        'display_name', v_reward_item.display_name,
        'description', v_reward_item.description,
        'asset_url', v_reward_asset.url,
        'glyph_key', COALESCE(v_reward_asset.glyph_key, 'sparkle')
      )
      ELSE NULL
    END,
    'next_puzzle_id', COALESCE(v_next_puzzle.id, v_next_chapter_first_puzzle.id),
    'chapter_completed', v_chapter_completed,
    'unlocked_chapter_number', v_next_chapter.chapter_number,
    'expedition_completed', v_expedition_completed,
    'awarded_fragment', CASE
      WHEN v_awarded_fragment.id IS NOT NULL THEN jsonb_build_object(
        'id', v_awarded_fragment.id,
        'fragment_number', v_awarded_fragment.fragment_number,
        'title', v_awarded_fragment.title,
        'inscription', v_awarded_fragment.inscription,
        'memory_note', v_awarded_fragment.memory_note
      )
      ELSE NULL
    END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_puzzle_answer(uuid, text, text, text[], jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_puzzle_answer(uuid, text, text, text[], jsonb) TO authenticated;

-- ----------------------------------------------------------------------------
-- 8. GM-Only RPC for Zero-Code Content Package Swaps (Acceptance Test #7!)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.gm_apply_crafting_puzzle_config(
  p_puzzle_id uuid,
  p_assets jsonb DEFAULT '[]'::jsonb,
  p_items jsonb DEFAULT '[]'::jsonb,
  p_title text DEFAULT NULL,
  p_prompt text DEFAULT NULL,
  p_crafting_config jsonb DEFAULT NULL,
  p_crafting_solution jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_asset jsonb;
  v_item jsonb;
  v_puzzle public.puzzles;
BEGIN
  IF NOT public.is_game_master() THEN
    RAISE EXCEPTION 'Forbidden: Game Master privileges required' USING ERRCODE = '42501';
  END IF;

  FOR v_asset IN SELECT * FROM jsonb_array_elements(COALESCE(p_assets, '[]'::jsonb)) LOOP
    INSERT INTO public.asset_registry (asset_id, asset_type, url, glyph_key, alt_text, is_demo)
    VALUES (
      v_asset->>'asset_id',
      COALESCE(v_asset->>'asset_type', 'item_art'),
      v_asset->>'url',
      COALESCE(v_asset->>'glyph_key', 'sparkle'),
      COALESCE(v_asset->>'alt_text', ''),
      COALESCE((v_asset->>'is_demo')::boolean, true)
    )
    ON CONFLICT (asset_id) DO UPDATE SET
      asset_type = EXCLUDED.asset_type,
      url = EXCLUDED.url,
      glyph_key = EXCLUDED.glyph_key,
      alt_text = EXCLUDED.alt_text,
      is_demo = EXCLUDED.is_demo;
  END LOOP;

  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_items, '[]'::jsonb)) LOOP
    INSERT INTO public.crafting_items (item_id, display_name, description, asset_id, is_crafted_reward, is_demo)
    VALUES (
      v_item->>'item_id',
      v_item->>'display_name',
      COALESCE(v_item->>'description', ''),
      v_item->>'asset_id',
      COALESCE((v_item->>'is_crafted_reward')::boolean, false),
      COALESCE((v_item->>'is_demo')::boolean, true)
    )
    ON CONFLICT (item_id) DO UPDATE SET
      display_name = EXCLUDED.display_name,
      description = EXCLUDED.description,
      asset_id = EXCLUDED.asset_id,
      is_crafted_reward = EXCLUDED.is_crafted_reward,
      is_demo = EXCLUDED.is_demo;
  END LOOP;

  UPDATE public.puzzles
  SET
    title = COALESCE(NULLIF(trim(p_title), ''), title),
    prompt = COALESCE(NULLIF(trim(p_prompt), ''), prompt),
    crafting_config_json = COALESCE(p_crafting_config, crafting_config_json)
  WHERE id = p_puzzle_id
  RETURNING * INTO v_puzzle;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Puzzle not found';
  END IF;

  IF p_crafting_solution IS NOT NULL THEN
    UPDATE public.puzzle_secrets
    SET crafting_solution_json = p_crafting_solution
    WHERE puzzle_id = p_puzzle_id;
  END IF;

  INSERT INTO public.gm_audit_logs (session_id, actor_id, action, payload)
  VALUES (
    v_puzzle.session_id,
    auth.uid(),
    'gm_apply_crafting_puzzle_config',
    jsonb_build_object('puzzle_id', p_puzzle_id, 'title', v_puzzle.title)
  );

  RETURN jsonb_build_object('applied', true, 'puzzle_id', p_puzzle_id, 'title', v_puzzle.title);
END;
$$;

REVOKE ALL ON FUNCTION public.gm_apply_crafting_puzzle_config(uuid, jsonb, jsonb, text, text, jsonb, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gm_apply_crafting_puzzle_config(uuid, jsonb, jsonb, text, text, jsonb, jsonb) TO authenticated;
