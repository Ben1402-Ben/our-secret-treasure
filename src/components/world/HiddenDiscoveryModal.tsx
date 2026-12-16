import { motion, AnimatePresence } from 'framer-motion';
import {
  Camera,
  Feather,
  Music,
  ScrollText,
  Sparkles,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import { OrnamentalDivider } from '../vintage/OrnamentalDivider';
import { WaxSealEmblem } from '../vintage/WaxSealEmblem';
import { playDiscoveryChord } from '../../lib/sound';
import type { DiscoveryBeacon, DiscoveryType } from '../../types/database';

const TYPE_META: Record<
  DiscoveryType,
  { label: string; icon: typeof Feather }
> = {
  OLD_LETTER: { label: 'The Old Letter', icon: Feather },
  FORGOTTEN_PHOTO: { label: 'The Forgotten Photograph', icon: Camera },
  BOTTLE_MESSAGE: { label: 'The Bottle Message', icon: ScrollText },
  SECRET_CHEST: { label: 'The Secret Chest', icon: Music },
  GOLDEN_STAR: { label: 'The Golden Star', icon: Star },
};

interface HiddenDiscoveryModalProps {
  artifact: DiscoveryBeacon | null;
  onClose: () => void;
}

export function HiddenDiscoveryModal({
  artifact,
  onClose,
}: HiddenDiscoveryModalProps) {
  const meta = artifact ? TYPE_META[artifact.discovery_type] : null;
  const Icon = meta?.icon ?? Sparkles;

  return (
    <AnimatePresence>
      {artifact && meta && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-[#040a0f]/86 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          id="hidden-discovery-modal"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="parchment-sheet brass-double-frame max-w-md w-full p-6 sm:p-8 relative"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close hidden discovery"
              className="absolute top-4 right-4 z-20 p-1.5 text-[#5e4314] hover:text-[#1a1109] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="relative z-10 text-center flex flex-col items-center">
              <div className="w-12 h-12 rounded-full bg-[#72181f]/15 border border-[#72181f]/45 text-[#72181f] flex items-center justify-center">
                <Icon className="w-5 h-5" />
              </div>

              <p className="mt-3 text-[11px] uppercase tracking-[0.26em] text-[#785720] font-semibold">
                Hidden Keepsake Discovered • {meta.label}
              </p>

              <h2 className="mt-1 text-2xl sm:text-3xl font-semibold text-[#261b11]">
                {artifact.title ?? meta.label}
              </h2>

              {artifact.memory_date && (
                <p className="mt-0.5 text-xs italic text-[#72583f]">
                  {artifact.memory_date}
                </p>
              )}

              <OrnamentalDivider tone="ink" className="w-full" />

              {artifact.discovery_type === 'FORGOTTEN_PHOTO' && (
                <figure className="mb-4 w-full bg-[#faf4e6] p-2 pb-3 border border-[#9f7730]/45 shadow-md -rotate-1">
                  <img
                    src="/assets/sepia-keepsake.jpg"
                    alt={artifact.title ?? 'Forgotten photograph keepsake'}
                    className="w-full h-44 object-cover sepia-photo"
                  />
                  <figcaption className="mt-1.5 text-[11px] italic text-[#5e4314]">
                    Demo Archival Keepsake • Replace via Private Storage in Phase 4
                  </figcaption>
                </figure>
              )}

              {artifact.discovery_type === 'SECRET_CHEST' && (
                <button
                  type="button"
                  onClick={() => playDiscoveryChord()}
                  className="mb-4 timber-dock rounded-full px-4 py-2 text-xs uppercase tracking-[0.16em] text-[#f4e2b0] inline-flex items-center gap-2 cursor-pointer"
                >
                  <Volume2 className="w-4 h-4 text-[#f6c46d]" />
                  Play Acoustic Keepsake Chime
                </button>
              )}

              {artifact.discovery_type === 'OLD_LETTER' && (
                <div className="mb-3">
                  <WaxSealEmblem size="sm" />
                </div>
              )}

              <p className="text-[16px] italic leading-relaxed text-[#352619] text-left w-full">
                {artifact.story_body}
              </p>

              <p className="mt-4 text-[11px] text-[#72583f] border-t border-[#8f6d2e]/25 pt-3 w-full">
                Recorded permanently in your Captain&apos;s Journal and Leather Satchel.
              </p>

              <button
                id="close-hidden-discovery-btn"
                type="button"
                onClick={onClose}
                className="btn-wax mt-4 w-full rounded-sm py-3 px-5 font-display text-base font-semibold uppercase tracking-[0.14em] cursor-pointer"
              >
                Keep in Satchel
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
