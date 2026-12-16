-- ============================================================================
-- OUR SECRET TREASURE — Phase 1 Foundation Migration
-- Complete PostgreSQL schema, strict RLS policies, secure RPCs, Realtime & Storage
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Domain Enums
-- ----------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.user_role AS ENUM ('player', 'game_master');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.session_status AS ENUM ('sealed', 'active', 'paused', 'completed');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.chapter_status AS ENUM ('locked', 'active', 'completed');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.puzzle_status AS ENUM ('locked', 'active', 'solved');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.puzzle_type AS ENUM (
    'cipher', 'riddle', 'memory', 'coordinate', 'visual', 'sequence'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.dispatch_type AS ENUM (
    'whisper', 'hint_grant', 'relocation_alert', 'milestone', 'system'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ----------------------------------------------------------------------------
-- 2. Utility Trigger Functions
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. Core Tables
-- ----------------------------------------------------------------------------

-- 3.1 Profiles (Role source of truth)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.user_role NOT NULL DEFAULT 'player',
  display_name text NOT NULL,
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 3.2 Game Sessions (Player-visible safe state, Realtime enabled)
CREATE TABLE IF NOT EXISTS public.game_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  subtitle text NOT NULL DEFAULT '',
  player_name text NOT NULL DEFAULT 'Mie',
  difficulty text NOT NULL DEFAULT 'Hard',
  target_duration_minutes integer NOT NULL DEFAULT 45,
  status public.session_status NOT NULL DEFAULT 'sealed',
  current_chapter_number integer NOT NULL DEFAULT 1 CHECK (current_chapter_number BETWEEN 1 AND 3),
  total_wrong_attempts integer NOT NULL DEFAULT 0 CHECK (total_wrong_attempts >= 0),
  relocation_count integer NOT NULL DEFAULT 0 CHECK (relocation_count >= 0),
  hints_enabled boolean NOT NULL DEFAULT true,
  final_map_assembled boolean NOT NULL DEFAULT false,
  invitation_unlocked boolean NOT NULL DEFAULT false,
  welcome_letter_title text NOT NULL,
  welcome_letter_body text NOT NULL,
  welcome_letter_signoff text NOT NULL,
  started_at timestamptz,
  paused_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_game_sessions_updated_at
  BEFORE UPDATE ON public.game_sessions
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 3.3 Treasure Locations (Strictly GM-only for wrong-answer relocation)
CREATE TABLE IF NOT EXISTS public.treasure_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.game_sessions(id) ON DELETE CASCADE,
  codename text NOT NULL,
  public_clue text NOT NULL,
  secret_location_details text NOT NULL,
  coordinates_label text NOT NULL,
  sort_order integer NOT NULL,
  is_active boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, sort_order)
);

-- 3.4 Game Session Secrets (Strictly GM-only — private slug, active hiding spot)
CREATE TABLE IF NOT EXISTS public.game_session_secrets (
  session_id uuid PRIMARY KEY REFERENCES public.game_sessions(id) ON DELETE CASCADE,
  private_slug text NOT NULL UNIQUE,
  player_login_email text NOT NULL,
  active_treasure_location_id uuid REFERENCES public.treasure_locations(id) ON DELETE SET NULL,
  relocation_threshold integer NOT NULL DEFAULT 2 CHECK (relocation_threshold >= 1),
  gm_notes text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_game_session_secrets_updated_at
  BEFORE UPDATE ON public.game_session_secrets
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 3.5 Chapters (3 Chapters, Realtime enabled)
CREATE TABLE IF NOT EXISTS public.chapters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.game_sessions(id) ON DELETE CASCADE,
  chapter_number integer NOT NULL CHECK (chapter_number BETWEEN 1 AND 3),
  roman_numeral text NOT NULL,
  title text NOT NULL,
  subtitle text NOT NULL,
  epigraph text NOT NULL,
  letter_title text NOT NULL,
  letter_body text NOT NULL,
  status public.chapter_status NOT NULL DEFAULT 'locked',
  unlocked_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, chapter_number)
);

