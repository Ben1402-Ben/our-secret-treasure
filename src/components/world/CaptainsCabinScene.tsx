import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  BookOpen,
  Compass,
  Flame,
  Map as MapIcon,
  Briefcase,
} from 'lucide-react';
import { WaxSealEmblem } from '../vintage/WaxSealEmblem';
import { OrnamentalDivider } from '../vintage/OrnamentalDivider';
import { playBrassClick, playPaperRustle } from '../../lib/sound';
import type { DiscoveryBeacon, GameSession } from '../../types/database';

interface CaptainsCabinSceneProps {
  session: GameSession;
  playerName: string;
  solvedCount: number;
  collectedFragments: number;
  unreadWhispers: number;
  cabinDiscovery: DiscoveryBeacon | null;
  entering: boolean;
  enterError: string | null;
  onStartOrEnterMap: () => Promise<void>;
  onOpenJournal: () => void;
  onOpenSatchel: () => void;
  onOpenDiscovery: (triggerCode: string) => Promise<void>;
}

export function CaptainsCabinScene({
  session,
  playerName,
  solvedCount,
  collectedFragments,
  unreadWhispers,
  cabinDiscovery,
  entering,
  enterError,
  onStartOrEnterMap,
  onOpenJournal,
  onOpenSatchel,
  onOpenDiscovery,
}: CaptainsCabinSceneProps) {
  const [letterOpened, setLetterOpened] = useState(session.status !== 'sealed');
  const [inspectTooltip, setInspectTooltip] = useState<string | null>(null);

  const paragraphs = session.welcome_letter_body
    .split('\n\n')
    .filter((p) => p.trim().length > 0);

  function handleInspectCompass() {
    playBrassClick();
    if (session.status === 'sealed') {
      setInspectTooltip(
        `The brass needle trembles toward Island I: The First Footprint (${session.fictional_treasure_label}). Unseal the letter to begin.`
      );
    } else if (session.final_map_assembled) {
      setInspectTooltip(
        'The brass needle points due east toward the Sealed Final Sanctuary.'
      );
    } else {
      setInspectTooltip(
        `${session.fictional_treasure_whisper} (${session.fictional_treasure_label} • ${solvedCount}/12 trials unsealed).`
      );
    }
  }

  return (
    <div className="relative min-h-dvh w-full flex flex-col items-center justify-center px-4 pt-14 pb-28 overflow-hidden">
      {/* Full-Bleed Painterly Captain's Cabin Wooden Desk */}
      <div
        className="fixed inset-0 bg-cover bg-center"
        style={{ backgroundImage: 'url(/assets/cabin-desk.jpg)' }}
        aria-hidden="true"
      />
      <div
        className="fixed inset-0"
        style={{
          background:
            'radial-gradient(ellipse 85% 75% at 50% 44%, rgba(16, 11, 7, 0.34) 0%, rgba(6, 16, 23, 0.84) 100%)',
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-4xl mx-auto flex flex-col items-center">
        {/* Subtle World Title */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-5"
        >
          <p className="text-[11px] uppercase tracking-[0.34em] text-[#f6c46d] drop-shadow">
            The Captain&apos;s Cabin • {playerName}&apos;s Voyage
          </p>
          <h1 className="mt-1 text-3xl sm:text-5xl font-semibold text-[#faf4e6] drop-shadow-[0_4px_20px_rgba(0,0,0,0.85)]">
            {session.title}
          </h1>
        </motion.div>

        {/* Paused Notice */}
        {session.status === 'paused' && (
          <div className="mb-4 max-w-md w-full bg-[#24170e]/90 border border-[#e59e40]/60 px-4 py-3 text-center text-sm italic text-[#f4e2b0]">
            The lantern dims softly—the Game Master has paused the voyage. Your
            chart remains safely held.
          </div>
        )}

        {/* Primary Focal Artifact on the Desk: The Sealed / Unfolded Letter */}
        <AnimatePresence mode="wait">
          {!letterOpened ? (
            <motion.button
              key="closed-envelope"
              type="button"
              initial={{ opacity: 0, scale: 0.94, rotate: -1.5 }}
              animate={{ opacity: 1, scale: 1, rotate: -1 }}
              exit={{ opacity: 0, scale: 1.04, y: -12 }}
              whileHover={{ scale: 1.02, rotate: 0 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                playPaperRustle();
                setLetterOpened(true);
              }}
              className="parchment-sheet brass-double-frame max-w-md w-full p-8 sm:p-10 text-center cursor-pointer group"
            >
              <div className="relative z-10 flex flex-col items-center">
                <p className="text-[11px] uppercase tracking-[0.3em] text-[#785720] font-semibold">
                  Resting in the Lantern Light
                </p>
                <p
                  className="mt-3 text-4xl sm:text-5xl text-[#261b11]"
                  style={{ fontFamily: 'var(--font-script)' }}
                >
                  For My Dearest {playerName}
                </p>
                <div className="my-6">
                  <WaxSealEmblem size="lg" interactive />
                </div>
                <p className="text-sm uppercase tracking-[0.24em] text-[#72181f] font-semibold group-hover:underline">
                  Tap the Wax Seal to Read
                </p>
              </div>
            </motion.button>
          ) : (
            <motion.article
              key="open-letter"
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="parchment-sheet brass-double-frame max-w-lg w-full p-6 sm:p-8"
            >
              <div className="relative z-10">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.26em] text-[#785720] font-semibold">
                      Captain&apos;s Dispatch • Cabin Desk
                    </p>
                    <h2 className="mt-1 text-2xl sm:text-3xl font-semibold italic text-[#261b11]">
                      {session.welcome_letter_title}
                    </h2>
                  </div>
                  <WaxSealEmblem size="sm" />
                </div>

                <OrnamentalDivider tone="ink" className="my-4" />

                <div className="space-y-3 text-[16px] sm:text-[17px] leading-[1.7] text-[#352619] italic">
                  {paragraphs.map((p, idx) => (
                    <p key={idx}>{p}</p>
                  ))}
                </div>

                <div className="mt-5 pt-3 border-t border-[#8f6d2e]/30 flex items-end justify-between gap-3">
                  <span className="text-[11px] uppercase tracking-[0.18em] text-[#72583f]">
                    {session.difficulty} Voyage • ~{session.target_duration_minutes}{' '}
                    min
                  </span>
                  <p
                    className="text-2xl sm:text-3xl text-[#581117] text-right leading-none"
                    style={{ fontFamily: 'var(--font-script)' }}
                  >
                    {session.welcome_letter_signoff}
                  </p>
                </div>

                {enterError && (
                  <div
                    role="alert"
                    className="mt-4 border-l-2 border-[#8f222a] bg-[#8f222a]/10 px-3.5 py-2.5 text-sm text-[#581117]"
                  >
                    {enterError}
                  </div>
                )}

                {session.status !== 'paused' && (
                  <button
                    id="enter-expedition-btn"
                    type="button"
                    disabled={entering}
                    onClick={() => void onStartOrEnterMap()}
                    className="btn-wax mt-6 w-full rounded-sm py-3.5 px-5 font-display text-base sm:text-lg font-semibold uppercase tracking-[0.14em] flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
                  >
                    <MapIcon className="w-4 h-4" />
                    <span>
                      {entering
                        ? 'Unrolling Nautical Chart…'
                        : session.status === 'sealed'
                          ? 'Break Seal & Enter Chapter I'
                          : 'Unroll the World Map'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </motion.article>
          )}
        </AnimatePresence>

        {/* Interactive Desk Objects Tray — Tactile Artifacts Around the Desk */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3 max-w-lg w-full">
          <button
            type="button"
            onClick={handleInspectCompass}
            className="timber-dock rounded-full px-4 py-2 text-xs uppercase tracking-[0.16em] text-[#f4e2b0] inline-flex items-center gap-2 hover:border-[#f6c46d] transition-transform hover:-translate-y-0.5 cursor-pointer"
          >
            <Compass className="w-4 h-4 text-[#f6c46d]" />
            Inspect Compass
          </button>

          <button
            type="button"
            onClick={() => {
              playPaperRustle();
              onOpenJournal();
            }}
            className="timber-dock rounded-full px-4 py-2 text-xs uppercase tracking-[0.16em] text-[#f4e2b0] inline-flex items-center gap-2 hover:border-[#f6c46d] transition-transform hover:-translate-y-0.5 cursor-pointer"
          >
            <Flame className="w-4 h-4 text-[#e59e40]" />
            Lantern Whispers
            {unreadWhispers > 0 && (
              <span className="rounded-full bg-[#8f222a] px-1.5 py-0.2 font-mono text-[10px] text-[#faf4e6]">
                {unreadWhispers}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              playBrassClick();
              onOpenSatchel();
            }}
            className="timber-dock rounded-full px-4 py-2 text-xs uppercase tracking-[0.16em] text-[#f4e2b0] inline-flex items-center gap-2 hover:border-[#f6c46d] transition-transform hover:-translate-y-0.5 cursor-pointer"
          >
            <Briefcase className="w-4 h-4 text-[#d4aa58]" />
            Satchel ({collectedFragments}/3)
          </button>

          {cabinDiscovery && (
            <button
              id="cabin-hidden-letter-btn"
              type="button"
              onClick={() => void onOpenDiscovery(cabinDiscovery.trigger_code)}
              className="timber-dock rounded-full px-4 py-2 text-xs uppercase tracking-[0.16em] text-[#f6c46d] inline-flex items-center gap-2 hover:border-[#faf4e6] transition-transform hover:-translate-y-0.5 cursor-pointer"
            >
              <BookOpen className="w-4 h-4 text-[#f6c46d]" />
              {cabinDiscovery.is_discovered ? 'Old Letter (Found)' : 'Desk Drawer Note'}
            </button>
          )}

          {letterOpened && (
            <button
              type="button"
              onClick={() => {
                playPaperRustle();
                setLetterOpened(false);
              }}
              className="timber-dock rounded-full px-3.5 py-2 text-xs uppercase tracking-[0.16em] text-[#e7d5b5]/80 inline-flex items-center gap-1.5 hover:text-[#faf4e6] cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Fold Letter
            </button>
          )}
        </div>

        {/* Interactive Compass Whisper Note */}
        <AnimatePresence>
          {inspectTooltip && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              className="mt-4 max-w-md w-full bg-[#061017]/88 border border-[#c49746]/45 px-4 py-3 text-center text-sm italic text-[#f4e2b0] flex items-center justify-between gap-3"
            >
              <span>{inspectTooltip}</span>
              <button
                type="button"
                onClick={() => setInspectTooltip(null)}
                className="text-[11px] uppercase not-italic tracking-wider text-[#d4aa58] shrink-0 cursor-pointer"
              >
                Close
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
