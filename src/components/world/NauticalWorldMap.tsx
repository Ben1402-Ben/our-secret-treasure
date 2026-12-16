import { useRef, useState, type PointerEvent, type TouchEvent } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Anchor,
  ArrowRight,
  CheckCircle2,
  CloudFog,
  Compass,
  Gem,
  Lock,
  MapPin,
  Maximize2,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  playBrassClick,
  playDiscoveryChord,
  playPaperRustle,
  playWrongChime,
} from '../../lib/sound';
import type {
  Chapter,
  DiscoveryBeacon,
  GameSession,
  MapFragment,
  Puzzle,
  WorldLandmark,
} from '../../types/database';

interface IslandCoord {
  chapterNumber: number;
  xPercent: number;
  yPercent: number;
  epithet: string;
}

const ISLAND_COORDS: IslandCoord[] = [
  {
    chapterNumber: 1,
    xPercent: 21,
    yPercent: 74,
    epithet: 'Lantern Harbor • Beginning of Us',
  },
  {
    chapterNumber: 2,
    xPercent: 50,
    yPercent: 49,
    epithet: 'Crescent Atoll • Hidden Photographs',
  },
  {
    chapterNumber: 3,
    xPercent: 79,
    yPercent: 26,
    epithet: 'Starlight Cliff Sanctuary • Little Things',
  },
];

const MIN_ZOOM = 1;
const MAX_ZOOM = 2.4;

function clamp(val: number, min: number, max: number) {
  return Math.max(min, Math.min(max, val));
}

interface NauticalWorldMapProps {
  session: GameSession;
  chapters: Chapter[];
  puzzles: Puzzle[];
  fragments: MapFragment[];
  landmarks: WorldLandmark[];
  discoveredLandmarkIds: string[];
  discoveryBeacons: DiscoveryBeacon[];
  onBreakSealAndBegin: () => Promise<void>;
  onOpenDiscovery: (triggerCode: string) => Promise<void>;
  onOpenAssembly: () => void;
  onRefresh: () => Promise<void>;
  entering: boolean;
}

