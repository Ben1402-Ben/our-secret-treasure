import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Award,
  BookOpen,
  Briefcase,
  Check,
  Compass,
  Expand,
  Feather,
  Lock,
  Map as MapIcon,
  Sparkles,
  X,
} from 'lucide-react';
import { OrnamentalDivider } from '../vintage/OrnamentalDivider';
import { WaxSealEmblem } from '../vintage/WaxSealEmblem';
import { playBrassClick, playPaperRustle } from '../../lib/sound';
import type {
  DiscoveryBeacon,
  GameEvent,
  GameSession,
  GmDispatch,
  MapFragment,
  PlayerProgress,
} from '../../types/database';
import type { DrawerMode } from './CompassNavDock';

const FRAGMENT_CROP: Record<number, string> = {
  1: 'left center',
  2: 'center center',
  3: 'right center',
};

interface JournalAndSatchelDrawersProps {
  drawer: DrawerMode;
  session: GameSession;
  fragments: MapFragment[];
  discoveryBeacons: DiscoveryBeacon[];
  dispatches: GmDispatch[];
  events: GameEvent[];
  progress: PlayerProgress | null;
  solvedCount: number;
  totalPuzzles: number;
  markingId: string | null;
  onMarkDispatchRead: (id: string) => Promise<void>;
  onInspectDiscovery: (beacon: DiscoveryBeacon) => void;
  onOpenAssembly: () => void;
  onClose: () => void;
}

