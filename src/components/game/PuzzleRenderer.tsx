import { useState, type FormEvent } from 'react';
import { motion, AnimatePresence, Reorder } from 'framer-motion';
import {
  Anchor,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Compass,
  Feather,
  Flame,
  GripVertical,
  Image as ImageIcon,
  Send,
  Sparkles,
} from 'lucide-react';
import { OrnamentalDivider } from '../vintage/OrnamentalDivider';
import { WaxSealEmblem } from '../vintage/WaxSealEmblem';
import { MemoryCraftingWorkbench } from './MemoryCraftingWorkbench';
import { playBrassClick } from '../../lib/sound';
import type {
  CraftingActionPayload,
  PuzzleOptionItem,
  PuzzleType,
  PuzzleWorkspaceData,
  SubmitAnswerResponse,
} from '../../types/database';

const ARTIFACT_META: Record<
  PuzzleType,
  { badge: string; verb: string; dark: boolean }
> = {
  MULTIPLE_CHOICE: {
    badge: 'Illustrated Medallions',
    verb: 'Stamp the Chosen Seal',
    dark: false,
  },
  TEXT_INPUT: {
    badge: 'Handwritten Letter',
    verb: 'Inscribe & Seal Answer',
    dark: false,
  },
  IMAGE_QUESTION: {
    badge: 'Archival Photograph Plate',
    verb: 'Record Archival Discovery',
    dark: false,
  },
  LOGIC_PUZZLE: {
    badge: 'Brass Nautical Cipher',
    verb: 'Engage Brass Tumbler',
    dark: true,
  },
  TIMELINE_ORDER: {
    badge: 'Torn Diary Slips',
    verb: 'Bind Sequence with Twine',
    dark: false,
  },
  PERSONAL_MEMORY: {
    badge: 'Sepia Keepsake Postcard',
    verb: 'Whisper This Memory',
    dark: false,
  },
};

const CHOICE_ICONS = [Anchor, Compass, Flame, Feather];

interface PuzzleRendererProps {
  workspace: PuzzleWorkspaceData;
  submitting: boolean;
  lastResult: SubmitAnswerResponse | null;
  submitError: string | null;
  onSubmitAnswer: (payload: {
    textAnswer?: string;
    optionId?: string;
    timelineOrder?: string[];
    craftingAction?: CraftingActionPayload;
  }) => Promise<void>;
  onAdvance?: () => void;
  hasNextStep?: boolean;
  nextLabel?: string;
}

