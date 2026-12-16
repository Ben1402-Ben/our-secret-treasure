import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type {
  Chapter,
  DiscoveryBeacon,
  FinalInvitation,
  GameEvent,
  GameSession,
  GameSessionSecrets,
  GmDispatch,
  MapFragment,
  PlayerLandmarkDiscovery,
  PlayerProgress,
  Puzzle,
  TreasureLocation,
  UserRole,
  WorldLandmark,
} from '../types/database';

export type RealtimeStatus = 'connecting' | 'connected' | 'disconnected';

interface GameRealtimeState {
  session: GameSession | null;
  secrets: GameSessionSecrets | null;
  treasureLocations: TreasureLocation[];
  chapters: Chapter[];
  puzzles: Puzzle[];
  fragments: MapFragment[];
  landmarks: WorldLandmark[];
  discoveredLandmarkIds: string[];
  discoveryBeacons: DiscoveryBeacon[];
  dispatches: GmDispatch[];
  progress: PlayerProgress | null;
  events: GameEvent[];
  finalInvitation: FinalInvitation | null;
  loading: boolean;
  error: string | null;
  realtimeStatus: RealtimeStatus;
  refresh: () => Promise<void>;
}

export function useGameRealtime(role: UserRole): GameRealtimeState {
  const [session, setSession] = useState<GameSession | null>(null);
  const [secrets, setSecrets] = useState<GameSessionSecrets | null>(null);
  const [treasureLocations, setTreasureLocations] = useState<TreasureLocation[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [puzzles, setPuzzles] = useState<Puzzle[]>([]);
  const [fragments, setFragments] = useState<MapFragment[]>([]);
  const [landmarks, setLandmarks] = useState<WorldLandmark[]>([]);
  const [discoveredLandmarkIds, setDiscoveredLandmarkIds] = useState<string[]>([]);
  const [discoveryBeacons, setDiscoveryBeacons] = useState<DiscoveryBeacon[]>([]);
  const [dispatches, setDispatches] = useState<GmDispatch[]>([]);
  const [progress, setProgress] = useState<PlayerProgress | null>(null);
  const [events, setEvents] = useState<GameEvent[]>([]);
  const [finalInvitation, setFinalInvitation] = useState<FinalInvitation | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatus>('connecting');

  const fetchAll = useCallback(async () => {
    try {
      const [
        sessionRes,
        chaptersRes,
        puzzlesRes,
        fragmentsRes,
        dispatchesRes,
        progressRes,
        eventsRes,
        landmarksRes,
        landmarkDiscRes,
      ] = await Promise.all([
        supabase
          .from('game_sessions')
          .select('*')
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('chapters')
          .select('*')
          .order('chapter_number', { ascending: true }),
        supabase
          .from('puzzles')
          .select('*')
          .order('puzzle_number', { ascending: true }),
        supabase
          .from('map_fragments')
          .select('*')
          .order('fragment_number', { ascending: true }),
        supabase
          .from('gm_dispatches')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(30),
        supabase
          .from('player_progress')
          .select('*')
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('game_events')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(35),
        supabase
          .from('world_landmarks')
          .select('*')
          .eq('is_active', true)
          .order('sort_order', { ascending: true }),
        supabase.from('player_landmark_discoveries').select('*'),
      ]);

      if (sessionRes.error) throw sessionRes.error;
      if (chaptersRes.error) throw chaptersRes.error;
      if (puzzlesRes.error) throw puzzlesRes.error;
      if (fragmentsRes.error) throw fragmentsRes.error;
      if (dispatchesRes.error) throw dispatchesRes.error;

      const typedSession = (sessionRes.data as GameSession | null) ?? null;
      setSession(typedSession);
      setChapters((chaptersRes.data as Chapter[]) ?? []);
      setPuzzles((puzzlesRes.data as Puzzle[]) ?? []);
      setFragments((fragmentsRes.data as MapFragment[]) ?? []);
      setDispatches((dispatchesRes.data as GmDispatch[]) ?? []);
      if (!progressRes.error) {
        setProgress((progressRes.data as PlayerProgress | null) ?? null);
      }
      if (!eventsRes.error) {
        setEvents((eventsRes.data as GameEvent[]) ?? []);
      }
      if (!landmarksRes.error) {
        setLandmarks((landmarksRes.data as WorldLandmark[]) ?? []);
      }
      if (!landmarkDiscRes.error) {
        setDiscoveredLandmarkIds(
          ((landmarkDiscRes.data as PlayerLandmarkDiscovery[]) ?? []).map(
            (d) => d.landmark_id
          )
        );
      }

      if (typedSession?.id) {
        const { data: beaconsData, error: beaconsErr } = await supabase.rpc(
          'player_get_world_discovery_beacons',
          { p_session_id: typedSession.id }
        );
        if (!beaconsErr && Array.isArray(beaconsData)) {
          setDiscoveryBeacons(beaconsData as DiscoveryBeacon[]);
        }
      }

      if (role === 'game_master') {
        const [secretsRes, locationsRes, inviteRes] = await Promise.all([
          supabase.from('game_session_secrets').select('*').limit(1).maybeSingle(),
          supabase
            .from('treasure_locations')
            .select('*')
            .order('sort_order', { ascending: true }),
          supabase.from('final_invitations').select('*').limit(1).maybeSingle(),
        ]);

        if (!secretsRes.error) {
          setSecrets((secretsRes.data as GameSessionSecrets | null) ?? null);
        }
        if (!locationsRes.error) {
          setTreasureLocations((locationsRes.data as TreasureLocation[]) ?? []);
        }
        if (!inviteRes.error) {
          setFinalInvitation((inviteRes.data as FinalInvitation | null) ?? null);
        }
      } else {
        setSecrets(null);
        setTreasureLocations([]);
        setFinalInvitation(null);
      }

      setError(null);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to synchronize archive state.';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [role]);

  useEffect(() => {
    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    let inFlight = false;
    let pendingRefetch = false;

    const runCoalescedFetch = async () => {
      if (!active) return;
      if (inFlight) {
        pendingRefetch = true;
        return;
      }
      inFlight = true;
      try {
        await fetchAll();
      } finally {
        inFlight = false;
        if (pendingRefetch && active) {
          pendingRefetch = false;
          void runCoalescedFetch();
        }
      }
    };

    const scheduleRealtimeFetch = () => {
      if (!active) return;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        void runCoalescedFetch();
      }, 160);
    };

    async function initRealtime() {
      await runCoalescedFetch();
      if (!active) return;

      const {
        data: { session: authSession },
      } = await supabase.auth.getSession();
      if (authSession?.access_token) {
        await supabase.realtime.setAuth(authSession.access_token);
      }
      if (!active) return;

      channel = supabase
        .channel(`expedition-live-${role}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'game_sessions' },
          scheduleRealtimeFetch
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'chapters' },
          scheduleRealtimeFetch
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'puzzles' },
          scheduleRealtimeFetch
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'map_fragments' },
          scheduleRealtimeFetch
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'gm_dispatches' },
          scheduleRealtimeFetch
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'player_progress' },
          scheduleRealtimeFetch
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'game_events' },
          scheduleRealtimeFetch
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'player_landmark_discoveries' },
          scheduleRealtimeFetch
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'easter_eggs' },
          scheduleRealtimeFetch
        )
        .subscribe((status) => {
          if (!active) return;
          if (status === 'SUBSCRIBED') {
            setRealtimeStatus('connected');
          } else if (
            status === 'CHANNEL_ERROR' ||
            status === 'TIMED_OUT' ||
            status === 'CLOSED'
          ) {
            setRealtimeStatus('disconnected');
          } else {
            setRealtimeStatus('connecting');
          }
        });
    }

    void initRealtime();

    return () => {
      active = false;
      if (debounceTimer) clearTimeout(debounceTimer);
      if (channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [fetchAll, role]);

  return {
    session,
    secrets,
    treasureLocations,
    chapters,
    puzzles,
    fragments,
    landmarks,
    discoveredLandmarkIds,
    discoveryBeacons,
    dispatches,
    progress,
    events,
    finalInvitation,
    loading,
    error,
    realtimeStatus,
    refresh: fetchAll,
  };
}