CREATE TRIGGER trg_chapters_updated_at
  BEFORE UPDATE ON public.chapters
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 3.6 Puzzles (12 Puzzles, NO answers stored here! Realtime enabled)
CREATE TABLE IF NOT EXISTS public.puzzles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.game_sessions(id) ON DELETE CASCADE,
  chapter_id uuid NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  puzzle_number integer NOT NULL CHECK (puzzle_number BETWEEN 1 AND 12),
  order_in_chapter integer NOT NULL CHECK (order_in_chapter BETWEEN 1 AND 4),
  title text NOT NULL,
  prompt text NOT NULL,
  puzzle_type public.puzzle_type NOT NULL,
  clue_media_path text,
  status public.puzzle_status NOT NULL DEFAULT 'locked',
  wrong_attempt_count integer NOT NULL DEFAULT 0 CHECK (wrong_attempt_count >= 0),
  solved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, puzzle_number),
  UNIQUE (chapter_id, order_in_chapter)
);

CREATE TRIGGER trg_puzzles_updated_at
  BEFORE UPDATE ON public.puzzles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 3.7 Puzzle Secrets (Strictly GM-only! Zero player access!)
CREATE TABLE IF NOT EXISTS public.puzzle_secrets (
  puzzle_id uuid PRIMARY KEY REFERENCES public.puzzles(id) ON DELETE CASCADE,
  accepted_answers text[] NOT NULL CHECK (array_length(accepted_answers, 1) >= 1),
  normalization_mode text NOT NULL DEFAULT 'trim_lower'
    CHECK (normalization_mode IN ('trim_lower', 'exact', 'alphanumeric')),
  relocates_treasure_on_wrong boolean NOT NULL DEFAULT true,
  solution_explanation text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_puzzle_secrets_updated_at
  BEFORE UPDATE ON public.puzzle_secrets
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 3.8 Three-Tier Puzzle Hints (Player sees ONLY unlocked tiers via RLS)
CREATE TABLE IF NOT EXISTS public.puzzle_hints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  puzzle_id uuid NOT NULL REFERENCES public.puzzles(id) ON DELETE CASCADE,
  tier integer NOT NULL CHECK (tier BETWEEN 1 AND 3),
  title text NOT NULL,
  content text NOT NULL,
  unlock_delay_seconds integer NOT NULL DEFAULT 120,
  requires_gm_approval boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (puzzle_id, tier)
);

-- 3.9 Player Hint Unlocks (Tracks unlocked hints, Realtime enabled)
CREATE TABLE IF NOT EXISTS public.player_hint_unlocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.game_sessions(id) ON DELETE CASCADE,
  puzzle_id uuid NOT NULL REFERENCES public.puzzles(id) ON DELETE CASCADE,
  hint_id uuid NOT NULL REFERENCES public.puzzle_hints(id) ON DELETE CASCADE,
  tier integer NOT NULL CHECK (tier BETWEEN 1 AND 3),
  unlocked_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  unlocked_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, hint_id)
);

-- 3.10 Puzzle Attempts (Full attempt ledger)
CREATE TABLE IF NOT EXISTS public.puzzle_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.game_sessions(id) ON DELETE CASCADE,
  puzzle_id uuid NOT NULL REFERENCES public.puzzles(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  submitted_answer text NOT NULL,
  is_correct boolean NOT NULL,
  triggered_relocation boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3.11 Collectible Map Fragments (3 fragments, Realtime enabled)
CREATE TABLE IF NOT EXISTS public.map_fragments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.game_sessions(id) ON DELETE CASCADE,
  chapter_id uuid NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  fragment_number integer NOT NULL CHECK (fragment_number BETWEEN 1 AND 3),
  title text NOT NULL,
  inscription text NOT NULL,
  storage_path text,
  is_collected boolean NOT NULL DEFAULT false,
  collected_at timestamptz,
  placed_x numeric,
  placed_y numeric,
  placed_rotation integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, fragment_number)
);