export function NauticalWorldMap({
  session,
  chapters,
  puzzles,
  fragments,
  landmarks,
  discoveredLandmarkIds,
  discoveryBeacons,
  onBreakSealAndBegin,
  onOpenDiscovery,
  onOpenAssembly,
  onRefresh,
  entering,
}: NauticalWorldMapProps) {
  const defaultSelected =
    chapters.find((c) => c.status === 'active')?.chapter_number ??
    chapters[0]?.chapter_number ??
    1;

  const [selectedChapterNum, setSelectedChapterNum] =
    useState<number>(defaultSelected);
  const [selectedLandmark, setSelectedLandmark] =
    useState<WorldLandmark | null>(null);
  const [fogWhisper, setFogWhisper] = useState<string | null>(null);
  const [treasureWhisperOpen, setTreasureWhisperOpen] = useState(false);

  // Pan & Zoom state (normalized container transform so % markers never drift)
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ active: false, startX: 0, startY: 0, origX: 0, origY: 0 });
  const pinchDistRef = useRef<number | null>(null);

  const clampPan = (nx: number, ny: number, z: number) => {
    const el = viewportRef.current;
    if (!el || z <= 1) return { x: 0, y: 0 };
    const maxX = ((z - 1) * el.clientWidth) / 2;
    const maxY = ((z - 1) * el.clientHeight) / 2;
    return {
      x: clamp(nx, -maxX, maxX),
      y: clamp(ny, -maxY, maxY),
    };
  };

  function applyZoom(nextZoom: number) {
    const clamped = clamp(Number(nextZoom.toFixed(2)), MIN_ZOOM, MAX_ZOOM);
    setZoom(clamped);
    setPan((prev) => clampPan(prev.x, prev.y, clamped));
  }

  function resetOverview() {
    playBrassClick();
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }

  function handlePointerDown(e: PointerEvent<HTMLDivElement>) {
    // Allow dragging when zoomed in (or mouse drag at any zoom > 1) without blocking button clicks
    if ((e.target as HTMLElement).closest('button, a')) return;
    if (zoom <= 1) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setPan(clampPan(dragRef.current.origX + dx, dragRef.current.origY + dy, zoom));
  }

  function handlePointerUp() {
    dragRef.current.active = false;
  }

  function handleTouchMove(e: TouchEvent<HTMLDivElement>) {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (pinchDistRef.current !== null) {
        const delta = (dist - pinchDistRef.current) * 0.006;
        applyZoom(zoom + delta);
      }
      pinchDistRef.current = dist;
    }
  }

  function handleTouchEnd() {
    pinchDistRef.current = null;
  }

  const selectedChapter =
    chapters.find((c) => c.chapter_number === selectedChapterNum) ??
    chapters[0] ??
    null;

  const selectedPuzzles = puzzles.filter(
    (p) => p.chapter_id === selectedChapter?.id && p.is_active
  );
  const selectedSolved = selectedPuzzles.filter(
    (p) => p.status === 'solved'
  ).length;
  const selectedFragment = fragments.find(
    (f) => f.chapter_id === selectedChapter?.id
  );
  const collectedFragmentsCount = fragments.filter((f) => f.is_collected).length;

  function handleIslandTap(chapter: Chapter) {
    setSelectedChapterNum(chapter.chapter_number);
    setSelectedLandmark(null);
    setTreasureWhisperOpen(false);
    if (
      chapter.status === 'locked' &&
      !(chapter.chapter_number === 1 && session.status === 'sealed')
    ) {
      playWrongChime();
      setFogWhisper(
        `Dense sea fog blankets Island ${chapter.roman_numeral} (${chapter.title}). Complete Chapter ${chapter.chapter_number - 1} to clear the mist.`
      );
      return;
    }
    playBrassClick();
    setFogWhisper(null);
  }

  async function handleLandmarkTap(landmark: WorldLandmark, chapter: Chapter) {
    if (chapter.status === 'locked') {
      playWrongChime();
      setFogWhisper(
        `Thick mist obscures ${landmark.title}. Unlock Island ${chapter.roman_numeral} first.`
      );
      return;
    }
    setSelectedChapterNum(chapter.chapter_number);
    setSelectedLandmark(landmark);
    setFogWhisper(null);
    setTreasureWhisperOpen(false);

    const alreadyFound = discoveredLandmarkIds.includes(landmark.id);
    if (!alreadyFound) {
      playDiscoveryChord();
      await supabase.rpc('discover_world_landmark', {
        p_landmark_key: landmark.landmark_key,
      });
      await onRefresh();
    } else {
      playBrassClick();
    }
  }

  const mapBeacons = discoveryBeacons.filter(
    (b) => b.environment_zone !== 'cabin' && b.map_x !== null && b.map_y !== null && b.is_unlocked
  );

  return (
    <div className="relative min-h-dvh w-full flex flex-col items-center justify-start sm:justify-center px-3 sm:px-6 pt-14 pb-28">
      {/* Deep Ocean Backdrop */}
      <div
        className="fixed inset-0"
        style={{
          background:
            'radial-gradient(ellipse 85% 65% at 50% 35%, rgba(19, 45, 59, 0.85) 0%, #061017 80%)',
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-5xl mx-auto space-y-3">
        {/* Minimal Cartographic Heading */}
        <header className="text-center">
          <p className="text-[10px] sm:text-[11px] uppercase tracking-[0.34em] text-[#e3c178]">
            Nautical Chart of the Secret Archipelago
          </p>
          <h1 className="mt-0.5 text-2xl sm:text-3xl font-semibold text-[#faf4e6]">
            Chart Your Voyage, {session.player_name}
          </h1>
        </header>

        {/* Interactive Zoomable & Pannable Illustrated Sea Chart */}
        <section
          ref={viewportRef}
          aria-label="Interactive Archipelago World Map"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className={`relative w-full mx-auto overflow-hidden border-2 border-[#9f7730]/75 shadow-[0_30px_70px_rgba(0,0,0,0.85)] bg-[#0b1c26] aspect-[4/3] sm:aspect-[16/9] sm:max-h-[54vh] select-none ${
            zoom > 1 ? 'cursor-grab active:cursor-grabbing touch-none' : 'touch-pan-y'
          }`}
        >
          {/* Zoom & Overview Controls (Top-Left of Chart) */}
          <div className="absolute top-2.5 left-2.5 z-30 flex items-center gap-1.5">
            <button
              id="map-zoom-in-btn"
              type="button"
              onClick={() => {
                playBrassClick();
                applyZoom(zoom + 0.35);
              }}
              aria-label="Zoom in map"
              className="timber-dock rounded-sm p-1.5 text-[#f4e2b0] hover:text-[#faf4e6] cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              id="map-zoom-out-btn"
              type="button"
              onClick={() => {
                playBrassClick();
                applyZoom(zoom - 0.35);
              }}
              disabled={zoom <= MIN_ZOOM}
              aria-label="Zoom out map"
              className="timber-dock rounded-sm p-1.5 text-[#f4e2b0] hover:text-[#faf4e6] disabled:opacity-40 cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            {zoom > 1 && (
              <button
                id="map-reset-overview-btn"
                type="button"
                onClick={resetOverview}
                aria-label="Reset map overview"
                className="timber-dock rounded-sm px-2 py-1.5 text-[10px] uppercase tracking-wider text-[#f6c46d] inline-flex items-center gap-1 cursor-pointer"
              >
                <Maximize2 className="w-3 h-3" />
                Reset
              </button>
            )}
          </div>

          {/* Single Transformed Map Layer — Guarantees Zero Marker Drift at Every Zoom */}
          <div
            className="relative w-full h-full origin-center transition-transform duration-150 ease-out"
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            }}
          >
            {/* Hand-painted Archipelago Chart */}
            <img
              src="/assets/world-map.jpg"
              alt="Illustrated nautical archipelago map with three islands"
              className="w-full h-full object-cover pointer-events-none"
              draggable={false}
            />

            {/* Animated Golden Nautical Sailing Routes */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none"
              aria-hidden="true"
            >
              <path
                d="M 21 74 Q 34 62, 50 49 T 79 26"
                fill="none"
                stroke="#f6c46d"
                strokeWidth="0.5"
                strokeDasharray="1.5 1.2"
                opacity="0.82"
              />
              {/* Final Sanctuary Route — Illuminates Golden Once Map Is Assembled */}
              <path
                d="M 79 26 Q 89 48, 86 70"
                fill="none"
                stroke={session.final_map_assembled ? '#f6c46d' : '#b2343d'}
                strokeWidth={session.final_map_assembled ? '0.85' : '0.42'}
                strokeDasharray={session.final_map_assembled ? '1.8 1.0' : '1.1 1.4'}
                opacity={session.final_map_assembled ? '0.95' : '0.55'}
              />
            </svg>

            {/* MOVING FICTIONAL TREASURE MARKER (Animates Smoothly on Wrong Answers!) */}
            {session.status !== 'sealed' && (
              <motion.button
                id="moving-treasure-marker"
                type="button"
                animate={{
                  left: `${session.fictional_treasure_x}%`,
                  top: `${session.fictional_treasure_y}%`,
                }}
                transition={{ type: 'spring', stiffness: 75, damping: 16 }}
                onClick={() => {
                  playBrassClick();
                  setTreasureWhisperOpen((v) => !v);
                  setSelectedLandmark(null);
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center cursor-pointer group"
                title={`Fictional Treasure Sighting: ${session.fictional_treasure_label}`}
              >
                <span className="relative inline-flex items-center justify-center">
                  <span className="beacon-ring absolute -inset-2 rounded-full border border-[#f6c46d]/80" />
                  <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#24170e]/95 border-2 border-[#f6c46d] text-[#f6c46d] flex items-center justify-center shadow-[0_0_18px_rgba(246,196,109,0.7)] group-hover:scale-110 transition-transform">
                    <Gem className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </span>
                </span>
                <span className="mt-0.5 px-1.5 py-0.5 bg-[#061017]/90 border border-[#f6c46d]/55 text-[9px] font-mono uppercase tracking-wider text-[#f6c46d] whitespace-nowrap">
                  {session.fictional_treasure_label}
                </span>
              </motion.button>
            )}

            {/* 12 DISCOVERABLE ISLAND LANDMARKS (Shown on Unlocked Islands) */}
            {landmarks.map((lm) => {
              const ch = chapters.find((c) => c.id === lm.chapter_id);
              if (!ch || ch.status === 'locked') return null;
              const isDiscovered = discoveredLandmarkIds.includes(lm.id);
              const isSelectedLm = selectedLandmark?.id === lm.id;

              return (
                <button
                  key={lm.id}
                  id={`landmark-pin-${lm.landmark_key}`}
                  type="button"
                  onClick={() => void handleLandmarkTap(lm, ch)}
                  style={{ left: `${lm.map_x}%`, top: `${lm.map_y}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 z-25 group cursor-pointer"
                  title={`${lm.title} — ${lm.subtitle}`}
                >
                  <span
                    className={`w-6 h-6 rounded-full border flex items-center justify-center shadow-md transition-transform group-hover:scale-115 ${
                      isSelectedLm
                        ? 'bg-[#f6c46d] border-[#faf4e6] text-[#1a1109] scale-115'
                        : isDiscovered
                          ? 'bg-[#173327]/95 border-[#f4e2b0] text-[#f4e2b0]'
                          : 'bg-[#0b1c26]/90 border-[#c49746]/80 text-[#f6c46d]'
                    }`}
                  >
                    <MapPin className="w-3 h-3" />
                  </span>
                </button>
              );
            })}

            {/* HIDDEN DISCOVERY BEACONS (Shimmering Keepsakes on Unlocked Islands) */}
            {mapBeacons.map((beacon) => (
              <button
                key={beacon.id}
                id={`discovery-beacon-${beacon.trigger_code}`}
                type="button"
                onClick={() => void onOpenDiscovery(beacon.trigger_code)}
                style={{ left: `${beacon.map_x}%`, top: `${beacon.map_y}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-15 group cursor-pointer"
                title={
                  beacon.is_discovered
                    ? `Revisit keepsake: ${beacon.title}`
                    : 'Inspect mysterious glimmer'
                }
              >
                <span
                  className={`w-6 h-6 rounded-full border flex items-center justify-center shadow-[0_0_12px_rgba(246,196,109,0.65)] transition-transform group-hover:scale-125 ${
                    beacon.is_discovered
                      ? 'bg-[#24170e]/90 border-[#52c784] text-[#52c784]'
                      : 'bg-[#72181f]/90 border-[#f6c46d] text-[#f6c46d]'
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                </span>
              </button>
            ))}

            {/* THREE ISLANDS + DYNAMIC FOG OF WAR */}
            {ISLAND_COORDS.map((coord) => {
              const chapter = chapters.find(
                (c) => c.chapter_number === coord.chapterNumber
              );
              if (!chapter) return null;

              const isSealedFirst =
                chapter.chapter_number === 1 && session.status === 'sealed';
              const isLocked = chapter.status === 'locked' && !isSealedFirst;
              const isCompleted = chapter.status === 'completed';
              const isSelected =
                !selectedLandmark &&
                selectedChapterNum === chapter.chapter_number;

              return (
                <div
                  key={chapter.id}
                  className="absolute -translate-x-1/2 -translate-y-1/2 z-15"
                  style={{ left: `${coord.xPercent}%`, top: `${coord.yPercent}%` }}
                >
                  {/* Animated Sea Fog — Smoothly Fades Out When Unlocked */}
                  <AnimatePresence>
                    {isLocked && (
                      <motion.div
                        initial={{ opacity: 0.95 }}
                        animate={{ opacity: 0.92 }}
                        exit={{ opacity: 0, scale: 1.3 }}
                        transition={{ duration: 1.1 }}
                        className="fog-drift pointer-events-none absolute -inset-12 sm:-inset-20 rounded-full"
                        style={{
                          background:
                            'radial-gradient(circle, rgba(11, 28, 38, 0.95) 18%, rgba(15, 36, 48, 0.84) 52%, transparent 74%)',
                        }}
                        aria-hidden="true"
                      />
                    )}
                  </AnimatePresence>

                  {/* Interactive Island Marker */}
                  <button
                    id={`map-island-${chapter.chapter_number}`}
                    type="button"
                    onClick={() => handleIslandTap(chapter)}
                    className="relative flex flex-col items-center group cursor-pointer focus:outline-none"
                  >
                    <span className="relative inline-flex items-center justify-center">
                      {!isLocked && !isCompleted && (
                        <span
                          className="beacon-ring pointer-events-none absolute -inset-2 rounded-full border-2 border-[#f6c46d]"
                          aria-hidden="true"
                        />
                      )}
                      <span
                        className={`relative w-10 h-10 sm:w-12 sm:h-12 rounded-full border-2 flex items-center justify-center shadow-[0_8px_22px_rgba(0,0,0,0.8)] transition-transform group-hover:scale-110 ${
                          isLocked
                            ? 'bg-[#0b1c26]/90 border-[#91765a]/55 text-[#91765a]'
                            : isCompleted
                              ? 'bg-[#173327] border-[#f4e2b0] text-[#52c784]'
                              : 'bg-[#72181f] border-[#f6c46d] text-[#faf4e6]'
                        } ${isSelected ? 'ring-4 ring-[#f6c46d]/45 scale-110' : ''}`}
                      >
                        {isLocked ? (
                          <CloudFog className="w-4 h-4 sm:w-5 sm:h-5" />
                        ) : isCompleted ? (
                          <CheckCircle2 className="w-5 h-5" />
                        ) : (
                          <Anchor className="w-4 h-4 sm:w-5 sm:h-5" />
                        )}
                      </span>
                    </span>

                    <span
                      className={`mt-1.5 px-2.5 py-0.5 text-[10px] sm:text-xs font-display font-semibold tracking-[0.06em] whitespace-nowrap shadow-[0_4px_12px_rgba(0,0,0,0.85)] border ${
                        isLocked
                          ? 'bg-[#061017]/90 border-[#91765a]/40 text-[#e7d5b5]/65'
                          : 'bg-[#24170e]/95 border-[#c49746]/70 text-[#faf4e6]'
                      }`}
                    >
                      {chapter.roman_numeral}. {chapter.title}
                    </span>
                  </button>
                </div>
              );
            })}

            {/* SEALED FINAL SANCTUARY MARKER (Illuminates Route After Assembly; Remains Sealed!) */}
            <button
              id="map-final-sanctuary-marker"
              type="button"
              onClick={() => {
                if (session.final_map_assembled || collectedFragmentsCount === 3) {
                  playBrassClick();
                  onOpenAssembly();
                } else {
                  playWrongChime();
                  setFogWhisper(
                    'Beyond the eastern horizon lies the Sealed Final Sanctuary. Recover and assemble all three map fragments first.'
                  );
                }
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 z-15 flex flex-col items-center cursor-pointer group"
              style={{ left: '86%', top: '70%' }}
            >
              <span
                className={`w-8 h-8 rounded-full border-2 flex items-center justify-center transition-transform group-hover:scale-110 ${
                  session.final_map_assembled
                    ? 'bg-[#72181f] border-[#f6c46d] text-[#f6c46d] shadow-[0_0_20px_rgba(246,196,109,0.75)]'
                    : 'bg-[#480d12]/85 border-[#c49746]/55 text-[#f4e2b0]'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
              </span>
              <span className="mt-1 text-[9px] uppercase tracking-[0.18em] text-[#f4e2b0] bg-[#061017]/88 px-1.5 py-0.5 border border-[#c49746]/40 whitespace-nowrap">
                {session.invitation_unlocked
                  ? 'Sanctuary • Open'
                  : session.final_map_assembled
                    ? 'Open Sanctuary'
                    : 'X • Sealed'}
              </span>
            </button>
          </div>
        </section>

        {/* Contextual Sea-Fog or Moving Treasure Compass Whisper */}
        <AnimatePresence>
          {(fogWhisper || treasureWhisperOpen) && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="bg-[#0b1c26]/94 border border-[#c49746]/45 px-4 py-2.5 text-sm italic text-[#f4e2b0] flex items-center justify-between gap-3"
            >
              <span className="flex items-center gap-2">
                {treasureWhisperOpen ? (
                  <Gem className="w-4 h-4 text-[#f6c46d] shrink-0" />
                ) : (
                  <CloudFog className="w-4 h-4 text-[#d4aa58] shrink-0" />
                )}
                {treasureWhisperOpen
                  ? `Fictional Treasure Sighting (${session.fictional_treasure_label}): ${session.fictional_treasure_whisper}`
                  : fogWhisper}
              </span>
              <button
                type="button"
                onClick={() => {
                  setFogWhisper(null);
                  setTreasureWhisperOpen(false);
                }}
                className="text-xs uppercase not-italic tracking-wider text-[#d4aa58] cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Map Assembly Banner When All 3 Fragments Are Collected */}
        {collectedFragmentsCount === 3 && (
          <div className="timber-dock border border-[#f6c46d]/65 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-5 h-5 text-[#f6c46d] shrink-0" />
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-[#f6c46d] font-semibold">
                  {session.final_map_assembled
                    ? 'Complete Chart Illuminated'
                    : 'All 3 Map Fragments Recovered!'}
                </p>
                <p className="text-sm italic text-[#faf4e6]/90">
                  {session.final_map_assembled
                    ? 'The golden route points toward the Sealed Final Sanctuary.'
                    : 'Open the Illuminated Chart Table to align your three fragments.'}
                </p>
              </div>
            </div>
            <button
              id="open-map-assembly-btn"
              type="button"
              onClick={() => {
                playPaperRustle();
                onOpenAssembly();
              }}
              className="btn-brass rounded-sm px-4 py-2.5 font-display text-sm font-bold uppercase tracking-[0.12em] whitespace-nowrap cursor-pointer shrink-0"
            >
              {session.final_map_assembled
                ? 'Inspect Sealed Sanctuary'
                : 'Assemble Complete Map'}
            </button>
          </div>
        )}

        {/* Contextual Parchment Plate: Either Discovered Landmark OR Selected Island */}
        {selectedLandmark && selectedChapter ? (
          <motion.section
            key={selectedLandmark.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="parchment-sheet brass-double-frame p-4 sm:p-5"
            id="landmark-detail-plate"
          >
            <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-[0.22em] text-[#785720] font-semibold flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  Landmark Discovered • {selectedLandmark.subtitle}
                </p>
                <h2 className="mt-1 text-2xl font-semibold text-[#261b11]">
                  {selectedLandmark.title}
                </h2>
                <p className="mt-1 text-[15px] italic text-[#493624]">
                  {selectedLandmark.lore_description}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedLandmark(null)}
                  className="border border-[#785720]/45 px-3 py-2.5 text-xs uppercase tracking-wider text-[#5e4314] cursor-pointer"
                >
                  Island Overview
                </button>
                <Link
                  to={`/expedition/chapter/${selectedChapter.chapter_number}`}
                  onClick={() => playPaperRustle()}
                  className="btn-wax rounded-sm py-2.5 px-4 font-display text-sm font-semibold uppercase tracking-[0.12em] inline-flex items-center gap-1.5"
                >
                  <span>Enter Trials</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </motion.section>
        ) : (
          selectedChapter && (
            <motion.section
              key={selectedChapter.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="parchment-sheet brass-double-frame p-4 sm:p-5"
            >
              <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-[#785720] font-semibold">
                    <Compass className="w-3.5 h-3.5" />
                    <span>
                      Island {selectedChapter.roman_numeral} •{' '}
                      {
                        ISLAND_COORDS.find(
                          (c) =>
                            c.chapterNumber === selectedChapter.chapter_number
                        )?.epithet
                      }
                    </span>
                    <span>•</span>
                    <span>
                      {selectedSolved}/{selectedPuzzles.length} Trials
                    </span>
                  </div>

                  <h2 className="mt-1 text-2xl font-semibold text-[#261b11]">
                    {selectedChapter.title}
                  </h2>
                  <p className="mt-1 text-[15px] italic text-[#493624]">
                    {selectedChapter.epigraph}
                  </p>
                  {selectedFragment && (
                    <p className="mt-1.5 text-xs text-[#72583f]">
                      Chart Relic:{' '}
                      <strong className="text-[#581117]">
                        {selectedFragment.title}
                      </strong>{' '}
                      (
                      {selectedFragment.is_collected
                        ? 'Recovered'
                        : 'Awaiting Discovery'}
                      )
                    </p>
                  )}
                </div>

                <div className="shrink-0 sm:min-w-[210px]">
                  {selectedChapter.chapter_number === 1 &&
                  session.status === 'sealed' ? (
                    <button
                      id="enter-expedition-btn"
                      type="button"
                      disabled={entering}
                      onClick={() => {
                        playPaperRustle();
                        void onBreakSealAndBegin();
                      }}
                      className="btn-wax w-full rounded-sm py-3 px-5 font-display text-base font-semibold uppercase tracking-[0.12em] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>
                        {entering
                          ? 'Setting Sail…'
                          : 'Break Seal & Enter Chapter I'}
                      </span>
                    </button>
                  ) : selectedChapter.status === 'locked' ? (
                    <div className="border border-[#785720]/40 bg-[#d5bc92]/45 px-4 py-3 text-center text-xs uppercase tracking-[0.18em] text-[#5e4314] font-semibold flex items-center justify-center gap-2">
                      <Lock className="w-3.5 h-3.5" />
                      Shrouded in Sea Fog
                    </div>
                  ) : (
                    <Link
                      id={`open-chapter-${selectedChapter.chapter_number}-link`}
                      to={`/expedition/chapter/${selectedChapter.chapter_number}`}
                      onClick={() => playPaperRustle()}
                      className="btn-wax w-full rounded-sm py-3 px-5 font-display text-base font-semibold uppercase tracking-[0.12em] flex items-center justify-center gap-2"
                    >
                      <span>
                        {selectedChapter.status === 'completed'
                          ? `Revisit Island ${selectedChapter.roman_numeral}`
                          : `Sail to Island ${selectedChapter.roman_numeral}`}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  )}
                </div>
              </div>
            </motion.section>
          )
        )}
      </div>
    </div>
  );
}
