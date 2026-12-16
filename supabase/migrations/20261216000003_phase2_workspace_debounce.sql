-- Throttle last_active_at updates inside player_get_puzzle_workspace so read calls
-- do not emit rapid Realtime UPDATE cascades on player_progress.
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