-- 3.12 Easter Eggs & Personalized Memories (Player sees only discovered rows)
CREATE TABLE IF NOT EXISTS public.easter_eggs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.game_sessions(id) ON DELETE CASCADE,
  trigger_code text NOT NULL,
  title text NOT NULL,
  memory_date text NOT NULL,
  story_body text NOT NULL,
  photo_storage_path text,
  is_discovered boolean NOT NULL DEFAULT false,
  discovered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, trigger_code)
);

-- 3.13 Secret Final Romantic Date Invitation (Locked via RLS until map assembled & unlocked!)
CREATE TABLE IF NOT EXISTS public.final_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL UNIQUE REFERENCES public.game_sessions(id) ON DELETE CASCADE,
  headline text NOT NULL,
  date_time_label text NOT NULL,
  venue_name text NOT NULL,
  venue_address text NOT NULL,
  dress_code text NOT NULL,
  romantic_message text NOT NULL,
  rsvp_status text NOT NULL DEFAULT 'pending' CHECK (rsvp_status IN ('pending', 'accepted')),
  rsvp_note text,
  rsvp_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_final_invitations_updated_at
  BEFORE UPDATE ON public.final_invitations
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 3.14 Real-time GM Dispatches (Atmospheric messages & alerts, Realtime enabled)
CREATE TABLE IF NOT EXISTS public.gm_dispatches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.game_sessions(id) ON DELETE CASCADE,
  sender_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  dispatch_type public.dispatch_type NOT NULL DEFAULT 'whisper',
  title text NOT NULL,
  message text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3.15 GM Audit Logs (Strictly GM-only!)
CREATE TABLE IF NOT EXISTS public.gm_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid REFERENCES public.game_sessions(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Performance indexes
CREATE INDEX IF NOT EXISTS idx_chapters_session ON public.chapters(session_id, chapter_number);
CREATE INDEX IF NOT EXISTS idx_puzzles_chapter ON public.puzzles(chapter_id, order_in_chapter);
CREATE INDEX IF NOT EXISTS idx_puzzles_session ON public.puzzles(session_id, puzzle_number);
CREATE INDEX IF NOT EXISTS idx_hints_puzzle ON public.puzzle_hints(puzzle_id, tier);
CREATE INDEX IF NOT EXISTS idx_hint_unlocks_session ON public.player_hint_unlocks(session_id, puzzle_id);
CREATE INDEX IF NOT EXISTS idx_attempts_puzzle ON public.puzzle_attempts(puzzle_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_dispatches_session ON public.gm_dispatches(session_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_session ON public.gm_audit_logs(session_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 4. Role Helpers & Role Escalation Prevention
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_game_master()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() = 'game_master', false);
$$;

CREATE OR REPLACE FUNCTION public.is_player()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() = 'player', false);
$$;

CREATE OR REPLACE FUNCTION public.prevent_profile_role_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF current_setting('role', true) <> 'service_role'
       AND NOT public.is_game_master() THEN
      RAISE EXCEPTION 'Permission denied: cannot modify user role'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_role_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_role_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_role_escalation();

-- ----------------------------------------------------------------------------
-- 5. Enable & Force Row Level Security on ALL Tables
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles FORCE ROW LEVEL SECURITY;

ALTER TABLE public.game_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_sessions FORCE ROW LEVEL SECURITY;

ALTER TABLE public.treasure_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.treasure_locations FORCE ROW LEVEL SECURITY;

ALTER TABLE public.game_session_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_session_secrets FORCE ROW LEVEL SECURITY;

ALTER TABLE public.chapters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chapters FORCE ROW LEVEL SECURITY;

ALTER TABLE public.puzzles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.puzzles FORCE ROW LEVEL SECURITY;

ALTER TABLE public.puzzle_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.puzzle_secrets FORCE ROW LEVEL SECURITY;

ALTER TABLE public.puzzle_hints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.puzzle_hints FORCE ROW LEVEL SECURITY;

ALTER TABLE public.player_hint_unlocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_hint_unlocks FORCE ROW LEVEL SECURITY;

ALTER TABLE public.puzzle_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.puzzle_attempts FORCE ROW LEVEL SECURITY;

ALTER TABLE public.map_fragments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.map_fragments FORCE ROW LEVEL SECURITY;

ALTER TABLE public.easter_eggs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.easter_eggs FORCE ROW LEVEL SECURITY;

ALTER TABLE public.final_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.final_invitations FORCE ROW LEVEL SECURITY;

ALTER TABLE public.gm_dispatches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gm_dispatches FORCE ROW LEVEL SECURITY;

ALTER TABLE public.gm_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gm_audit_logs FORCE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 6. Strict RLS Policies
-- ----------------------------------------------------------------------------

-- profiles
CREATE POLICY "profiles_select_own_or_gm"
  ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_game_master());

CREATE POLICY "profiles_update_own_non_role_or_gm"
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.is_game_master())
  WITH CHECK (id = auth.uid() OR public.is_game_master());

