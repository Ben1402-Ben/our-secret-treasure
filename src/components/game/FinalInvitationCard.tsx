import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Calendar, Compass, Lock, MapPin, Sparkles } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { WaxSealEmblem } from '../vintage/WaxSealEmblem';
import type { InvitationContentPayload } from '../../types/database';

interface FinalInvitationCardProps {
  invitation: InvitationContentPayload;
  /** True when rendered inside Owner Content Studio Preview (never unlocks for Mie) */
  previewMode?: boolean;
  /** Optional pre-resolved signed or blob image URL for Studio Preview */
  previewImageUrl?: string | null;
}

/**
 * Wax-sealed private invitation presented inside the weathered pirate-style wooden frame.
 * Reused identically for Mie's Final Sanctuary reveal and Owner Content Studio preview.
 */
export function FinalInvitationCard({
  invitation,
  previewMode = false,
  previewImageUrl,
}: FinalInvitationCardProps) {
  const [signedUrl, setSignedUrl] = useState<string | null>(
    previewImageUrl ?? null
  );
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    const path = invitation.image_storage_path;
    if (!path || previewImageUrl) {
      return;
    }
    let active = true;
    (async () => {
      const { data, error } = await supabase.storage
        .from('memories')
        .createSignedUrl(path, 300);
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
  }, [invitation.image_storage_path, previewImageUrl]);

  const resolvedUrl = invitation.image_storage_path
    ? previewImageUrl ?? signedUrl
    : null;
  const isDemo = (invitation.invitation_mode ?? 'demo') === 'demo';

  return (
    <motion.section
      id={previewMode ? 'studio-invitation-preview-card' : 'final-invitation-card'}
      data-invitation-mode={invitation.invitation_mode ?? 'demo'}
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="relative rounded-sm p-[14px] sm:p-[18px] shadow-[0_24px_60px_rgba(0,0,0,0.85)]"
      style={{
        background:
          'linear-gradient(135deg, #3c2414 0%, #24140a 32%, #4a2e19 56%, #201208 82%, #3a2313 100%)',
        border: '2px solid #966c31',
        boxShadow:
          'inset 0 0 0 2px rgba(18, 9, 4, 0.85), inset 0 0 28px rgba(0, 0, 0, 0.78), 0 24px 60px rgba(0, 0, 0, 0.82)',
      }}
    >
      {/* Weathered Brass Corner Rivets */}
      {[
        'top-2 left-2',
        'top-2 right-2',
        'bottom-2 left-2',
        'bottom-2 right-2',
      ].map((pos) => (
        <span
          key={pos}
          aria-hidden="true"
          className={`absolute ${pos} w-3 h-3 rounded-full bg-gradient-to-br from-[#efd18a] to-[#7a541f] border border-[#2b180a] shadow`}
        />
      ))}

      <div className="relative border border-[#d6ae60]/60 bg-[#120b06] p-4 sm:p-6 space-y-5">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#c89e4f]/30">
          <div className="flex items-center gap-2 text-[#f0cb7d]">
            <Compass className="w-4 h-4 shrink-0" />
            <span className="text-[11px] uppercase tracking-[0.26em] font-semibold">
              {previewMode
                ? 'Owner Preview — Private Sanctuary Invitation'
                : 'Unsealed Sanctuary Invitation'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {isDemo && (
              <span className="px-2 py-0.5 text-[10px] uppercase tracking-[0.18em] bg-[#72181f]/80 border border-[#f6c46d]/50 text-[#f9e5b4]">
                Fictional Demo
              </span>
            )}
            <img
              src="/assets/wax-seal.jpg"
              alt="Sovereign crimson wax seal"
              className="w-7 h-7 rounded-full object-cover border border-[#e8c376]/75"
            />
          </div>
        </div>

        {/* Parchment Letter Sheet */}
        <div className="parchment-sheet brass-double-frame p-5 sm:p-7 text-[#261a0e]">
          <div className="relative z-10 flex flex-col items-center text-center">
            <WaxSealEmblem size="sm" />
            <p className="mt-3 text-[11px] uppercase tracking-[0.28em] text-[#72181f] font-semibold">
              Beyond the Eastern Horizon
            </p>
            <h3 className="mt-1.5 font-display text-2xl sm:text-3xl font-semibold text-[#23160b] leading-tight">
              {invitation.headline}
            </h3>

            {/* Romantic Message */}
            <p className="mt-4 whitespace-pre-line font-serif text-[15px] sm:text-base leading-relaxed text-[#2c1e12] italic max-w-xl text-left">
              {invitation.romantic_message}
            </p>

            {/* Rendezvous Details Grid */}
            <div className="mt-6 w-full max-w-xl grid grid-cols-1 sm:grid-cols-2 gap-3 text-left border-t border-b border-[#8e6b35]/40 py-4">
              <div className="flex items-start gap-2.5">
                <Calendar className="w-4 h-4 text-[#72181f] mt-0.5 shrink-0" />
                <div>
                  <p className="text-[10px] uppercase tracking-[0.2em] text-[#6d4e25] font-semibold">
                    When We Meet
                  </p>
                  <p className="text-sm font-semibold text-[#23160b]">
                    {invitation.date_time_label}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#72181f] mt-0.5 shrink-0" />
                <div>
                  <p className="text-[10px] uppercase tracking-[0.2em] text-[#6d4e25] font-semibold">
                    The Sanctuary Place
                  </p>
                  <p className="text-sm font-semibold text-[#23160b]">
                    {invitation.venue_name}
                  </p>
                  {invitation.venue_address && (
                    <p className="text-xs italic text-[#4a3520] mt-0.5">
                      {invitation.venue_address}
                    </p>
                  )}
                </div>
              </div>

              {invitation.dress_code && (
                <div className="sm:col-span-2 flex items-start gap-2.5 pt-1">
                  <Sparkles className="w-4 h-4 text-[#72181f] mt-0.5 shrink-0" />
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.2em] text-[#6d4e25] font-semibold">
                      Evening Attire
                    </p>
                    <p className="text-sm text-[#2c1e12]">
                      {invitation.dress_code}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Optional Attached Private Keepsake Picture */}
        {invitation.image_storage_path && (
          <div>
            {resolvedUrl && !imgError ? (
              <div className="relative overflow-hidden border-4 border-[#e8d6b3] bg-[#1a120b] shadow-[0_12px_28px_rgba(0,0,0,0.75)]">
                <img
                  id={
                    previewMode
                      ? 'studio-invitation-preview-image'
                      : 'final-invitation-image'
                  }
                  src={resolvedUrl}
                  alt={invitation.headline}
                  className="w-full max-h-[340px] object-cover block"
                />
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    boxShadow: 'inset 0 0 40px rgba(24, 14, 6, 0.55)',
                  }}
                />
              </div>
            ) : (
              <div className="rounded border border-[#c89e4f]/30 bg-[#1a110a] p-6 text-center text-xs text-[#d6be92] flex flex-col items-center gap-2">
                <Lock className="w-5 h-5 text-[#d4ae60]" />
                <span>
                  {imgError
                    ? 'Private invitation photograph could not be loaded.'
                    : 'Unsealing private invitation photograph…'}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </motion.section>
  );
}
