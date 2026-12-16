import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '../context/auth-context';
import { useGameRealtime } from '../hooks/useGameRealtime';
import { supabase } from '../lib/supabase';
import { BrassCompassBadge } from '../components/vintage/BrassCompassBadge';
import { AtmosphereLayer } from '../components/world/AtmosphereLayer';
import {
  CompassNavDock,
  type DrawerMode,
  type WorldSceneMode,
} from '../components/world/CompassNavDock';
import { CaptainsCabinScene } from '../components/world/CaptainsCabinScene';
import { NauticalWorldMap } from '../components/world/NauticalWorldMap';
import { JournalAndSatchelDrawers } from '../components/world/JournalAndSatchelDrawers';
import { MapAssemblyModal } from '../components/world/MapAssemblyModal';
import { HiddenDiscoveryModal } from '../components/world/HiddenDiscoveryModal';
import { playDiscoveryChord, playPaperRustle } from '../lib/sound';
import type { DiscoveryBeacon } from '../types/database';

export function PlayerExpeditionPage() {
  const navigate = useNavigate();
  const { profile, signOut } = useAuth();
  const {
    session,
    chapters,
    puzzles,
    fragments,
    landmarks,
    discoveredLandmarkIds,
    discoveryBeacons,
    dispatches,
    progress,
    events,
    loading,
    error,
    realtimeStatus,
    refresh,
  } = useGameRealtime('player');

  const [manualScene, setManualScene] = useState<WorldSceneMode | null>(null);
  const [drawer, setDrawer] = useState<DrawerMode>('none');
  const [assemblyOpen, setAssemblyOpen] = useState(false);
  const [activeDiscovery, setActiveDiscovery] =
    useState<DiscoveryBeacon | null>(null);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [entering, setEntering] = useState(false);
  const [enterError, setEnterError] = useState<string | null>(null);

  const activeScene: WorldSceneMode =
    manualScene ?? (session?.status === 'sealed' ? 'cabin' : 'map');

  const solvedCount = puzzles.filter((p) => p.status === 'solved').length;
  const collectedFragments = fragments.filter((f) => f.is_collected).length;
  const unreadWhispers = dispatches.filter((d) => !d.is_read).length;
  const cabinDiscovery =
    discoveryBeacons.find((b) => b.environment_zone === 'cabin') ?? null;

  async function handleStartOrEnterMap() {
    if (!session) return;
    setEnterError(null);

    if (session.status === 'sealed') {
      setEntering(true);
      const { data, error: rpcError } = await supabase.rpc(
        'player_enter_expedition',
        { p_session_id: session.id }
      );
      setEntering(false);

      if (rpcError) {
        setEnterError(rpcError.message);
        return;
      }

      playDiscoveryChord();
      await refresh();
      const targetChapter =
        (data as { current_chapter_number?: number } | null)
          ?.current_chapter_number ?? 1;
      navigate(`/expedition/chapter/${targetChapter}`);
      return;
    }

    playPaperRustle();
    setManualScene('map');
  }

  async function handleOpenDiscovery(triggerCode: string) {
    const { data, error: rpcError } = await supabase.rpc(
      'discover_world_artifact',
      { p_trigger_code: triggerCode }
    );
    if (rpcError || !data) return;

    playDiscoveryChord();
    setActiveDiscovery(data as DiscoveryBeacon);
    await refresh();
  }

  async function handleMarkRead(dispatchId: string) {
    setMarkingId(dispatchId);
    await supabase.rpc('player_mark_dispatch_read', {
      p_dispatch_id: dispatchId,
    });
    setMarkingId(null);
  }

  if (loading) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center px-6 text-center bg-[#061017]">
        <BrassCompassBadge size="md" bearing={24} />
        <p className="mt-5 font-display text-2xl text-[#e3c178] tracking-[0.12em]">
          Entering the Captain&apos;s Cabin…
        </p>
      </div>
    );
  }

  if (error || !session) {
    return (
      <div className="min-h-dvh flex items-center justify-center px-4 bg-[#061017]">
        <div className="parchment-sheet brass-double-frame max-w-md w-full p-6 text-center">
          <h1 className="text-2xl font-semibold text-[#261b11]">
            Archive Unavailable
          </h1>
          <p className="mt-2 text-[#493624]">
            {error ?? 'No active voyage session was found.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-dvh overflow-x-hidden">
      <AtmosphereLayer variant={activeScene === 'cabin' ? 'cabin' : 'map'} />

      <AnimatePresence mode="wait">
        {activeScene === 'cabin' ? (
          <motion.div
            key="scene-cabin"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
          >
            <CaptainsCabinScene
              session={session}
              playerName={profile?.display_name ?? session.player_name}
              solvedCount={solvedCount}
              collectedFragments={collectedFragments}
              unreadWhispers={unreadWhispers}
              cabinDiscovery={cabinDiscovery}
              entering={entering}
              enterError={enterError}
              onStartOrEnterMap={handleStartOrEnterMap}
              onOpenJournal={() => setDrawer('journal')}
              onOpenSatchel={() => setDrawer('satchel')}
              onOpenDiscovery={handleOpenDiscovery}
            />
          </motion.div>
        ) : (
          <motion.div
            key="scene-map"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
          >
            <NauticalWorldMap
              session={session}
              chapters={chapters}
              puzzles={puzzles}
              fragments={fragments}
              landmarks={landmarks}
              discoveredLandmarkIds={discoveredLandmarkIds}
              discoveryBeacons={discoveryBeacons}
              onBreakSealAndBegin={handleStartOrEnterMap}
              onOpenDiscovery={handleOpenDiscovery}
              onOpenAssembly={() => setAssemblyOpen(true)}
              onRefresh={refresh}
              entering={entering}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Immersive Compass Floating Navigation Dock */}
      <CompassNavDock
        activeScene={activeScene}
        activeDrawer={drawer}
        unreadWhispers={unreadWhispers}
        collectedFragments={collectedFragments}
        realtimeStatus={realtimeStatus}
        onSelectScene={(scene) => {
          setDrawer('none');
          setManualScene(scene);
        }}
        onToggleDrawer={(target) =>
          setDrawer((prev) => (prev === target ? 'none' : target))
        }
        onSignOut={() => void signOut()}
      />

      {/* Captain's Journal & Leather Satchel Drawers */}
      <JournalAndSatchelDrawers
        drawer={drawer}
        session={session}
        fragments={fragments}
        discoveryBeacons={discoveryBeacons}
        dispatches={dispatches}
        events={events}
        progress={progress}
        solvedCount={solvedCount}
        totalPuzzles={puzzles.length}
        markingId={markingId}
        onMarkDispatchRead={handleMarkRead}
        onInspectDiscovery={(beacon) => setActiveDiscovery(beacon)}
        onOpenAssembly={() => setAssemblyOpen(true)}
        onClose={() => setDrawer('none')}
      />

      {/* Illuminated Chart Table — Map Assembly & Sealed Final Sanctuary */}
      <MapAssemblyModal
        open={assemblyOpen}
        session={session}
        fragments={fragments}
        onRefresh={refresh}
        onClose={() => setAssemblyOpen(false)}
      />

      {/* Hidden Discovery Artifact Reveal Modal */}
      <HiddenDiscoveryModal
        artifact={activeDiscovery}
        onClose={() => setActiveDiscovery(null)}
      />
    </div>
  );
}
