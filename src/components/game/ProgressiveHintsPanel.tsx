import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Flame, Lock, Sparkles, Unlock } from 'lucide-react';
import { playBrassClick, playPaperRustle } from '../../lib/sound';
import type { HintSlot } from '../../types/database';

const TIER_DESCRIPTION: Record<1 | 2 | 3, string> = {
  1: 'Topic Hint — gentle thematic whisper',
  2: 'Specific Clue — sharper factual lead',
  3: 'Near-Solution Guidance — full lantern light',
};

interface ProgressiveHintsPanelProps {
  hintsEnabled: boolean;
  hints: HintSlot[];
  onRequestHint: (tier: 1 | 2 | 3) => Promise<void>;
}

export function ProgressiveHintsPanel({
  hintsEnabled,
  hints,
  onRequestHint,
}: ProgressiveHintsPanelProps) {
  const [expanded, setExpanded] = useState(true);
  const [requestingTier, setRequestingTier] = useState<number | null>(null);
  const [hintError, setHintError] = useState<string | null>(null);

  const unlockedCount = hints.filter((h) => h.is_unlocked).length;

  async function handleUnlock(tier: 1 | 2 | 3) {
    setHintError(null);
    setRequestingTier(tier);
    try {
      playPaperRustle();
      await onRequestHint(tier);
    } catch (err) {
      setHintError(
        err instanceof Error ? err.message : 'Unable to unlock clue.'
      );
    } finally {
      setRequestingTier(null);
    }
  }

  return (
    <section
      className="timber-dock border border-[#c49746]/35 p-4 sm:p-5"
      id="progressive-hints-panel"
    >
      <button
        type="button"
        onClick={() => {
          playBrassClick();
          setExpanded((prev) => !prev);
        }}
        className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
      >
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-full bg-[#e59e40]/18 border border-[#f6c46d]/45 flex items-center justify-center text-[#f6c46d]">
            <Flame className="w-4 h-4" />
          </span>
          <div>
            <h3 className="text-lg sm:text-xl font-semibold text-[#faf4e6] leading-tight">
              Lantern Clue Scroll
            </h3>
            <p className="text-xs italic text-[#e3c178]/80">
              {unlockedCount} / {hints.length} Clues Illuminated
            </p>
          </div>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-[#e3c178] transition-transform ${
            expanded ? 'rotate-180' : ''
          }`}
        />
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <p className="mt-3 text-xs italic text-[#e7d5b5]/75">
              {hintsEnabled
                ? 'Unroll clues progressively—Level 1 illuminates before Level 2, and Level 2 before Level 3.'
                : 'The Game Master has temporarily veiled the lantern.'}
            </p>

            {hintError && (
              <div
                role="alert"
                className="mt-3 border-l-2 border-[#b2343d] bg-[#72181f]/35 px-3 py-2 text-xs text-[#f7d2d5]"
              >
                {hintError}
              </div>
            )}

            <div className="mt-3.5 space-y-2.5">
              {hints.map((slot) => {
                const prevUnlocked =
                  slot.tier === 1 ||
                  hints.some((h) => h.tier === slot.tier - 1 && h.is_unlocked);
                const canUnlock =
                  hintsEnabled &&
                  !slot.is_unlocked &&
                  prevUnlocked &&
                  !slot.requires_gm_approval;

                return (
                  <div
                    key={slot.id}
                    id={`hint-tier-${slot.tier}`}
                    className={`border p-3 transition-colors ${
                      slot.is_unlocked
                        ? 'bg-[#0b1c26]/85 border-[#f6c46d]/50'
                        : 'bg-[#061017]/65 border-[#c49746]/22'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs uppercase tracking-[0.16em] text-[#f6c46d] font-semibold flex items-center gap-1.5">
                          {slot.is_unlocked ? (
                            <Unlock className="w-3.5 h-3.5 text-[#52c784]" />
                          ) : (
                            <Lock className="w-3.5 h-3.5 text-[#c49746]/65" />
                          )}
                          {slot.title}
                        </p>
                        <p className="text-xs text-[#e7d5b5]/60 mt-0.5">
                          {TIER_DESCRIPTION[slot.tier]}
                        </p>
                      </div>

                      {!slot.is_unlocked && (
                        <button
                          id={`unlock-hint-tier-${slot.tier}-btn`}
                          type="button"
                          disabled={!canUnlock || requestingTier !== null}
                          onClick={() => void handleUnlock(slot.tier)}
                          className="shrink-0 border border-[#c49746]/55 bg-[#24170e] hover:bg-[#382416] px-3 py-1.5 text-xs uppercase tracking-[0.12em] text-[#f4e2b0] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-[#f6c46d]" />
                          {requestingTier === slot.tier
                            ? 'Opening…'
                            : slot.requires_gm_approval
                              ? 'GM Lock'
                              : prevUnlocked
                                ? `Open L${slot.tier}`
                                : `Unlock L${slot.tier - 1} First`}
                        </button>
                      )}
                    </div>

                    {slot.is_unlocked && slot.content && (
                      <motion.p
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="mt-2.5 pt-2.5 border-t border-[#c49746]/25 text-[15px] italic leading-relaxed text-[#faf4e6]"
                      >
                        {slot.content}
                      </motion.p>
                    )}
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