export function JournalAndSatchelDrawers({
  drawer,
  session,
  fragments,
  discoveryBeacons,
  dispatches,
  events,
  progress,
  solvedCount,
  totalPuzzles,
  markingId,
  onMarkDispatchRead,
  onInspectDiscovery,
  onOpenAssembly,
  onClose,
}: JournalAndSatchelDrawersProps) {
  const [inspectedFragment, setInspectedFragment] =
    useState<MapFragment | null>(null);

  const collectedFragments = fragments.filter((f) => f.is_collected).length;
  const discoveredArtifacts = discoveryBeacons.filter((b) => b.is_discovered);

  return (
    <AnimatePresence>
      {drawer !== 'none' && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-[#040a0f]/82 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 sm:p-6"
          onClick={() => {
            setInspectedFragment(null);
            onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[84dvh] overflow-y-auto parchment-sheet brass-double-frame p-6 sm:p-7"
            role="dialog"
            aria-modal="true"
          >
            <div className="relative z-10">
              {/* Drawer Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  {drawer === 'journal' ? (
                    <BookOpen className="w-5 h-5 text-[#72181f]" />
                  ) : (
                    <Briefcase className="w-5 h-5 text-[#72181f]" />
                  )}
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.26em] text-[#785720] font-semibold">
                      {drawer === 'journal'
                        ? "Captain's Log & Whispers"
                        : 'Leather Expedition Satchel'}
                    </p>
                    <h2 className="text-2xl font-semibold text-[#261b11]">
                      {drawer === 'journal'
                        ? 'Voyage Journal'
                        : 'Artifacts & Map Fragments'}
                    </h2>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playBrassClick();
                    setInspectedFragment(null);
                    onClose();
                  }}
                  aria-label="Close drawer"
                  className="p-1.5 text-[#5e4314] hover:text-[#1a1109] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <OrnamentalDivider tone="ink" />

              {/* ================= CAPTAIN'S JOURNAL ================= */}
              {drawer === 'journal' && (
                <div className="space-y-5">
                  {/* Live Compass Bearing Note */}
                  <div className="border border-[#9f7730]/40 bg-[#faf4e6]/70 px-3.5 py-2.5 text-xs text-[#493624] flex items-center gap-2.5">
                    <Compass className="w-4 h-4 text-[#72181f] shrink-0" />
                    <span>
                      <strong>Current Treasure Sighting:</strong>{' '}
                      {session.fictional_treasure_label} —{' '}
                      <em>{session.fictional_treasure_whisper}</em>
                    </span>
                  </div>

                  {/* Lantern Whispers */}
                  <div>
                    <h3 className="text-sm uppercase tracking-[0.2em] text-[#785720] font-semibold flex items-center gap-1.5 mb-2.5">
                      <Feather className="w-3.5 h-3.5" />
                      Lantern Whispers from Your Partner
                    </h3>
                    <div className="space-y-2.5" id="player-dispatches-list">
                      {dispatches.slice(0, 8).map((d) => (
                        <article
                          key={d.id}
                          className={`p-3.5 border ${
                            d.is_read
                              ? 'border-[#8f6d2e]/30 bg-[#faf4e6]/55'
                              : 'border-[#72181f]/55 bg-[#fffdf8]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-[10px] uppercase tracking-[0.18em] text-[#785720]">
                                {d.dispatch_type.replace('_', ' ')}
                              </p>
                              <h4 className="text-lg font-semibold text-[#261b11]">
                                {d.title}
                              </h4>
                            </div>
                            {!d.is_read && (
                              <button
                                type="button"
                                disabled={markingId === d.id}
                                onClick={() => void onMarkDispatchRead(d.id)}
                                className="shrink-0 inline-flex items-center gap-1 border border-[#72181f]/45 bg-[#72181f]/10 px-2.5 py-1 text-xs text-[#72181f] cursor-pointer"
                              >
                                <Check className="w-3 h-3" />
                                Acknowledge
                              </button>
                            )}
                          </div>
                          <p className="mt-1.5 text-[15px] italic text-[#493624] leading-relaxed">
                            {d.message}
                          </p>
                        </article>
                      ))}
                    </div>
                  </div>

                  {/* Chronological Adventure Logbook Entries */}
                  {events.length > 0 && (
                    <div>
                      <h3 className="text-sm uppercase tracking-[0.2em] text-[#785720] font-semibold flex items-center gap-1.5 mb-2.5">
                        <Sparkles className="w-3.5 h-3.5" />
                        Logbook Entries ({events.length})
                      </h3>
                      <ul className="space-y-2" id="journal-logbook-list">
                        {events.map((ev) => (
                          <li
                            key={ev.id}
                            className="border-l-2 border-[#a68038] pl-3 py-1 text-sm text-[#493624]"
                          >
                            <p className="font-semibold text-[#261b11]">
                              {ev.title}
                            </p>
                            <p className="italic text-xs mt-0.5">
                              {ev.narrative}
                            </p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* ================= LEATHER SATCHEL ================= */}
              {drawer === 'satchel' && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between text-xs font-mono text-[#5e4314] border-b border-[#8f6d2e]/30 pb-2.5">
                    <span>
                      Trials:{' '}
                      <strong id="player-trials-solved-stat">
                        {solvedCount}/{totalPuzzles || 12}
                      </strong>
                    </span>
                    <span>
                      Fragments:{' '}
                      <strong id="player-fragments-collected-stat">
                        {collectedFragments}/3
                      </strong>
                    </span>
                    {progress && (
                      <span className="inline-flex items-center gap-1">
                        <Award className="w-3.5 h-3.5" />
                        {progress.total_points} pts
                      </span>
                    )}
                  </div>

                  {/* Enlarged Fragment Inspection View */}
                  {inspectedFragment ? (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="space-y-3 border border-[#8c6725]/60 bg-[#fffaf0] p-4"
                      id="satchel-fragment-inspector"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] uppercase tracking-[0.22em] text-[#785720] font-semibold">
                          Inspecting Piece 0{inspectedFragment.fragment_number}
                        </p>
                        <button
                          type="button"
                          onClick={() => setInspectedFragment(null)}
                          className="text-xs uppercase tracking-wider text-[#72181f] cursor-pointer"
                        >
                          Back to Satchel
                        </button>
                      </div>
                      <img
                        src="/assets/treasure-map.jpg"
                        alt={inspectedFragment.title}
                        className="w-full h-48 object-cover sepia-photo border-2 border-[#8c6725]"
                        style={{
                          objectPosition:
                            FRAGMENT_CROP[inspectedFragment.fragment_number] ??
                            'center',
                        }}
                      />
                      <h3 className="text-xl font-semibold text-[#261b11]">
                        {inspectedFragment.title}
                      </h3>
                      <p className="text-sm italic text-[#493624]">
                        “{inspectedFragment.inscription}”
                      </p>
                      {inspectedFragment.memory_note && (
                        <p className="text-xs text-[#5e4314] border-t border-[#8f6d2e]/25 pt-2.5">
                          {inspectedFragment.memory_note}
                        </p>
                      )}
                    </motion.div>
                  ) : (
                    <>
                      {/* 1. Physical Map Fragments */}
                      <div>
                        <p className="text-xs uppercase tracking-[0.2em] text-[#785720] font-semibold mb-2">
                          Map Fragments (Tap Recovered Piece to Inspect)
                        </p>
                        <div className="grid grid-cols-3 gap-2.5">
                          {fragments.map((fragment) => (
                            <button
                              key={fragment.id}
                              id={`satchel-fragment-${fragment.fragment_number}`}
                              type="button"
                              disabled={!fragment.is_collected}
                              onClick={() => {
                                if (fragment.is_collected) {
                                  playPaperRustle();
                                  setInspectedFragment(fragment);
                                }
                              }}
                              className={`p-2.5 border text-center flex flex-col items-center transition-colors ${
                                fragment.is_collected
                                  ? 'border-[#8c6725] bg-[#fffaf0] hover:bg-[#f7edd6] cursor-pointer'
                                  : 'border-dashed border-[#8f6d2e]/45 bg-[#e7d5b5]/45 cursor-default'
                              }`}
                            >
                              {fragment.is_collected ? (
                                <div className="relative">
                                  <img
                                    src="/assets/treasure-map.jpg"
                                    alt={fragment.title}
                                    className="w-16 h-16 object-cover border border-[#8c6725] sepia-photo"
                                    style={{
                                      objectPosition:
                                        FRAGMENT_CROP[fragment.fragment_number] ??
                                        'center',
                                    }}
                                  />
                                  <Expand className="w-3.5 h-3.5 text-[#faf4e6] bg-[#261b11]/75 p-0.5 absolute bottom-1 right-1" />
                                </div>
                              ) : (
                                <div className="w-16 h-16 border border-dashed border-[#8f6d2e]/50 flex items-center justify-center text-[#785720]/60">
                                  <Lock className="w-4 h-4" />
                                </div>
                              )}
                              <p className="mt-2 font-mono text-[10px] uppercase text-[#785720]">
                                Piece 0{fragment.fragment_number}
                              </p>
                              <p className="mt-0.5 text-xs font-semibold text-[#261b11] line-clamp-2">
                                {fragment.is_collected
                                  ? fragment.title
                                  : 'Unclaimed'}
                              </p>
                            </button>
                          ))}
                        </div>

                        {collectedFragments === 3 && (
                          <button
                            id="satchel-open-assembly-btn"
                            type="button"
                            onClick={() => {
                              playPaperRustle();
                              onClose();
                              onOpenAssembly();
                            }}
                            className="btn-wax mt-3 w-full rounded-sm py-3 px-4 font-display text-sm font-semibold uppercase tracking-[0.14em] flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <MapIcon className="w-4 h-4" />
                            <span>
                              {session.final_map_assembled
                                ? 'Inspect Assembled Chart & Sanctuary'
                                : 'Assemble the Complete Map'}
                            </span>
                          </button>
                        )}
                      </div>

                      {/* 2. Discovered Letters & Hidden Memory Artifacts */}
                      <div>
                        <p className="text-xs uppercase tracking-[0.2em] text-[#785720] font-semibold mb-2">
                          Hidden Keepsakes ({discoveredArtifacts.length}/
                          {discoveryBeacons.length || 5})
                        </p>
                        {discoveredArtifacts.length === 0 ? (
                          <p className="text-xs italic text-[#72583f] border border-dashed border-[#8f6d2e]/35 p-3">
                            Explore the Captain&apos;s Cabin desk and shimmering
                            glints on unlocked islands to uncover hidden letters
                            and keepsakes.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {discoveredArtifacts.map((art) => (
                              <button
                                key={art.id}
                                type="button"
                                onClick={() => {
                                  playPaperRustle();
                                  onClose();
                                  onInspectDiscovery(art);
                                }}
                                className="w-full text-left border border-[#8f6d2e]/40 bg-[#fffaf0]/80 hover:bg-[#fffaf0] px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer"
                              >
                                <div className="min-w-0">
                                  <p className="text-[10px] uppercase tracking-wider text-[#785720]">
                                    {art.discovery_type.replace('_', ' ')} •{' '}
                                    {art.memory_date}
                                  </p>
                                  <p className="text-sm font-semibold text-[#261b11] truncate">
                                    {art.title}
                                  </p>
                                </div>
                                <Sparkles className="w-4 h-4 text-[#9f7730] shrink-0" />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* 3. Final Sanctuary Seal */}
                      <div className="border border-[#72181f]/35 bg-[#72181f]/8 p-4 flex items-center gap-3.5">
                        <WaxSealEmblem size="sm" />
                        <div className="min-w-0">
                          <p className="text-[11px] uppercase tracking-[0.2em] text-[#72181f] font-semibold">
                            Final Sanctuary Seal
                          </p>
                          <p className="text-sm italic text-[#493624] mt-0.5">
                            {session.final_map_assembled
                              ? 'The complete chart reveals the route, yet the Final Sanctuary holds one last secret for Phase 4.'
                              : collectedFragments === 3
                                ? 'All three fragments recovered! Align them on the Chart Table to illuminate the Sanctuary route.'
                                : 'Locked inside the vault until all three islands surrender their map fragments.'}
                          </p>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