CREATE POLICY "profiles_insert_gm_only"
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (public.is_game_master());

-- game_sessions (Player read-only; GM full access)
CREATE POLICY "game_sessions_select_authenticated"
  ON public.game_sessions FOR SELECT TO authenticated
  USING (public.is_player() OR public.is_game_master());

CREATE POLICY "game_sessions_gm_all"
  ON public.game_sessions FOR ALL TO authenticated
  USING (public.is_game_master())
  WITH CHECK (public.is_game_master());

-- game_session_secrets (STRICTLY GM ONLY — zero player access!)
CREATE POLICY "game_session_secrets_gm_only"
  ON public.game_session_secrets FOR ALL TO authenticated
  USING (public.is_game_master())
  WITH CHECK (public.is_game_master());

-- treasure_locations (STRICTLY GM ONLY — zero player access!)
CREATE POLICY "treasure_locations_gm_only"
  ON public.treasure_locations FOR ALL TO authenticated
  USING (public.is_game_master())
  WITH CHECK (public.is_game_master());

-- chapters (Player read-only; GM full access)
CREATE POLICY "chapters_select_authenticated"
  ON public.chapters FOR SELECT TO authenticated
  USING (public.is_player() OR public.is_game_master());

CREATE POLICY "chapters_gm_all"
  ON public.chapters FOR ALL TO authenticated
  USING (public.is_game_master())
  WITH CHECK (public.is_game_master());

-- puzzles (Player read-only; GM full access — NO answers exist on this table)
CREATE POLICY "puzzles_select_authenticated"
  ON public.puzzles FOR SELECT TO authenticated
  USING (public.is_player() OR public.is_game_master());

CREATE POLICY "puzzles_gm_all"
  ON public.puzzles FOR ALL TO authenticated
  USING (public.is_game_master())
  WITH CHECK (public.is_game_master());

-- puzzle_secrets (STRICTLY GM ONLY — zero player access!)
CREATE POLICY "puzzle_secrets_gm_only"
  ON public.puzzle_secrets FOR ALL TO authenticated
  USING (public.is_game_master())
  WITH CHECK (public.is_game_master());

-- puzzle_hints (Player can ONLY read hints explicitly unlocked in player_hint_unlocks!)
CREATE POLICY "puzzle_hints_select_unlocked_or_gm"
  ON public.puzzle_hints FOR SELECT TO authenticated
  USING (
    public.is_game_master()
    OR (
      public.is_player()
      AND EXISTS (
        SELECT 1
        FROM public.player_hint_unlocks phu
        WHERE phu.hint_id = puzzle_hints.id
      )
    )
  );

CREATE POLICY "puzzle_hints_gm_all"
  ON public.puzzle_hints FOR ALL TO authenticated
  USING (public.is_game_master())
  WITH CHECK (public.is_game_master());

-- player_hint_unlocks (Player read-only; GM full access; unlocks happen via RPC or GM)
CREATE POLICY "player_hint_unlocks_select_authenticated"
  ON public.player_hint_unlocks FOR SELECT TO authenticated
  USING (public.is_player() OR public.is_game_master());

CREATE POLICY "player_hint_unlocks_gm_all"
  ON public.player_hint_unlocks FOR ALL TO authenticated
  USING (public.is_game_master())
  WITH CHECK (public.is_game_master());

