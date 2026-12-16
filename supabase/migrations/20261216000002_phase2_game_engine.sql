-- ============================================================================
-- OUR SECRET TREASURE — Phase 2 Game Engine Migration
-- Extends Phase 1 schema without duplicating tables; adds player_progress,
-- game_events, server-side answer validation, progressive 3-tier hints,
-- idempotent map fragment rewards, and GM content management RPCs.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Extend Existing Phase 1 Tables
-- ----------------------------------------------------------------------------

-- 1.1 chapters: add theme, description, is_active
ALTER TABLE public.chapters
  ADD COLUMN IF NOT EXISTS theme text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

-- 1.2 puzzles: migrate puzzle_type to the 6 Phase 2 puzzle formats & add rich gameplay fields
ALTER TABLE public.puzzles
  ALTER COLUMN puzzle_type TYPE text USING puzzle_type::text;

UPDATE public.puzzles
SET puzzle_type = CASE puzzle_type
  WHEN 'cipher' THEN 'LOGIC_PUZZLE'
  WHEN 'riddle' THEN 'TEXT_INPUT'
  WHEN 'memory' THEN 'PERSONAL_MEMORY'
  WHEN 'coordinate' THEN 'TIMELINE_ORDER'
  WHEN 'visual' THEN 'IMAGE_QUESTION'
  WHEN 'sequence' THEN 'MULTIPLE_CHOICE'
  WHEN 'MULTIPLE_CHOICE' THEN 'MULTIPLE_CHOICE'
  WHEN 'TEXT_INPUT' THEN 'TEXT_INPUT'
  WHEN 'IMAGE_QUESTION' THEN 'IMAGE_QUESTION'
  WHEN 'LOGIC_PUZZLE' THEN 'LOGIC_PUZZLE'
  WHEN 'TIMELINE_ORDER' THEN 'TIMELINE_ORDER'
  WHEN 'PERSONAL_MEMORY' THEN 'PERSONAL_MEMORY'
  ELSE 'TEXT_INPUT'
END;

ALTER TABLE public.puzzles
  DROP CONSTRAINT IF EXISTS puzzles_puzzle_type_check;

ALTER TABLE public.puzzles
  ADD CONSTRAINT puzzles_puzzle_type_check CHECK (
    puzzle_type IN (
      'MULTIPLE_CHOICE',
      'TEXT_INPUT',
      'IMAGE_QUESTION',
      'LOGIC_PUZZLE',
      'TIMELINE_ORDER',
      'PERSONAL_MEMORY'
    )
  );

ALTER TABLE public.puzzles
  ADD COLUMN IF NOT EXISTS story_intro text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS instructions text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS difficulty text NOT NULL DEFAULT 'Hard',
  ADD COLUMN IF NOT EXISTS points integer NOT NULL DEFAULT 100 CHECK (points >= 0),
  ADD COLUMN IF NOT EXISTS media_url text,
  ADD COLUMN IF NOT EXISTS media_caption text,
  ADD COLUMN IF NOT EXISTS options_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS wrong_feedback text NOT NULL DEFAULT 'The brass needle trembles—that is not the key. Look closer at the clues.',
  ADD COLUMN IF NOT EXISTS decoy_clue text,
  ADD COLUMN IF NOT EXISTS success_feedback text NOT NULL DEFAULT 'The seal yields cleanly. Your compass locks onto the next bearing.',
  ADD COLUMN IF NOT EXISTS unlock_requirement text NOT NULL DEFAULT 'previous_puzzle',
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

-- 1.3 puzzle_secrets (Server-only Vault — NEVER readable by player!)
ALTER TABLE public.puzzle_secrets
  DROP CONSTRAINT IF EXISTS puzzle_secrets_accepted_answers_check;

ALTER TABLE public.puzzle_secrets
  ALTER COLUMN accepted_answers SET DEFAULT '{}'::text[];

ALTER TABLE public.puzzle_secrets
  ADD COLUMN IF NOT EXISTS correct_option_id text,
  ADD COLUMN IF NOT EXISTS expected_order text[];

-- 1.4 puzzle_hints: allow active/inactive & GM-created flag
ALTER TABLE public.puzzle_hints
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS created_by_gm boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

DROP TRIGGER IF EXISTS trg_puzzle_hints_updated_at ON public.puzzle_hints;
CREATE TRIGGER trg_puzzle_hints_updated_at
  BEFORE UPDATE ON public.puzzle_hints
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 1.5 puzzle_attempts: store structured payload & feedback shown
ALTER TABLE public.puzzle_attempts
  ADD COLUMN IF NOT EXISTS submitted_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS feedback_shown text NOT NULL DEFAULT '';

