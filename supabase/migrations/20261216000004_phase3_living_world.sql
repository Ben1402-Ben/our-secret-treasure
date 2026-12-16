-- ============================================================================
-- OUR SECRET TREASURE — Phase 3: THE LIVING WORLD (Additive Migration)
-- Non-destructive extension of Phase 1 & Phase 2 schema:
--   • Fictional Moving Treasure system (isolated from GM treasure_locations & final_invitations)
--   • Interactive Island Landmarks & persistent discovery
--   • 3 Physical Map Fragments inspection & server-validated Map Assembly
--   • 5 Configurable Hidden Discovery / Easter Egg artifacts
--   • Extended Journal event types & idempotent RPCs
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Extend game_sessions with Fictional Moving Treasure & Map Assembly State
-- ----------------------------------------------------------------------------
ALTER TABLE public.game_sessions
  ADD COLUMN IF NOT EXISTS fictional_treasure_spot_id text NOT NULL DEFAULT 'lantern_shoals',
  ADD COLUMN IF NOT EXISTS fictional_treasure_label text NOT NULL DEFAULT 'Lantern Shoals',
  ADD COLUMN IF NOT EXISTS fictional_treasure_x numeric NOT NULL DEFAULT 32,
  ADD COLUMN IF NOT EXISTS fictional_treasure_y numeric NOT NULL DEFAULT 66,
  ADD COLUMN IF NOT EXISTS fictional_treasure_whisper text NOT NULL DEFAULT 'The brass needle hums softly toward Lantern Shoals.',
  ADD COLUMN IF NOT EXISTS map_assembled_at timestamptz;

-- ----------------------------------------------------------------------------
-- 2. Fictional Treasure Spots (Player-safe predefined nautical chart positions)
--    Strictly fictional chart coordinates — NEVER real-world locations!
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fictional_treasure_spots (
  spot_key text PRIMARY KEY,
  label text NOT NULL,
  region_name text NOT NULL,
  map_x numeric NOT NULL CHECK (map_x BETWEEN 12 AND 88),
  map_y numeric NOT NULL CHECK (map_y BETWEEN 18 AND 84),
  relocation_message text NOT NULL,
  compass_whisper text NOT NULL,
  sort_order integer NOT NULL UNIQUE
);

ALTER TABLE public.fictional_treasure_spots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fictional_treasure_spots FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "fictional_treasure_spots_select_auth" ON public.fictional_treasure_spots;
CREATE POLICY "fictional_treasure_spots_select_auth"
  ON public.fictional_treasure_spots FOR SELECT TO authenticated
  USING (public.is_player() OR public.is_game_master());

DROP POLICY IF EXISTS "fictional_treasure_spots_gm_all" ON public.fictional_treasure_spots;
CREATE POLICY "fictional_treasure_spots_gm_all"
  ON public.fictional_treasure_spots FOR ALL TO authenticated
  USING (public.is_game_master())
  WITH CHECK (public.is_game_master());

INSERT INTO public.fictional_treasure_spots (
  spot_key, label, region_name, map_x, map_y, relocation_message, compass_whisper, sort_order
) VALUES
  (
    'lantern_shoals',
    'Lantern Shoals',
    'Harbor Approaches',
    33, 66,
    'The tides have shifted. The treasure is no longer where you thought it was.',
    'The compass needle steadies southwest toward the warm shallows of Lantern Shoals.',
    1
  ),
  (
    'amber_reef',
    'Amber Reef',
    'Outer Strait',
    38, 42,
    'The compass trembles. Somewhere beyond the mist, the treasure has moved.',
    'A warm current pulls the brass needle northwest toward Amber Reef.',
    2
  ),
  (
    'driftwood_pass',
    'Driftwood Pass',
    'Crescent Channel',
    63, 55,
    'An unexpected current has carried the secret farther away.',
    'The dial glints southeast—drifting past the reef into Driftwood Pass.',
    3
  ),
  (
    'moonlit_sound',
    'Moonlit Sound',
    'Northern Reach',
    64, 30,
    'Not quite, Captain Mie. The sea still holds another clue.',
    'Silver ripples draw the needle northeast across Moonlit Sound.',
    4
  ),
  (
    'whisper_anchorage',
    'Whisper Anchorage',
    'Southern Cove',
    45, 76,
    'The tides have shifted. A quiet eddy has tucked the treasure into a new anchorage.',
    'A calm southern swell beckons from Whisper Anchorage.',
    5
  ),
  (
    'starlight_strait',
    'Starlight Strait',
    'Eastern Horizon',
    72, 45,
    'The brass compass spins once—an evening breeze has carried the chest toward open water.',
    'Faint lantern reflections shimmer along Starlight Strait.',
    6
  )
ON CONFLICT (spot_key) DO UPDATE SET
  label = EXCLUDED.label,
  region_name = EXCLUDED.region_name,
  map_x = EXCLUDED.map_x,
  map_y = EXCLUDED.map_y,
  relocation_message = EXCLUDED.relocation_message,
  compass_whisper = EXCLUDED.compass_whisper,
  sort_order = EXCLUDED.sort_order;

