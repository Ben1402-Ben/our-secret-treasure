-- ============================================================================
-- OUR SECRET TREASURE — Phase 4: Lightweight Private Content Studio
-- Additive, Non-Destructive Migration
--   • content_studio_state table (GM-only FORCE RLS: draft + previous_published)
--   • Audio MIME support on private 'memories' bucket (remains public = false)
--   • GM-only RPCs:
--       - gm_export_content_package
--       - gm_save_content_draft
--       - gm_publish_content_package (atomic, active-session protected, recoverable)
--       - gm_restore_previous_published (1-click atomic rollback)
--       - gm_preview_crafting_action (isolated dry-run using real engine validator)
--       - gm_delete_crafting_item & gm_delete_asset (reference-integrity guarded)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Extend Private 'memories' Bucket for Audio Memories (Keep public = false!)
-- ----------------------------------------------------------------------------
UPDATE storage.buckets
SET allowed_mime_types = ARRAY[
  'image/jpeg',
  'image/png',
  'image/webp',
  'audio/mpeg',
  'audio/mp4',
  'audio/ogg',
  'audio/webm'
]
WHERE id = 'memories';

-- ----------------------------------------------------------------------------
-- 2. Lightweight Draft & Rollback Snapshot Table (GM-Only FORCE RLS)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.content_studio_state (
  session_id uuid PRIMARY KEY REFERENCES public.game_sessions(id) ON DELETE CASCADE,
  draft_package_json jsonb,
  previous_published_json jsonb,
  published_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_content_studio_state_updated_at ON public.content_studio_state;
CREATE TRIGGER trg_content_studio_state_updated_at
  BEFORE UPDATE ON public.content_studio_state
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.content_studio_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_studio_state FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "content_studio_state_gm_only" ON public.content_studio_state;
CREATE POLICY "content_studio_state_gm_only"
  ON public.content_studio_state FOR ALL TO authenticated
  USING (public.is_game_master())
  WITH CHECK (public.is_game_master());

-- ----------------------------------------------------------------------------
-- 3. GM-Only Export Canonical Content Package (Zero Credentials / Progress)
-- ----------------------------------------------------------------------------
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
-- 4. GM-Only Save Draft (100% Isolated From Published Content)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.gm_save_content_draft(
  p_session_id uuid,
  p_draft_json jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_game_master() THEN
    RAISE EXCEPTION 'Forbidden: Administrator privileges required' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.content_studio_state (session_id, draft_package_json)
  VALUES (p_session_id, p_draft_json)
  ON CONFLICT (session_id) DO UPDATE
  SET draft_package_json = EXCLUDED.draft_package_json;

  RETURN jsonb_build_object('saved', true, 'session_id', p_session_id, 'updated_at', now());
END;
$$;

REVOKE ALL ON FUNCTION public.gm_save_content_draft(uuid, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gm_save_content_draft(uuid, jsonb) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. GM-Only Atomic Publish (Active-Session Guard + Automatic Rollback Backup)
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

    UPDATE public.puzzle_secrets
    SET crafting_solution_json = v_puz->'crafting_solution'
    WHERE puzzle_id = v_puzzle_id;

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
-- 6. GM-Only Atomic Rollback to Previous Published Snapshot
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.gm_restore_previous_published(
  p_session_id uuid,
  p_force_active boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_state public.content_studio_state;
BEGIN
  IF NOT public.is_game_master() THEN
    RAISE EXCEPTION 'Forbidden: Administrator privileges required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_state
  FROM public.content_studio_state
  WHERE session_id = p_session_id;

  IF NOT FOUND OR v_state.previous_published_json IS NULL THEN
    RAISE EXCEPTION 'No previous published snapshot is available to restore';
  END IF;

  RETURN public.gm_publish_content_package(
    p_session_id,
    v_state.previous_published_json,
    p_force_active
  );
END;
$$;

REVOKE ALL ON FUNCTION public.gm_restore_previous_published(uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gm_restore_previous_published(uuid, boolean) TO authenticated;

-- ----------------------------------------------------------------------------
-- 7. GM-Only Isolated Dry-Run Preview (Reuses Real Validator, Zero DB Writes)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.gm_preview_crafting_action(
  p_crafting_config jsonb,
  p_crafting_solution jsonb,
  p_crafting_action jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_expected_recipe text[];
  v_submitted_recipe text[];
  v_expected_seq text[];
  v_submitted_seq text[];
  v_expected_conns text[];
  v_submitted_conns text[];
  v_craft_ok boolean := true;
  v_checked_any boolean := false;
BEGIN
  IF NOT public.is_game_master() THEN
    RAISE EXCEPTION 'Forbidden: Administrator privileges required' USING ERRCODE = '42501';
  END IF;

  PERFORM public.assert_crafting_action_valid(p_crafting_config, p_crafting_action);

  IF p_crafting_solution ? 'recipe_item_ids' THEN
    v_checked_any := true;
    SELECT ARRAY(SELECT elem FROM jsonb_array_elements_text(p_crafting_solution->'recipe_item_ids') elem ORDER BY elem)
      INTO v_expected_recipe;
    SELECT ARRAY(SELECT elem FROM jsonb_array_elements_text(COALESCE(p_crafting_action->'combined_item_ids', '[]'::jsonb)) elem ORDER BY elem)
      INTO v_submitted_recipe;
    IF v_submitted_recipe IS DISTINCT FROM v_expected_recipe THEN
      v_craft_ok := false;
    END IF;
  END IF;

  IF p_crafting_solution ? 'expected_sequence' THEN
    v_checked_any := true;
    SELECT ARRAY(SELECT elem FROM jsonb_array_elements_text(p_crafting_solution->'expected_sequence') elem)
      INTO v_expected_seq;
    SELECT ARRAY(SELECT elem FROM jsonb_array_elements_text(COALESCE(p_crafting_action->'sequence_ids', '[]'::jsonb)) elem)
      INTO v_submitted_seq;
    IF v_submitted_seq IS DISTINCT FROM v_expected_seq THEN
      v_craft_ok := false;
    END IF;
  END IF;

  IF p_crafting_solution ? 'expected_placements' THEN
    v_checked_any := true;
    IF COALESCE(p_crafting_action->'placements', '{}'::jsonb) IS DISTINCT FROM (p_crafting_solution->'expected_placements') THEN
      v_craft_ok := false;
    END IF;
  END IF;

  IF p_crafting_solution ? 'expected_connections' THEN
    v_checked_any := true;
    SELECT ARRAY(
      SELECT (pair->>0) || '::' || (pair->>1)
      FROM jsonb_array_elements(p_crafting_solution->'expected_connections') pair
      ORDER BY 1
    ) INTO v_expected_conns;
    SELECT ARRAY(
      SELECT (pair->>0) || '::' || (pair->>1)
      FROM jsonb_array_elements(COALESCE(p_crafting_action->'connections', '[]'::jsonb)) pair
      ORDER BY 1
    ) INTO v_submitted_conns;
    IF v_submitted_conns IS DISTINCT FROM v_expected_conns THEN
      v_craft_ok := false;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'is_correct', (v_checked_any AND v_craft_ok),
    'preview_only', true,
    'feedback', CASE
      WHEN (v_checked_any AND v_craft_ok) THEN 'Preview Passed: Draft recipe validated cleanly by the live crafting engine!'
      ELSE 'Preview Wrong Craft: In live play, this would record an attempt and relocate the fictional treasure.'
    END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.gm_preview_crafting_action(jsonb, jsonb, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gm_preview_crafting_action(jsonb, jsonb, jsonb) TO authenticated;

-- ----------------------------------------------------------------------------
-- 8. GM-Only Reference-Guarded Delete Helpers for Items & Assets
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.gm_delete_crafting_item(p_item_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_refs integer;
BEGIN
  IF NOT public.is_game_master() THEN
    RAISE EXCEPTION 'Forbidden: Administrator privileges required' USING ERRCODE = '42501';
  END IF;

  SELECT count(*) INTO v_refs
  FROM public.puzzles p
  WHERE p.crafting_config_json::text LIKE '%"' || p_item_id || '"%';

  IF v_refs > 0 THEN
    RAISE EXCEPTION 'Cannot delete item "%": still referenced by % puzzle(s)', p_item_id, v_refs;
  END IF;

  DELETE FROM public.crafting_items WHERE item_id = p_item_id;
  RETURN jsonb_build_object('deleted', true, 'item_id', p_item_id);
END;
$$;

REVOKE ALL ON FUNCTION public.gm_delete_crafting_item(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gm_delete_crafting_item(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.gm_delete_asset(p_asset_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item_refs integer;
  v_puz_refs integer;
BEGIN
  IF NOT public.is_game_master() THEN
    RAISE EXCEPTION 'Forbidden: Administrator privileges required' USING ERRCODE = '42501';
  END IF;

  SELECT count(*) INTO v_item_refs FROM public.crafting_items WHERE asset_id = p_asset_id;
  SELECT count(*) INTO v_puz_refs FROM public.puzzles WHERE crafting_config_json::text LIKE '%"' || p_asset_id || '"%';

  IF v_item_refs > 0 OR v_puz_refs > 0 THEN
    RAISE EXCEPTION 'Cannot delete asset "%": referenced by % item(s) and % puzzle(s)', p_asset_id, v_item_refs, v_puz_refs;
  END IF;

  DELETE FROM public.asset_registry WHERE asset_id = p_asset_id;
  RETURN jsonb_build_object('deleted', true, 'asset_id', p_asset_id);
END;
$$;

REVOKE ALL ON FUNCTION public.gm_delete_asset(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gm_delete_asset(text) TO authenticated;