-- ----------------------------------------------------------------------------
-- 2. New Phase 2 Tables: player_progress & game_events
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.player_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.game_sessions(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  current_chapter_id uuid REFERENCES public.chapters(id) ON DELETE SET NULL,
  current_puzzle_id uuid REFERENCES public.puzzles(id) ON DELETE SET NULL,
  completed_puzzle_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  completed_chapter_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  total_points integer NOT NULL DEFAULT 0 CHECK (total_points >= 0),
  total_attempts integer NOT NULL DEFAULT 0 CHECK (total_attempts >= 0),
  total_hints_used integer NOT NULL DEFAULT 0 CHECK (total_hints_used >= 0),
  last_active_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, player_id)
);

DROP TRIGGER IF EXISTS trg_player_progress_updated_at ON public.player_progress;
CREATE TRIGGER trg_player_progress_updated_at
  BEFORE UPDATE ON public.player_progress
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TABLE IF NOT EXISTS public.game_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.game_sessions(id) ON DELETE CASCADE,
  player_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  chapter_id uuid REFERENCES public.chapters(id) ON DELETE SET NULL,
  puzzle_id uuid REFERENCES public.puzzles(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (
    event_type IN (
      'expedition_started',
      'puzzle_attempt_wrong',
      'puzzle_solved',
      'decoy_triggered',
      'hint_unlocked',
      'chapter_completed',
      'fragment_awarded',
      'expedition_completed'
    )
  ),
  title text NOT NULL,
  narrative text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_player_progress_session ON public.player_progress(session_id, player_id);
CREATE INDEX IF NOT EXISTS idx_game_events_session ON public.game_events(session_id, created_at DESC);

-- Enable & Force RLS
ALTER TABLE public.player_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_progress FORCE ROW LEVEL SECURITY;

ALTER TABLE public.game_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_events FORCE ROW LEVEL SECURITY;

-- RLS Policies for player_progress (Read-only for player; mutations strictly via RPC/GM)
DROP POLICY IF EXISTS "player_progress_select_own_or_gm" ON public.player_progress;
CREATE POLICY "player_progress_select_own_or_gm"
  ON public.player_progress FOR SELECT TO authenticated
  USING (
    public.is_game_master()
    OR (public.is_player() AND player_id = auth.uid())
  );

DROP POLICY IF EXISTS "player_progress_gm_all" ON public.player_progress;
CREATE POLICY "player_progress_gm_all"
  ON public.player_progress FOR ALL TO authenticated
  USING (public.is_game_master())
  WITH CHECK (public.is_game_master());

-- RLS Policies for game_events (Player reads own/session safe events; GM full access)
DROP POLICY IF EXISTS "game_events_select_authenticated" ON public.game_events;
CREATE POLICY "game_events_select_authenticated"
  ON public.game_events FOR SELECT TO authenticated
  USING (
    public.is_game_master()
    OR (public.is_player() AND (player_id IS NULL OR player_id = auth.uid()))
  );

DROP POLICY IF EXISTS "game_events_gm_all" ON public.game_events;
CREATE POLICY "game_events_gm_all"
  ON public.game_events FOR ALL TO authenticated
  USING (public.is_game_master())
  WITH CHECK (public.is_game_master());

-- Add player_progress & game_events to Realtime publication (safe tables only!)
DO $$
DECLARE
  t text;
  tables_to_publish text[] := ARRAY['player_progress', 'game_events'];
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
-- 3. Update Phase 1 Reset Function so GM Reset Also Clears Phase 2 Tables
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
    final_map_assembled = CASE
      WHEN p_new_status = 'sealed' THEN false
      ELSE final_map_assembled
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
-- 4. Safe Answer Normalization Helper (Server-side only)
--    Trims whitespace, collapses repeated internal spaces, and lowercases
--    without stripping distinct punctuation/words unless alphanumeric mode is set.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.normalize_puzzle_answer(
  p_input text,
  p_mode text DEFAULT 'trim_lower'
)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_trimmed text;
BEGIN
  v_trimmed := regexp_replace(trim(COALESCE(p_input, '')), '\s+', ' ', 'g');

  IF p_mode = 'exact' THEN
    RETURN v_trimmed;
  ELSIF p_mode = 'alphanumeric' THEN
    RETURN lower(regexp_replace(v_trimmed, '[^a-zA-Z0-9]', '', 'g'));
  ELSE
    -- Default 'trim_lower': safe case-insensitive comparison preserving distinct symbols
    RETURN lower(v_trimmed);
  END IF;
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Player Game Engine RPCs (Authoritative Server-Side Logic)
-- ----------------------------------------------------------------------------

-- 5.1 Enter / Resume Expedition (Activates Chapter 1 & Puzzle 1 + Persists Progress)
CREATE OR REPLACE FUNCTION public.player_enter_expedition(p_session_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session public.game_sessions;
  v_ch1 public.chapters;
  v_first_puzzle public.puzzles;
  v_active_chapter_id uuid;
  v_active_puzzle_id uuid;
  v_progress public.player_progress;
  v_newly_started boolean := false;
BEGIN
  IF NOT public.is_player() THEN
    RAISE EXCEPTION 'Forbidden: Player role required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_session
  FROM public.game_sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Expedition session not found';
  END IF;

  IF v_session.status = 'paused' THEN
    RAISE EXCEPTION 'Expedition is currently paused by the Game Master' USING ERRCODE = 'P0001';
  END IF;

  -- If sealed, break the seal and activate Chapter 1 + its first active puzzle
  IF v_session.status = 'sealed' THEN
    UPDATE public.game_sessions
    SET status = 'active', started_at = COALESCE(started_at, now())
    WHERE id = p_session_id
    RETURNING * INTO v_session;
    v_newly_started := true;
  END IF;

  -- Ensure Chapter 1 is unlocked when expedition is active
  SELECT * INTO v_ch1
  FROM public.chapters
  WHERE session_id = p_session_id AND chapter_number = 1
  LIMIT 1;

  IF v_ch1.id IS NOT NULL AND v_ch1.status = 'locked' THEN
    UPDATE public.chapters
    SET status = 'active', unlocked_at = COALESCE(unlocked_at, now())
    WHERE id = v_ch1.id
    RETURNING * INTO v_ch1;
  END IF;

  -- Ensure first active puzzle of Chapter 1 is unlocked if none are active/solved yet
  IF v_ch1.id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.puzzles
    WHERE chapter_id = v_ch1.id AND status IN ('active', 'solved')
  ) THEN
    SELECT * INTO v_first_puzzle
    FROM public.puzzles
    WHERE chapter_id = v_ch1.id AND is_active = true
    ORDER BY order_in_chapter ASC
    LIMIT 1;

    IF v_first_puzzle.id IS NOT NULL THEN
      UPDATE public.puzzles
      SET status = 'active'
      WHERE id = v_first_puzzle.id;
    END IF;
  END IF;

  -- Determine current active chapter and puzzle for player_progress
  SELECT id INTO v_active_chapter_id
  FROM public.chapters
  WHERE session_id = p_session_id AND status = 'active'
  ORDER BY chapter_number ASC
  LIMIT 1;

  IF v_active_chapter_id IS NULL THEN
    SELECT id INTO v_active_chapter_id
    FROM public.chapters
    WHERE session_id = p_session_id
    ORDER BY chapter_number DESC
    LIMIT 1;
  END IF;

  SELECT id INTO v_active_puzzle_id
  FROM public.puzzles
  WHERE chapter_id = v_active_chapter_id AND status = 'active' AND is_active = true
  ORDER BY order_in_chapter ASC
  LIMIT 1;

  INSERT INTO public.player_progress (
    session_id,
    player_id,
    current_chapter_id,
    current_puzzle_id,
    last_active_at
  ) VALUES (
    p_session_id,
    auth.uid(),
    v_active_chapter_id,
    v_active_puzzle_id,
    now()
  )
  ON CONFLICT (session_id, player_id) DO UPDATE
  SET
    current_chapter_id = COALESCE(EXCLUDED.current_chapter_id, player_progress.current_chapter_id),
    current_puzzle_id = COALESCE(EXCLUDED.current_puzzle_id, player_progress.current_puzzle_id),
    last_active_at = now()
  RETURNING * INTO v_progress;

  IF v_newly_started THEN
    INSERT INTO public.game_events (
      session_id, player_id, chapter_id, puzzle_id, event_type, title, narrative
    ) VALUES (
      p_session_id,
      auth.uid(),
      v_active_chapter_id,
      v_active_puzzle_id,
      'expedition_started',
      'The First Seal Breaks',
      'Mie opened Chapter I: The First Footprint. The brass compass needle steadies toward the first trial.'
    );
  END IF;

  RETURN jsonb_build_object(
    'session_status', v_session.status,
    'current_chapter_number', v_session.current_chapter_number,
    'current_chapter_id', v_progress.current_chapter_id,
    'current_puzzle_id', v_progress.current_puzzle_id,
    'last_active_at', v_progress.last_active_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.player_enter_expedition(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.player_enter_expedition(uuid) TO authenticated;

-- 5.2 Server-Gated Puzzle Workspace Loader (Blocks Direct Access to Locked Puzzles!)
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
BEGIN
  IF NOT (public.is_player() OR public.is_game_master()) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_puzzle
  FROM public.puzzles
  WHERE id = p_puzzle_id;

  IF NOT FOUND OR NOT v_puzzle.is_active THEN
    RAISE EXCEPTION 'Puzzle not found or inactive' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_chapter FROM public.chapters WHERE id = v_puzzle.chapter_id;
  SELECT * INTO v_session FROM public.game_sessions WHERE id = v_puzzle.session_id;

  -- Enforce server-side unlock validation for Players!
  IF public.is_player() THEN
    IF v_chapter.status = 'locked' OR v_puzzle.status = 'locked' THEN
      RAISE EXCEPTION 'Locked: Complete earlier trials before accessing this puzzle'
        USING ERRCODE = '42501';
    END IF;

    -- Touch last_active_at on player_progress
    UPDATE public.player_progress
    SET last_active_at = now()
    WHERE session_id = v_puzzle.session_id AND player_id = auth.uid();
  END IF;

  -- Build hint slots: expose content ONLY for unlocked tiers; locked tiers show tier & title ONLY!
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

  -- Recent player attempts on this puzzle (never exposes secret answers)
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
      'status', v_puzzle.status,
      'wrong_attempt_count', v_puzzle.wrong_attempt_count,
      'solved_at', v_puzzle.solved_at,
      'success_feedback', CASE WHEN v_puzzle.status = 'solved' THEN v_puzzle.success_feedback ELSE NULL END
    ),
    'hints_enabled', v_session.hints_enabled,
    'hints', v_hints,
    'attempts', v_attempts
  );
END;
$$;

REVOKE ALL ON FUNCTION public.player_get_puzzle_workspace(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.player_get_puzzle_workspace(uuid) TO authenticated;

-- 5.3 Authoritative Server-Side Answer Validation, Progression & Idempotent Fragment Unlock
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

  -- Idempotency guard: if already solved, never award duplicate points or duplicate fragments!
  IF v_puzzle.status = 'solved' THEN
    RETURN jsonb_build_object(
      'is_correct', true,
      'already_solved', true,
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

  -- Evaluate strictly on server based on puzzle type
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
    -- TEXT_INPUT, IMAGE_QUESTION, LOGIC_PUZZLE, PERSONAL_MEMORY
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

  -- Record every attempt in puzzle_attempts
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
    false,
    CASE WHEN v_is_correct THEN v_puzzle.success_feedback ELSE v_puzzle.wrong_feedback END
  );

  -- Ensure player_progress row exists & increment total_attempts
  INSERT INTO public.player_progress (
    session_id, player_id, current_chapter_id, current_puzzle_id, total_attempts, last_active_at
  ) VALUES (
    v_puzzle.session_id, auth.uid(), v_chapter.id, v_puzzle.id, 1, now()
  )
  ON CONFLICT (session_id, player_id) DO UPDATE
  SET
    total_attempts = player_progress.total_attempts + 1,
    last_active_at = now();

  -- WRONG ANSWER PATH: never reveal secret answer or real meeting location!
  IF NOT v_is_correct THEN
    UPDATE public.puzzles
    SET wrong_attempt_count = wrong_attempt_count + 1
    WHERE id = v_puzzle.id
    RETURNING * INTO v_puzzle;

    UPDATE public.game_sessions
    SET total_wrong_attempts = total_wrong_attempts + 1
    WHERE id = v_puzzle.session_id;

    INSERT INTO public.game_events (
      session_id, player_id, chapter_id, puzzle_id, event_type, title, narrative, metadata
    ) VALUES (
      v_puzzle.session_id,
      auth.uid(),
      v_chapter.id,
      v_puzzle.id,
      'puzzle_attempt_wrong',
      'The Brass Seal Holds',
      v_puzzle.wrong_feedback,
      jsonb_build_object('wrong_attempt_count', v_puzzle.wrong_attempt_count)
    );

    IF v_puzzle.decoy_clue IS NOT NULL AND trim(v_puzzle.decoy_clue) <> '' THEN
      INSERT INTO public.game_events (
        session_id, player_id, chapter_id, puzzle_id, event_type, title, narrative
      ) VALUES (
        v_puzzle.session_id,
        auth.uid(),
        v_chapter.id,
        v_puzzle.id,
        'decoy_triggered',
        'A Faint Decoy Trail',
        v_puzzle.decoy_clue
      );
    END IF;

    RETURN jsonb_build_object(
      'is_correct', false,
      'already_solved', false,
      'feedback', v_puzzle.wrong_feedback,
      'decoy_clue', v_puzzle.decoy_clue,
      'wrong_attempt_count', v_puzzle.wrong_attempt_count,
      'puzzle_status', v_puzzle.status
    );
  END IF;

  -- CORRECT ANSWER PATH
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
    'Trial Solved: ' || v_puzzle.title,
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
    -- Check if ALL active puzzles in this chapter are now solved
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

      -- Award unique chapter map fragment idempotently (ONLY if not already collected!)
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
        'Chapter ' || v_chapter.roman_numeral || ' Completed',
        'All trials in "' || v_chapter.title || '" have been conquered.',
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
          'Map Fragment Recovered: ' || v_awarded_fragment.title,
          v_awarded_fragment.inscription,
          jsonb_build_object('fragment_number', v_awarded_fragment.fragment_number)
        );
      END IF;

      -- Unlock next chapter if one exists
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
      ELSE
        -- All 3 chapters completed! Mark expedition completed, but keep final_map_assembled & invitation_unlocked FALSE!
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
          'All Three Fragments Recovered',
          'Every chapter is complete and all three map fragments rest in your satchel. The final map assembly awaits.'
        );
      END IF;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'is_correct', true,
    'already_solved', false,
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
        'inscription', v_awarded_fragment.inscription
      )
      ELSE NULL
    END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_puzzle_answer(uuid, text, text, text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_puzzle_answer(uuid, text, text, text[]) TO authenticated;

-- 5.4 Progressive 3-Tier Hint Request RPC (Strict Tier 1 -> 2 -> 3 Order!)
CREATE OR REPLACE FUNCTION public.request_puzzle_hint(
  p_puzzle_id uuid,
  p_tier integer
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
  v_hint public.puzzle_hints;
  v_prev_unlocked boolean;
  v_inserted_id uuid;
BEGIN
  IF NOT public.is_player() THEN
    RAISE EXCEPTION 'Forbidden: Player role required' USING ERRCODE = '42501';
  END IF;

  IF p_tier NOT IN (1, 2, 3) THEN
    RAISE EXCEPTION 'Invalid hint level. Allowed levels are 1, 2, or 3.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_puzzle FROM public.puzzles WHERE id = p_puzzle_id;
  IF NOT FOUND OR NOT v_puzzle.is_active THEN
    RAISE EXCEPTION 'Puzzle not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_chapter FROM public.chapters WHERE id = v_puzzle.chapter_id;
  SELECT * INTO v_session FROM public.game_sessions WHERE id = v_puzzle.session_id;

  IF NOT v_session.hints_enabled THEN
    RAISE EXCEPTION 'Hints are currently paused by the Game Master' USING ERRCODE = '42501';
  END IF;

  IF v_chapter.status = 'locked' OR v_puzzle.status = 'locked' THEN
    RAISE EXCEPTION 'Locked: Cannot request hints for a locked puzzle' USING ERRCODE = '42501';
  END IF;

  -- Enforce strict progressive tier order (Tier 2 requires Tier 1; Tier 3 requires Tier 2)
  IF p_tier > 1 THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.player_hint_unlocks
      WHERE session_id = v_puzzle.session_id
        AND puzzle_id = v_puzzle.id
        AND tier = p_tier - 1
    ) INTO v_prev_unlocked;

    IF NOT v_prev_unlocked THEN
      RAISE EXCEPTION 'Progressive hints required: unlock Level % before Level %', p_tier - 1, p_tier
        USING ERRCODE = '42501';
    END IF;
  END IF;

  SELECT * INTO v_hint
  FROM public.puzzle_hints
  WHERE puzzle_id = v_puzzle.id
    AND tier = p_tier
    AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No active hint configured for Level %', p_tier USING ERRCODE = 'P0002';
  END IF;

  IF v_hint.requires_gm_approval THEN
    -- Only allow if GM already unlocked it in player_hint_unlocks
    IF NOT EXISTS (
      SELECT 1 FROM public.player_hint_unlocks
      WHERE session_id = v_puzzle.session_id AND hint_id = v_hint.id
    ) THEN
      RAISE EXCEPTION 'Level % hint requires Game Master approval', p_tier USING ERRCODE = '42501';
    END IF;
  END IF;

  INSERT INTO public.player_hint_unlocks (
    session_id, puzzle_id, hint_id, tier, unlocked_by
  ) VALUES (
    v_puzzle.session_id, v_puzzle.id, v_hint.id, v_hint.tier, auth.uid()
  )
  ON CONFLICT (session_id, hint_id) DO NOTHING
  RETURNING id INTO v_inserted_id;

  IF v_inserted_id IS NOT NULL THEN
    INSERT INTO public.player_progress (
      session_id, player_id, current_chapter_id, current_puzzle_id, total_hints_used, last_active_at
    ) VALUES (
      v_puzzle.session_id, auth.uid(), v_chapter.id, v_puzzle.id, 1, now()
    )
    ON CONFLICT (session_id, player_id) DO UPDATE
    SET
      total_hints_used = player_progress.total_hints_used + 1,
      last_active_at = now();

    INSERT INTO public.game_events (
      session_id, player_id, chapter_id, puzzle_id, event_type, title, narrative, metadata
    ) VALUES (
      v_puzzle.session_id,
      auth.uid(),
      v_chapter.id,
      v_puzzle.id,
      'hint_unlocked',
      'Level ' || v_hint.tier || ' Hint Opened',
      'Mie consulted "' || v_hint.title || '" on Trial #' || v_puzzle.puzzle_number || '.',
      jsonb_build_object('tier', v_hint.tier, 'puzzle_id', v_puzzle.id)
    );
  END IF;

  RETURN jsonb_build_object(
    'id', v_hint.id,
    'tier', v_hint.tier,
    'title', v_hint.title,
    'content', v_hint.content,
    'newly_unlocked', (v_inserted_id IS NOT NULL)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.request_puzzle_hint(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_puzzle_hint(uuid, integer) TO authenticated;

-- ----------------------------------------------------------------------------
-- 6. Game Master Content Management RPCs (Strictly game_master only!)
-- ----------------------------------------------------------------------------

-- 6.1 GM Get Full Editable Puzzle Bundle (Puzzle + Secret Answers + All 3 Hints)
CREATE OR REPLACE FUNCTION public.gm_get_puzzle_admin_bundle(p_puzzle_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_puzzle public.puzzles;
  v_secret public.puzzle_secrets;
  v_hints jsonb;
BEGIN
  IF NOT public.is_game_master() THEN
    RAISE EXCEPTION 'Forbidden: Game Master privileges required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_puzzle FROM public.puzzles WHERE id = p_puzzle_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Puzzle not found';
  END IF;

  SELECT * INTO v_secret FROM public.puzzle_secrets WHERE puzzle_id = p_puzzle_id;

  SELECT COALESCE(
    jsonb_agg(to_jsonb(ph) ORDER BY ph.tier ASC),
    '[]'::jsonb
  )
  INTO v_hints
  FROM public.puzzle_hints ph
  WHERE ph.puzzle_id = p_puzzle_id;

  RETURN jsonb_build_object(
    'puzzle', to_jsonb(v_puzzle),
    'secret', to_jsonb(v_secret),
    'hints', v_hints
  );
END;
$$;

REVOKE ALL ON FUNCTION public.gm_get_puzzle_admin_bundle(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gm_get_puzzle_admin_bundle(uuid) TO authenticated;

-- 6.2 GM Update Chapter Content
CREATE OR REPLACE FUNCTION public.gm_update_chapter(
  p_chapter_id uuid,
  p_title text,
  p_subtitle text,
  p_theme text,
  p_description text,
  p_epigraph text,
  p_is_active boolean DEFAULT true
)
RETURNS public.chapters
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_chapter public.chapters;
BEGIN
  IF NOT public.is_game_master() THEN
    RAISE EXCEPTION 'Forbidden: Game Master privileges required' USING ERRCODE = '42501';
  END IF;

  UPDATE public.chapters
  SET
    title = trim(p_title),
    subtitle = trim(p_subtitle),
    theme = trim(p_theme),
    description = trim(p_description),
    epigraph = trim(p_epigraph),
    is_active = p_is_active
  WHERE id = p_chapter_id
  RETURNING * INTO v_chapter;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Chapter not found';
  END IF;

  INSERT INTO public.gm_audit_logs (session_id, actor_id, action, payload)
  VALUES (
    v_chapter.session_id,
    auth.uid(),
    'gm_update_chapter',
    jsonb_build_object('chapter_id', v_chapter.id, 'title', v_chapter.title)
  );

  RETURN v_chapter;
END;
$$;

REVOKE ALL ON FUNCTION public.gm_update_chapter(uuid, text, text, text, text, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gm_update_chapter(uuid, text, text, text, text, text, boolean) TO authenticated;

-- 6.3 GM Update Puzzle Content & Server-Only Secret Answers
CREATE OR REPLACE FUNCTION public.gm_update_puzzle_and_secret(
  p_puzzle_id uuid,
  p_title text,
  p_story_intro text,
  p_prompt text,
  p_instructions text,
  p_puzzle_type text,
  p_difficulty text,
  p_points integer,
  p_media_url text,
  p_media_caption text,
  p_options_json jsonb,
  p_wrong_feedback text,
  p_decoy_clue text,
  p_success_feedback text,
  p_is_active boolean,
  p_accepted_answers text[],
  p_correct_option_id text,
  p_expected_order text[],
  p_normalization_mode text DEFAULT 'trim_lower',
  p_solution_explanation text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_puzzle public.puzzles;
BEGIN
  IF NOT public.is_game_master() THEN
    RAISE EXCEPTION 'Forbidden: Game Master privileges required' USING ERRCODE = '42501';
  END IF;

  UPDATE public.puzzles
  SET
    title = trim(p_title),
    story_intro = trim(COALESCE(p_story_intro, '')),
    prompt = trim(p_prompt),
    instructions = trim(COALESCE(p_instructions, '')),
    puzzle_type = p_puzzle_type,
    difficulty = trim(COALESCE(p_difficulty, 'Hard')),
    points = GREATEST(0, COALESCE(p_points, 100)),
    media_url = NULLIF(trim(COALESCE(p_media_url, '')), ''),
    media_caption = NULLIF(trim(COALESCE(p_media_caption, '')), ''),
    options_json = COALESCE(p_options_json, '[]'::jsonb),
    wrong_feedback = trim(COALESCE(p_wrong_feedback, '')),
    decoy_clue = NULLIF(trim(COALESCE(p_decoy_clue, '')), ''),
    success_feedback = trim(COALESCE(p_success_feedback, '')),
    is_active = COALESCE(p_is_active, true)
  WHERE id = p_puzzle_id
  RETURNING * INTO v_puzzle;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Puzzle not found';
  END IF;

  INSERT INTO public.puzzle_secrets (
    puzzle_id,
    accepted_answers,
    correct_option_id,
    expected_order,
    normalization_mode,
    solution_explanation
  ) VALUES (
    p_puzzle_id,
    COALESCE(p_accepted_answers, '{}'::text[]),
    NULLIF(trim(COALESCE(p_correct_option_id, '')), ''),
    p_expected_order,
    COALESCE(p_normalization_mode, 'trim_lower'),
    COALESCE(p_solution_explanation, '')
  )
  ON CONFLICT (puzzle_id) DO UPDATE
  SET
    accepted_answers = EXCLUDED.accepted_answers,
    correct_option_id = EXCLUDED.correct_option_id,
    expected_order = EXCLUDED.expected_order,
    normalization_mode = EXCLUDED.normalization_mode,
    solution_explanation = EXCLUDED.solution_explanation;

  INSERT INTO public.gm_audit_logs (session_id, actor_id, action, payload)
  VALUES (
    v_puzzle.session_id,
    auth.uid(),
    'gm_update_puzzle_and_secret',
    jsonb_build_object('puzzle_id', v_puzzle.id, 'title', v_puzzle.title, 'type', v_puzzle.puzzle_type)
  );

  RETURN jsonb_build_object('updated', true, 'puzzle_id', v_puzzle.id);
END;
$$;

REVOKE ALL ON FUNCTION public.gm_update_puzzle_and_secret(uuid, text, text, text, text, text, text, integer, text, text, jsonb, text, text, text, boolean, text[], text, text[], text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gm_update_puzzle_and_secret(uuid, text, text, text, text, text, text, integer, text, text, jsonb, text, text, text, boolean, text[], text, text[], text, text) TO authenticated;

-- 6.4 GM Upsert Puzzle Hint (Level 1 / 2 / 3)
CREATE OR REPLACE FUNCTION public.gm_upsert_puzzle_hint(
  p_puzzle_id uuid,
  p_tier integer,
  p_title text,
  p_content text,
  p_requires_gm_approval boolean DEFAULT false,
  p_is_active boolean DEFAULT true
)
RETURNS public.puzzle_hints
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_puzzle public.puzzles;
  v_hint public.puzzle_hints;
BEGIN
  IF NOT public.is_game_master() THEN
    RAISE EXCEPTION 'Forbidden: Game Master privileges required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_puzzle FROM public.puzzles WHERE id = p_puzzle_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Puzzle not found';
  END IF;

  INSERT INTO public.puzzle_hints (
    puzzle_id, tier, title, content, requires_gm_approval, is_active, created_by_gm
  ) VALUES (
    p_puzzle_id, p_tier, trim(p_title), trim(p_content), COALESCE(p_requires_gm_approval, false), COALESCE(p_is_active, true), true
  )
  ON CONFLICT (puzzle_id, tier) DO UPDATE
  SET
    title = EXCLUDED.title,
    content = EXCLUDED.content,
    requires_gm_approval = EXCLUDED.requires_gm_approval,
    is_active = EXCLUDED.is_active,
    created_by_gm = true
  RETURNING * INTO v_hint;

  INSERT INTO public.gm_audit_logs (session_id, actor_id, action, payload)
  VALUES (
    v_puzzle.session_id,
    auth.uid(),
    'gm_upsert_puzzle_hint',
    jsonb_build_object('puzzle_id', p_puzzle_id, 'tier', p_tier)
  );

  RETURN v_hint;
END;
$$;

REVOKE ALL ON FUNCTION public.gm_upsert_puzzle_hint(uuid, integer, text, text, boolean, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gm_upsert_puzzle_hint(uuid, integer, text, text, boolean, boolean) TO authenticated;

-- 6.5 GM Reorder Puzzles Within a Chapter (Safely handles UNIQUE(chapter_id, order_in_chapter))
CREATE OR REPLACE FUNCTION public.gm_reorder_chapter_puzzles(
  p_chapter_id uuid,
  p_ordered_puzzle_ids uuid[]
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_chapter public.chapters;
  v_idx integer;
  v_pid uuid;
  v_base_number integer;
BEGIN
  IF NOT public.is_game_master() THEN
    RAISE EXCEPTION 'Forbidden: Game Master privileges required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_chapter FROM public.chapters WHERE id = p_chapter_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Chapter not found';
  END IF;

  IF COALESCE(array_length(p_ordered_puzzle_ids, 1), 0) <> 4 THEN
    RAISE EXCEPTION 'Each chapter must specify all 4 puzzle IDs in order';
  END IF;

  v_base_number := (v_chapter.chapter_number - 1) * 4;

  -- Drop checks temporarily within transaction using negative staging values?
  -- Remember order_in_chapter has CHECK (1..4) and puzzle_number CHECK (1..12),
  -- so make constraints deferrable or perform a safe update via constraint drop/re-add?
  -- Cleaner: use a temporary mapping on a deferred constraint!
  -- Actually, swap pairs cleanly in SQL or alter constraints DEFERRABLE once below.
  FOR v_idx IN 1..4 LOOP
    v_pid := p_ordered_puzzle_ids[v_idx];
    UPDATE public.puzzles
    SET order_in_chapter = v_idx, puzzle_number = v_base_number + v_idx
    WHERE id = v_pid AND chapter_id = p_chapter_id;
  END LOOP;

  INSERT INTO public.gm_audit_logs (session_id, actor_id, action, payload)
  VALUES (
    v_chapter.session_id,
    auth.uid(),
    'gm_reorder_chapter_puzzles',
    jsonb_build_object('chapter_id', p_chapter_id, 'order', to_jsonb(p_ordered_puzzle_ids))
  );

  RETURN true;
END;
$$;

-- Make chapter puzzle order unique constraints DEFERRABLE INITIALLY DEFERRED so reordering succeeds atomically
ALTER TABLE public.puzzles DROP CONSTRAINT IF EXISTS puzzles_session_id_puzzle_number_key;
ALTER TABLE public.puzzles ADD CONSTRAINT puzzles_session_id_puzzle_number_key
  UNIQUE (session_id, puzzle_number) DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE public.puzzles DROP CONSTRAINT IF EXISTS puzzles_chapter_id_order_in_chapter_key;
ALTER TABLE public.puzzles ADD CONSTRAINT puzzles_chapter_id_order_in_chapter_key
  UNIQUE (chapter_id, order_in_chapter) DEFERRABLE INITIALLY DEFERRED;

REVOKE ALL ON FUNCTION public.gm_reorder_chapter_puzzles(uuid, uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gm_reorder_chapter_puzzles(uuid, uuid[]) TO authenticated;
