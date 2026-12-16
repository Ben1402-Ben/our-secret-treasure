-- ============================================================================
-- OUR SECRET TREASURE — Phase 4 Trial Private Rewards (Letter or Picture)
-- Additive Migration
--   • Strictly PNG, JPEG, WebP only on private memories bucket (no video!)
--   • Private per-trial reward columns on FORCE-RLS public.puzzle_secrets
--   • Storage RLS allowing Player to read trial reward image ONLY once solved
--   • Upgrades player_get_puzzle_workspace, submit_puzzle_answer,
--     gm_export_content_package, and gm_publish_content_package
--   • Seeds Demo: Trial 1 -> Letter, Trial 2 -> Private Picture
-- ============================================================================

-- 1. Enforce PNG, JPEG, WebP only (remove video/audio container uploads)
UPDATE storage.buckets
SET allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id IN ('memories', 'map-fragments');

-- 2. Add per-trial private reward fields to FORCE-RLS puzzle_secrets
ALTER TABLE public.puzzle_secrets
  ADD COLUMN IF NOT EXISTS reward_type text NOT NULL DEFAULT 'none'
    CHECK (reward_type IN ('none', 'letter', 'image')),
  ADD COLUMN IF NOT EXISTS reward_title text,
  ADD COLUMN IF NOT EXISTS reward_letter_body text,
  ADD COLUMN IF NOT EXISTS reward_image_path text;

-- 3. Strict Storage RLS: Player can read a trial reward picture ONLY after solving that trial
DROP POLICY IF EXISTS "storage_player_read_solved_trial_rewards" ON storage.objects;
CREATE POLICY "storage_player_read_solved_trial_rewards"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'memories'
    AND public.is_player()
    AND EXISTS (
      SELECT 1
      FROM public.puzzles p
      JOIN public.puzzle_secrets ps ON ps.puzzle_id = p.id
      WHERE p.status = 'solved'
        AND ps.reward_type = 'image'
        AND ps.reward_image_path = storage.objects.name
    )
  );

-- 4. Seed Demo Rewards: Trial 1 = Letter, Trial 2 = Private Picture
UPDATE public.puzzle_secrets
SET
  reward_type = 'letter',
  reward_title = 'A Letter Sealed in Harbor Wax [Demo]',
  reward_letter_body = E'Dearest Mie,

Every great voyage begins with a single warm cup and a conversation neither of us wanted to end. You have broken the first seal of our chart.

Keep this note tucked inside your satchel—the tides ahead hold eleven more memories waiting just for you.

— Yours, The Cartographer',
  reward_image_path = NULL
WHERE puzzle_id = '44444444-4444-4444-8444-444444444401'::uuid;

UPDATE public.puzzle_secrets
SET
  reward_type = 'image',
  reward_title = 'Candlelit Harbor Keepsake [Demo]',
  reward_letter_body = NULL,
  reward_image_path = 'rewards/demo-trial-2-keepsake.jpg'
WHERE puzzle_id = '44444444-4444-4444-8444-444444444402'::uuid;

-- 5. Upgraded RPCs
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
  v_secret public.puzzle_secrets;
  v_trial_reward jsonb := NULL;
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

  IF v_puzzle.status = 'solved' THEN
    SELECT * INTO v_secret FROM public.puzzle_secrets WHERE puzzle_id = v_puzzle.id;
    IF FOUND AND v_secret.reward_type IN ('letter', 'image') THEN
      v_trial_reward := jsonb_build_object(
        'reward_type', v_secret.reward_type,
        'reward_title', COALESCE(v_secret.reward_title, v_puzzle.title),
        'reward_letter_body', CASE WHEN v_secret.reward_type = 'letter' THEN v_secret.reward_letter_body ELSE NULL END,
        'reward_image_path', CASE WHEN v_secret.reward_type = 'image' THEN v_secret.reward_image_path ELSE NULL END
      );
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'trial_reward', v_trial_reward,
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
    'trial_reward', CASE
      WHEN v_secret.reward_type IN ('letter', 'image') THEN jsonb_build_object(
        'reward_type', v_secret.reward_type,
        'reward_title', COALESCE(v_secret.reward_title, v_puzzle.title),
        'reward_letter_body', CASE WHEN v_secret.reward_type = 'letter' THEN v_secret.reward_letter_body ELSE NULL END,
        'reward_image_path', CASE WHEN v_secret.reward_type = 'image' THEN v_secret.reward_image_path ELSE NULL END
      )
      ELSE NULL
    END,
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

