import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  CheckCircle2,
  Compass,
  Lock,
  Sparkles,
} from 'lucide-react';
import { useGameRealtime } from '../hooks/useGameRealtime';
import { supabase } from '../lib/supabase';
import { BrassCompassBadge } from '../components/vintage/BrassCompassBadge';
import { AtmosphereLayer } from '../components/world/AtmosphereLayer';
import { PuzzleRenderer } from '../components/game/PuzzleRenderer';
import { ProgressiveHintsPanel } from '../components/game/ProgressiveHintsPanel';
import { FragmentAwardModal } from '../components/game/FragmentAwardModal';
import {
  playBrassClick,
  playDiscoveryChord,
  playWrongChime,
} from '../lib/sound';
import type {
  AwardedFragment,
  CraftingActionPayload,
  PuzzleWorkspaceData,
  SubmitAnswerResponse,
} from '../types/database';

export function ChapterPlayPage() {
  const { chapterNumber: rawChapterNum } = useParams<{
    chapterNumber: string;
  }>();
  const navigate = useNavigate();
  const chapterNumber = Number(rawChapterNum ?? 1);

  const { session, chapters, puzzles, loading, refresh } =
    useGameRealtime('player');

  const chapter = useMemo(
    () => chapters.find((c) => c.chapter_number === chapterNumber) ?? null,
    [chapters, chapterNumber]
  );

  const chapterPuzzles = useMemo(
    () =>
      puzzles
        .filter((p) => p.chapter_id === chapter?.id && p.is_active)
        .sort((a, b) => a.order_in_chapter - b.order_in_chapter),
    [puzzles, chapter?.id]
  );

  const [selectedPuzzleId, setSelectedPuzzleId] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<PuzzleWorkspaceData | null>(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<SubmitAnswerResponse | null>(
    null
  );

  const [awardedFragment, setAwardedFragment] =
    useState<AwardedFragment | null>(null);
  const [nextUnlockedChapter, setNextUnlockedChapter] = useState<number | null>(
    null
  );
  const [expeditionDone, setExpeditionDone] = useState(false);

  const resolvedPuzzleId = useMemo(() => {
    if (
      selectedPuzzleId &&
      chapterPuzzles.some(
        (p) => p.id === selectedPuzzleId && p.status !== 'locked'
      )
    ) {
      return selectedPuzzleId;
    }
    const active = chapterPuzzles.find((p) => p.status === 'active');
    if (active) return active.id;
    const firstUnlocked = chapterPuzzles.find((p) => p.status !== 'locked');
    return firstUnlocked?.id ?? null;
  }, [chapterPuzzles, selectedPuzzleId]);

  const loadWorkspace = useCallback(
    async (puzzleId: string, showSpinner = false) => {
      if (showSpinner) {
        setWorkspaceLoading(true);
      }
      setWorkspaceError(null);
      const { data, error } = await supabase.rpc(
        'player_get_puzzle_workspace',
        { p_puzzle_id: puzzleId }
      );

      if (error || !data) {
        setWorkspace(null);
        setWorkspaceError(
          error?.message ?? 'This trial is locked or unavailable.'
        );
      } else {
        setWorkspace(data as PuzzleWorkspaceData);
      }
      setWorkspaceLoading(false);
    },
    []
  );

  const chapterId = chapter?.id ?? null;
  const chapterStatus = chapter?.status ?? null;

  useEffect(() => {
    if (!resolvedPuzzleId || !chapterId || chapterStatus === 'locked') {
      return;
    }
    let cancelled = false;
    (async () => {
      if (!cancelled) {
        await loadWorkspace(resolvedPuzzleId, true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [resolvedPuzzleId, chapterId, chapterStatus, loadWorkspace]);

  async function handleSubmitAnswer(payload: {
    textAnswer?: string;
    optionId?: string;
    timelineOrder?: string[];
    craftingAction?: CraftingActionPayload;
  }) {
    if (!resolvedPuzzleId) return;
    setSubmitting(true);
    setSubmitError(null);

    const { data, error } = await supabase.rpc('submit_puzzle_answer', {
      p_puzzle_id: resolvedPuzzleId,
      p_text_answer: payload.textAnswer ?? null,
      p_option_id: payload.optionId ?? null,
      p_timeline_order: payload.timelineOrder ?? null,
      p_crafting_action: payload.craftingAction ?? null,
    });

    setSubmitting(false);

    if (error || !data) {
      playWrongChime();
      setSubmitError(
        error?.message ?? 'Unable to verify answer with the archive.'
      );
      return;
    }

    const res = data as SubmitAnswerResponse;
    setLastResult(res);

    if (res.is_correct) {
      // Keep the solved trial visible so the player enjoys the discovery banner and advances via CTA or waypoint
      setSelectedPuzzleId(resolvedPuzzleId);
      if (!res.awarded_fragment) {
        playDiscoveryChord();
      }
    } else {
      playWrongChime();
    }

    await refresh();
    await loadWorkspace(resolvedPuzzleId);

    if (res.is_correct && res.awarded_fragment) {
      setAwardedFragment(res.awarded_fragment);
      setNextUnlockedChapter(res.unlocked_chapter_number ?? null);
      setExpeditionDone(Boolean(res.expedition_completed));
    }
  }

  async function handleRequestHint(tier: 1 | 2 | 3) {
    if (!resolvedPuzzleId) return;
    const { error } = await supabase.rpc('request_puzzle_hint', {
      p_puzzle_id: resolvedPuzzleId,
      p_tier: tier,
    });
    if (error) {
      throw new Error(error.message);
    }
    await loadWorkspace(resolvedPuzzleId);
    await refresh();
  }

  function handleSelectTrial(puzzleId: string) {
    playBrassClick();
    setSelectedPuzzleId(puzzleId);
    setLastResult(null);
    setSubmitError(null);
  }

  function handleAdvance() {
    if (!chapter) return;
    playBrassClick();
    const nextInChapter = chapterPuzzles.find(
      (p) => p.status === 'active' && p.id !== resolvedPuzzleId
    );
    if (nextInChapter) {
      handleSelectTrial(nextInChapter.id);
      return;
    }
    if (chapter.chapter_number < 3) {
      const nextCh = chapters.find(
        (c) => c.chapter_number === chapter.chapter_number + 1
      );
      if (nextCh && nextCh.status !== 'locked') {
        setSelectedPuzzleId(null);
        setLastResult(null);
        setSubmitError(null);
        navigate(`/expedition/chapter/${nextCh.chapter_number}`);
        return;
      }
    }
    navigate('/expedition');
  }

  if (loading) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center px-6 bg-[#061017]">
        <BrassCompassBadge size="md" bearing={32} />
        <p className="mt-5 font-display text-2xl text-[#e3c178]">
          Approaching Island Shore…
        </p>
      </div>
    );
  }

  if (!chapter || chapter.status === 'locked' || session?.status === 'sealed') {
    return (
      <div className="min-h-dvh relative flex items-center justify-center px-4 py-10 overflow-hidden">
        <div
          className="fixed inset-0 bg-cover bg-center opacity-40"
          style={{ backgroundImage: 'url(/assets/island-cove.jpg)' }}
          aria-hidden="true"
        />
        <div className="relative z-10 parchment-sheet brass-double-frame max-w-md w-full p-7 text-center">
          <div className="w-12 h-12 rounded-full bg-[#72181f]/15 border border-[#72181f]/40 text-[#72181f] flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <h1
            id="chapter-locked-heading"
            className="mt-4 text-2xl font-semibold text-[#261b11]"
          >
            Chapter Sealed
          </h1>
          <p className="mt-2 text-[15px] italic text-[#493624] leading-relaxed">
            Thick sea fog guards these waters. Complete the preceding
            island&apos;s trials to clear the mist.
          </p>
          <Link
            to="/expedition"
            className="btn-wax mt-5 inline-flex items-center justify-center gap-2 rounded-sm px-5 py-3 font-display text-base font-semibold uppercase tracking-[0.14em]"
          >
            <ArrowLeft className="w-4 h-4" />
            Return to World Chart
          </Link>
        </div>
      </div>
    );
  }

  const solvedInChapter = chapterPuzzles.filter(
    (p) => p.status === 'solved'
  ).length;
  const nextActiveInChapter = chapterPuzzles.find(
    (p) => p.status === 'active' && p.id !== resolvedPuzzleId
  );
  const nextChapterUnlocked = chapters.find(
    (c) =>
      c.chapter_number === chapter.chapter_number + 1 && c.status !== 'locked'
  );
  const hasNextStep = Boolean(
    nextActiveInChapter ||
      nextChapterUnlocked ||
      session?.status === 'completed'
  );
  const nextLabel = nextActiveInChapter
    ? `Continue to Trial ${nextActiveInChapter.order_in_chapter}`
    : nextChapterUnlocked
      ? `Sail to Island ${nextChapterUnlocked.roman_numeral}`
      : 'Return to World Chart';

  return (
    <div className="min-h-dvh relative pb-14 overflow-x-hidden">
      {/* Full-Bleed Twilight Harbor Cove Backdrop */}
      <div
        className="fixed inset-0 bg-cover bg-center"
        style={{ backgroundImage: 'url(/assets/island-cove.jpg)' }}
        aria-hidden="true"
      />
      <div
        className="fixed inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(6,16,23,0.72) 0%, rgba(6,16,23,0.58) 38%, rgba(6,16,23,0.92) 100%)',
        }}
        aria-hidden="true"
      />

      <AtmosphereLayer variant="cove" />

      {/* Minimal Floating Nautical Top Bar */}
      <header className="relative z-20 max-w-2xl mx-auto px-4 pt-4 flex items-center justify-between gap-3">
        <Link
          id="back-to-expedition-link"
          to="/expedition"
          onClick={() => playBrassClick()}
          className="timber-dock rounded-full px-3.5 py-2 text-xs uppercase tracking-[0.14em] text-[#f4e2b0] inline-flex items-center gap-1.5 hover:border-[#f6c46d] whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span className="sm:hidden">Chart</span>
          <span className="hidden sm:inline">World Chart</span>
        </Link>

        <div className="text-right min-w-0">
          <p className="text-[10px] uppercase tracking-[0.26em] text-[#f6c46d] drop-shadow">
            Island {chapter.roman_numeral} • {solvedInChapter}/
            {chapterPuzzles.length} Unsealed
          </p>
          <h1 className="text-lg sm:text-xl font-semibold text-[#faf4e6] truncate drop-shadow">
            {chapter.title}
          </h1>
        </div>
      </header>

      <main className="relative z-10 max-w-2xl mx-auto px-4 pt-4 space-y-5">
        {session?.status === 'paused' && (
          <div
            role="alert"
            className="bg-[#24170e]/90 border border-[#e59e40]/60 px-4 py-3 text-sm italic text-[#f4e2b0]"
          >
            The Game Master has paused the expedition. Answer submissions will
            resume once unpaused.
          </div>
        )}

        {/* Waypoint Trail Along the Island Shore (Replaces SaaS Tab Grid) */}
        <section className="text-center">
          <p className="text-sm italic text-[#f4e2b0]/90 drop-shadow max-w-lg mx-auto">
            {chapter.epigraph}
          </p>

          <div
            className="mt-4 relative flex items-center justify-between max-w-sm mx-auto px-2"
            role="tablist"
            aria-label="Island Waypoints"
          >
            {/* Connecting Brass Trail Line */}
            <div
              className="absolute left-7 right-7 top-1/2 -translate-y-1/2 h-px border-t border-dashed border-[#c49746]/55 pointer-events-none"
              aria-hidden="true"
            />

            {chapterPuzzles.map((p) => {
              const isSelected = p.id === resolvedPuzzleId;
              const isLocked = p.status === 'locked';
              const isSolved = p.status === 'solved';

              return (
                <button
                  key={p.id}
                  id={`trial-tab-${p.order_in_chapter}`}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  disabled={isLocked}
                  onClick={() => handleSelectTrial(p.id)}
                  className="relative z-10 flex flex-col items-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed group"
                >
                  <span
                    className={`w-10 h-10 rounded-full border-2 flex items-center justify-center transition-all shadow-[0_6px_16px_rgba(0,0,0,0.75)] ${
                      isSelected
                        ? 'bg-[#72181f] border-[#f6c46d] text-[#faf4e6] scale-110 ring-4 ring-[#f6c46d]/25'
                        : isSolved
                          ? 'bg-[#173327] border-[#f4e2b0]/85 text-[#52c784]'
                          : 'bg-[#0b1c26]/90 border-[#c49746]/45 text-[#e3c178]'
                    }`}
                  >
                    {isLocked ? (
                      <Lock className="w-3.5 h-3.5" />
                    ) : isSolved ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#f4e2b0] drop-shadow">
                    {p.order_in_chapter}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Active Tactile Puzzle Artifact */}
        {workspaceLoading && workspace?.puzzle.id !== resolvedPuzzleId ? (
          <div className="timber-dock p-8 text-center">
            <Compass className="w-6 h-6 text-[#f6c46d] mx-auto animate-spin" />
            <p className="mt-3 text-sm italic text-[#f4e2b0]/80">
              Unfolding parchment from the shore…
            </p>
          </div>
        ) : workspaceError ? (
          <div
            role="alert"
            className="timber-dock border border-[#b2343d]/60 p-5 text-sm text-[#f7d2d5]"
          >
            {workspaceError}
          </div>
        ) : workspace ? (
          <motion.div
            key={workspace.puzzle.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-5"
          >
            <PuzzleRenderer
              key={workspace.puzzle.id}
              workspace={workspace}
              submitting={submitting}
              lastResult={lastResult}
              submitError={submitError}
              onSubmitAnswer={handleSubmitAnswer}
              onAdvance={handleAdvance}
              hasNextStep={hasNextStep}
              nextLabel={nextLabel}
            />

            <ProgressiveHintsPanel
              hintsEnabled={workspace.hints_enabled}
              hints={workspace.hints}
              onRequestHint={handleRequestHint}
            />
          </motion.div>
        ) : null}
      </main>

      {/* Cinematic Fragment Discovery Ceremony */}
      <FragmentAwardModal
        fragment={awardedFragment}
        unlockedChapterNumber={nextUnlockedChapter}
        expeditionCompleted={expeditionDone}
        onContinue={() => {
          const targetChapter = nextUnlockedChapter;
          const isDone = expeditionDone;
          setAwardedFragment(null);
          setNextUnlockedChapter(null);
          setExpeditionDone(false);
          if (isDone) {
            navigate('/expedition');
          } else if (targetChapter) {
            setSelectedPuzzleId(null);
            setLastResult(null);
            navigate(`/expedition/chapter/${targetChapter}`);
          }
        }}
      />
    </div>
  );
}