-- puzzle_attempts (Player can read own attempts; GM full access)
CREATE POLICY "puzzle_attempts_select_own_or_gm"
  ON public.puzzle_attempts FOR SELECT TO authenticated
  USING (
    public.is_game_master()
    OR (public.is_player() AND player_id = auth.uid())
  );

CREATE POLICY "puzzle_attempts_gm_all"
  ON public.puzzle_attempts FOR ALL TO authenticated
  USING (public.is_game_master())
  WITH CHECK (public.is_game_master());

-- map_fragments (Player read-only; GM full access)
CREATE POLICY "map_fragments_select_authenticated"
  ON public.map_fragments FOR SELECT TO authenticated
  USING (public.is_player() OR public.is_game_master());

CREATE POLICY "map_fragments_gm_all"
  ON public.map_fragments FOR ALL TO authenticated
  USING (public.is_game_master())
  WITH CHECK (public.is_game_master());

-- easter_eggs (Player can ONLY see discovered Easter eggs — undiscovered codes stay hidden!)
CREATE POLICY "easter_eggs_select_discovered_or_gm"
  ON public.easter_eggs FOR SELECT TO authenticated
  USING (
    public.is_game_master()
    OR (public.is_player() AND is_discovered = true)
  );

CREATE POLICY "easter_eggs_gm_all"
  ON public.easter_eggs FOR ALL TO authenticated
  USING (public.is_game_master())
  WITH CHECK (public.is_game_master());

-- final_invitations (MATHEMATICALLY LOCKED until final_map_assembled AND invitation_unlocked!)
CREATE POLICY "final_invitations_select_when_unlocked_or_gm"
  ON public.final_invitations FOR SELECT TO authenticated
  USING (
    public.is_game_master()
    OR (
      public.is_player()
      AND EXISTS (
        SELECT 1
        FROM public.game_sessions gs
        WHERE gs.id = final_invitations.session_id
          AND gs.final_map_assembled = true
          AND gs.invitation_unlocked = true
      )
    )
  );

CREATE POLICY "final_invitations_gm_all"
  ON public.final_invitations FOR ALL TO authenticated
  USING (public.is_game_master())
  WITH CHECK (public.is_game_master());

-- gm_dispatches (Player can read dispatches; GM full access)
CREATE POLICY "gm_dispatches_select_authenticated"
  ON public.gm_dispatches FOR SELECT TO authenticated
  USING (public.is_player() OR public.is_game_master());

CREATE POLICY "gm_dispatches_gm_all"
  ON public.gm_dispatches FOR ALL TO authenticated
  USING (public.is_game_master())
  WITH CHECK (public.is_game_master());

-- gm_audit_logs (STRICTLY GM ONLY)
CREATE POLICY "gm_audit_logs_gm_only"
  ON public.gm_audit_logs FOR ALL TO authenticated
  USING (public.is_game_master())
  WITH CHECK (public.is_game_master());

-- ----------------------------------------------------------------------------
-- 7. Secure RPC Functions
-- ----------------------------------------------------------------------------

