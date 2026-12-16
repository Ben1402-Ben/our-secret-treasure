import { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, Map as MapIcon, Sparkles } from 'lucide-react';
import { WaxSealEmblem } from '../vintage/WaxSealEmblem';
import { OrnamentalDivider } from '../vintage/OrnamentalDivider';
import { playFragmentFanfare } from '../../lib/sound';
import type { AwardedFragment } from '../../types/database';

interface FragmentAwardModalProps {
  fragment: AwardedFragment | null;
  unlockedChapterNumber?: number | null;
  expeditionCompleted?: boolean;
  onContinue: () => void;
}

const FRAGMENT_CROP_POSITION: Record<number, string> = {
  1: 'left center',
  2: 'center center',
  3: 'right center',
};

export function FragmentAwardModal({
  fragment,
  unlockedChapterNumber,
  expeditionCompleted = false,
  onContinue,
}: FragmentAwardModalProps) {
  useEffect(() => {
    if (fragment) {
      playFragmentFanfare();
    }
  }, [fragment]);

  return (
    <AnimatePresence>
      {fragment && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#040a0f]/88 backdrop-blur-sm overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fragment-award-title"
          id="fragment-award-modal"
        >
          {/* Golden Discovery Sunburst Behind the Fragment */}
          <motion.div
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 0.9, scale: 1.15 }}
            transition={{ duration: 0.9 }}
            className="pointer-events-none absolute w-[520px] h-[520px] rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(246, 196, 109, 0.36) 0%, rgba(229, 158, 64, 0.12) 45%, transparent 72%)',
            }}
            aria-hidden="true"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.86, y: 24, rotate: -1.5 }}
            animate={{ opacity: 1, scale: 1, y: 0, rotate: 0 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="parchment-sheet brass-double-frame max-w-md w-full p-6 sm:p-8 text-center"
          >
            <div className="relative z-10 flex flex-col items-center">
              <WaxSealEmblem size="md" />

              <p className="mt-4 text-xs uppercase tracking-[0.28em] text-[#785720] font-semibold inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Map Fragment 0{fragment.fragment_number} Recovered
              </p>

              <h2
                id="fragment-award-title"
                className="mt-1.5 text-2xl sm:text-3xl font-semibold text-[#261b11]"
              >
                {fragment.title}
              </h2>

              <OrnamentalDivider tone="ink" className="w-full" />

              {/* Torn Antique Map Fragment Visual */}
              <motion.div
                initial={{ rotate: -3, scale: 0.92 }}
                animate={{ rotate: -0.8, scale: 1 }}
                transition={{ delay: 0.2, duration: 0.5 }}
                className="w-full border-2 border-[#9f7730]/75 shadow-[0_18px_36px_rgba(0,0,0,0.45)] relative overflow-hidden"
              >
                <img
                  src="/assets/treasure-map.jpg"
                  alt={fragment.title}
                  className="w-full h-44 object-cover sepia-photo"
                  style={{
                    objectPosition:
                      FRAGMENT_CROP_POSITION[fragment.fragment_number] ??
                      'center center',
                  }}
                />
                <div className="absolute bottom-2 right-2 bg-[#061017]/90 border border-[#f6c46d]/65 px-3 py-1 text-[11px] font-mono text-[#f4e2b0] inline-flex items-center gap-1.5">
                  <MapIcon className="w-3 h-3" />
                  Piece {fragment.fragment_number} / 3
                </div>
              </motion.div>

              <p className="mt-4 text-[16px] italic leading-relaxed text-[#352619]">
                “{fragment.inscription}”
              </p>

              {fragment.memory_note && (
                <p className="mt-2 text-xs text-[#5e4314] border-t border-[#8f6d2e]/25 pt-2.5">
                  {fragment.memory_note}
                </p>
              )}

              <p className="mt-2 text-xs text-[#72583f]">
                {expeditionCompleted
                  ? 'All three fragments now rest in your satchel. The Final Map Assembly remains sealed until Phase 4.'
                  : unlockedChapterNumber
                    ? `The sea fog lifts—Island ${unlockedChapterNumber} is now visible on your nautical chart!`
                    : 'Tucked safely inside your leather satchel.'}
              </p>

              <button
                id="fragment-modal-continue-btn"
                type="button"
                onClick={onContinue}
                className="btn-wax mt-6 w-full rounded-sm py-3.5 px-5 font-display text-base font-semibold uppercase tracking-[0.14em] flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>
                  {expeditionCompleted
                    ? 'Return to the World Chart'
                    : unlockedChapterNumber
                      ? `Sail to Island ${unlockedChapterNumber}`
                      : 'Stow Fragment in Satchel'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