CREATE OR REPLACE FUNCTION public.gm_export_content_package(p_session_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session public.game_sessions;
  v_assets jsonb;
  v_items jsonb;
  v_puzzles jsonb;
  v_landmarks jsonb;
  v_discoveries jsonb;
  v_fragments jsonb;
BEGIN
  IF NOT public.is_game_master() THEN
    RAISE EXCEPTION 'Forbidden: Administrator privileges required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_session FROM public.game_sessions WHERE id = p_session_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Expedition session not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'asset_id', ar.asset_id,
        'asset_type', ar.asset_type,
        'url', ar.url,
        'glyph_key', ar.glyph_key,
        'alt_text', ar.alt_text,
        'is_demo', ar.is_demo
      ) ORDER BY ar.asset_id
    ), '[]'::jsonb
  ) INTO v_assets
  FROM public.asset_registry ar;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'item_id', ci.item_id,
        'display_name', ci.display_name,
        'description', ci.description,
        'asset_id', ci.asset_id,
        'is_crafted_reward', ci.is_crafted_reward,
        'is_demo', ci.is_demo
      ) ORDER BY ci.item_id
    ), '[]'::jsonb
  ) INTO v_items
  FROM public.crafting_items ci;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'puzzle_number', p.puzzle_number,
        'title', p.title,
        'story_intro', p.story_intro,
        'prompt', p.prompt,
        'crafting_config', p.crafting_config_json,
        'crafting_solution', ps.crafting_solution_json,
        'trial_reward', jsonb_build_object(
          'reward_type', COALESCE(ps.reward_type, 'none'),
          'reward_title', COALESCE(ps.reward_title, ''),
          'reward_letter_body', COALESCE(ps.reward_letter_body, ''),
          'reward_image_path', ps.reward_image_path
        ),
        'hints', COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object(
              'tier', ph.tier,
              'title', ph.title,
              'content', ph.content
            ) ORDER BY ph.tier
          )
          FROM public.puzzle_hints ph
          WHERE ph.puzzle_id = p.id AND ph.is_active = true
        ), '[]'::jsonb)
      ) ORDER BY p.puzzle_number
    ), '[]'::jsonb
  ) INTO v_puzzles
  FROM public.puzzles p
  LEFT JOIN public.puzzle_secrets ps ON ps.puzzle_id = p.id
  WHERE p.session_id = p_session_id AND p.is_active = true;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'landmark_key', wl.landmark_key,
        'title', wl.title,
        'subtitle', wl.subtitle,
        'lore_description', wl.lore_description,
        'map_x', wl.map_x,
        'map_y', wl.map_y
      ) ORDER BY wl.sort_order
    ), '[]'::jsonb
  ) INTO v_landmarks
  FROM public.world_landmarks wl
  WHERE wl.session_id = p_session_id AND wl.is_active = true;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'trigger_code', ee.trigger_code,
        'title', ee.title,
        'memory_date', ee.memory_date,
        'story_body', ee.story_body,
        'photo_storage_path', ee.photo_storage_path
      ) ORDER BY ee.created_at
    ), '[]'::jsonb
  ) INTO v_discoveries
  FROM public.easter_eggs ee
  WHERE ee.session_id = p_session_id;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'fragment_number', mf.fragment_number,
        'title', mf.title,
        'inscription', mf.inscription,
        'memory_note', mf.memory_note,
        'storage_path', mf.storage_path
      ) ORDER BY mf.fragment_number
    ), '[]'::jsonb
  ) INTO v_fragments
  FROM public.map_fragments mf
  WHERE mf.session_id = p_session_id;

  RETURN jsonb_build_object(
    'schema_version', '1.0.0',
    'package_id', 'exported-' || replace(p_session_id::text, '-', ''),
    'title', v_session.title || ' — Content Package Export',
    'is_demo', true,
    'assets', v_assets,
    'items', v_items,
    'puzzles', v_puzzles,
    'world', jsonb_build_object(
      'landmarks', v_landmarks,
      'discoveries', v_discoveries,
      'fragments', v_fragments
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.gm_export_content_package(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gm_export_content_package(uuid) TO authenticated;

-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.gm_publish_content_package(
  p_session_id uuid,
  p_package_json jsonb,
  p_force_active boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session public.game_sessions;
  v_prev_snapshot jsonb;
  v_asset jsonb;
  v_item jsonb;
  v_puz jsonb;
  v_hint jsonb;
  v_lm jsonb;
  v_disc jsonb;
  v_frag jsonb;
  v_puzzle_id uuid;
  v_puzzles_updated integer := 0;
BEGIN
  IF NOT public.is_game_master() THEN
    RAISE EXCEPTION 'Forbidden: Administrator privileges required' USING ERRCODE = '42501';
  END IF;

  IF p_package_json IS NULL OR jsonb_typeof(p_package_json) <> 'object' THEN
    RAISE EXCEPTION 'Invalid content package: JSON object required';
  END IF;

  IF COALESCE(p_package_json->>'schema_version', '') <> '1.0.0' THEN
    RAISE EXCEPTION 'Unsupported content package schema_version: %', COALESCE(p_package_json->>'schema_version', 'missing');
  END IF;

  SELECT * INTO v_session FROM public.game_sessions WHERE id = p_session_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Expedition session not found' USING ERRCODE = 'P0002';
  END IF;

  -- Active-Session Safety Policy: prevent silently mutating an active adventure
  IF v_session.status = 'active' AND NOT p_force_active THEN
    RAISE EXCEPTION 'Active expedition protection: Pause or seal the active expedition before publishing gameplay changes (or explicitly confirm override).'
      USING ERRCODE = 'P0001';
  END IF;

  -- Capture recoverable snapshot of currently published configuration BEFORE mutating
  v_prev_snapshot := public.gm_export_content_package(p_session_id);

  -- 1) Upsert assets
  FOR v_asset IN SELECT * FROM jsonb_array_elements(COALESCE(p_package_json->'assets', '[]'::jsonb)) LOOP
    IF COALESCE(trim(v_asset->>'asset_id'), '') = '' THEN
      RAISE EXCEPTION 'Invalid asset entry: asset_id is required';
    END IF;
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

  -- 2) Upsert items
  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_package_json->'items', '[]'::jsonb)) LOOP
    IF COALESCE(trim(v_item->>'item_id'), '') = '' OR COALESCE(trim(v_item->>'display_name'), '') = '' THEN
      RAISE EXCEPTION 'Invalid item entry: item_id and display_name are required';
    END IF;
    INSERT INTO public.crafting_items (item_id, display_name, description, asset_id, is_crafted_reward, is_demo)
    VALUES (
      v_item->>'item_id',
      v_item->>'display_name',
      COALESCE(v_item->>'description', ''),
      NULLIF(v_item->>'asset_id', ''),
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

  -- 3) Update puzzles, secrets, and 3-tier hints
  FOR v_puz IN SELECT * FROM jsonb_array_elements(COALESCE(p_package_json->'puzzles', '[]'::jsonb)) LOOP
    SELECT id INTO v_puzzle_id
    FROM public.puzzles
    WHERE session_id = p_session_id
      AND puzzle_number = (v_puz->>'puzzle_number')::integer;

    IF v_puzzle_id IS NULL THEN
      RAISE EXCEPTION 'Unknown puzzle_number "%" in content package', COALESCE(v_puz->>'puzzle_number', 'null');
    END IF;

    IF v_puz->'crafting_config' IS NULL OR v_puz->'crafting_solution' IS NULL THEN
      RAISE EXCEPTION 'Puzzle #% is missing crafting_config or crafting_solution', v_puz->>'puzzle_number';
    END IF;

    UPDATE public.puzzles
    SET
      title = COALESCE(NULLIF(trim(v_puz->>'title'), ''), title),
      story_intro = COALESCE(NULLIF(trim(v_puz->>'story_intro'), ''), story_intro),
      prompt = COALESCE(NULLIF(trim(v_puz->>'prompt'), ''), prompt),
      crafting_config_json = v_puz->'crafting_config'
    WHERE id = v_puzzle_id;

    IF v_puz ? 'trial_reward' AND jsonb_typeof(v_puz->'trial_reward') = 'object' THEN
      IF COALESCE(v_puz->'trial_reward'->>'reward_type', 'none') NOT IN ('none', 'letter', 'image') THEN
        RAISE EXCEPTION 'Unsupported trial reward_type "%" (only none, letter, or image allowed)', v_puz->'trial_reward'->>'reward_type';
      END IF;
      UPDATE public.puzzle_secrets
      SET
        crafting_solution_json = v_puz->'crafting_solution',
        reward_type = COALESCE(v_puz->'trial_reward'->>'reward_type', 'none'),
        reward_title = NULLIF(trim(COALESCE(v_puz->'trial_reward'->>'reward_title', '')), ''),
        reward_letter_body = NULLIF(trim(COALESCE(v_puz->'trial_reward'->>'reward_letter_body', '')), ''),
        reward_image_path = NULLIF(trim(COALESCE(v_puz->'trial_reward'->>'reward_image_path', '')), '')
      WHERE puzzle_id = v_puzzle_id;
    ELSE
      UPDATE public.puzzle_secrets
      SET crafting_solution_json = v_puz->'crafting_solution'
      WHERE puzzle_id = v_puzzle_id;
    END IF;

    IF jsonb_typeof(v_puz->'hints') = 'array' THEN
      FOR v_hint IN SELECT * FROM jsonb_array_elements(v_puz->'hints') LOOP
        UPDATE public.puzzle_hints
        SET
          title = COALESCE(NULLIF(trim(v_hint->>'title'), ''), title),
          content = COALESCE(NULLIF(trim(v_hint->>'content'), ''), content)
        WHERE puzzle_id = v_puzzle_id
          AND tier = (v_hint->>'tier')::integer;
      END LOOP;
    END IF;

    v_puzzles_updated := v_puzzles_updated + 1;
  END LOOP;

  -- 4) Optional World & Memory content updates
  IF jsonb_typeof(p_package_json->'world') = 'object' THEN
    FOR v_lm IN SELECT * FROM jsonb_array_elements(COALESCE(p_package_json->'world'->'landmarks', '[]'::jsonb)) LOOP
      UPDATE public.world_landmarks
      SET
        title = COALESCE(NULLIF(trim(v_lm->>'title'), ''), title),
        subtitle = COALESCE(v_lm->>'subtitle', subtitle),
        lore_description = COALESCE(v_lm->>'lore_description', lore_description),
        map_x = COALESCE((v_lm->>'map_x')::numeric, map_x),
        map_y = COALESCE((v_lm->>'map_y')::numeric, map_y)
      WHERE session_id = p_session_id
        AND landmark_key = v_lm->>'landmark_key';
    END LOOP;

    FOR v_disc IN SELECT * FROM jsonb_array_elements(COALESCE(p_package_json->'world'->'discoveries', '[]'::jsonb)) LOOP
      UPDATE public.easter_eggs
      SET
        title = COALESCE(NULLIF(trim(v_disc->>'title'), ''), title),
        memory_date = COALESCE(v_disc->>'memory_date', memory_date),
        story_body = COALESCE(v_disc->>'story_body', story_body),
        photo_storage_path = CASE
          WHEN v_disc ? 'photo_storage_path' THEN NULLIF(v_disc->>'photo_storage_path', '')
          ELSE photo_storage_path
        END
      WHERE session_id = p_session_id
        AND trigger_code = v_disc->>'trigger_code';
    END LOOP;

    FOR v_frag IN SELECT * FROM jsonb_array_elements(COALESCE(p_package_json->'world'->'fragments', '[]'::jsonb)) LOOP
      UPDATE public.map_fragments
      SET
        title = COALESCE(NULLIF(trim(v_frag->>'title'), ''), title),
        inscription = COALESCE(v_frag->>'inscription', inscription),
        memory_note = COALESCE(v_frag->>'memory_note', memory_note),
        storage_path = CASE
          WHEN v_frag ? 'storage_path' THEN NULLIF(v_frag->>'storage_path', '')
          ELSE storage_path
        END
      WHERE session_id = p_session_id
        AND fragment_number = (v_frag->>'fragment_number')::integer;
    END LOOP;
  END IF;

  -- Save rollback snapshot & mark published
  INSERT INTO public.content_studio_state (
    session_id, draft_package_json, previous_published_json, published_at
  ) VALUES (
    p_session_id, NULL, v_prev_snapshot, now()
  )
  ON CONFLICT (session_id) DO UPDATE SET
    draft_package_json = NULL,
    previous_published_json = EXCLUDED.previous_published_json,
    published_at = EXCLUDED.published_at;

  INSERT INTO public.gm_audit_logs (session_id, actor_id, action, payload)
  VALUES (
    p_session_id,
    auth.uid(),
    'gm_publish_content_package',
    jsonb_build_object(
      'package_id', p_package_json->>'package_id',
      'puzzles_updated', v_puzzles_updated
    )
  );

  RETURN jsonb_build_object(
    'published', true,
    'puzzles_updated', v_puzzles_updated,
    'published_at', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.gm_publish_content_package(uuid, jsonb, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gm_publish_content_package(uuid, jsonb, boolean) TO authenticated;

-- ----------------------------------------------------------------------------
