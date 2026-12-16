-- ============================================================================
-- OUR SECRET TREASURE — Phase 5 Production Hardening (Additive Migration)
--   • Practical brute-force rate limiting on verify_hunt_access_slug
--   • FORCE RLS internal rpc_rate_limits table (inaccessible to anon/player)
--   • GM-only reset helper for staging/test recovery
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.rpc_rate_limits (
  bucket_key text PRIMARY KEY,
  attempt_count integer NOT NULL DEFAULT 0,
  window_started_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.rpc_rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rpc_rate_limits FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "rpc_rate_limits_gm_only" ON public.rpc_rate_limits;
CREATE POLICY "rpc_rate_limits_gm_only"
  ON public.rpc_rate_limits FOR ALL TO authenticated
  USING (public.is_game_master())
  WITH CHECK (public.is_game_master());

CREATE OR REPLACE FUNCTION public.verify_hunt_access_slug(p_slug text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_slug text;
  v_record record;
  v_rl public.rpc_rate_limits;
  v_max_failed constant integer := 20;
  v_window constant interval := interval '60 seconds';
BEGIN
  -- Practical abuse protection: bound rapid invalid slug enumeration
  INSERT INTO public.rpc_rate_limits (bucket_key, attempt_count, window_started_at)
  VALUES ('verify_slug_failed', 0, now())
  ON CONFLICT (bucket_key) DO NOTHING;

  SELECT * INTO v_rl
  FROM public.rpc_rate_limits
  WHERE bucket_key = 'verify_slug_failed'
  FOR UPDATE;

  IF v_rl.window_started_at < now() - v_window THEN
    UPDATE public.rpc_rate_limits
    SET attempt_count = 0, window_started_at = now()
    WHERE bucket_key = 'verify_slug_failed'
    RETURNING * INTO v_rl;
  END IF;

  IF v_rl.attempt_count >= v_max_failed THEN
    RETURN jsonb_build_object(
      'valid', false,
      'rate_limited', true
    );
  END IF;

  v_clean_slug := lower(trim(COALESCE(p_slug, '')));
  IF length(v_clean_slug) < 4 THEN
    UPDATE public.rpc_rate_limits
    SET attempt_count = attempt_count + 1
    WHERE bucket_key = 'verify_slug_failed';
    RETURN jsonb_build_object('valid', false, 'rate_limited', false);
  END IF;

  SELECT
    gs.title,
    gs.subtitle,
    gs.player_name,
    gss.player_login_email
  INTO v_record
  FROM public.game_session_secrets gss
  JOIN public.game_sessions gs ON gs.id = gss.session_id
  WHERE lower(gss.private_slug) = v_clean_slug
  LIMIT 1;

  IF NOT FOUND THEN
    UPDATE public.rpc_rate_limits
    SET attempt_count = attempt_count + 1
    WHERE bucket_key = 'verify_slug_failed';
    RETURN jsonb_build_object('valid', false, 'rate_limited', false);
  END IF;

  -- Valid private slug resets failed probe counter
  UPDATE public.rpc_rate_limits
  SET attempt_count = 0, window_started_at = now()
  WHERE bucket_key = 'verify_slug_failed';

  RETURN jsonb_build_object(
    'valid', true,
    'rate_limited', false,
    'hunt_title', v_record.title,
    'subtitle', v_record.subtitle,
    'player_name', v_record.player_name,
    'login_email', v_record.player_login_email
  );
END;
$$;

REVOKE ALL ON FUNCTION public.verify_hunt_access_slug(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_hunt_access_slug(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.gm_reset_rate_limits()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_game_master() THEN
    RAISE EXCEPTION 'Forbidden: Administrator privileges required' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.rpc_rate_limits;
END;
$$;

REVOKE ALL ON FUNCTION public.gm_reset_rate_limits() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gm_reset_rate_limits() TO authenticated;
