import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Feather, Image as ImageIcon, Lock } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type { TrialReward } from '../../types/database';

interface PirateRewardFrameProps {
  reward: TrialReward;
  /** Optional pre-resolved image URL for Content Studio preview */
  previewImageUrl?: string | null;
}

/**
 * Weathered Pirate-Style Wooden Frame for per-trial private rewards (Letter or Picture).
 * Private pictures are fetched via short-lived Supabase Storage signed URLs and are
 * strictly guarded by PostgreSQL Storage RLS until Mie solves the trial.
 */
export function PirateRewardFrame({
  reward,
  previewImageUrl,
}: PirateRewardFrameProps) {
  const [signedUrl, setSignedUrl] = useState<string | null>(
    previewImageUrl ?? null
  );
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    if (reward.reward_type !== 'image' || !reward.reward_image_path) {
      return;
    }
    if (previewImageUrl) {
      return;
    }
    let active = true;
    (async () => {
      const { data, error } = await supabase.storage
        .from('memories')
        .createSignedUrl(reward.reward_image_path!, 300);
      if (!active) return;
      if (error || !data?.signedUrl) {
        setImgError(true);
      } else {
        setSignedUrl(data.signedUrl);
        setImgError(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [reward.reward_type, reward.reward_image_path, previewImageUrl]);

  if (reward.reward_type === 'none') return null;

  const resolvedUrl = previewImageUrl ?? signedUrl;

  return (
    <motion.section
      id="pirate-trial-reward-frame"
      data-reward-type={reward.reward_type}
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="mt-5 relative rounded-sm p-[14px] shadow-[0_22px_50px_rgba(0,0,0,0.82)]"
      style={{
        background:
          'linear-gradient(135deg, #3c2414 0%, #24140a 32%, #4a2e19 56%, #201208 82%, #3a2313 100%)',
        border: '2px solid #7d592a',
        boxShadow:
          'inset 0 0 0 2px rgba(18, 9, 4, 0.85), inset 0 0 24px rgba(0, 0, 0, 0.78), 0 22px 50px rgba(0, 0, 0, 0.8)',
      }}
    >
      {/* Weathered Brass Corner Brackets & Rivets */}
      {[
        'top-1.5 left-1.5',
        'top-1.5 right-1.5',
        'bottom-1.5 left-1.5',
        'bottom-1.5 right-1.5',
      ].map((pos) => (
        <span
          key={pos}
          aria-hidden="true"
          className={`absolute ${pos} w-3 h-3 rounded-full bg-gradient-to-br from-[#e7c479] to-[#7a541f] border border-[#2b180a] shadow`}
        />
      ))}

      {/* Inner Carved Timber Groove */}
      <div className="relative border border-[#c89e4f]/55 bg-[#120b06] p-4 sm:p-6">
        <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-[#c89e4f]/30">
          <div className="flex items-center gap-2 text-[#e8c376]">
            {reward.reward_type === 'letter' ? (
              <Feather className="w-4 h-4" />
            ) : (
              <ImageIcon className="w-4 h-4" />
            )}
            <span className="text-[11px] uppercase tracking-[0.26em] font-semibold">
              {reward.reward_type === 'letter'
                ? 'Unsealed Keepsake Letter'
                : 'Unsealed Keepsake Photograph'}
            </span>
          </div>
          <img
            src="/assets/wax-seal.jpg"
            alt="Crimson wax seal"
            className="w-7 h-7 rounded-full object-cover border border-[#e8c376]/70"
          />
        </div>

        <h4 className="font-display text-2xl font-semibold text-[#f6e7c6] text-center">
          {reward.reward_title}
        </h4>

        {reward.reward_type === 'letter' ? (
          <div className="mt-4 parchment-sheet p-5 sm:p-6 text-left border border-[#8e6b35]/60 shadow-inner">
            <p className="whitespace-pre-line font-serif text-[15px] sm:text-base leading-relaxed text-[#291b0f] italic">
              {reward.reward_letter_body}
            </p>
          </div>
        ) : (
          <div className="mt-4">
            {resolvedUrl && !imgError ? (
              <div className="relative overflow-hidden border-4 border-[#e8d6b3] bg-[#1a120b] shadow-[0_12px_28px_rgba(0,0,0,0.75)]">
                <img
                  id="pirate-reward-image"
                  src={resolvedUrl}
                  alt={reward.reward_title}
                  className="w-full max-h-[380px] object-cover block"
                />
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    boxShadow: 'inset 0 0 40px rgba(24, 14, 6, 0.55)',
                  }}
                />
              </div>
            ) : (
              <div className="rounded border border-[#c89e4f]/30 bg-[#1a110a] p-8 text-center text-xs text-[#d6be92] flex flex-col items-center gap-2">
                <Lock className="w-5 h-5 text-[#d4ae60]" />
                <span>
                  {imgError
                    ? 'Private keepsake photograph could not be loaded.'
                    : 'Unsealing private keepsake photograph…'}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </motion.section>
  );
}
