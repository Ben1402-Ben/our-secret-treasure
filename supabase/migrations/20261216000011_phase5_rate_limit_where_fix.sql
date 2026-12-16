-- ============================================================================
-- OUR SECRET TREASURE — Phase 5 Rate-Limit Reset WHERE Clause Fix (Additive)
-- ============================================================================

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
  DELETE FROM public.rpc_rate_limits WHERE bucket_key IS NOT NULL;
END;
$$;
