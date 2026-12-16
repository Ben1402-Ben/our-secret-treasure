-- ============================================================================
-- OUR SECRET TREASURE — Phase 3 Final Audit Stabilization (Additive Only)
--   1. Server-side crafting action shape/scene/duplicate/completeness validation
--      (invalid/forged/cross-scene actions rejected with ZERO penalty/relocation)
--   2. Server-derived attempt display summary (never trusts client summary)
--   3. Closes direct Player SELECT on crafting_items & asset_registry
--      (Player receives ONLY scoped scene items/assets via workspace RPC)
--   4. Aligns all 36 progressive 3-tier demo hints with Memory Crafting trials
-- ============================================================================

CREATE OR REPLACE FUNCTION public.assert_crafting_action_valid(p_cfg jsonb, p_action jsonb)
RETURNS void
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_scene text[];
  v_ids text[];
  v_slots text[];
  v_nodes text[];
  v_left text[];
  v_right text[];
BEGIN
  IF p_cfg IS NULL THEN
    RAISE EXCEPTION 'This trial does not accept crafting actions';
  END IF;
  IF jsonb_typeof(p_action) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Malformed crafting action';
  END IF;

  v_scene := ARRAY(
    SELECT o->>'item_id'
    FROM jsonb_array_elements(COALESCE(p_cfg->'scene_objects', '[]'::jsonb)) o
  );

  -- COMBINE
  IF p_action ? 'combined_item_ids' THEN
    IF jsonb_typeof(p_action->'combined_item_ids') <> 'array' THEN
      RAISE EXCEPTION 'Malformed crafting tray';
    END IF;
    v_ids := ARRAY(SELECT jsonb_array_elements_text(p_action->'combined_item_ids'));
    IF cardinality(v_ids) = 0 THEN
      RAISE EXCEPTION 'Select ingredients in the crafting tray before combining';
    END IF;
    IF cardinality(v_ids) > COALESCE((p_cfg->>'combine_slots')::int, 3) THEN
      RAISE EXCEPTION 'Too many relics in the crafting tray';
    END IF;
    IF cardinality(v_ids) <> (SELECT count(DISTINCT x) FROM unnest(v_ids) x) THEN
      RAISE EXCEPTION 'Each relic can only be added to the tray once';
    END IF;
    IF cardinality(v_scene) > 0 AND NOT (v_ids <@ v_scene) THEN
      RAISE EXCEPTION 'That relic is not available in this scene';
    END IF;
  END IF;

  -- PLACE
  IF p_action ? 'placements' THEN
    IF jsonb_typeof(p_action->'placements') <> 'object' THEN
      RAISE EXCEPTION 'Malformed relic placements';
    END IF;
    v_slots := ARRAY(
      SELECT s->>'slot_id'
      FROM jsonb_array_elements(COALESCE(p_cfg->'placement_slots', '[]'::jsonb)) s
    );
    v_ids := ARRAY(SELECT value FROM jsonb_each_text(p_action->'placements'));
    IF NOT (ARRAY(SELECT jsonb_object_keys(p_action->'placements')) <@ v_slots) THEN
      RAISE EXCEPTION 'That placement socket does not exist in this scene';
    END IF;
    IF cardinality(v_ids) <> cardinality(v_slots) THEN
      RAISE EXCEPTION 'Seat a relic in every socket before confirming';
    END IF;
    IF cardinality(v_ids) <> (SELECT count(DISTINCT x) FROM unnest(v_ids) x) THEN
      RAISE EXCEPTION 'Each relic can only occupy one socket';
    END IF;
    IF cardinality(v_scene) > 0 AND NOT (v_ids <@ v_scene) THEN
      RAISE EXCEPTION 'That relic is not available in this scene';
    END IF;
  END IF;

  -- SEQUENCE
  IF p_action ? 'sequence_ids' THEN
    IF jsonb_typeof(p_action->'sequence_ids') <> 'array' THEN
      RAISE EXCEPTION 'Malformed sequence';
    END IF;
    v_nodes := ARRAY(
      SELECT n->>'node_id'
      FROM jsonb_array_elements(COALESCE(p_cfg->'sequence_nodes', '[]'::jsonb)) n
    );
    v_ids := ARRAY(SELECT jsonb_array_elements_text(p_action->'sequence_ids'));
    IF NOT (v_ids <@ v_nodes)
       OR cardinality(v_ids) <> (SELECT count(DISTINCT x) FROM unnest(v_ids) x) THEN
      RAISE EXCEPTION 'That sequence contains unknown or repeated relics';
    END IF;
    IF cardinality(v_ids) <> cardinality(v_nodes) THEN
      RAISE EXCEPTION 'Arrange every relic before confirming';
    END IF;
  END IF;

  -- CONNECT
  IF p_action ? 'connections' THEN
    IF jsonb_typeof(p_action->'connections') <> 'array' THEN
      RAISE EXCEPTION 'Malformed connections';
    END IF;
    v_left := ARRAY(SELECT c->>0 FROM jsonb_array_elements(p_action->'connections') c);
    v_right := ARRAY(SELECT c->>1 FROM jsonb_array_elements(p_action->'connections') c);
    IF NOT (v_left <@ ARRAY(SELECT l->>'id' FROM jsonb_array_elements(COALESCE(p_cfg->'connect_pairs'->'left', '[]'::jsonb)) l))
       OR NOT (v_right <@ ARRAY(SELECT r->>'id' FROM jsonb_array_elements(COALESCE(p_cfg->'connect_pairs'->'right', '[]'::jsonb)) r)) THEN
      RAISE EXCEPTION 'Those symbols do not exist in this scene';
    END IF;
    IF cardinality(v_left) <> (SELECT count(DISTINCT x) FROM unnest(v_left) x)
       OR cardinality(v_right) <> (SELECT count(DISTINCT x) FROM unnest(v_right) x) THEN
      RAISE EXCEPTION 'Each symbol can only be linked once';
    END IF;
    IF cardinality(v_left) <> jsonb_array_length(COALESCE(p_cfg->'connect_pairs'->'left', '[]'::jsonb)) THEN
      RAISE EXCEPTION 'Link every symbol before confirming';
    END IF;
  END IF;
