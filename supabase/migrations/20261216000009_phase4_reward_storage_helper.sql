-- ============================================================================
-- OUR SECRET TREASURE — Phase 4 Storage RLS Helper for Solved Trial Rewards
-- Additive Migration
--   • Uses a narrow SECURITY DEFINER boolean predicate so Storage RLS can check
--     solved trial reward ownership without relaxing FORCE RLS on puzzle_secrets.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.player_can_read_trial_reward_image(p_object_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_player() AND EXISTS (
    SELECT 1
    FROM public.puzzles p
    JOIN public.puzzle_secrets ps ON ps.puzzle_id = p.id
    WHERE p.status = 'solved'
      AND ps.reward_type = 'image'
      AND ps.reward_image_path = p_object_name
  );
$$;

REVOKE ALL ON FUNCTION public.player_can_read_trial_reward_image(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.player_can_read_trial_reward_image(text) TO authenticated;

DROP POLICY IF EXISTS "storage_player_read_solved_trial_rewards" ON storage.objects;
CREATE POLICY "storage_player_read_solved_trial_rewards"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'memories'
    AND public.player_can_read_trial_reward_image(storage.objects.name)
  );
