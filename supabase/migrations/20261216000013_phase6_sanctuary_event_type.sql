-- ============================================================================
-- OUR SECRET TREASURE — Phase 6 Additive Migration:
-- Allow 'sanctuary_opened' in game_events_event_type_check for Captain's Journal
-- ============================================================================

ALTER TABLE public.game_events
  DROP CONSTRAINT IF EXISTS game_events_event_type_check;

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
      'expedition_completed',
      'sanctuary_opened'
    )
  );
