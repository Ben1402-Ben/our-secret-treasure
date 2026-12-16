import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  KeyRound,
  Lightbulb,
  Save,
  SlidersHorizontal,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { OrnamentalDivider } from '../vintage/OrnamentalDivider';
import type {
  Chapter,
  Puzzle,
  PuzzleAdminBundle,
  PuzzleHint,
  PuzzleType,
} from '../../types/database';

const ALL_PUZZLE_TYPES: PuzzleType[] = [
  'MULTIPLE_CHOICE',
  'TEXT_INPUT',
  'IMAGE_QUESTION',
  'LOGIC_PUZZLE',
  'TIMELINE_ORDER',
  'PERSONAL_MEMORY',
];

interface GmContentManagerProps {
  chapters: Chapter[];
  puzzles: Puzzle[];
  onSaved: (message: string) => Promise<void>;
}

interface HintDraft {
  tier: 1 | 2 | 3;
  title: string;
  content: string;
  requires_gm_approval: boolean;
  is_active: boolean;
}

export function GmContentManager({
  chapters,
  puzzles,
  onSaved,
}: GmContentManagerProps) {
  const [selectedChapterId, setSelectedChapterId] = useState<string>(
    () => chapters[0]?.id ?? ''
  );

  const activeChapter = useMemo(
    () => chapters.find((c) => c.id === selectedChapterId) ?? chapters[0] ?? null,
    [chapters, selectedChapterId]
  );

  const chapterPuzzles = useMemo(
    () =>
      puzzles
        .filter((p) => p.chapter_id === activeChapter?.id)
        .sort((a, b) => a.order_in_chapter - b.order_in_chapter),
    [puzzles, activeChapter?.id]
  );

  const [selectedPuzzleId, setSelectedPuzzleId] = useState<string>('');
  const activePuzzleId = useMemo(() => {
    if (selectedPuzzleId && chapterPuzzles.some((p) => p.id === selectedPuzzleId)) {
      return selectedPuzzleId;
    }
    return chapterPuzzles[0]?.id ?? '';
  }, [chapterPuzzles, selectedPuzzleId]);

  // Chapter form state
  const [chTitle, setChTitle] = useState('');
  const [chSubtitle, setChSubtitle] = useState('');
  const [chTheme, setChTheme] = useState('');
  const [chDescription, setChDescription] = useState('');
  const [chEpigraph, setChEpigraph] = useState('');
  const [chActive, setChActive] = useState(true);

  // Puzzle + Secret + Hints draft state
  const [bundleLoading, setBundleLoading] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const [pTitle, setPTitle] = useState('');
  const [pStoryIntro, setPStoryIntro] = useState('');
  const [pPrompt, setPPrompt] = useState('');
  const [pInstructions, setPInstructions] = useState('');
  const [pType, setPType] = useState<PuzzleType>('TEXT_INPUT');
  const [pDifficulty, setPDifficulty] = useState('Hard');
  const [pPoints, setPPoints] = useState(100);
  const [pMediaUrl, setPMediaUrl] = useState('');
  const [pMediaCaption, setPMediaCaption] = useState('');
  const [pOptionsText, setPOptionsText] = useState('[]');
  const [pWrongFeedback, setPWrongFeedback] = useState('');
  const [pDecoyClue, setPDecoyClue] = useState('');
  const [pSuccessFeedback, setPSuccessFeedback] = useState('');
  const [pActive, setPActive] = useState(true);

  // Server-only secrets
  const [acceptedAnswersText, setAcceptedAnswersText] = useState('');
  const [correctOptionId, setCorrectOptionId] = useState('');
  const [expectedOrderText, setExpectedOrderText] = useState('');
  const [normalizationMode, setNormalizationMode] = useState<
    'trim_lower' | 'exact' | 'alphanumeric'
  >('trim_lower');
  const [solutionNotes, setSolutionNotes] = useState('');

  // 3-tier hints
  const [hintDrafts, setHintDrafts] = useState<HintDraft[]>([]);

  const hydrateChapterForm = useCallback((ch: Chapter) => {
    setChTitle(ch.title);
    setChSubtitle(ch.subtitle);
    setChTheme(ch.theme);
    setChDescription(ch.description);
    setChEpigraph(ch.epigraph);
    setChActive(ch.is_active);
  }, []);

  useEffect(() => {
    if (!activeChapter) return;
    const timer = setTimeout(() => hydrateChapterForm(activeChapter), 0);
    return () => clearTimeout(timer);
  }, [activeChapter, hydrateChapterForm]);

  const loadPuzzleBundle = useCallback(async (puzzleId: string) => {
    setBundleLoading(true);
    setLocalError(null);
    const { data, error } = await supabase.rpc('gm_get_puzzle_admin_bundle', {
      p_puzzle_id: puzzleId,
    });

    if (error || !data) {
      setLocalError(error?.message ?? 'Failed to load puzzle admin bundle.');
      setBundleLoading(false);
      return;
    }

    const bundle = data as PuzzleAdminBundle;
    const p = bundle.puzzle;
    const s = bundle.secret;

    setPTitle(p.title);
    setPStoryIntro(p.story_intro ?? '');
    setPPrompt(p.prompt);
    setPInstructions(p.instructions ?? '');
    setPType(p.puzzle_type);
    setPDifficulty(p.difficulty ?? 'Hard');
    setPPoints(p.points ?? 100);
    setPMediaUrl(p.media_url ?? '');
    setPMediaCaption(p.media_caption ?? '');
    setPOptionsText(JSON.stringify(p.options_json ?? [], null, 2));
    setPWrongFeedback(p.wrong_feedback ?? '');
    setPDecoyClue(p.decoy_clue ?? '');
    setPSuccessFeedback(p.success_feedback ?? '');
    setPActive(p.is_active ?? true);

    setAcceptedAnswersText((s?.accepted_answers ?? []).join('\n'));
    setCorrectOptionId(s?.correct_option_id ?? '');
    setExpectedOrderText((s?.expected_order ?? []).join(', '));
    setNormalizationMode(s?.normalization_mode ?? 'trim_lower');
    setSolutionNotes(s?.solution_explanation ?? '');

    const byTier = new Map<number, PuzzleHint>(
      (bundle.hints ?? []).map((h) => [h.tier, h])
    );
    setHintDrafts(
      ([1, 2, 3] as const).map((tier) => {
        const existing = byTier.get(tier);
        return {
          tier,
          title: existing?.title ?? `Level ${tier} Hint`,
          content: existing?.content ?? '',
          requires_gm_approval: existing?.requires_gm_approval ?? false,
          is_active: existing?.is_active ?? true,
        };
      })
    );

    setBundleLoading(false);
  }, []);

  useEffect(() => {
    if (!activePuzzleId) return;
    let cancelled = false;
    (async () => {
      if (!cancelled) {
        await loadPuzzleBundle(activePuzzleId);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activePuzzleId, loadPuzzleBundle]);

  async function handleSaveChapter(e: FormEvent) {
    e.preventDefault();
    if (!activeChapter) return;
    setSaving('chapter');
    setLocalError(null);

    const { error } = await supabase.rpc('gm_update_chapter', {
      p_chapter_id: activeChapter.id,
      p_title: chTitle,
      p_subtitle: chSubtitle,
      p_theme: chTheme,
      p_description: chDescription,
      p_epigraph: chEpigraph,
      p_is_active: chActive,
    });

    setSaving(null);
    if (error) {
      setLocalError(error.message);
      return;
    }
    await onSaved(`Chapter ${activeChapter.roman_numeral} ("${chTitle}") updated.`);
  }

  async function handleReorderPuzzle(index: number, delta: -1 | 1) {
    if (!activeChapter) return;
    const target = index + delta;
    if (target < 0 || target >= chapterPuzzles.length) return;
    const nextOrder = chapterPuzzles.map((p) => p.id);
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(target, 0, moved);

    setSaving('reorder');
    setLocalError(null);
    const { error } = await supabase.rpc('gm_reorder_chapter_puzzles', {
      p_chapter_id: activeChapter.id,
      p_ordered_puzzle_ids: nextOrder,
    });
    setSaving(null);

    if (error) {
      setLocalError(error.message);
      return;
    }
    await onSaved(`Updated puzzle order for Chapter ${activeChapter.roman_numeral}.`);
  }

  async function handleSavePuzzleAndSecret(e: FormEvent) {
    e.preventDefault();
    if (!activePuzzleId) return;
    setLocalError(null);

    let parsedOptions: unknown = [];
    try {
      parsedOptions = JSON.parse(pOptionsText || '[]');
      if (!Array.isArray(parsedOptions)) {
        throw new Error('Options JSON must be an array.');
      }
    } catch (err) {
      setLocalError(
        err instanceof Error ? `Invalid Options JSON: ${err.message}` : 'Invalid JSON'
      );
      return;
    }

    const acceptedArray = acceptedAnswersText
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);

    const expectedOrderArray = expectedOrderText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    setSaving('puzzle');
    const { error } = await supabase.rpc('gm_update_puzzle_and_secret', {
      p_puzzle_id: activePuzzleId,
      p_title: pTitle,
      p_story_intro: pStoryIntro,
      p_prompt: pPrompt,
      p_instructions: pInstructions,
      p_puzzle_type: pType,
      p_difficulty: pDifficulty,
      p_points: Number(pPoints) || 0,
      p_media_url: pMediaUrl,
      p_media_caption: pMediaCaption,
      p_options_json: parsedOptions,
      p_wrong_feedback: pWrongFeedback,
      p_decoy_clue: pDecoyClue,
      p_success_feedback: pSuccessFeedback,
      p_is_active: pActive,
      p_accepted_answers: acceptedArray,
      p_correct_option_id: correctOptionId,
      p_expected_order: expectedOrderArray.length > 0 ? expectedOrderArray : null,
      p_normalization_mode: normalizationMode,
      p_solution_explanation: solutionNotes,
    });

    setSaving(null);
    if (error) {
      setLocalError(error.message);
      return;
    }
    await loadPuzzleBundle(activePuzzleId);
    await onSaved(`Saved puzzle "${pTitle}" and its server-only answer key.`);
  }

  async function handleSaveHints(e: FormEvent) {
    e.preventDefault();
    if (!activePuzzleId) return;
    setSaving('hints');
    setLocalError(null);

    for (const draft of hintDrafts) {
      const { error } = await supabase.rpc('gm_upsert_puzzle_hint', {
        p_puzzle_id: activePuzzleId,
        p_tier: draft.tier,
        p_title: draft.title,
        p_content: draft.content,
        p_requires_gm_approval: draft.requires_gm_approval,
        p_is_active: draft.is_active,
      });
      if (error) {
        setSaving(null);
        setLocalError(error.message);
        return;
      }
    }

    setSaving(null);
    await loadPuzzleBundle(activePuzzleId);
    await onSaved(`Updated all 3 progressive hints for "${pTitle}".`);
  }

  function updateHintDraft(tier: 1 | 2 | 3, patch: Partial<HintDraft>) {
    setHintDrafts((prev) =>
      prev.map((h) => (h.tier === tier ? { ...h, ...patch } : h))
    );
  }

  return (
    <div className="space-y-6" id="gm-content-manager">
      {localError && (
        <div
          role="alert"
          className="rounded-lg border border-[#b2343d]/60 bg-[#761a21]/30 px-4 py-3 text-sm text-[#f7d2d5]"
        >
          {localError}
        </div>
      )}

      {/* Chapter Selector Bar */}
      <div className="flex flex-wrap gap-2">
        {chapters.map((ch) => (
          <button
            key={ch.id}
            id={`gm-select-chapter-${ch.chapter_number}`}
            type="button"
            onClick={() => {
              setSelectedChapterId(ch.id);
              setSelectedPuzzleId('');
            }}
            className={`rounded-lg px-4 py-2.5 text-xs uppercase tracking-[0.16em] font-semibold cursor-pointer transition-colors ${
              activeChapter?.id === ch.id
                ? 'btn-brass'
                : 'border border-[#c7a052]/30 bg-[#0c1913]/80 text-[#e2c27a] hover:border-[#e2c27a]'
            }`}
          >
            Chapter {ch.roman_numeral}: {ch.title}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 4 Cols: Chapter Editor & Puzzle Ordering */}
        <div className="lg:col-span-4 space-y-6">
          {activeChapter && (
            <form
              onSubmit={handleSaveChapter}
              className="velvet-panel rounded-xl p-5 space-y-3.5"
            >
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#d4ae60]" />
                <h2 className="text-xl font-semibold text-[#f4ebda]">
                  Edit Chapter {activeChapter.roman_numeral}
                </h2>
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.16em] text-[#e2c27a] mb-1">
                  Chapter Title
                </label>
                <input
                  id="gm-chapter-title-input"
                  type="text"
                  value={chTitle}
                  onChange={(e) => setChTitle(e.target.value)}
                  className="input-velvet w-full rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.16em] text-[#e2c27a] mb-1">
                  Subtitle
                </label>
                <input
                  type="text"
                  value={chSubtitle}
                  onChange={(e) => setChSubtitle(e.target.value)}
                  className="input-velvet w-full rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.16em] text-[#e2c27a] mb-1">
                  Theme
                </label>
                <input
                  type="text"
                  value={chTheme}
                  onChange={(e) => setChTheme(e.target.value)}
                  className="input-velvet w-full rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.16em] text-[#e2c27a] mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={chDescription}
                  onChange={(e) => setChDescription(e.target.value)}
                  className="input-velvet w-full rounded-lg px-3 py-2 text-sm resize-none"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.16em] text-[#e2c27a] mb-1">
                  Epigraph Quote
                </label>
                <input
                  type="text"
                  value={chEpigraph}
                  onChange={(e) => setChEpigraph(e.target.value)}
                  className="input-velvet w-full rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-[#f4ebda]/85 cursor-pointer">
                <input
                  type="checkbox"
                  checked={chActive}
                  onChange={(e) => setChActive(e.target.checked)}
                />
                Chapter Active
              </label>

              <button
                id="gm-save-chapter-btn"
                type="submit"
                disabled={saving !== null}
                className="btn-brass w-full rounded-lg py-2.5 px-4 font-display text-sm font-bold uppercase tracking-[0.12em] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55"
              >
                <Save className="w-4 h-4" />
                {saving === 'chapter' ? 'Saving…' : 'Save Chapter'}
              </button>
            </form>
          )}

          {/* Chapter Puzzles List & Reordering */}
          <section className="velvet-panel rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#d4ae60]" />
              <h3 className="text-lg font-semibold text-[#f4ebda]">
                Puzzles &amp; Display Order
              </h3>
            </div>
            <div className="space-y-2">
              {chapterPuzzles.map((p, idx) => {
                const isSelected = p.id === activePuzzleId;
                return (
                  <div
                    key={p.id}
                    className={`rounded-lg border p-3 flex items-center justify-between gap-2 transition-colors ${
                      isSelected
                        ? 'bg-[#1c392b]/90 border-[#e2c27a]'
                        : 'bg-[#0c1913]/70 border-[#c7a052]/20'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedPuzzleId(p.id)}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <p className="font-mono text-[10px] uppercase text-[#d4ae60]">
                        #{p.puzzle_number} • {p.puzzle_type}{' '}
                        {!p.is_active ? '(INACTIVE)' : ''}
                      </p>
                      <p className="text-sm font-semibold text-[#f4ebda] truncate">
                        {p.title}
                      </p>
                    </button>
                    <div className="flex flex-col gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0 || saving !== null}
                        onClick={() => void handleReorderPuzzle(idx, -1)}
                        aria-label="Move puzzle up"
                        className="rounded border border-[#c7a052]/30 bg-[#183226] p-1 text-[#e2c27a] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={
                          idx === chapterPuzzles.length - 1 || saving !== null
                        }
                        onClick={() => void handleReorderPuzzle(idx, 1)}
                        aria-label="Move puzzle down"
                        className="rounded border border-[#c7a052]/30 bg-[#183226] p-1 text-[#e2c27a] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right 8 Cols: Selected Puzzle, Server-Only Answers & 3-Tier Hints */}
        <div className="lg:col-span-8 space-y-6">
          {bundleLoading ? (
            <div className="velvet-panel rounded-xl p-8 text-center text-sm text-[#e2c27a]">
              Loading server-side puzzle bundle &amp; secret answer key…
            </div>
          ) : (
            <>
              {/* Puzzle & Secret Answers Form */}
              <form
                onSubmit={handleSavePuzzleAndSecret}
                className="velvet-panel rounded-xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.22em] text-[#d4ae60]">
                      Editable Puzzle Content &amp; Answer Vault
                    </p>
                    <h2 className="text-2xl font-semibold text-[#f4ebda]">
                      {pTitle || 'Select a Puzzle'}
                    </h2>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-[#e2c27a] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pActive}
                      onChange={(e) => setPActive(e.target.checked)}
                    />
                    Puzzle Active
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] uppercase tracking-[0.16em] text-[#e2c27a] mb-1">
                      Puzzle Title
                    </label>
                    <input
                      id="gm-puzzle-title-input"
                      type="text"
                      value={pTitle}
                      onChange={(e) => setPTitle(e.target.value)}
                      className="input-velvet w-full rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] uppercase tracking-[0.16em] text-[#e2c27a] mb-1">
                      Puzzle Type
                    </label>
                    <select
                      value={pType}
                      onChange={(e) => setPType(e.target.value as PuzzleType)}
                      className="input-velvet w-full rounded-lg px-3 py-2 text-sm"
                    >
                      {ALL_PUZZLE_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] uppercase tracking-[0.16em] text-[#e2c27a] mb-1">
                      Difficulty
                    </label>
                    <select
                      value={pDifficulty}
                      onChange={(e) => setPDifficulty(e.target.value)}
                      className="input-velvet w-full rounded-lg px-3 py-2 text-sm"
                    >
                      <option value="Medium">Medium</option>
                      <option value="Hard">Hard</option>
                      <option value="Master">Master</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] uppercase tracking-[0.16em] text-[#e2c27a] mb-1">
                      Points
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={pPoints}
                      onChange={(e) => setPPoints(Number(e.target.value))}
                      className="input-velvet w-full rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[11px] uppercase tracking-[0.16em] text-[#e2c27a] mb-1">
                      Optional Media URL
                    </label>
                    <input
                      type="text"
                      value={pMediaUrl}
                      onChange={(e) => setPMediaUrl(e.target.value)}
                      placeholder="/assets/compass.jpg or signed URL"
                      className="input-velvet w-full rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                {pMediaUrl && (
                  <div>
                    <label className="block text-[11px] uppercase tracking-[0.16em] text-[#e2c27a] mb-1">
                      Media Caption
                    </label>
                    <input
                      type="text"
                      value={pMediaCaption}
                      onChange={(e) => setPMediaCaption(e.target.value)}
                      className="input-velvet w-full rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] uppercase tracking-[0.16em] text-[#e2c27a] mb-1">
                    Story Introduction
                  </label>
                  <textarea
                    rows={2}
                    value={pStoryIntro}
                    onChange={(e) => setPStoryIntro(e.target.value)}
                    className="input-velvet w-full rounded-lg px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-[0.16em] text-[#e2c27a] mb-1">
                    Puzzle Prompt / Question
                  </label>
                  <textarea
                    rows={2}
                    value={pPrompt}
                    onChange={(e) => setPPrompt(e.target.value)}
                    className="input-velvet w-full rounded-lg px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-[0.16em] text-[#e2c27a] mb-1">
                    Player Instructions
                  </label>
                  <input
                    type="text"
                    value={pInstructions}
                    onChange={(e) => setPInstructions(e.target.value)}
                    className="input-velvet w-full rounded-lg px-3 py-2 text-sm"
                  />
                </div>

                {(pType === 'MULTIPLE_CHOICE' || pType === 'TIMELINE_ORDER') && (
                  <div>
                    <label className="block text-[11px] uppercase tracking-[0.16em] text-[#e2c27a] mb-1">
                      Choices / Timeline Cards JSON (Public Display Order Only — No Answer Flags)
                    </label>
                    <textarea
                      rows={5}
                      value={pOptionsText}
                      onChange={(e) => setPOptionsText(e.target.value)}
                      className="input-velvet w-full rounded-lg px-3 py-2 font-mono text-xs"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] uppercase tracking-[0.16em] text-[#e2c27a] mb-1">
                      Wrong-Answer Feedback
                    </label>
                    <textarea
                      rows={2}
                      value={pWrongFeedback}
                      onChange={(e) => setPWrongFeedback(e.target.value)}
                      className="input-velvet w-full rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] uppercase tracking-[0.16em] text-[#e2c27a] mb-1">
                      Success Feedback
                    </label>
                    <textarea
                      rows={2}
                      value={pSuccessFeedback}
                      onChange={(e) => setPSuccessFeedback(e.target.value)}
                      className="input-velvet w-full rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-[0.16em] text-[#e2c27a] mb-1">
                    Optional Decoy Clue (Narrative Only — Never Mention Real Venue)
                  </label>
                  <input
                    type="text"
                    value={pDecoyClue}
                    onChange={(e) => setPDecoyClue(e.target.value)}
                    className="input-velvet w-full rounded-lg px-3 py-2 text-sm"
                  />
                </div>

                <OrnamentalDivider tone="gold" />

                {/* Server-Only Answer Vault */}
                <div className="rounded-lg border border-[#b2343d]/45 bg-[#0c1913]/85 p-4 space-y-3">
                  <p className="text-xs uppercase tracking-[0.2em] text-[#f3c9cc] font-semibold flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5" />
                    Server-Only Answer Key (RLS Protected — Never Sent to Mie)
                  </p>

                  {pType === 'MULTIPLE_CHOICE' && (
                    <div>
                      <label className="block text-[11px] uppercase tracking-[0.16em] text-[#e2c27a] mb-1">
                        Correct Option ID
                      </label>
                      <input
                        type="text"
                        value={correctOptionId}
                        onChange={(e) => setCorrectOptionId(e.target.value)}
                        placeholder="option_id"
                        className="input-velvet w-full rounded-lg px-3 py-2 font-mono text-sm"
                      />
                    </div>
                  )}

                  {pType === 'TIMELINE_ORDER' && (
                    <div>
                      <label className="block text-[11px] uppercase tracking-[0.16em] text-[#e2c27a] mb-1">
                        Expected Card IDs in Chronological Order (comma-separated)
                      </label>
                      <input
                        type="text"
                        value={expectedOrderText}
                        onChange={(e) => setExpectedOrderText(e.target.value)}
                        placeholder="item_1, item_2, item_3, item_4"
                        className="input-velvet w-full rounded-lg px-3 py-2 font-mono text-sm"
                      />
                    </div>
                  )}

                  {pType !== 'MULTIPLE_CHOICE' && pType !== 'TIMELINE_ORDER' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] uppercase tracking-[0.16em] text-[#e2c27a] mb-1">
                          Accepted Answer Variants (one per line)
                        </label>
                        <textarea
                          id="gm-accepted-answers-input"
                          rows={3}
                          value={acceptedAnswersText}
                          onChange={(e) => setAcceptedAnswersText(e.target.value)}
                          placeholder="accepted variant 1&#10;accepted variant 2"
                          className="input-velvet w-full rounded-lg px-3 py-2 font-mono text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] uppercase tracking-[0.16em] text-[#e2c27a] mb-1">
                          Normalization
                        </label>
                        <select
                          value={normalizationMode}
                          onChange={(e) =>
                            setNormalizationMode(
                              e.target.value as 'trim_lower' | 'exact' | 'alphanumeric'
                            )
                          }
                          className="input-velvet w-full rounded-lg px-3 py-2 text-sm"
                        >
                          <option value="trim_lower">Trim + Case-Insensitive</option>
                          <option value="exact">Exact Match</option>
                          <option value="alphanumeric">Alphanumeric Only</option>
                        </select>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] uppercase tracking-[0.16em] text-[#e2c27a] mb-1">
                      GM Solution Notes
                    </label>
                    <input
                      type="text"
                      value={solutionNotes}
                      onChange={(e) => setSolutionNotes(e.target.value)}
                      className="input-velvet w-full rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <button
                  id="gm-save-puzzle-btn"
                  type="submit"
                  disabled={saving !== null}
                  className="btn-wax rounded-lg py-3 px-5 font-display text-base font-semibold uppercase tracking-[0.12em] inline-flex items-center gap-2 cursor-pointer disabled:opacity-55"
                >
                  <Save className="w-4 h-4" />
                  {saving === 'puzzle'
                    ? 'Saving to Vault…'
                    : 'Save Puzzle & Answer Key'}
                </button>
              </form>

              {/* 3-Tier Hints Editor */}
              <form
                onSubmit={handleSaveHints}
                className="velvet-panel rounded-xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex items-center gap-2">
                  <Lightbulb className="w-4 h-4 text-[#e2c27a]" />
                  <h3 className="text-xl font-semibold text-[#f4ebda]">
                    Three-Tier Progressive Hints
                  </h3>
                </div>

                <div className="space-y-3">
                  {hintDrafts.map((hint) => (
                    <div
                      key={hint.tier}
                      className="rounded-lg border border-[#c7a052]/25 bg-[#0c1913]/75 p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs uppercase text-[#e2c27a]">
                          Level {hint.tier} (
                          {hint.tier === 1
                            ? 'Topic Hint'
                            : hint.tier === 2
                              ? 'Specific Factual Clue'
                              : 'Near-Solution Guidance'}
                          )
                        </span>
                        <div className="flex items-center gap-4 text-xs text-[#f4ebda]/80">
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={hint.is_active}
                              onChange={(e) =>
                                updateHintDraft(hint.tier, {
                                  is_active: e.target.checked,
                                })
                              }
                            />
                            Active
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={hint.requires_gm_approval}
                              onChange={(e) =>
                                updateHintDraft(hint.tier, {
                                  requires_gm_approval: e.target.checked,
                                })
                              }
                            />
                            Require GM Approval
                          </label>
                        </div>
                      </div>

                      <input
                        type="text"
                        value={hint.title}
                        onChange={(e) =>
                          updateHintDraft(hint.tier, { title: e.target.value })
                        }
                        className="input-velvet w-full rounded-lg px-3 py-2 text-sm"
                        placeholder="Hint label"
                      />
                      <textarea
                        rows={2}
                        value={hint.content}
                        onChange={(e) =>
                          updateHintDraft(hint.tier, { content: e.target.value })
                        }
                        className="input-velvet w-full rounded-lg px-3 py-2 text-sm"
                        placeholder="Hint text shown when Mie unlocks this level"
                      />
                    </div>
                  ))}
                </div>

                <button
                  id="gm-save-hints-btn"
                  type="submit"
                  disabled={saving !== null}
                  className="btn-brass rounded-lg py-2.5 px-5 font-display text-sm font-bold uppercase tracking-[0.12em] inline-flex items-center gap-2 cursor-pointer disabled:opacity-55"
                >
                  <Save className="w-4 h-4" />
                  {saving === 'hints' ? 'Saving Hints…' : 'Save 3-Tier Hints'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