-- ----------------------------------------------------------------------------
-- 3. World Landmarks & Persistent Landmark Discoveries (4 per Island = 12)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.world_landmarks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.game_sessions(id) ON DELETE CASCADE,
  chapter_id uuid NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  landmark_key text NOT NULL,
  title text NOT NULL,
  subtitle text NOT NULL,
  lore_description text NOT NULL,
  map_x numeric NOT NULL CHECK (map_x BETWEEN 6 AND 94),
  map_y numeric NOT NULL CHECK (map_y BETWEEN 10 AND 90),
  linked_puzzle_number integer CHECK (linked_puzzle_number BETWEEN 1 AND 12),
  icon_type text NOT NULL DEFAULT 'lantern',
  sort_order integer NOT NULL DEFAULT 1,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, landmark_key)
);

CREATE TABLE IF NOT EXISTS public.player_landmark_discoveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.game_sessions(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  landmark_id uuid NOT NULL REFERENCES public.world_landmarks(id) ON DELETE CASCADE,
  discovered_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, player_id, landmark_id)
);

CREATE INDEX IF NOT EXISTS idx_world_landmarks_chapter ON public.world_landmarks(chapter_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_player_landmark_disc ON public.player_landmark_discoveries(session_id, player_id);

ALTER TABLE public.world_landmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.world_landmarks FORCE ROW LEVEL SECURITY;

ALTER TABLE public.player_landmark_discoveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_landmark_discoveries FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "world_landmarks_select_auth" ON public.world_landmarks;
CREATE POLICY "world_landmarks_select_auth"
  ON public.world_landmarks FOR SELECT TO authenticated
  USING (public.is_player() OR public.is_game_master());

DROP POLICY IF EXISTS "world_landmarks_gm_all" ON public.world_landmarks;
CREATE POLICY "world_landmarks_gm_all"
  ON public.world_landmarks FOR ALL TO authenticated
  USING (public.is_game_master())
  WITH CHECK (public.is_game_master());

DROP POLICY IF EXISTS "player_landmark_disc_select_own_or_gm" ON public.player_landmark_discoveries;
CREATE POLICY "player_landmark_disc_select_own_or_gm"
  ON public.player_landmark_discoveries FOR SELECT TO authenticated
  USING (
    public.is_game_master()
    OR (public.is_player() AND player_id = auth.uid())
  );

DROP POLICY IF EXISTS "player_landmark_disc_gm_all" ON public.player_landmark_discoveries;
CREATE POLICY "player_landmark_disc_gm_all"
  ON public.player_landmark_discoveries FOR ALL TO authenticated
  USING (public.is_game_master())
  WITH CHECK (public.is_game_master());

-- Seed 12 Landmarks (4 per island) for the active session
DO $$
DECLARE
  v_session_id uuid := '11111111-1111-4111-8111-111111111111';
  v_ch1_id uuid := '22222222-2222-4222-8222-222222222201';
  v_ch2_id uuid := '22222222-2222-4222-8222-222222222202';
  v_ch3_id uuid := '22222222-2222-4222-8222-222222222203';
BEGIN
  IF EXISTS (SELECT 1 FROM public.game_sessions WHERE id = v_session_id) THEN
    INSERT INTO public.world_landmarks (
      session_id, chapter_id, landmark_key, title, subtitle, lore_description,
      map_x, map_y, linked_puzzle_number, icon_type, sort_order
    ) VALUES
      -- Island I: The First Footprint (Bottom-Left Harbor Cove)
      (v_session_id, v_ch1_id, 'lantern_harbor', 'The Lantern Harbor', 'First Mooring', 'Warm oil lamps reflect off calm harbor water where our voyage first began.', 16, 70, 1, 'lantern', 1),
      (v_session_id, v_ch1_id, 'forgotten_pier', 'The Forgotten Pier', 'Timber Walkway', 'Weathered planks carrying the echo of our earliest unhurried conversation.', 23, 81, 2, 'anchor', 2),
      (v_session_id, v_ch1_id, 'captains_archive', 'The Captain''s Archive', 'Sepia Vault', 'A quiet stone archway sheltering sepia keepsakes from our first days.', 13, 82, 3, 'book', 3),
      (v_session_id, v_ch1_id, 'first_lighthouse', 'The First Lighthouse', 'Harbor Beacon', 'Standing watch over the headland, lighting the path toward open sea.', 30, 77, 4, 'lighthouse', 4),

      -- Island II: The Lost Memories (Center Crescent Atoll)
      (v_session_id, v_ch2_id, 'crescent_cove', 'The Crescent Cove', 'Sheltered Lagoon', 'Turquoise shallows curved like a moonbeam, guarding shared journeys and detours.', 44, 52, 5, 'compass', 1),
      (v_session_id, v_ch2_id, 'memory_shipwreck', 'The Memory Shipwreck', 'Sunken Hull', 'A half-submerged schooner filled with postcards, menus, and inside jokes.', 56, 42, 6, 'ship', 2),
      (v_session_id, v_ch2_id, 'hidden_lagoon', 'The Hidden Lagoon', 'Emerald Pool', 'Tucked behind coral arches where unexpected turns became our favorite stories.', 59, 58, 7, 'waves', 3),
      (v_session_id, v_ch2_id, 'message_bottle_shore', 'The Message Bottle Shore', 'Midnight Sands', 'Glass bottles washed ashore carrying words spoken after midnight.', 49, 37, 8, 'scroll', 4),

      -- Island III: The Little Things (Upper-Right Starlight Sanctuary)
      (v_session_id, v_ch3_id, 'silent_observatory', 'The Silent Observatory', 'Clifftop Spire', 'A quiet stone dome where small daily rituals shine brighter than constellations.', 84, 21, 9, 'star', 1),
      (v_session_id, v_ch3_id, 'whispering_cliffs', 'The Whispering Cliffs', 'Sea Arch', 'Wind-carved limestone arches echoing gentle habits and unspoken wishes.', 72, 24, 10, 'wind', 2),
      (v_session_id, v_ch3_id, 'starlight_garden', 'The Starlight Garden', 'Cliffside Path', 'A winding path of lanterns and wildflowers pointing toward tomorrow''s plans.', 76, 36, 11, 'flower', 3),
      (v_session_id, v_ch3_id, 'ancient_compass_shrine', 'The Ancient Compass Shrine', 'Sovereign Crest', 'Where three chapters and twelve bearings converge into one final seal.', 87, 34, 12, 'compass', 4)
    ON CONFLICT (session_id, landmark_key) DO NOTHING;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 4. Update Map Fragments Titles & Memory Notes (Phase 3 Spec)
-- ----------------------------------------------------------------------------
ALTER TABLE public.map_fragments
  ADD COLUMN IF NOT EXISTS memory_note text NOT NULL DEFAULT '';

UPDATE public.map_fragments
SET
  title = 'Fragment I — The Beginning of Us',
  inscription = 'Where our compass first caught true north and the harbor lanterns came alive.',
  memory_note = '[DEMO MEMORY — Personalize in GM Content] Every great expedition begins with a single conversation that quietly changes everything.'
WHERE id = '55555555-5555-4555-8555-555555555501';

UPDATE public.map_fragments
SET
  title = 'Fragment II — The Memories We Keep',
  inscription = 'Charted across crescent coves, unscripted detours, and laughter after midnight.',
  memory_note = '[DEMO MEMORY — Personalize in GM Content] Some evenings refuse to fade; they stay folded like postcards inside our favorite chapters.'
WHERE id = '55555555-5555-4555-8555-555555555502';

UPDATE public.map_fragments
SET
  title = 'Fragment III — The Little Things That Matter',
  inscription = 'The final torn edge, drawn from quiet habits, small details, and every tomorrow ahead.',
  memory_note = '[DEMO MEMORY — Personalize in GM Content] The truest treasure is never loud—it lives in the smallest gestures noticed every single day.'
WHERE id = '55555555-5555-4555-8555-555555555503';

-- ----------------------------------------------------------------------------
-- 5. Extend easter_eggs for 5 Configurable Hidden Discovery Types
-- ----------------------------------------------------------------------------
ALTER TABLE public.easter_eggs
  ADD COLUMN IF NOT EXISTS discovery_type text NOT NULL DEFAULT 'OLD_LETTER',
  ADD COLUMN IF NOT EXISTS environment_zone text NOT NULL DEFAULT 'cabin',
  ADD COLUMN IF NOT EXISTS required_chapter_number integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS map_x numeric,
  ADD COLUMN IF NOT EXISTS map_y numeric,
  ADD COLUMN IF NOT EXISTS media_type text NOT NULL DEFAULT 'letter',
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

ALTER TABLE public.easter_eggs DROP CONSTRAINT IF EXISTS easter_eggs_discovery_type_check;
ALTER TABLE public.easter_eggs
  ADD CONSTRAINT easter_eggs_discovery_type_check CHECK (
    discovery_type IN ('OLD_LETTER', 'FORGOTTEN_PHOTO', 'BOTTLE_MESSAGE', 'SECRET_CHEST', 'GOLDEN_STAR')
  );

DO $$
DECLARE
  v_session_id uuid := '11111111-1111-4111-8111-111111111111';
BEGIN
  IF EXISTS (SELECT 1 FROM public.game_sessions WHERE id = v_session_id) THEN
    -- Keep existing 3 rows cleanly upgraded + add 2 more so all 5 discovery types exist
    UPDATE public.easter_eggs
    SET
      trigger_code = 'THE-OLD-LETTER',
      discovery_type = 'OLD_LETTER',
      environment_zone = 'cabin',
      required_chapter_number = 0,
      title = 'The Old Letter [Demo]',
      memory_date = 'Captain''s Cabin Drawer',
      story_body = '[DEMO DISCOVERY — Replace with your own handwritten note] Tucked beneath the brass spyglass in the captain''s desk was a folded letter you were never meant to find so soon: thank you for turning ordinary days into my favorite adventure.',
      media_type = 'letter',
      map_x = NULL,
      map_y = NULL,
      is_active = true
    WHERE id = '66666666-6666-4666-8666-666666666601';

    UPDATE public.easter_eggs
    SET
      trigger_code = 'THE-FORGOTTEN-PHOTO',
      discovery_type = 'FORGOTTEN_PHOTO',
      environment_zone = 'island_1',
      required_chapter_number = 1,
      title = 'The Forgotten Photograph [Demo]',
      memory_date = 'Lantern Harbor Archive',
      story_body = '[DEMO DISCOVERY — Replace with a personal sepia photo] Resting inside a velvet-lined frame by Lantern Harbor is a sepia keepsake—proof that the best chapters begin softly.',
      media_type = 'photo',
      photo_storage_path = 'memory-1.jpg',
      map_x = 18,
      map_y = 63,
      is_active = true
    WHERE id = '66666666-6666-4666-8666-666666666602';

    UPDATE public.easter_eggs
    SET
      trigger_code = 'THE-BOTTLE-MESSAGE',
      discovery_type = 'BOTTLE_MESSAGE',
      environment_zone = 'island_2',
      required_chapter_number = 2,
      title = 'The Bottle Message [Demo]',
      memory_date = 'Crescent Cove Tide',
      story_body = '[DEMO DISCOVERY — Replace with a secret note] Sealed with cork and twine along Crescent Cove: "Even if the tides shift our compass ten times over, I would still sail right back to you."',
      media_type = 'note',
      map_x = 42,
      map_y = 60,
      is_active = true
    WHERE id = '66666666-6666-4666-8666-666666666603';

    INSERT INTO public.easter_eggs (
      id, session_id, trigger_code, discovery_type, environment_zone, required_chapter_number,
      title, memory_date, story_body, photo_storage_path, media_type, map_x, map_y, is_discovered, is_active
    ) VALUES
      (
        '66666666-6666-4666-8666-666666666604',
        v_session_id,
        'THE-SECRET-CHEST',
        'SECRET_CHEST',
        'island_2',
        2,
        'The Secret Chest [Demo]',
        'Memory Shipwreck Hull',
        '[DEMO AUDIO MEMORY — Attach private voice note in Phase 4/GM Storage] Opening the cedar chest awakens a soft acoustic chime—reserved for a personal voice message recorded just for Mie.',
        NULL,
        'audio',
        59,
        48,
        false,
        true
      ),
      (
        '66666666-6666-4666-8666-666666666605',
        v_session_id,
        'THE-GOLDEN-STAR',
        'GOLDEN_STAR',
        'island_3',
        3,
        'The Golden Star [Demo]',
        'Starlight Observatory Dome',
        '[DEMO SPECIAL MESSAGE — Replace with a personal note or private video link] High above the Starlight Observatory glows a brass constellation token—an extra promise saved for the very end of our voyage.',
        NULL,
        'star_message',
        81,
        15,
        false,
        true
      )
    ON CONFLICT (id) DO NOTHING;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 6. Extend game_events Check Constraint for Living World Journal Entries
-- ----------------------------------------------------------------------------
ALTER TABLE public.game_events DROP CONSTRAINT IF EXISTS game_events_event_type_check;
ALTER TABLE public.game_events
  ADD CONSTRAINT game_events_event_type_check CHECK (
    event_type IN (
      'expedition_started',
      'island_discovered',
      'landmark_discovered',
      'puzzle_attempt_wrong',
      'treasure_relocated',
      'puzzle_solved',
      'decoy_triggered',
      'hint_unlocked',
      'hidden_discovery_found',
      'chapter_completed',
      'fragment_awarded',
      'map_assembled',
      'expedition_completed'
    )
  );

-- ----------------------------------------------------------------------------
-- 7. Realtime Publication for New Safe Tables
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  t text;
  tables_to_publish text[] := ARRAY['world_landmarks', 'player_landmark_discoveries'];
BEGIN
  FOREACH t IN ARRAY tables_to_publish LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 8. Update gm_update_session_status to Cleanly Reset Phase 3 State on 'sealed'
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.gm_update_session_status(
  p_session_id uuid,
  p_new_status public.session_status
)
RETURNS public.game_sessions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session public.game_sessions;
  v_first_chapter_id uuid;
  v_first_puzzle_id uuid;
BEGIN
  IF NOT public.is_game_master() THEN
    RAISE EXCEPTION 'Forbidden: Game Master privileges required' USING ERRCODE = '42501';
  END IF;

  UPDATE public.game_sessions
  SET
    status = p_new_status,
    started_at = CASE
      WHEN p_new_status = 'active' AND started_at IS NULL THEN now()
      WHEN p_new_status = 'sealed' THEN NULL
      ELSE started_at
    END,
    paused_at = CASE
      WHEN p_new_status = 'paused' THEN now()
      ELSE NULL
    END,
    completed_at = CASE
      WHEN p_new_status = 'completed' THEN now()
      WHEN p_new_status = 'sealed' THEN NULL
      ELSE completed_at
    END,
    current_chapter_number = CASE
      WHEN p_new_status = 'sealed' THEN 1
      ELSE current_chapter_number
    END,
    total_wrong_attempts = CASE
      WHEN p_new_status = 'sealed' THEN 0
      ELSE total_wrong_attempts
    END,
    relocation_count = CASE
      WHEN p_new_status = 'sealed' THEN 0
      ELSE relocation_count
    END,
    fictional_treasure_spot_id = CASE
      WHEN p_new_status = 'sealed' THEN 'lantern_shoals'
      ELSE fictional_treasure_spot_id
    END,
    fictional_treasure_label = CASE
      WHEN p_new_status = 'sealed' THEN 'Lantern Shoals'
      ELSE fictional_treasure_label
    END,
    fictional_treasure_x = CASE
      WHEN p_new_status = 'sealed' THEN 33
      ELSE fictional_treasure_x
    END,
    fictional_treasure_y = CASE
      WHEN p_new_status = 'sealed' THEN 66
      ELSE fictional_treasure_y
    END,
    fictional_treasure_whisper = CASE
      WHEN p_new_status = 'sealed' THEN 'The brass needle hums softly toward Lantern Shoals.'
      ELSE fictional_treasure_whisper
    END,
    final_map_assembled = CASE
      WHEN p_new_status = 'sealed' THEN false
      ELSE final_map_assembled
    END,
    map_assembled_at = CASE
      WHEN p_new_status = 'sealed' THEN NULL
      ELSE map_assembled_at
    END,
    invitation_unlocked = CASE
      WHEN p_new_status = 'sealed' THEN false
      ELSE invitation_unlocked
    END
  WHERE id = p_session_id
  RETURNING * INTO v_session;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Game session not found';
  END IF;

  IF p_new_status = 'active' THEN
    UPDATE public.chapters
    SET status = 'active', unlocked_at = COALESCE(unlocked_at, now())
    WHERE session_id = p_session_id
      AND chapter_number = 1
      AND status = 'locked'
    RETURNING id INTO v_first_chapter_id;

    IF v_first_chapter_id IS NOT NULL THEN
      SELECT id INTO v_first_puzzle_id
      FROM public.puzzles
      WHERE chapter_id = v_first_chapter_id
        AND is_active = true
      ORDER BY order_in_chapter ASC
      LIMIT 1;

      IF v_first_puzzle_id IS NOT NULL THEN
        UPDATE public.puzzles
        SET status = 'active'
        WHERE id = v_first_puzzle_id
          AND status = 'locked';
      END IF;
    END IF;
  ELSIF p_new_status = 'sealed' THEN
    UPDATE public.chapters
    SET status = 'locked', unlocked_at = NULL, completed_at = NULL
    WHERE session_id = p_session_id;

    UPDATE public.puzzles
    SET status = 'locked', wrong_attempt_count = 0, solved_at = NULL
    WHERE session_id = p_session_id;

    UPDATE public.map_fragments
    SET is_collected = false, collected_at = NULL, placed_x = NULL, placed_y = NULL, placed_rotation = 0
    WHERE session_id = p_session_id;

    DELETE FROM public.player_hint_unlocks WHERE session_id = p_session_id;
    DELETE FROM public.puzzle_attempts WHERE session_id = p_session_id;
    DELETE FROM public.player_progress WHERE session_id = p_session_id;
    DELETE FROM public.player_landmark_discoveries WHERE session_id = p_session_id;
    DELETE FROM public.game_events WHERE session_id = p_session_id;

    UPDATE public.easter_eggs
    SET is_discovered = false, discovered_at = NULL
    WHERE session_id = p_session_id;

    UPDATE public.final_invitations
    SET rsvp_status = 'pending', rsvp_note = NULL, rsvp_at = NULL
    WHERE session_id = p_session_id;
  END IF;

  INSERT INTO public.gm_audit_logs (session_id, actor_id, action, payload)
  VALUES (
    p_session_id,
    auth.uid(),
    'update_session_status',
    jsonb_build_object('new_status', p_new_status)
  );

  RETURN v_session;
END;
$$;

-- ----------------------------------------------------------------------------
-- 9. Upgrade submit_puzzle_answer with Authoritative Fictional Treasure Relocation
--    Backward-compatible 4-arg signature preserved!
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_puzzle_answer(
  p_puzzle_id uuid,
  p_text_answer text DEFAULT NULL,
  p_option_id text DEFAULT NULL,
  p_timeline_order text[] DEFAULT NULL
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
BEGIN
  IF NOT public.is_player() THEN
    RAISE EXCEPTION 'Forbidden: Only the authenticated player may submit puzzle answers'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_puzzle
  FROM public.puzzles
  WHERE id = p_puzzle_id
  FOR UPDATE;

  IF NOT FOUND OR NOT v_puzzle.is_active THEN
    RAISE EXCEPTION 'Puzzle not found or inactive' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_chapter
  FROM public.chapters
  WHERE id = v_puzzle.chapter_id
  FOR UPDATE;

  SELECT * INTO v_session
  FROM public.game_sessions
  WHERE id = v_puzzle.session_id
  FOR UPDATE;

  IF v_session.status <> 'active' THEN
    RAISE EXCEPTION 'Expedition is not currently active (status: %)', v_session.status
      USING ERRCODE = 'P0001';
  END IF;

  IF v_chapter.status = 'locked' OR v_puzzle.status = 'locked' THEN
    RAISE EXCEPTION 'Locked: You cannot submit an answer for a locked puzzle'
      USING ERRCODE = '42501';
  END IF;

  -- Idempotency guard: already solved never relocates treasure or duplicates rewards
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

  SELECT * INTO v_secret
  FROM public.puzzle_secrets
  WHERE puzzle_id = v_puzzle.id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Puzzle answer key not configured on server';
  END IF;

  -- Evaluate strictly on server based on puzzle type (invalid/empty input raises before relocation!)
  IF v_puzzle.puzzle_type = 'MULTIPLE_CHOICE' THEN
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

  -- Record attempt in puzzle_attempts
  INSERT INTO public.puzzle_attempts (
    session_id,
    puzzle_id,
    player_id,
    submitted_answer,
    submitted_payload,
    is_correct,
    triggered_relocation,
    feedback_shown
  ) VALUES (
    v_puzzle.session_id,
    v_puzzle.id,
    auth.uid(),
    v_display_submission,
    v_payload,
    v_is_correct,
    (NOT v_is_correct),
    CASE WHEN v_is_correct THEN v_puzzle.success_feedback ELSE v_puzzle.wrong_feedback END
  );

  INSERT INTO public.player_progress (
    session_id, player_id, current_chapter_id, current_puzzle_id, total_attempts, last_active_at
  ) VALUES (
    v_puzzle.session_id, auth.uid(), v_chapter.id, v_puzzle.id, 1, now()
  )
  ON CONFLICT (session_id, player_id) DO UPDATE
  SET
    total_attempts = player_progress.total_attempts + 1,
    last_active_at = now();

  -- WRONG ANSWER PATH: Relocate fictional chart treasure to a guaranteed different spot!
  IF NOT v_is_correct THEN
    UPDATE public.puzzles
    SET wrong_attempt_count = wrong_attempt_count + 1
    WHERE id = v_puzzle.id
    RETURNING * INTO v_puzzle;

    -- Deterministic non-consecutive rotation across predefined fictional_treasure_spots
    SELECT count(*) INTO v_spot_count FROM public.fictional_treasure_spots;
    SELECT sort_order INTO v_current_order
    FROM public.fictional_treasure_spots
    WHERE spot_key = v_session.fictional_treasure_spot_id;

    v_current_order := COALESCE(v_current_order, 1);
    -- Advance by 1 + ((relocation_count) % GREATEST(1, v_spot_count - 1)) so consecutive spots never repeat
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
      v_puzzle.session_id,
      auth.uid(),
      v_chapter.id,
      v_puzzle.id,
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

  -- CORRECT ANSWER PATH (never relocates treasure!)
  UPDATE public.puzzles
  SET status = 'solved', solved_at = now()
  WHERE id = v_puzzle.id
  RETURNING * INTO v_puzzle;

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
    v_puzzle.session_id,
    auth.uid(),
    v_chapter.id,
    v_puzzle.id,
    'puzzle_solved',
    'Trial Unsealed: ' || v_puzzle.title,
    v_puzzle.success_feedback,
    jsonb_build_object('points', v_puzzle.points, 'puzzle_number', v_puzzle.puzzle_number)
  );

  -- Unlock next unsolved active puzzle in this chapter
  SELECT * INTO v_next_puzzle
  FROM public.puzzles
  WHERE chapter_id = v_chapter.id
    AND is_active = true
    AND status = 'locked'
  ORDER BY order_in_chapter ASC
  LIMIT 1;

  IF v_next_puzzle.id IS NOT NULL THEN
    UPDATE public.puzzles
    SET status = 'active'
    WHERE id = v_next_puzzle.id;

    UPDATE public.player_progress
    SET current_puzzle_id = v_next_puzzle.id, last_active_at = now()
    WHERE session_id = v_puzzle.session_id AND player_id = auth.uid();
  ELSE
    SELECT count(*) INTO v_remaining_in_chapter
    FROM public.puzzles
    WHERE chapter_id = v_chapter.id
      AND is_active = true
      AND status <> 'solved';

    IF v_remaining_in_chapter = 0 AND v_chapter.status <> 'completed' THEN
      v_chapter_completed := true;

      UPDATE public.chapters
      SET status = 'completed', completed_at = now()
      WHERE id = v_chapter.id
      RETURNING * INTO v_chapter;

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
        v_puzzle.session_id,
        auth.uid(),
        v_chapter.id,
        'chapter_completed',
        'Island ' || v_chapter.roman_numeral || ' Charted',
        'All trials on "' || v_chapter.title || '" have been conquered.',
        jsonb_build_object('chapter_number', v_chapter.chapter_number)
      );

      IF v_awarded_fragment.id IS NOT NULL THEN
        INSERT INTO public.game_events (
          session_id, player_id, chapter_id, event_type, title, narrative, metadata
        ) VALUES (
          v_puzzle.session_id,
          auth.uid(),
          v_chapter.id,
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
        WHERE id = v_next_chapter.id
        RETURNING * INTO v_next_chapter;

        SELECT * INTO v_next_chapter_first_puzzle
        FROM public.puzzles
        WHERE chapter_id = v_next_chapter.id
          AND is_active = true
        ORDER BY order_in_chapter ASC
        LIMIT 1;

        IF v_next_chapter_first_puzzle.id IS NOT NULL THEN
          UPDATE public.puzzles
          SET status = 'active'
          WHERE id = v_next_chapter_first_puzzle.id AND status = 'locked';
        END IF;

        UPDATE public.game_sessions
        SET current_chapter_number = v_next_chapter.chapter_number
        WHERE id = v_puzzle.session_id;

        UPDATE public.player_progress
        SET
          current_chapter_id = v_next_chapter.id,
          current_puzzle_id = v_next_chapter_first_puzzle.id,
          last_active_at = now()
        WHERE session_id = v_puzzle.session_id AND player_id = auth.uid();

        INSERT INTO public.game_events (
          session_id, player_id, chapter_id, event_type, title, narrative, metadata
        ) VALUES (
          v_puzzle.session_id,
          auth.uid(),
          v_next_chapter.id,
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
          v_puzzle.session_id,
          auth.uid(),
          v_chapter.id,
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

-- ----------------------------------------------------------------------------
-- 10. Phase 3 Living World RPCs (Landmarks, Hidden Discoveries, Map Assembly)
-- ----------------------------------------------------------------------------

-- 10.1 Discover a World Landmark (idempotent, chapter-gated)
CREATE OR REPLACE FUNCTION public.discover_world_landmark(p_landmark_key text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_landmark public.world_landmarks;
  v_chapter public.chapters;
  v_inserted_id uuid;
BEGIN
  IF NOT public.is_player() THEN
    RAISE EXCEPTION 'Forbidden: Player role required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_landmark
  FROM public.world_landmarks
  WHERE landmark_key = trim(p_landmark_key) AND is_active = true
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Landmark not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_chapter FROM public.chapters WHERE id = v_landmark.chapter_id;
  IF v_chapter.status = 'locked' THEN
    RAISE EXCEPTION 'Locked: Island fog still hides this landmark' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.player_landmark_discoveries (session_id, player_id, landmark_id)
  VALUES (v_landmark.session_id, auth.uid(), v_landmark.id)
  ON CONFLICT (session_id, player_id, landmark_id) DO NOTHING
  RETURNING id INTO v_inserted_id;

  IF v_inserted_id IS NOT NULL THEN
    INSERT INTO public.game_events (
      session_id, player_id, chapter_id, event_type, title, narrative, metadata
    ) VALUES (
      v_landmark.session_id,
      auth.uid(),
      v_landmark.chapter_id,
      'landmark_discovered',
      'Landmark Charted: ' || v_landmark.title,
      v_landmark.lore_description,
      jsonb_build_object('landmark_key', v_landmark.landmark_key, 'chapter_number', v_chapter.chapter_number)
    );
  END IF;

  RETURN jsonb_build_object(
    'landmark_id', v_landmark.id,
    'landmark_key', v_landmark.landmark_key,
    'title', v_landmark.title,
    'newly_discovered', (v_inserted_id IS NOT NULL)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.discover_world_landmark(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.discover_world_landmark(text) TO authenticated;

-- 10.2 List Safe Discovery Beacons (NEVER exposes undiscovered story_body or private media!)
CREATE OR REPLACE FUNCTION public.player_get_world_discovery_beacons(p_session_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb;
BEGIN
  IF NOT (public.is_player() OR public.is_game_master()) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', ee.id,
        'trigger_code', ee.trigger_code,
        'discovery_type', ee.discovery_type,
        'environment_zone', ee.environment_zone,
        'required_chapter_number', ee.required_chapter_number,
        'map_x', ee.map_x,
        'map_y', ee.map_y,
        'media_type', ee.media_type,
        'is_discovered', ee.is_discovered,
        'is_unlocked', (
          ee.required_chapter_number = 0
          OR EXISTS (
            SELECT 1 FROM public.chapters c
            WHERE c.session_id = ee.session_id
              AND c.chapter_number = ee.required_chapter_number
              AND c.status <> 'locked'
          )
        ),
        'title', CASE WHEN ee.is_discovered THEN ee.title ELSE NULL END,
        'memory_date', CASE WHEN ee.is_discovered THEN ee.memory_date ELSE NULL END,
        'story_body', CASE WHEN ee.is_discovered THEN ee.story_body ELSE NULL END,
        'discovered_at', ee.discovered_at
      )
      ORDER BY ee.required_chapter_number ASC, ee.trigger_code ASC
    ),
    '[]'::jsonb
  )
  INTO v_result
  FROM public.easter_eggs ee
  WHERE ee.session_id = p_session_id
    AND ee.is_active = true;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.player_get_world_discovery_beacons(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.player_get_world_discovery_beacons(uuid) TO authenticated;

-- 10.3 Discover a Hidden World Artifact (Chapter-Gated, Idempotent, Zero Duplicate Events)
CREATE OR REPLACE FUNCTION public.discover_world_artifact(p_trigger_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_egg public.easter_eggs;
  v_chapter_unlocked boolean := false;
  v_newly_discovered boolean := false;
BEGIN
  IF NOT public.is_player() THEN
    RAISE EXCEPTION 'Forbidden: Player role required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_egg
  FROM public.easter_eggs
  WHERE lower(trigger_code) = lower(trim(COALESCE(p_trigger_code, '')))
    AND is_active = true
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Hidden discovery not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_egg.required_chapter_number = 0 THEN
    v_chapter_unlocked := true;
  ELSE
    SELECT EXISTS (
      SELECT 1 FROM public.chapters c
      WHERE c.session_id = v_egg.session_id
        AND c.chapter_number = v_egg.required_chapter_number
        AND c.status <> 'locked'
    ) INTO v_chapter_unlocked;
  END IF;

  IF NOT v_chapter_unlocked THEN
    RAISE EXCEPTION 'Locked: This hidden artifact lies within a fog-shrouded island'
      USING ERRCODE = '42501';
  END IF;

  IF NOT v_egg.is_discovered THEN
    UPDATE public.easter_eggs
    SET is_discovered = true, discovered_at = now()
    WHERE id = v_egg.id
    RETURNING * INTO v_egg;
    v_newly_discovered := true;

    INSERT INTO public.game_events (
      session_id, player_id, event_type, title, narrative, metadata
    ) VALUES (
      v_egg.session_id,
      auth.uid(),
      'hidden_discovery_found',
      'Hidden Keepsake Found: ' || v_egg.title,
      v_egg.story_body,
      jsonb_build_object(
        'trigger_code', v_egg.trigger_code,
        'discovery_type', v_egg.discovery_type,
        'environment_zone', v_egg.environment_zone
      )
    );
  END IF;

  RETURN jsonb_build_object(
    'id', v_egg.id,
    'trigger_code', v_egg.trigger_code,
    'discovery_type', v_egg.discovery_type,
    'environment_zone', v_egg.environment_zone,
    'title', v_egg.title,
    'memory_date', v_egg.memory_date,
    'story_body', v_egg.story_body,
    'media_type', v_egg.media_type,
    'is_discovered', v_egg.is_discovered,
    'discovered_at', v_egg.discovered_at,
    'newly_discovered', v_newly_discovered
  );
END;
$$;

REVOKE ALL ON FUNCTION public.discover_world_artifact(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.discover_world_artifact(text) TO authenticated;

-- 10.4 Place a Collected Map Fragment onto the Chart Assembly Table
CREATE OR REPLACE FUNCTION public.place_map_fragment(
  p_fragment_number integer,
  p_slot_number integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session public.game_sessions;
  v_collected_count integer;
  v_fragment public.map_fragments;
  v_slot_x numeric;
  v_slot_y numeric;
BEGIN
  IF NOT public.is_player() THEN
    RAISE EXCEPTION 'Forbidden: Player role required' USING ERRCODE = '42501';
  END IF;

  IF p_fragment_number NOT IN (1, 2, 3) OR p_slot_number NOT IN (1, 2, 3) THEN
    RAISE EXCEPTION 'Invalid fragment or slot number' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_session
  FROM public.game_sessions
  ORDER BY created_at ASC
  LIMIT 1
  FOR UPDATE;

  SELECT count(*) INTO v_collected_count
  FROM public.map_fragments
  WHERE session_id = v_session.id AND is_collected = true;

  IF v_collected_count < 3 THEN
    RAISE EXCEPTION 'Locked: Collect all three map fragments before assembling the chart'
      USING ERRCODE = '42501';
  END IF;

  IF p_fragment_number <> p_slot_number THEN
    RETURN jsonb_build_object(
      'snapped', false,
      'message', 'The torn parchment edges do not align with that section of the chart. Try another slot.'
    );
  END IF;

  v_slot_x := CASE p_slot_number WHEN 1 THEN 16.5 WHEN 2 THEN 50.0 ELSE 83.5 END;
  v_slot_y := 50.0;

  UPDATE public.map_fragments
  SET placed_x = v_slot_x, placed_y = v_slot_y, placed_rotation = 0
  WHERE session_id = v_session.id
    AND fragment_number = p_fragment_number
    AND is_collected = true
  RETURNING * INTO v_fragment;

  RETURN jsonb_build_object(
    'snapped', true,
    'fragment_number', v_fragment.fragment_number,
    'placed_x', v_fragment.placed_x,
    'placed_y', v_fragment.placed_y,
    'message', 'The torn edges lock seamlessly together with a warm golden glow.'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.place_map_fragment(integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.place_map_fragment(integer, integer) TO authenticated;

-- 10.5 Complete Map Assembly (Server-Validated; Keeps Final Invitation STRICTLY SEALED!)
CREATE OR REPLACE FUNCTION public.complete_map_assembly(p_session_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session public.game_sessions;
  v_collected_count integer;
  v_placed_count integer;
  v_newly_assembled boolean := false;
BEGIN
  IF NOT public.is_player() THEN
    RAISE EXCEPTION 'Forbidden: Player role required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_session
  FROM public.game_sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Game session not found';
  END IF;

  SELECT
    count(*) FILTER (WHERE is_collected = true),
    count(*) FILTER (WHERE is_collected = true AND placed_x IS NOT NULL AND placed_y IS NOT NULL)
  INTO v_collected_count, v_placed_count
  FROM public.map_fragments
  WHERE session_id = p_session_id;

  IF v_collected_count < 3 THEN
    RAISE EXCEPTION 'Locked: All three map fragments must be collected before assembly'
      USING ERRCODE = '42501';
  END IF;

  IF v_placed_count < 3 THEN
    RAISE EXCEPTION 'Incomplete: Align all three map fragments onto the chart table first'
      USING ERRCODE = 'P0001';
  END IF;

  IF NOT v_session.final_map_assembled THEN
    -- IMPORTANT: invitation_unlocked stays FALSE so final_invitations remains 100% RLS-blocked!
    UPDATE public.game_sessions
    SET
      final_map_assembled = true,
      map_assembled_at = now()
    WHERE id = p_session_id
    RETURNING * INTO v_session;

    v_newly_assembled := true;

    INSERT INTO public.game_events (
      session_id, player_id, event_type, title, narrative
    ) VALUES (
      p_session_id,
      auth.uid(),
      'map_assembled',
      'The Complete Chart Illuminated',
      'Three fragments aligned into one unbroken chart. The golden route now points toward the Sealed Final Sanctuary.'
    );
  END IF;

  RETURN jsonb_build_object(
    'final_map_assembled', v_session.final_map_assembled,
    'map_assembled_at', v_session.map_assembled_at,
    'invitation_unlocked', v_session.invitation_unlocked,
    'sanctuary_sealed', (NOT v_session.invitation_unlocked),
    'newly_assembled', v_newly_assembled
  );
END;
$$;

REVOKE ALL ON FUNCTION public.complete_map_assembly(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.complete_map_assembly(uuid) TO authenticated;
