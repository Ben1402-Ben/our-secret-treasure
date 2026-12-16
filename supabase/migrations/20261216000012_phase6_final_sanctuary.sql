-- ============================================================================
-- OUR SECRET TREASURE — Phase 6: Final Sanctuary & Private Invitation
-- Additive Migration
--   • Adds is_released, invitation_mode ('demo'|'real'), image_storage_path,
--     and draft_json to FORCE-RLS public.final_invitations
--   • Tightens final_invitations RLS: Player reads ONLY when is_released = true
--     AND final_map_assembled = true AND invitation_unlocked = true
--   • Storage RLS predicate player_can_read_invitation_image (private memories)
--   • Player RPC: player_open_final_sanctuary (12 trials + 3 fragments + map
--     assembled + is_released; serialized FOR UPDATE for safe concurrent calls)
--   • GM RPCs: gm_get_invitation_studio_state, gm_save_invitation_draft,
--     gm_publish_invitation (explicit distinct confirmation required to release)
-- ============================================================================

-- 1. Additive columns on FORCE-RLS final_invitations
ALTER TABLE public.final_invitations
  ADD COLUMN IF NOT EXISTS is_released boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS invitation_mode text NOT NULL DEFAULT 'demo'
    CHECK (invitation_mode IN ('demo', 'real')),
  ADD COLUMN IF NOT EXISTS image_storage_path text,
  ADD COLUMN IF NOT EXISTS draft_json jsonb;

-- 2. Seed fictional demo invitation (disabled by default: is_released = false)
UPDATE public.final_invitations
SET
  headline = 'A Candlelit Evening Beyond the Eastern Horizon [Demo]',
  date_time_label = 'Friday, 7:30 PM — Fictional Demo Date',
  venue_name = 'The Lantern Conservatory by the Pier [Demo]',
  venue_address = '1924 Harbor Starlight Terrace (Fictional Demo Address)',
  dress_code = 'Warm evening attire & your brightest smile',
  romantic_message = E'Dearest Mie,\n\nYou charted every island, gathered every fragment, and assembled our secret map. This fictional demo invitation proves the Final Sanctuary opens only when every trial is complete and the Cartographer releases the sovereign seal.\n\nWhen the real evening arrives, your true invitation will wait right here.',
  is_released = false,
  invitation_mode = 'demo',
  image_storage_path = 'rewards/demo-sanctuary-invitation.jpg';

-- 3. Strengthen RLS on final_invitations (requires is_released + assembled + unlocked)
DROP POLICY IF EXISTS "final_invitations_select_when_unlocked_or_gm" ON public.final_invitations;
CREATE POLICY "final_invitations_select_when_unlocked_or_gm"
  ON public.final_invitations FOR SELECT TO authenticated
  USING (
    public.is_game_master()
    OR (
      public.is_player()
      AND final_invitations.is_released = true
      AND EXISTS (
        SELECT 1
        FROM public.game_sessions gs
        WHERE gs.id = final_invitations.session_id
          AND gs.final_map_assembled = true
          AND gs.invitation_unlocked = true
      )
    )
  );