-- 7.1 Private URL slug verification (safe for anon; leaks zero secrets)
CREATE OR REPLACE FUNCTION public.verify_hunt_access_slug(p_slug text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_slug text;
  v_record record;
BEGIN
  v_clean_slug := lower(trim(COALESCE(p_slug, '')));
  IF length(v_clean_slug) < 4 THEN
    RETURN jsonb_build_object('valid', false);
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
    RETURN jsonb_build_object('valid', false);
  END IF;

  RETURN jsonb_build_object(
    'valid', true,
    'hunt_title', v_record.title,
    'subtitle', v_record.subtitle,
    'player_name', v_record.player_name,
    'login_email', v_record.player_login_email
  );
END;
$$;

REVOKE ALL ON FUNCTION public.verify_hunt_access_slug(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_hunt_access_slug(text) TO anon, authenticated;

-- 7.2 GM Session State Control (Start, Pause, Resume, Reset)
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
    -- Ensure Chapter 1 & Puzzle 1 are unlocked if still locked
    UPDATE public.chapters
    SET status = 'active', unlocked_at = COALESCE(unlocked_at, now())
    WHERE session_id = p_session_id
      AND chapter_number = 1
      AND status = 'locked'
    RETURNING id INTO v_first_chapter_id;

    IF v_first_chapter_id IS NOT NULL THEN
      UPDATE public.puzzles
      SET status = 'active'
      WHERE chapter_id = v_first_chapter_id
        AND order_in_chapter = 1
        AND status = 'locked';
    END IF;
  ELSIF p_new_status = 'sealed' THEN
    -- Clean reset back to sealed state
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

REVOKE ALL ON FUNCTION public.gm_update_session_status(uuid, public.session_status) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gm_update_session_status(uuid, public.session_status) TO authenticated;

-- 7.3 GM Real-Time Dispatch Sender
CREATE OR REPLACE FUNCTION public.gm_send_dispatch(
  p_session_id uuid,
  p_title text,
  p_message text,
  p_type public.dispatch_type DEFAULT 'whisper'
)
RETURNS public.gm_dispatches
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dispatch public.gm_dispatches;
BEGIN
  IF NOT public.is_game_master() THEN
    RAISE EXCEPTION 'Forbidden: Game Master privileges required' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.gm_dispatches (session_id, sender_id, dispatch_type, title, message)
  VALUES (p_session_id, auth.uid(), p_type, trim(p_title), trim(p_message))
  RETURNING * INTO v_dispatch;

  INSERT INTO public.gm_audit_logs (session_id, actor_id, action, payload)
  VALUES (
    p_session_id,
    auth.uid(),
    'send_dispatch',
    jsonb_build_object('dispatch_id', v_dispatch.id, 'type', p_type, 'title', v_dispatch.title)
  );

  RETURN v_dispatch;
END;
$$;

REVOKE ALL ON FUNCTION public.gm_send_dispatch(uuid, text, text, public.dispatch_type) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gm_send_dispatch(uuid, text, text, public.dispatch_type) TO authenticated;

-- 7.4 Player Mark Dispatch Read
CREATE OR REPLACE FUNCTION public.player_mark_dispatch_read(p_dispatch_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT (public.is_player() OR public.is_game_master()) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  UPDATE public.gm_dispatches
  SET is_read = true
  WHERE id = p_dispatch_id;

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.player_mark_dispatch_read(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.player_mark_dispatch_read(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 8. Supabase Realtime Publication (Safe Tables Only!)
--    NEVER add puzzle_secrets, game_session_secrets, treasure_locations, or final_invitations
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  t text;
  tables_to_publish text[] := ARRAY[
    'game_sessions',
    'chapters',
    'puzzles',
    'map_fragments',
    'player_hint_unlocks',
    'gm_dispatches',
    'easter_eggs'
  ];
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
-- 9. Private Supabase Storage Buckets & Strict RLS
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('memories', 'memories', false, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('map-fragments', 'map-fragments', false, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('letters', 'letters', false, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY "storage_gm_all_treasure_buckets"
  ON storage.objects FOR ALL TO authenticated
  USING (
    bucket_id IN ('memories', 'map-fragments', 'letters')
    AND public.is_game_master()
  )
  WITH CHECK (
    bucket_id IN ('memories', 'map-fragments', 'letters')
    AND public.is_game_master()
  );

CREATE POLICY "storage_player_read_unlocked_fragments"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'map-fragments'
    AND public.is_player()
    AND EXISTS (
      SELECT 1
      FROM public.map_fragments mf
      WHERE mf.is_collected = true
        AND mf.storage_path = storage.objects.name
    )
  );

CREATE POLICY "storage_player_read_discovered_memories"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'memories'
    AND public.is_player()
    AND EXISTS (
      SELECT 1
      FROM public.easter_eggs ee
      WHERE ee.is_discovered = true
        AND ee.photo_storage_path = storage.objects.name
    )
  );

CREATE POLICY "storage_player_read_active_letters"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'letters'
    AND public.is_player()
    AND EXISTS (
      SELECT 1
      FROM public.game_sessions gs
      WHERE gs.status IN ('active', 'completed')
    )
  );
