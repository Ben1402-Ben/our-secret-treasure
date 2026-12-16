import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CheckCircle2,
  Compass,
  Lock,
  Map as MapIcon,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { OrnamentalDivider } from '../vintage/OrnamentalDivider';
import { WaxSealEmblem } from '../vintage/WaxSealEmblem';
import { FinalInvitationCard } from '../game/FinalInvitationCard';
import {
  playBrassClick,
  playDiscoveryChord,
  playFragmentFanfare,
  playPaperRustle,
  playWrongChime,
} from '../../lib/sound';
import type {
  GameSession,
  InvitationContentPayload,
  MapFragment,
} from '../../types/database';

const SLOT_META = [
  { slot: 1, region: 'Western Harbor', crop: 'left center' },
  { slot: 2, region: 'Crescent Meridian', crop: 'center center' },
  { slot: 3, region: 'Eastern Sanctuary', crop: 'right center' },
] as const;

interface MapAssemblyModalProps {
  open: boolean;
  session: GameSession;
  fragments: MapFragment[];
  onRefresh: () => Promise<void>;
  onClose: () => void;
}

export function MapAssemblyModal({
  open,
  session,
  fragments,
  onRefresh,
  onClose,
}: MapAssemblyModalProps) {
  const [selectedFragmentNum, setSelectedFragmentNum] = useState<number | null>(
    null
  );
  const [busy, setBusy] = useState(false);
  const [unsealing, setUnsealing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sanctuaryNotice, setSanctuaryNotice] = useState<string | null>(null);
  const [invitation, setInvitation] = useState<InvitationContentPayload | null>(
    null
  );

  const collected = fragments.filter((f) => f.is_collected);
  const allCollected = collected.length === 3;
  const placedCount = fragments.filter(
    (f) => f.is_collected && f.placed_x !== null && f.placed_y !== null
  ).length;
  const isAssembled = session.final_map_assembled;
  const activeInvitation = session.invitation_unlocked ? invitation : null;
  const loadingInvitation =
    open && isAssembled && session.invitation_unlocked && !activeInvitation;

  // Automatically load already-unsealed invitation so Mie can revisit after refresh or re-login
  useEffect(() => {
    if (!open || !isAssembled || !session.invitation_unlocked) {
      return;
    }

    let active = true;
    (async () => {
      const { data, error } = await supabase
        .from('final_invitations')
        .select(
          'headline, date_time_label, venue_name, venue_address, dress_code, romantic_message, image_storage_path, is_released, invitation_mode'
        )
        .eq('session_id', session.id)
        .maybeSingle();

      if (!active) return;
      if (!error && data) {
        setInvitation(data as InvitationContentPayload);
      }
    })();

    return () => {
      active = false;
    };
  }, [open, isAssembled, session.invitation_unlocked, session.id]);

  async function handlePlaceInSlot(fragmentNum: number, slotNum: number) {
    if (busy || isAssembled) return;
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);

    const { data, error } = await supabase.rpc('place_map_fragment', {
      p_fragment_number: fragmentNum,
      p_slot_number: slotNum,
    });

    setBusy(false);
    if (error) {
      playWrongChime();
      setErrorMsg(error.message);
      return;
    }

    const res = data as { snapped?: boolean; message?: string } | null;
    if (res?.snapped) {
      playPaperRustle();
      playDiscoveryChord();
      setSelectedFragmentNum(null);
      setFeedback(
        res.message ?? 'The torn edges lock seamlessly together.'
      );
      await onRefresh();
    } else {
      playWrongChime();
      setFeedback(
        res?.message ?? 'Those parchment edges do not align with this slot.'
      );
    }
  }

  async function handleCompleteAssembly() {
    if (busy || isAssembled) return;
    setBusy(true);
    setErrorMsg(null);
    const { error } = await supabase.rpc('complete_map_assembly', {
      p_session_id: session.id,
    });
    setBusy(false);

    if (error) {
      playWrongChime();
      setErrorMsg(error.message);
      return;
    }

    playFragmentFanfare();
    setFeedback(
      'Three fragments aligned into one unbroken chart. The route to the Final Sanctuary illuminates!'
    );
    await onRefresh();
  }

  async function handleOpenSanctuary() {
    if (unsealing || !isAssembled) return;
    setUnsealing(true);
    setErrorMsg(null);
    setSanctuaryNotice(null);

    const { data, error } = await supabase.rpc('player_open_final_sanctuary', {
      p_session_id: session.id,
    });

    setUnsealing(false);
    if (error) {
      playWrongChime();
      setErrorMsg(error.message);
      return;
    }

    const res = data as {
      unlocked?: boolean;
      released?: boolean;
      message?: string;
      invitation?: InvitationContentPayload;
    } | null;

    if (res?.unlocked && res.invitation) {
      playFragmentFanfare();
      setInvitation(res.invitation);
      await onRefresh();
    } else {
      playPaperRustle();
      setSanctuaryNotice(
        res?.message ??
          'The chart is complete, and the Sanctuary seal now awaits the Cartographer’s final release.'
      );
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-[#040a0f]/90 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          id="map-assembly-modal"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl my-auto timber-dock border-2 border-[#c49746]/70 p-5 sm:p-7 relative"
          >
            <button
              type="button"
              onClick={() => {
                playBrassClick();
                onClose();
              }}
              aria-label="Close chart table"
              className="absolute top-4 right-4 p-1.5 text-[#e3c178] hover:text-[#faf4e6] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center">
              <p className="text-[11px] uppercase tracking-[0.28em] text-[#f6c46d]">
                Captain&apos;s Illuminated Chart Table
              </p>
              <h2 className="mt-1 text-2xl sm:text-3xl font-semibold text-[#faf4e6]">
                {isAssembled
                  ? activeInvitation
                    ? 'The Final Sanctuary — Unsealed'
                    : 'The Final Sanctuary'
                  : 'Assemble Our Secret Chart'}
              </h2>
              <p className="mt-1 text-sm italic text-[#e7d5b5]/80">
                {isAssembled
                  ? 'Three fragments. Three chapters. One forgotten destination.'
                  : 'Drag each recovered fragment into its matching parchment slot—or tap a fragment, then tap its slot.'}
              </p>
            </div>

            <OrnamentalDivider tone="gold" />

            {!allCollected ? (
              <div className="p-6 text-center text-sm italic text-[#f4e2b0]">
                <Lock className="w-6 h-6 mx-auto mb-2 text-[#e3c178]" />
                Collect all three map fragments across Islands I, II, and III to
                unlock the Chart Table.
              </div>
            ) : isAssembled ? (
              /* FINAL SANCTUARY VIEW — Sealed until server verifies eligibility + owner release */
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                className="space-y-5"
                id="sealed-final-sanctuary-view"
              >
                {activeInvitation ? (
                  <FinalInvitationCard invitation={activeInvitation} />
                ) : loadingInvitation ? (
                  <div className="p-8 text-center text-sm italic text-[#f4e2b0]">
                    Unsealing the Sanctuary invitation…
                  </div>
                ) : (
                  <>
                    <div className="relative border-2 border-[#f6c46d]/80 overflow-hidden shadow-[0_0_45px_rgba(246,196,109,0.28)]">
                      <img
                        src="/assets/treasure-map.jpg"
                        alt="Completed antique nautical treasure chart"
                        className="w-full h-56 sm:h-72 object-cover sepia-photo"
                      />
                      {/* Illuminated Golden Route Toward Final Sanctuary */}
                      <svg
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                        className="absolute inset-0 w-full h-full pointer-events-none"
                        aria-hidden="true"
                      >
                        <path
                          d="M 14 70 Q 34 45, 52 52 T 84 34"
                          fill="none"
                          stroke="#f6c46d"
                          strokeWidth="1.2"
                          strokeDasharray="2.5 1.5"
                        />
                      </svg>
                      <div className="absolute right-[12%] top-[26%] flex flex-col items-center">
                        <span className="w-10 h-10 rounded-full bg-[#72181f] border-2 border-[#f6c46d] flex items-center justify-center text-[#faf4e6] shadow-[0_0_24px_rgba(246,196,109,0.85)]">
                          <Lock className="w-4 h-4" />
                        </span>
                        <span className="mt-1 bg-[#061017]/90 border border-[#f6c46d]/60 px-2 py-0.5 text-[10px] uppercase tracking-[0.2em] text-[#f4e2b0]">
                          Final Sanctuary • Sealed
                        </span>
                      </div>
                    </div>

                    <div className="parchment-sheet brass-double-frame p-5 sm:p-6 text-center">
                      <div className="relative z-10 flex flex-col items-center">
                        <WaxSealEmblem size="sm" />
                        <p className="mt-3 text-[16px] sm:text-[17px] italic text-[#261b11] leading-relaxed max-w-lg">
                          “Three fragments. Three chapters. One forgotten
                          destination. The chart is complete, and the sovereign
                          seal now waits for your hand.”
                        </p>

                        <button
                          id="unseal-sanctuary-btn"
                          type="button"
                          disabled={unsealing}
                          onClick={() => void handleOpenSanctuary()}
                          className="mt-4 btn-brass rounded-sm py-3 px-6 font-display text-sm sm:text-base font-bold uppercase tracking-[0.14em] inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                        >
                          <Unlock className="w-4 h-4" />
                          <span>
                            {unsealing
                              ? 'Breaking Sovereign Wax Seal…'
                              : 'Break the Sovereign Wax Seal'}
                          </span>
                        </button>

                        {sanctuaryNotice && (
                          <p
                            id="sanctuary-awaiting-release-note"
                            className="mt-3 text-xs sm:text-sm italic text-[#72181f] font-medium max-w-md"
                          >
                            {sanctuaryNotice}
                          </p>
                        )}

                        {errorMsg && (
                          <p
                            role="alert"
                            className="mt-3 text-xs sm:text-sm text-[#72181f] font-semibold"
                          >
                            {errorMsg}
                          </p>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </motion.div>
            ) : (
              /* INTERACTIVE 3-SLOT CHART ASSEMBLY WORKBENCH */
              <div className="space-y-5">
                {/* 3 Target Chart Slots */}
                <div className="grid grid-cols-3 gap-2 sm:gap-3 bg-[#061017]/80 p-3 sm:p-4 border border-[#c49746]/45">
                  {SLOT_META.map(({ slot, region, crop }) => {
                    const placedFrag = fragments.find(
                      (f) =>
                        f.fragment_number === slot &&
                        f.placed_x !== null &&
                        f.placed_y !== null
                    );

                    return (
                      <div
                        key={slot}
                        id={`assembly-slot-${slot}`}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          const raw = e.dataTransfer.getData('text/plain');
                          const num = Number(raw);
                          if (num >= 1 && num <= 3) {
                            void handlePlaceInSlot(num, slot);
                          }
                        }}
                        onClick={() => {
                          if (!placedFrag && selectedFragmentNum !== null) {
                            void handlePlaceInSlot(selectedFragmentNum, slot);
                          }
                        }}
                        className={`relative min-h-[150px] sm:min-h-[190px] border-2 transition-all flex flex-col items-center justify-center p-2 text-center ${
                          placedFrag
                            ? 'border-[#f6c46d] bg-[#173327]/50 shadow-[0_0_24px_rgba(246,196,109,0.25)]'
                            : selectedFragmentNum !== null
                              ? 'border-dashed border-[#f6c46d] bg-[#24170e]/75 cursor-pointer hover:bg-[#382416]'
                              : 'border-dashed border-[#c49746]/45 bg-[#0b1c26]/70'
                        }`}
                      >
                        {placedFrag ? (
                          <motion.div
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            className="w-full h-full flex flex-col items-center"
                          >
                            <img
                              src="/assets/treasure-map.jpg"
                              alt={placedFrag.title}
                              className="w-full h-28 sm:h-36 object-cover sepia-photo border border-[#f6c46d]/70"
                              style={{ objectPosition: crop }}
                            />
                            <span className="mt-2 inline-flex items-center gap-1 text-[11px] text-[#52c784] font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Aligned
                            </span>
                          </motion.div>
                        ) : (
                          <div className="space-y-1.5">
                            <MapIcon className="w-5 h-5 mx-auto text-[#c49746]/70" />
                            <p className="font-mono text-[11px] uppercase text-[#e3c178]">
                              Slot 0{slot}
                            </p>
                            <p className="text-xs italic text-[#e7d5b5]/70">
                              {region}
                            </p>
                            {selectedFragmentNum !== null && (
                              <span className="inline-block mt-1 text-[10px] uppercase tracking-wider px-2 py-0.5 bg-[#72181f] text-[#faf4e6]">
                                Tap to Place Piece 0{selectedFragmentNum}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Unplaced Fragments Tray (Draggable + Tap-to-Select) */}
                {placedCount < 3 && (
                  <div>
                    <p className="text-xs uppercase tracking-[0.2em] text-[#e3c178] mb-2.5 text-center">
                      Select or Drag a Fragment ({placedCount}/3 Aligned)
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {fragments
                        .filter((f) => f.placed_x === null)
                        .map((frag) => {
                          const isSelected =
                            selectedFragmentNum === frag.fragment_number;
                          const crop =
                            SLOT_META[frag.fragment_number - 1]?.crop ??
                            'center center';
                          return (
                            <button
                              key={frag.id}
                              id={`assembly-fragment-${frag.fragment_number}`}
                              type="button"
                              draggable
                              onDragStart={(e) => {
                                e.dataTransfer.setData(
                                  'text/plain',
                                  String(frag.fragment_number)
                                );
                                setSelectedFragmentNum(frag.fragment_number);
                              }}
                              onClick={() => {
                                playBrassClick();
                                setSelectedFragmentNum((prev) =>
                                  prev === frag.fragment_number
                                    ? null
                                    : frag.fragment_number
                                );
                              }}
                              className={`p-3 border-2 text-left flex items-center gap-3 cursor-pointer transition-all ${
                                isSelected
                                  ? 'border-[#f6c46d] bg-[#382416] ring-2 ring-[#f6c46d]/40'
                                  : 'border-[#c49746]/45 bg-[#160e08]/85 hover:border-[#e3c178]'
                              }`}
                            >
                              <img
                                src="/assets/treasure-map.jpg"
                                alt={frag.title}
                                className="w-12 h-12 object-cover sepia-photo border border-[#c49746]/60 shrink-0"
                                style={{ objectPosition: crop }}
                              />
                              <div className="min-w-0">
                                <p className="font-mono text-[10px] uppercase text-[#f6c46d]">
                                  Piece 0{frag.fragment_number}
                                </p>
                                <p className="text-xs font-semibold text-[#faf4e6] line-clamp-2">
                                  {frag.title}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}

                {feedback && (
                  <div className="border-l-2 border-[#f6c46d] bg-[#0b1c26]/90 px-4 py-2.5 text-sm italic text-[#f4e2b0]">
                    {feedback}
                  </div>
                )}

                {errorMsg && (
                  <div
                    role="alert"
                    className="border-l-2 border-[#b2343d] bg-[#72181f]/35 px-4 py-2.5 text-sm text-[#f7d2d5]"
                  >
                    {errorMsg}
                  </div>
                )}

                {placedCount === 3 && (
                  <button
                    id="complete-map-assembly-btn"
                    type="button"
                    disabled={busy}
                    onClick={() => void handleCompleteAssembly()}
                    className="btn-brass w-full rounded-sm py-3.5 px-5 font-display text-base sm:text-lg font-bold uppercase tracking-[0.14em] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <Sparkles className="w-5 h-5" />
                    <span>
                      {busy
                        ? 'Illuminating the Complete Chart…'
                        : 'Illuminate Complete Chart & Reveal Route'}
                    </span>
                    <Compass className="w-5 h-5" />
                  </button>
                )}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