-- 4. Private Storage RLS helper for attached invitation picture (memories bucket)
CREATE OR REPLACE FUNCTION public.player_can_read_invitation_image(p_object_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_player() AND EXISTS (
    SELECT 1
    FROM public.final_invitations fi
    JOIN public.game_sessions gs ON gs.id = fi.session_id
    WHERE fi.is_released = true
      AND gs.final_map_assembled = true
      AND gs.invitation_unlocked = true
      AND fi.image_storage_path = p_object_name
  );
$$;

REVOKE ALL ON FUNCTION public.player_can_read_invitation_image(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.player_can_read_invitation_image(text) TO authenticated;

DROP POLICY IF EXISTS "storage_player_read_unlocked_invitation" ON storage.objects;
CREATE POLICY "storage_player_read_unlocked_invitation"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'memories'
    AND public.player_can_read_invitation_image(storage.objects.name)
  );

-- 5. Server-Authoritative Player Unlock RPC (Idempotent & Concurrency-Safe)
CREATE OR REPLACE FUNCTION public.player_open_final_sanctuary(p_session_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session public.game_sessions;
  v_inv public.final_invitations;
  v_unsolved_count integer;
  v_collected_frags integer;
  v_already_logged boolean;
BEGIN
  IF NOT public.is_player() THEN
    RAISE EXCEPTION 'Forbidden: Only the authenticated player may open the Final Sanctuary'
      USING ERRCODE = '42501';
  END IF;

  -- Serialize simultaneous unlock requests on the session row
  SELECT * INTO v_session
  FROM public.game_sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Expedition session not found' USING ERRCODE = 'P0002';
  END IF;

  -- Verify all 12 active trials are solved
  SELECT count(*) INTO v_unsolved_count
  FROM public.puzzles
  WHERE session_id = p_session_id
    AND is_active = true
    AND status <> 'solved';

  -- Verify all 3 map fragments are collected
  SELECT count(*) INTO v_collected_frags
  FROM public.map_fragments
  WHERE session_id = p_session_id
    AND is_collected = true;

  IF v_unsolved_count > 0 OR v_collected_frags < 3 OR NOT v_session.final_map_assembled THEN
    RAISE EXCEPTION 'Locked: Complete all 12 trials, collect all 3 fragments, and assemble the chart before opening the Final Sanctuary'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_inv
  FROM public.final_invitations
  WHERE session_id = p_session_id;

  IF NOT FOUND OR NOT v_inv.is_released THEN
    RETURN jsonb_build_object(
      'unlocked', false,
      'released', false,
      'message', 'The chart is complete, and the Sanctuary seal now awaits the Cartographer’s final release.'
    );
  END IF;

  -- Idempotently persist invitation_unlocked so Mie can revisit after refresh or re-login
  IF NOT v_session.invitation_unlocked THEN
    UPDATE public.game_sessions
    SET invitation_unlocked = true
    WHERE id = p_session_id;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.game_events
    WHERE session_id = p_session_id AND event_type = 'sanctuary_opened'
  ) INTO v_already_logged;

  IF NOT v_already_logged THEN
    INSERT INTO public.game_events (
      session_id, player_id, event_type, title, narrative
    ) VALUES (
      p_session_id,
      auth.uid(),
      'sanctuary_opened',
      'Final Sanctuary Unsealed',
      'The sovereign wax seal parted to reveal the private invitation beyond the eastern horizon.'
    );
  END IF;

  RETURN jsonb_build_object(
    'unlocked', true,
    'released', true,
    'invitation', jsonb_build_object(
      'id', v_inv.id,
      'headline', v_inv.headline,
      'date_time_label', v_inv.date_time_label,
      'venue_name', v_inv.venue_name,
      'venue_address', v_inv.venue_address,
      'dress_code', v_inv.dress_code,
      'romantic_message', v_inv.romantic_message,
      'image_storage_path', v_inv.image_storage_path,
      'invitation_mode', v_inv.invitation_mode,
      'rsvp_status', v_inv.rsvp_status
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.player_open_final_sanctuary(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.player_open_final_sanctuary(uuid) TO authenticated;

-- 6. Owner-Only Content Studio Invitation RPCs
CREATE OR REPLACE FUNCTION public.gm_get_invitation_studio_state(p_session_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inv public.final_invitations;
BEGIN
  IF NOT public.is_game_master() THEN
    RAISE EXCEPTION 'Forbidden: Administrator privileges required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_inv
  FROM public.final_invitations
  WHERE session_id = p_session_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Final invitation record not found' USING ERRCODE = 'P0002';
  END IF;

  RETURN jsonb_build_object(
    'published', jsonb_build_object(
      'headline', v_inv.headline,
      'date_time_label', v_inv.date_time_label,
      'venue_name', v_inv.venue_name,
      'venue_address', v_inv.venue_address,
      'dress_code', v_inv.dress_code,
      'romantic_message', v_inv.romantic_message,
      'image_storage_path', v_inv.image_storage_path,
      'is_released', v_inv.is_released,
      'invitation_mode', v_inv.invitation_mode
    ),
    'draft', v_inv.draft_json
  );
END;
$$;

REVOKE ALL ON FUNCTION public.gm_get_invitation_studio_state(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gm_get_invitation_studio_state(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.gm_save_invitation_draft(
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

  UPDATE public.final_invitations
  SET draft_json = p_draft_json
  WHERE session_id = p_session_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Final invitation record not found' USING ERRCODE = 'P0002';
  END IF;

  RETURN jsonb_build_object('saved', true, 'updated_at', now());
END;
$$;

REVOKE ALL ON FUNCTION public.gm_save_invitation_draft(uuid, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gm_save_invitation_draft(uuid, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.gm_publish_invitation(
  p_session_id uuid,
  p_invitation_json jsonb,
  p_release boolean DEFAULT false,
  p_mode text DEFAULT 'demo',
  p_confirm_release boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_img text;
BEGIN
  IF NOT public.is_game_master() THEN
    RAISE EXCEPTION 'Forbidden: Administrator privileges required' USING ERRCODE = '42501';
  END IF;

  IF p_mode NOT IN ('demo', 'real') THEN
    RAISE EXCEPTION 'Invalid invitation_mode "%" (must be demo or real)', p_mode;
  END IF;

  IF p_release AND NOT p_confirm_release THEN
    RAISE EXCEPTION 'Explicit confirmation (p_confirm_release=true) is required before releasing the invitation to Mie';
  END IF;

  v_img := NULLIF(trim(COALESCE(p_invitation_json->>'image_storage_path', '')), '');
  IF v_img IS NOT NULL AND v_img ~* '\.(mp4|mov|webm|mkv|avi|m4v)$' THEN
    RAISE EXCEPTION 'Video files are not supported for the invitation picture';
  END IF;

  UPDATE public.final_invitations
  SET
    headline = COALESCE(NULLIF(trim(p_invitation_json->>'headline'), ''), headline),
    date_time_label = COALESCE(NULLIF(trim(p_invitation_json->>'date_time_label'), ''), date_time_label),
    venue_name = COALESCE(NULLIF(trim(p_invitation_json->>'venue_name'), ''), venue_name),
    venue_address = COALESCE(NULLIF(trim(p_invitation_json->>'venue_address'), ''), venue_address),
    dress_code = COALESCE(NULLIF(trim(p_invitation_json->>'dress_code'), ''), dress_code),
    romantic_message = COALESCE(NULLIF(trim(p_invitation_json->>'romantic_message'), ''), romantic_message),
    image_storage_path = v_img,
    is_released = p_release,
    invitation_mode = p_mode,
    draft_json = NULL
  WHERE session_id = p_session_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Final invitation record not found' USING ERRCODE = 'P0002';
  END IF;

  -- If owner revokes release (p_release=false), re-seal invitation_unlocked cleanly
  IF NOT p_release THEN
    UPDATE public.game_sessions
    SET invitation_unlocked = false
    WHERE id = p_session_id;
  END IF;

  INSERT INTO public.gm_audit_logs (session_id, actor_id, action, payload)
  VALUES (
    p_session_id,
    auth.uid(),
    'gm_publish_invitation',
    jsonb_build_object('is_released', p_release, 'invitation_mode', p_mode)
  );

  RETURN jsonb_build_object(
    'published', true,
    'is_released', p_release,
    'invitation_mode', p_mode
  );
END;
$$;

REVOKE ALL ON FUNCTION public.gm_publish_invitation(uuid, jsonb, boolean, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gm_publish_invitation(uuid, jsonb, boolean, text, boolean) TO authenticated;