export function PuzzleRenderer({
  workspace,
  submitting,
  lastResult,
  submitError,
  onSubmitAnswer,
  onAdvance,
  hasNextStep = false,
  nextLabel = 'Proceed to Next Trial',
}: PuzzleRendererProps) {
  const { puzzle, attempts } = workspace;
  const isSolved = puzzle.status === 'solved';
  const meta = ARTIFACT_META[puzzle.puzzle_type];
  const isDarkTablet = meta.dark;

  const [textAnswer, setTextAnswer] = useState('');
  const [selectedOption, setSelectedOption] = useState('');
  const [timelineItems, setTimelineItems] = useState<PuzzleOptionItem[]>(
    () => (Array.isArray(puzzle.options_json) ? [...puzzle.options_json] : [])
  );

  if (puzzle.crafting_config_json) {
    return (
      <MemoryCraftingWorkbench
        workspace={workspace}
        config={puzzle.crafting_config_json}
        submitting={submitting}
        lastResult={lastResult}
        submitError={submitError}
        onSubmitCrafting={(craftingAction) =>
          onSubmitAnswer({ craftingAction })
        }
        onAdvance={onAdvance}
        hasNextStep={hasNextStep}
        nextLabel={nextLabel}
      />
    );
  }

  function moveTimelineItem(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= timelineItems.length) return;
    playBrassClick();
    const next = [...timelineItems];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setTimelineItems(next);
  }

  async function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    if (isSolved || submitting) return;

    if (puzzle.puzzle_type === 'MULTIPLE_CHOICE') {
      if (!selectedOption) return;
      await onSubmitAnswer({ optionId: selectedOption });
    } else if (puzzle.puzzle_type === 'TIMELINE_ORDER') {
      await onSubmitAnswer({
        timelineOrder: timelineItems.map((item) => item.id),
      });
    } else {
      if (!textAnswer.trim()) return;
      await onSubmitAnswer({ textAnswer });
    }
  }

  const canSubmit =
    !isSolved &&
    !submitting &&
    (puzzle.puzzle_type === 'MULTIPLE_CHOICE'
      ? Boolean(selectedOption)
      : puzzle.puzzle_type === 'TIMELINE_ORDER'
        ? timelineItems.length > 0
        : textAnswer.trim().length > 0);

  const surfaceClass =
    puzzle.puzzle_type === 'LOGIC_PUZZLE'
      ? 'brass-cipher-tablet brass-double-frame'
      : puzzle.puzzle_type === 'PERSONAL_MEMORY'
        ? 'sepia-postcard brass-double-frame'
        : 'parchment-sheet brass-double-frame';

  return (
    <motion.article
      initial={{ opacity: 0, y: 14, rotate: puzzle.puzzle_type === 'PERSONAL_MEMORY' ? -0.5 : 0 }}
      animate={{ opacity: 1, y: 0, rotate: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className={`${surfaceClass} p-5 sm:p-8`}
    >
      <div className="relative z-10">
        {/* Artifact Provenance Stamp */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <p
              className={`text-[11px] uppercase tracking-[0.26em] font-semibold flex items-center gap-1.5 ${
                isDarkTablet ? 'text-[#f6c46d]' : 'text-[#785720]'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              Trial {puzzle.order_in_chapter} of 4 • {meta.badge}
            </p>
            <h2
              className={`mt-1.5 text-2xl sm:text-3xl font-semibold leading-tight ${
                isDarkTablet ? 'text-[#faf4e6]' : 'text-[#261b11]'
              }`}
            >
              {puzzle.title}
            </h2>
          </div>

          {puzzle.puzzle_type === 'TEXT_INPUT' && <WaxSealEmblem size="sm" />}
          {puzzle.puzzle_type === 'LOGIC_PUZZLE' && (
            <div className="w-11 h-11 rounded-full border border-[#c49746]/70 bg-[#0b1c26] flex items-center justify-center shrink-0 text-[#f6c46d]">
              <Compass className="w-5 h-5" />
            </div>
          )}
        </div>

        {/* Narrative Story Intro */}
        {puzzle.story_intro && (
          <p
            className={`mt-3 text-[16px] italic leading-relaxed border-l-2 pl-3.5 ${
              isDarkTablet
                ? 'text-[#f4e2b0]/85 border-[#c49746]/60'
                : 'text-[#493624] border-[#9f7730]/60'
            }`}
          >
            {puzzle.story_intro}
          </p>
        )}

        <OrnamentalDivider tone={isDarkTablet ? 'gold' : 'ink'} className="my-4" />

        {/* PERSONAL_MEMORY: Pinned Sepia Keepsake Memorabilia Frame */}
        {puzzle.puzzle_type === 'PERSONAL_MEMORY' && !puzzle.media_url && (
          <figure className="mb-5 mx-auto max-w-sm bg-[#faf4e6] p-2.5 pb-4 shadow-[0_14px_30px_rgba(0,0,0,0.35)] border border-[#9f7730]/40 -rotate-1">
            <img
              src="/assets/sepia-keepsake.jpg"
              alt="Vintage sepia keepsake photograph"
              className="w-full h-44 object-cover sepia-photo"
            />
            <figcaption className="mt-2 text-center text-xs italic text-[#5e4314]">
              Pinned Keepsake • Personalize with your own photo in Game Master
              Content Manager
            </figcaption>
          </figure>
        )}

        {/* IMAGE_QUESTION (or any puzzle with explicit media_url): Museum Archival Plate */}
        {puzzle.media_url && (
          <figure className="mb-5 bg-[#160e08] p-2 border-2 border-[#9f7730]/70 shadow-[0_16px_34px_rgba(0,0,0,0.55)]">
            <div className="relative overflow-hidden">
              <img
                src={puzzle.media_url}
                alt={puzzle.media_caption ?? puzzle.title}
                className="w-full max-h-64 object-cover sepia-photo"
              />
              <div className="absolute inset-0 pointer-events-none shadow-[inset_0_0_36px_rgba(12,8,4,0.6)]" />
            </div>
            {puzzle.media_caption && (
              <figcaption className="px-2.5 pt-2 pb-1 text-xs italic text-[#e3c178] flex items-center gap-2">
                <ImageIcon className="w-3.5 h-3.5 shrink-0 text-[#c49746]" />
                <span>{puzzle.media_caption}</span>
              </figcaption>
            )}
          </figure>
        )}

        {/* Main Prompt & Instructions */}
        <div className="space-y-2">
          <p
            className={`text-[17px] leading-relaxed font-medium ${
              isDarkTablet ? 'text-[#faf4e6]' : 'text-[#1a1109]'
            }`}
          >
            {puzzle.prompt}
          </p>
          {puzzle.instructions && (
            <p
              className={`text-sm italic ${
                isDarkTablet ? 'text-[#e3c178]/80' : 'text-[#72583f]'
              }`}
            >
              {puzzle.instructions}
            </p>
          )}
        </div>

        {/* Solved Discovery State vs Context-Specific Interactive Controls */}
        {isSolved ? (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className={`mt-5 border p-4 space-y-3 ${
              isDarkTablet
                ? 'border-[#52c784]/50 bg-[#10241c]/85 text-[#faf4e6]'
                : 'border-[#1f5c3d]/45 bg-[#1f5c3d]/12 text-[#261b11]'
            }`}
            id="puzzle-solved-banner"
          >
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#2d8a5b] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs uppercase tracking-[0.22em] font-semibold text-[#2d8a5b]">
                  Discovery Unsealed • +{puzzle.points} pts
                </p>
                <p className="mt-1 text-[15px] leading-relaxed">
                  {lastResult?.feedback ??
                    puzzle.success_feedback ??
                    'The secret yields cleanly.'}
                </p>
              </div>
            </div>

            {hasNextStep && onAdvance && (
              <button
                id="puzzle-advance-btn"
                type="button"
                onClick={onAdvance}
                className="btn-wax w-full rounded-sm py-3 px-4 font-display text-base font-semibold uppercase tracking-[0.14em] flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{nextLabel}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </motion.div>
        ) : (
          <form onSubmit={handleFormSubmit} className="mt-6 space-y-5">
            {/* 1. MULTIPLE_CHOICE -> Illustrated Nautical Medallion Plaques */}
            {puzzle.puzzle_type === 'MULTIPLE_CHOICE' && (
              <div
                className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                role="radiogroup"
                aria-label="Choose your artifact plaque"
              >
                {puzzle.options_json.map((option, idx) => {
                  const isSelected = selectedOption === option.id;
                  const Icon = CHOICE_ICONS[idx % CHOICE_ICONS.length];
                  return (
                    <motion.button
                      key={option.id}
                      id={`mc-option-${option.id}`}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => {
                        playBrassClick();
                        setSelectedOption(option.id);
                      }}
                      className={`relative text-left p-4 border-2 transition-all flex items-start gap-3 cursor-pointer ${
                        isSelected
                          ? 'bg-[#72181f]/14 border-[#72181f] shadow-[0_8px_20px_rgba(114,24,31,0.18)]'
                          : 'bg-[#fffaf0]/72 border-[#9f7730]/40 hover:border-[#785720]'
                      }`}
                    >
                      <span
                        className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                          isSelected
                            ? 'bg-[#72181f] border-[#e3c178] text-[#faf4e6]'
                            : 'bg-[#e7d5b5]/75 border-[#9f7730]/60 text-[#5e4314]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#785720] block">
                          Relic {String.fromCharCode(65 + idx)}
                        </span>
                        <span className="text-[15px] leading-snug text-[#261b11] font-medium block mt-0.5">
                          {option.label}
                        </span>
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            )}

            {/* 2. TIMELINE_ORDER -> Draggable Torn Diary Slips on Hemp Rope + Touch Pins */}
            {puzzle.puzzle_type === 'TIMELINE_ORDER' && (
              <div className="relative pl-4 border-l-2 border-dashed border-[#8c6725]/60">
                <p className="text-[11px] uppercase tracking-[0.2em] text-[#785720] mb-2.5">
                  Drag slips or tap brass arrows to arrange chronologically (1 →{' '}
                  {timelineItems.length})
                </p>
                <Reorder.Group
                  axis="y"
                  values={timelineItems}
                  onReorder={(next) => {
                    playBrassClick();
                    setTimelineItems(next);
                  }}
                  className="space-y-2.5"
                  id="timeline-order-list"
                >
                  {timelineItems.map((item, idx) => (
                    <Reorder.Item
                      key={item.id}
                      value={item}
                      className="bg-[#fffaf0]/90 border border-[#9f7730]/55 px-3.5 py-3 shadow-sm flex items-center gap-2.5 cursor-grab active:cursor-grabbing select-none"
                    >
                      <GripVertical
                        className="w-4 h-4 text-[#91765a] shrink-0"
                        aria-hidden="true"
                      />
                      <span className="w-7 h-7 rounded-full bg-[#72181f] text-[#faf4e6] font-mono text-xs font-semibold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-medium text-[#261b11] leading-snug">
                          {item.label}
                        </p>
                        {item.detail && (
                          <p className="text-xs italic text-[#72583f] mt-0.5">
                            {item.detail}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-col gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveTimelineItem(idx, -1)}
                          disabled={idx === 0}
                          aria-label={`Move ${item.label} up`}
                          className="border border-[#9f7730]/45 bg-[#f3e8d2] p-1.5 text-[#493624] hover:bg-[#e7d5b5] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveTimelineItem(idx, 1)}
                          disabled={idx === timelineItems.length - 1}
                          aria-label={`Move ${item.label} down`}
                          className="border border-[#9f7730]/45 bg-[#f3e8d2] p-1.5 text-[#493624] hover:bg-[#e7d5b5] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </Reorder.Item>
                  ))}
                </Reorder.Group>
              </div>
            )}

            {/* 3. LOGIC_PUZZLE -> Dark Brass Cipher Tumbler Input */}
            {puzzle.puzzle_type === 'LOGIC_PUZZLE' && (
              <div>
                <label
                  htmlFor="puzzle-text-answer-input"
                  className="block text-[11px] uppercase tracking-[0.24em] text-[#f6c46d] font-semibold mb-2"
                >
                  Decoded Cipher Key
                </label>
                <input
                  id="puzzle-text-answer-input"
                  type="text"
                  autoComplete="off"
                  value={textAnswer}
                  onChange={(e) => setTextAnswer(e.target.value)}
                  placeholder="ENTER DECODED KEY…"
                  className="ink-line-input-dark w-full px-4 py-3.5 uppercase placeholder:text-[#e3c178]/35"
                />
              </div>
            )}

            {/* 4. TEXT_INPUT, IMAGE_QUESTION, PERSONAL_MEMORY -> Fountain-Pen Ink Line */}
            {puzzle.puzzle_type !== 'MULTIPLE_CHOICE' &&
              puzzle.puzzle_type !== 'TIMELINE_ORDER' &&
              puzzle.puzzle_type !== 'LOGIC_PUZZLE' && (
                <div>
                  <label
                    htmlFor="puzzle-text-answer-input"
                    className="block text-[11px] uppercase tracking-[0.24em] font-semibold text-[#5e4314] mb-1.5"
                  >
                    Inscribe Your Answer in Ink
                  </label>
                  <div className="relative flex items-center">
                    <Feather
                      className="w-4 h-4 text-[#785720] absolute left-1 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="puzzle-text-answer-input"
                      type="text"
                      autoComplete="off"
                      value={textAnswer}
                      onChange={(e) => setTextAnswer(e.target.value)}
                      placeholder="Write your answer here…"
                      className="ink-line-input w-full pl-7 pr-2 py-2.5 placeholder:text-[#91765a]/75 placeholder:italic placeholder:text-base"
                    />
                  </div>
                </div>
              )}

            {/* Wrong-Answer Feedback & Narrative Decoy Trail */}
            <AnimatePresence mode="wait">
              {lastResult && !lastResult.is_correct && (
                <motion.div
                  key={`wrong-${lastResult.wrong_attempt_count ?? 0}`}
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  role="alert"
                  id="puzzle-wrong-feedback"
                  className="space-y-2.5"
                >
                  <div
                    className={`border-l-2 px-4 py-3 text-sm ${
                      isDarkTablet
                        ? 'border-[#b2343d] bg-[#72181f]/35 text-[#f7d2d5]'
                        : 'border-[#8f222a] bg-[#8f222a]/10 text-[#581117]'
                    }`}
                  >
                    <p className="font-semibold uppercase tracking-[0.16em] text-[10px] mb-1">
                      The Seal Holds • Attempt #{lastResult.wrong_attempt_count}
                    </p>
                    <p>{lastResult.feedback}</p>
                  </div>

                  {lastResult.relocated && lastResult.treasure_spot && (
                    <div
                      id="treasure-relocated-alert"
                      className={`border-l-2 px-4 py-3 text-sm ${
                        isDarkTablet
                          ? 'border-[#f6c46d] bg-[#0b1c26]/90 text-[#f4e2b0]'
                          : 'border-[#785720] bg-[#24170e]/92 text-[#f4e2b0]'
                      }`}
                    >
                      <p className="text-[10px] uppercase tracking-[0.2em] font-semibold text-[#f6c46d] mb-1 flex items-center gap-1.5">
                        <Compass className="w-3.5 h-3.5" />
                        The Treasure Has Moved • {lastResult.treasure_spot.label}
                      </p>
                      <p className="italic">
                        {lastResult.relocation_message}
                      </p>
                      <p className="text-xs text-[#e3c178]/85 mt-1">
                        {lastResult.treasure_spot.compass_whisper}
                      </p>
                    </div>
                  )}

                  {lastResult.decoy_clue && (
                    <div
                      id="puzzle-decoy-clue"
                      className={`border-l-2 px-4 py-3 text-sm italic ${
                        isDarkTablet
                          ? 'border-[#e59e40] bg-[#24170e]/70 text-[#f4e2b0]'
                          : 'border-[#9f7730] bg-[#d5bc92]/35 text-[#493624]'
                      }`}
                    >
                      <p className="not-italic text-[10px] uppercase tracking-[0.2em] font-semibold mb-1 flex items-center gap-1.5 text-[#9f7730]">
                        <Sparkles className="w-3 h-3" />
                        Faint Narrative Trail
                      </p>
                      <p>{lastResult.decoy_clue}</p>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {submitError && (
              <div
                role="alert"
                className="border-l-2 border-[#8f222a] bg-[#8f222a]/15 px-4 py-3 text-sm text-[#581117]"
              >
                {submitError}
              </div>
            )}

            <button
              id="puzzle-submit-btn"
              type="submit"
              disabled={!canSubmit}
              className={`${
                isDarkTablet ? 'btn-brass' : 'btn-wax'
              } w-full rounded-sm py-3.5 px-5 font-display text-base sm:text-lg font-semibold uppercase tracking-[0.14em] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              <Send className="w-4 h-4" />
              {submitting ? 'Consulting the Archive…' : meta.verb}
            </button>
          </form>
        )}

        {/* Subtle Marginalia Attempt Ledger */}
        {attempts.length > 0 && (
          <div
            className={`mt-5 pt-3.5 border-t ${
              isDarkTablet ? 'border-[#c49746]/25' : 'border-[#8f6d2e]/30'
            }`}
          >
            <p
              className={`text-[10px] uppercase tracking-[0.22em] font-semibold mb-2 ${
                isDarkTablet ? 'text-[#e3c178]/75' : 'text-[#72583f]'
              }`}
            >
              Inscribed Attempts ({attempts.length})
            </p>
            <ul className="space-y-1 max-h-28 overflow-y-auto pr-1">
              {attempts.slice(0, 5).map((attempt) => (
                <li
                  key={attempt.id}
                  className={`flex items-center justify-between gap-2 text-xs py-1 border-b border-dashed ${
                    isDarkTablet
                      ? 'border-[#c49746]/20 text-[#f4e2b0]/85'
                      : 'border-[#8f6d2e]/25 text-[#493624]'
                  }`}
                >
                  <span className="truncate font-mono">
                    {attempt.submitted_answer}
                  </span>
                  <span
                    className={`shrink-0 uppercase tracking-wider font-semibold text-[10px] ${
                      attempt.is_correct
                        ? 'text-[#3ea66b]'
                        : isDarkTablet
                          ? 'text-[#f3c9cc]'
                          : 'text-[#8f222a]'
                    }`}
                  >
                    {attempt.is_correct ? 'Unsealed' : 'Held'}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </motion.article>
  );
}