END;
$$;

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

    PERFORM public.assert_crafting_action_valid(v_puzzle.crafting_config_json, p_crafting_action);
    v_payload := p_crafting_action - 'summary';
    v_display_submission := 'Crafted action';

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

-- Close direct Player SELECT on crafting_items & asset_registry (scoped RPC remains authoritative)
DROP POLICY IF EXISTS "asset_registry_select_auth" ON public.asset_registry;
DROP POLICY IF EXISTS "crafting_items_select_auth" ON public.crafting_items;

-- Align progressive 3-tier demo hints with Memory Crafting trials (Trials 1-12)
DO $$
DECLARE
  v_hints jsonb := '[
    [1, 1, "[DEMO] Look across the lantern-lit desk for three essentials of a pure warm brew."],
    [1, 2, "[DEMO] Leave out the extra spice—only beans, heated water, and a vessel belong in the tray."],
    [1, 3, "[DEMO] Combine Roasted Coffee Beans + Steaming Brass Kettle + Empty Porcelain Cup."],
    [2, 1, "[DEMO] Gather all three harbor lantern parts from the cove pier before seating them."],
    [2, 2, "[DEMO] Fuel belongs in the reservoir, spark belongs at the wick, and glass shields the wind."],
    [2, 3, "[DEMO] Seat Amber Lamp Oil -> Oil Reservoir, Brass Strike Match -> Wick Ignition, Curved Glass Chimney -> Wind Shield."],
    [3, 1, "[DEMO] Match each physical part of the heirloom compass on the left to what it does on the right."],
    [3, 2, "[DEMO] The rose dial marks cardinal bearings, the steel needle finds north, and the lid protects glass."],
    [3, 3, "[DEMO] Link Dial -> 32 Cardinal Bearings, Needle -> True North, Crested Lid -> Shields Glass Face."],
    [4, 1, "[DEMO] Trace the chronological arc of our earliest chapter from first spark to realization."],
    [4, 2, "[DEMO] Start with First Message & Spark, then First Coffee Together, then Late-Night Walk Home."],
    [4, 3, "[DEMO] Tap in order: 1 First Message -> 2 First Coffee -> 3 Late-Night Walk -> 4 Knowing It Was Special."],
    [5, 1, "[DEMO] Three elements from Crescent Cove belong to the shore itself; driftwood is a decoy."],
    [5, 2, "[DEMO] Gather tidewater, golden shore sand, and a spiral shell for the crafting tray."],
    [5, 3, "[DEMO] Combine Seawater Bucket + Golden Sand Vial + Spiral Seashell."],
    [6, 1, "[DEMO] Collect all three dining keepsakes from the candlelit scene, then seat each in its holder."],
    [6, 2, "[DEMO] The beeswax taper belongs in the candlestick; the porcelain cup goes at the guest setting."],
    [6, 3, "[DEMO] Seat Beeswax Taper -> Brass Candlestick, Porcelain Cup -> Guest Setting, Bistro Menu -> Menu Stand."],
    [7, 1, "[DEMO] Connect each unexpected detour on the left to the warm memory it created on the right."],
    [7, 2, "[DEMO] Rain brought one shared umbrella; the wrong turn revealed a hidden gem."],
    [7, 3, "[DEMO] Link Downpour -> Shared Umbrella, Wrong Turn -> Hidden Gem, Closing Lanterns -> Forgot the Hour."],
    [8, 1, "[DEMO] Search the twilight desk for all three pieces needed to awaken a midnight record."],
    [8, 2, "[DEMO] A record needs both a stylus to read the groove and its handwritten sleeve."],
    [8, 3, "[DEMO] Combine Midnight Vinyl Disc + Brass Gramophone Stylus + Handwritten Record Sleeve."],
    [9, 1, "[DEMO] Gather all three quiet tea-ritual objects resting on the sunlit balcony."],
    [9, 2, "[DEMO] Whisk, steamed milk, and stoneware bowl belong together in the crafting tray."],
    [9, 3, "[DEMO] Combine Bamboo Whisk + Steamed Milk Pitcher + Ceramic Tea Bowl."],
    [10, 1, "[DEMO] Three pieces in the observatory are optical instruments; leave the corroded gear behind."],
    [10, 2, "[DEMO] Gather the glass lens, copper barrel, and starlight prism to build the telescope."],
    [10, 3, "[DEMO] Combine Convex Glass Lens + Telescoping Copper Barrel + Starlight Prism."],
    [11, 1, "[DEMO] Order our four wishes from tonight (1) out toward our farthest shared horizon (4)."],
    [11, 2, "[DEMO] Tonight comes first, followed by an unhurried trip, then a cozy home of rituals."],
    [11, 3, "[DEMO] Tap in order: 1 Quiet Evening Tonight -> 2 Unhurried Trip -> 3 Cozy Home -> 4 Growing Old."],
    [12, 1, "[DEMO] This final trial uses three steps: collect all three celestial relics, bind them in the tray, and seat each mount."],
    [12, 2, "[DEMO] Place all three discs in the Brass Crafting Tray AND match Solar, Lunar, and Meridian to their mounts."],
    [12, 3, "[DEMO] Combine Sun + Moon + Meridian Ring, and seat Sun -> Solar Mount, Moon -> Lunar Mount, Ring -> Meridian Ring."]
  ]'::jsonb;
  v_row jsonb;
BEGIN
  FOR v_row IN SELECT * FROM jsonb_array_elements(v_hints) LOOP
    UPDATE public.puzzle_hints h
    SET content = v_row->>2
    FROM public.puzzles p
    WHERE h.puzzle_id = p.id
      AND p.puzzle_number = (v_row->>0)::int
      AND h.tier = (v_row->>1)::int;
  END LOOP;
END $$;
