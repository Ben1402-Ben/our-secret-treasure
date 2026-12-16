import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  FileJson,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Mail,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  validateContentPackage,
  type ContentPackagePuzzle,
  type ContentPackageV1,
} from '../../lib/contentPackage';
import { CraftingArtGlyph } from '../game/CraftingArtGlyph';
import { MemoryCraftingWorkbench } from '../game/MemoryCraftingWorkbench';
import { ProgressiveHintsPanel } from '../game/ProgressiveHintsPanel';
import { InvitationStudioPanel } from './InvitationStudioPanel';
import type {
  AssetRegistryEntry,
  CraftingActionPayload,
  CraftingItem,
  CraftingPrimitive,
  HintSlot,
  PuzzleWorkspaceData,
  SessionStatus,
  SubmitAnswerResponse,
} from '../../types/database';

type StudioTab =
  | 'puzzles'
  | 'items'
  | 'assets'
  | 'world'
  | 'import_export'
  | 'preview_publish'
  | 'invitation';

const ALL_PRIMITIVES: CraftingPrimitive[] = [
  'COLLECT',
  'COMBINE',
  'PLACE',
  'SEQUENCE',
  'CONNECT',
];

const GLYPH_KEYS = [
  'coffee_beans',
  'kettle',
  'cup',
  'coffee_memory',
  'leaf',
  'flame',
  'droplet',
  'lantern',
  'lantern_lit',
  'compass',
  'needle',
  'shield',
  'scroll',
  'waves',
  'sand',
  'shell',
  'anchor',
  'ocean_memory',
  'lens',
  'telescope',
  'telescope_lit',
  'star',
  'disc',
  'music',
  'flower',
  'pouch',
  'sachet',
  'sparkle',
];

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

interface ContentStudioProps {
  sessionId: string;
  sessionStatus: SessionStatus;
  onPublished: () => Promise<void>;
}

export function ContentStudio({
  sessionId,
  sessionStatus,
  onPublished,
}: ContentStudioProps) {
  const [tab, setTab] = useState<StudioTab>('puzzles');
  const [pkg, setPkg] = useState<ContentPackageV1 | null>(null);
  const [hasSavedDraft, setHasSavedDraft] = useState(false);
  const [hasPreviousSnapshot, setHasPreviousSnapshot] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Puzzle Editor state
  const [selectedPuzzleNum, setSelectedPuzzleNum] = useState<number>(1);
  const [showAdvancedJson, setShowAdvancedJson] = useState(false);
  const [advancedJsonText, setAdvancedJsonText] = useState('');
  const [placingItemId, setPlacingItemId] = useState<string | null>(null);

  // Item Editor state
  const [newItemId, setNewItemId] = useState('');
  const [newItemName, setNewItemName] = useState('');
  const [newItemDesc, setNewItemDesc] = useState('');
  const [newItemAssetId, setNewItemAssetId] = useState('');
  const [newItemIsReward, setNewItemIsReward] = useState(false);

  // Asset Upload state
  const [newAssetId, setNewAssetId] = useState('');
  const [newAssetType, setNewAssetType] =
    useState<AssetRegistryEntry['asset_type']>('item_art');
  const [newAssetGlyph, setNewAssetGlyph] = useState('sparkle');
  const [newAssetAlt, setNewAssetAlt] = useState('');
  const [uploadBucket, setUploadBucket] = useState<'memories' | 'map-fragments'>(
    'memories'
  );
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});

  // Import/Export state
  const [importText, setImportText] = useState('');
  const [importPreviewPkg, setImportPreviewPkg] =
    useState<ContentPackageV1 | null>(null);
  const [importErrors, setImportErrors] = useState<string[]>([]);

  // Preview & Publish state (100% isolated from Mie's progress!)
  const [previewPuzzleNum, setPreviewPuzzleNum] = useState<number>(1);
  const [previewResult, setPreviewResult] =
    useState<SubmitAnswerResponse | null>(null);
  const [previewSolved, setPreviewSolved] = useState(false);
  const [previewHintsUnlocked, setPreviewHintsUnlocked] = useState<number[]>([]);
  const [previewResetKey, setPreviewResetKey] = useState(0);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [overrideActiveSession, setOverrideActiveSession] = useState(false);

  const loadStudioData = useCallback(async (showSpinner = true) => {
    if (showSpinner) {
      setLoading(true);
    }
    setErrorMsg(null);

    const [exportRes, stateRes] = await Promise.all([
      supabase.rpc('gm_export_content_package', { p_session_id: sessionId }),
      supabase
        .from('content_studio_state')
        .select('draft_package_json, previous_published_json')
        .eq('session_id', sessionId)
        .maybeSingle(),
    ]);

    if (exportRes.error || !exportRes.data) {
      setErrorMsg(
        exportRes.error?.message ?? 'Failed to load published content package.'
      );
      setLoading(false);
      return;
    }

    const published = exportRes.data as ContentPackageV1;
    const savedDraft = (stateRes.data?.draft_package_json ??
      null) as ContentPackageV1 | null;

    setHasSavedDraft(Boolean(savedDraft));
    setHasPreviousSnapshot(Boolean(stateRes.data?.previous_published_json));
    setPkg(savedDraft ?? published);
    setLoading(false);
  }, [sessionId]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      await loadStudioData(false);
    })();
    return () => {
      active = false;
    };
  }, [loadStudioData]);

  // Resolve lightweight signed previews for private storage:// assets on demand
  useEffect(() => {
    if (tab !== 'assets' || !pkg) return;
    const storageAssets = pkg.assets.filter((a) =>
      a.url?.startsWith('storage://')
    );
    if (storageAssets.length === 0) return;

    let cancelled = false;
    (async () => {
      const next: Record<string, string> = {};
      for (const a of storageAssets) {
        const raw = a.url!.replace('storage://', '');
        const slash = raw.indexOf('/');
        if (slash === -1) continue;
        const bucket = raw.slice(0, slash);
        const path = raw.slice(slash + 1);
        const { data } = await supabase.storage
          .from(bucket)
          .createSignedUrl(path, 300);
        if (data?.signedUrl) {
          next[a.asset_id] = data.signedUrl;
        }
      }
      if (!cancelled) setSignedUrls(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [tab, pkg]);

  const validation = useMemo(
    () => (pkg ? validateContentPackage(pkg) : null),
    [pkg]
  );

  const selectedPuzzle = useMemo(
    () =>
      pkg?.puzzles.find((p) => p.puzzle_number === selectedPuzzleNum) ??
      pkg?.puzzles[0] ??
      null,
    [pkg, selectedPuzzleNum]
  );

  const assetMap = useMemo(() => {
    const m = new Map<string, AssetRegistryEntry>();
    for (const a of pkg?.assets ?? []) m.set(a.asset_id, a);
    return m;
  }, [pkg]);

  const itemMap = useMemo(() => {
    const m = new Map<string, CraftingItem>();
    for (const i of pkg?.items ?? []) m.set(i.item_id, i);
    return m;
  }, [pkg]);

  function updatePuzzle(
    puzzleNumber: number,
    updater: (p: ContentPackagePuzzle) => ContentPackagePuzzle
  ) {
    setPkg((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        puzzles: prev.puzzles.map((p) =>
          p.puzzle_number === puzzleNumber ? updater(p) : p
        ),
      };
    });
  }

  async function handleSaveDraft() {
    if (!pkg) return;
    setBusy('save_draft');
    setStatusMsg(null);
    setErrorMsg(null);
    const { error } = await supabase.rpc('gm_save_content_draft', {
      p_session_id: sessionId,
      p_draft_json: pkg,
    });
    setBusy(null);
    if (error) {
      setErrorMsg(error.message);
    } else {
      setHasSavedDraft(true);
      setStatusMsg(
        'Draft saved privately. Published game content for Mie is untouched.'
      );
    }
  }

  async function handleDiscardDraft() {
    setBusy('discard');
    setStatusMsg(null);
    setErrorMsg(null);
    const { error } = await supabase.rpc('gm_save_content_draft', {
      p_session_id: sessionId,
      p_draft_json: null,
    });
    setBusy(null);
    if (error) {
      setErrorMsg(error.message);
      return;
    }
    setStatusMsg('Draft discarded. Reloaded current published content.');
    await loadStudioData();
  }

  async function handlePublishDraft() {
    if (!pkg || !validation?.valid) {
      setErrorMsg('Resolve all validation errors before publishing.');
      return;
    }
    setBusy('publish');
    setStatusMsg(null);
    setErrorMsg(null);
    const { error } = await supabase.rpc('gm_publish_content_package', {
      p_session_id: sessionId,
      p_package_json: pkg,
      p_force_active: overrideActiveSession,
    });
    setBusy(null);
    if (error) {
      setErrorMsg(error.message);
      return;
    }
    setConfirmPublish(false);
    setOverrideActiveSession(false);
    setHasSavedDraft(false);
    setHasPreviousSnapshot(true);
    setStatusMsg(
      'Content published atomically! Previous configuration saved for 1-click rollback.'
    );
    await onPublished();
    await loadStudioData();
  }

  async function handleRestorePrevious() {
    setBusy('restore');
    setStatusMsg(null);
    setErrorMsg(null);
    const { error } = await supabase.rpc('gm_restore_previous_published', {
      p_session_id: sessionId,
      p_force_active: overrideActiveSession,
    });
    setBusy(null);
    if (error) {
      setErrorMsg(error.message);
      return;
    }
    setStatusMsg('Previous published configuration restored cleanly.');
    await onPublished();
    await loadStudioData();
  }

  // Asset upload to private Supabase Storage
  async function handleFileUpload(
    e: ChangeEvent<HTMLInputElement>,
    targetAssetId?: string
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !pkg) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setErrorMsg(
        `Unsupported file type "${file.type}". Allowed: PNG, JPEG, or WebP images only (video is not supported).`
      );
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setErrorMsg('File exceeds 10 MB safety limit.');
      return;
    }

    const assetId = (targetAssetId ?? newAssetId).trim().toLowerCase();
    if (!assetId || !/^[a-z0-9_-]+$/.test(assetId)) {
      setErrorMsg(
        'Provide a valid stable asset_id (lowercase letters, numbers, _ or -) before uploading.'
      );
      return;
    }

    setBusy('upload');
    setErrorMsg(null);
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `studio/${assetId}-${Date.now()}-${safeName}`;

    const { error: uploadErr } = await supabase.storage
      .from(uploadBucket)
      .upload(storagePath, file, { contentType: file.type, upsert: true });

    if (uploadErr) {
      setBusy(null);
      setErrorMsg(`Private Storage upload failed: ${uploadErr.message}`);
      return;
    }

    const storageRef = `storage://${uploadBucket}/${storagePath}`;
    const existing = pkg.assets.find((a) => a.asset_id === assetId);

    setPkg((prev) => {
      if (!prev) return prev;
      if (existing) {
        return {
          ...prev,
          assets: prev.assets.map((a) =>
            a.asset_id === assetId ? { ...a, url: storageRef } : a
          ),
        };
      }
      return {
        ...prev,
        assets: [
          ...prev.assets,
          {
            asset_id: assetId,
            asset_type: newAssetType,
            url: storageRef,
            glyph_key: newAssetGlyph || 'sparkle',
            alt_text: newAssetAlt.trim() || assetId,
            is_demo: false,
          },
        ],
      };
    });

    setNewAssetId('');
    setNewAssetAlt('');
    setBusy(null);
    setStatusMsg(
      `Uploaded to private bucket "${uploadBucket}" and linked to stable asset "${assetId}". Save Draft or Publish to persist.`
    );
  }

  async function handleRewardImageUpload(
    e: ChangeEvent<HTMLInputElement>,
    puzzleNumber: number
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setErrorMsg(
        `Unsupported reward file "${file.type}". Upload a PNG, JPEG, or WebP picture only.`
      );
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setErrorMsg('Picture exceeds 10 MB safety limit.');
      return;
    }

    setBusy('reward_upload');
    setErrorMsg(null);
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `rewards/trial-${puzzleNumber}-${Date.now()}-${safeName}`;

    const { error: uploadErr } = await supabase.storage
      .from('memories')
      .upload(storagePath, file, { contentType: file.type, upsert: true });

    setBusy(null);
    if (uploadErr) {
      setErrorMsg(`Private reward image upload failed: ${uploadErr.message}`);
      return;
    }

    updatePuzzle(puzzleNumber, (p) => ({
      ...p,
      trial_reward: {
        reward_type: 'image',
        reward_title: p.trial_reward?.reward_title || p.title,
        reward_letter_body: null,
        reward_image_path: storagePath,
      },
    }));
    setStatusMsg(
      `Uploaded private reward picture for Trial #${puzzleNumber} (kept hidden until Mie solves Trial #${puzzleNumber}).`
    );
  }

  function handleCreateItem() {
    if (!pkg) return;
    const id = newItemId.trim().toLowerCase();
    if (!/^[a-z0-9_-]+$/.test(id)) {
      setErrorMsg('item_id must use lowercase letters, numbers, _ or -.');
      return;
    }
    if (pkg.items.some((i) => i.item_id === id)) {
      setErrorMsg(`Item "${id}" already exists.`);
      return;
    }
    if (!newItemName.trim()) {
      setErrorMsg('Display name is required.');
      return;
    }

    setPkg((prev) =>
      prev
        ? {
            ...prev,
            items: [
              ...prev.items,
              {
                item_id: id,
                display_name: newItemName.trim(),
                description: newItemDesc.trim(),
                asset_id: newItemAssetId || null,
                is_crafted_reward: newItemIsReward,
                is_demo: true,
              },
            ],
          }
        : prev
    );
    setNewItemId('');
    setNewItemName('');
    setNewItemDesc('');
    setStatusMsg(`Added item "${id}" to draft.`);
    setErrorMsg(null);
  }

  function getItemReferences(itemId: string): number[] {
    if (!pkg) return [];
    return pkg.puzzles
      .filter((p) => JSON.stringify(p).includes(`"${itemId}"`))
      .map((p) => p.puzzle_number);
  }

  function handleExportJsonDownload() {
    if (!pkg) return;
    const blob = new Blob([JSON.stringify(pkg, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `our-secret-treasure-content-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg(
      'Exported canonical JSON content package (configuration only; excludes credentials & player progress).'
    );
  }

  function handleParseImport(rawText: string) {
    setImportText(rawText);
    setImportPreviewPkg(null);
    setImportErrors([]);
    if (!rawText.trim()) return;
    try {
      const parsed = JSON.parse(rawText);
      const res = validateContentPackage(parsed);
      if (!res.valid) {
        setImportErrors(res.errors);
      } else {
        setImportPreviewPkg(parsed as ContentPackageV1);
      }
    } catch (err) {
      setImportErrors([`JSON parse error: ${(err as Error).message}`]);
    }
  }

  function handleApplyImportToDraft() {
    if (!importPreviewPkg || !pkg) return;
    // Merge imported assets/items/puzzles cleanly into current draft
    const mergedAssets = new Map(pkg.assets.map((a) => [a.asset_id, a]));
    for (const a of importPreviewPkg.assets) mergedAssets.set(a.asset_id, a);

    const mergedItems = new Map(pkg.items.map((i) => [i.item_id, i]));
    for (const i of importPreviewPkg.items) mergedItems.set(i.item_id, i);

    const importedByNum = new Map(
      importPreviewPkg.puzzles.map((p) => [p.puzzle_number, p])
    );
    const mergedPuzzles = pkg.puzzles.map(
      (p) => importedByNum.get(p.puzzle_number) ?? p
    );

    setPkg({
      ...pkg,
      assets: Array.from(mergedAssets.values()),
      items: Array.from(mergedItems.values()),
      puzzles: mergedPuzzles,
      world: importPreviewPkg.world ?? pkg.world,
    });
    setImportPreviewPkg(null);
    setImportText('');
    setStatusMsg(
      'Validated package loaded into Draft! Preview and Publish when ready.'
    );
    setTab('preview_publish');
  }

  // Isolated Preview Workspace Builder (uses REAL MemoryCraftingWorkbench!)
  const previewPuzzle = useMemo(
    () =>
      pkg?.puzzles.find((p) => p.puzzle_number === previewPuzzleNum) ??
      pkg?.puzzles[0] ??
      null,
    [pkg, previewPuzzleNum]
  );

  const previewWorkspace = useMemo<PuzzleWorkspaceData | null>(() => {
    if (!pkg || !previewPuzzle) return null;
    const hints: HintSlot[] = (previewPuzzle.hints ?? []).map((h) => ({
      id: `preview-hint-${previewPuzzle.puzzle_number}-${h.tier}`,
      tier: h.tier,
      title: h.title,
      is_unlocked: previewHintsUnlocked.includes(h.tier),
      requires_gm_approval: false,
      unlocked_at: previewHintsUnlocked.includes(h.tier)
        ? '2026-01-01T00:00:00.000Z'
        : null,
      content: previewHintsUnlocked.includes(h.tier) ? h.content : null,
    }));

    return {
      puzzle: {
        id: `preview-puzzle-${previewPuzzle.puzzle_number}`,
        session_id: sessionId,
        chapter_id: 'preview-chapter',
        puzzle_number: previewPuzzle.puzzle_number,
        order_in_chapter: ((previewPuzzle.puzzle_number - 1) % 4) + 1,
        title: previewPuzzle.title,
        story_intro: previewPuzzle.story_intro ?? previewPuzzle.prompt,
        prompt: previewPuzzle.prompt,
        instructions: '',
        puzzle_type: 'MULTIPLE_CHOICE',
        difficulty: 'Hard',
        points: 100,
        media_url: null,
        media_caption: null,
        options_json: [],
        crafting_config_json: previewPuzzle.crafting_config,
        status: previewSolved ? 'solved' : 'active',
        wrong_attempt_count: 0,
        solved_at: previewSolved ? '2026-01-01T00:00:00.000Z' : null,
        success_feedback: 'Preview validated cleanly by the live crafting engine!',
      },
      crafting_items: pkg.items,
      crafting_assets: pkg.assets.map((a) => ({
        ...a,
        url: signedUrls[a.asset_id] ?? (a.url?.startsWith('storage://') ? null : a.url),
      })),
      hints_enabled: true,
      hints,
      attempts: [],
    };
  }, [pkg, previewPuzzle, previewHintsUnlocked, previewSolved, sessionId, signedUrls]);

  async function handlePreviewCraftSubmit(action: CraftingActionPayload) {
    if (!previewPuzzle) return;
    setBusy('preview_submit');
    const { data, error } = await supabase.rpc('gm_preview_crafting_action', {
      p_crafting_config: previewPuzzle.crafting_config,
      p_crafting_solution: previewPuzzle.crafting_solution,
      p_crafting_action: action,
    });
    setBusy(null);
    if (error || !data) {
      setPreviewResult({
        is_correct: false,
        already_solved: false,
        feedback: error?.message ?? 'Preview validation failed.',
      });
      return;
    }

    const reward = previewPuzzle.crafting_config.reward_item_id
      ? itemMap.get(previewPuzzle.crafting_config.reward_item_id)
      : null;
    const rewardAsset = reward?.asset_id ? assetMap.get(reward.asset_id) : null;

    const isCorrect = Boolean((data as { is_correct: boolean }).is_correct);
    setPreviewSolved(isCorrect);
    setPreviewResult({
      is_correct: isCorrect,
      already_solved: false,
      relocated: !isCorrect,
      feedback: (data as { feedback: string }).feedback,
      trial_reward: isCorrect ? (previewPuzzle.trial_reward ?? null) : null,
      crafted_reward:
        isCorrect && reward
          ? {
              item_id: reward.item_id,
              display_name: reward.display_name,
              description: reward.description,
              asset_url: rewardAsset?.url?.startsWith('storage://')
                ? signedUrls[rewardAsset.asset_id] ?? null
                : rewardAsset?.url ?? null,
              glyph_key: rewardAsset?.glyph_key ?? 'sparkle',
            }
          : null,
    });
  }

  if (loading || !pkg) {
    return (
      <div className="velvet-panel rounded-xl p-8 text-center text-[#f4ebda]">
        Loading Private Content Studio…
      </div>
    );
  }

  const tabs: { id: StudioTab; label: string; icon: typeof Layers }[] = [
    { id: 'puzzles', label: 'Puzzles', icon: Layers },
    { id: 'items', label: 'Items & Recipes', icon: Package },
    { id: 'assets', label: 'Assets', icon: ImageIcon },
    { id: 'world', label: 'World & Memories', icon: FolderOpen },
    { id: 'import_export', label: 'Import / Export', icon: FileJson },
    { id: 'preview_publish', label: 'Preview & Publish', icon: Eye },
    { id: 'invitation', label: 'Final Invitation', icon: Mail },
  ];

  return (
    <section className="space-y-4" data-testid="content-studio">
      {/* Studio Top Toolbar */}
      <div className="velvet-panel rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                id={`studio-tab-${t.id}`}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold uppercase tracking-wider cursor-pointer transition ${
                  active
                    ? 'bg-[#d4ae60] text-[#171007]'
                    : 'bg-[#10241b] border border-[#c7a052]/30 text-[#f4ebda]/85 hover:border-[#e5c278]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
              validation?.valid
                ? 'bg-[#173526] border-[#52c784]/50 text-[#9ae6b4]'
                : 'bg-[#4f161b] border-[#e07076]/60 text-[#ffd2d5]'
            }`}
          >
            {validation?.valid
              ? 'Draft Valid'
              : `${validation?.errors.length ?? 0} Validation Issue(s)`}
          </span>

          <button
            id="studio-save-draft-btn"
            type="button"
            disabled={busy !== null}
            onClick={handleSaveDraft}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1c3d2d] border border-[#c7a052]/45 px-3 py-2 text-xs font-semibold text-[#f4ebda] hover:bg-[#244e3a] cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {busy === 'save_draft' ? 'Saving…' : 'Save Draft'}
          </button>

          {hasSavedDraft && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={handleDiscardDraft}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#c7a052]/30 px-2.5 py-2 text-xs text-[#e2c27a] hover:bg-[#1a2c22] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Discard Draft
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banners */}
      {statusMsg && (
        <div
          id="studio-status-banner"
          className="rounded-lg bg-[#163626] border border-[#52c784]/50 px-4 py-2.5 text-sm text-[#dcf7e6] flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 text-[#52c784]" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div
          id="studio-error-banner"
          className="rounded-lg bg-[#4d1419] border border-[#e07076]/60 px-4 py-2.5 text-sm text-[#ffd8db] flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 text-[#f6a5aa]" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* =====================================================================
          TAB 1: PUZZLES EDITOR (Configuration-Aware for All 12 Trials)
          ===================================================================== */}
      {tab === 'puzzles' && selectedPuzzle && (
        <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-4">
          {/* Trial Selector Sidebar */}
          <div className="velvet-panel rounded-xl p-3 space-y-1.5">
            <p className="text-[11px] uppercase tracking-[0.2em] text-[#d4ae60] font-semibold px-2 pb-1">
              12 Trials (3 Chapters)
            </p>
            {pkg.puzzles.map((p) => {
              const ch = Math.ceil(p.puzzle_number / 4);
              const active = p.puzzle_number === selectedPuzzle.puzzle_number;
              return (
                <button
                  key={p.puzzle_number}
                  type="button"
                  onClick={() => {
                    setSelectedPuzzleNum(p.puzzle_number);
                    setShowAdvancedJson(false);
                  }}
                  className={`w-full text-left rounded-lg px-3 py-2 text-xs transition cursor-pointer ${
                    active
                      ? 'bg-[#d4ae60] text-[#171007] font-semibold'
                      : 'bg-[#0e2018]/80 text-[#f4ebda]/85 hover:bg-[#173226]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span>Trial #{p.puzzle_number}</span>
                    <span className="text-[10px] opacity-75">Ch {ch}</span>
                  </div>
                  <div className="truncate mt-0.5">{p.title}</div>
                </button>
              );
            })}
          </div>

          {/* Configuration-Aware Puzzle Form */}
          <div className="velvet-panel rounded-xl p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-semibold text-[#f4ebda]">
                Trial #{selectedPuzzle.puzzle_number} — {selectedPuzzle.title}
              </h2>
              <button
                type="button"
                onClick={() => {
                  if (!showAdvancedJson) {
                    setAdvancedJsonText(
                      JSON.stringify(
                        {
                          crafting_config: selectedPuzzle.crafting_config,
                          crafting_solution: selectedPuzzle.crafting_solution,
                        },
                        null,
                        2
                      )
                    );
                  }
                  setShowAdvancedJson((v) => !v);
                }}
                className="text-xs text-[#e2c27a] underline cursor-pointer"
              >
                {showAdvancedJson ? 'Hide Advanced JSON' : 'Advanced JSON'}
              </button>
            </div>

            {/* Core Metadata */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs text-[#e2c27a]">Puzzle Title</span>
                <input
                  id="studio-puzzle-title"
                  type="text"
                  value={selectedPuzzle.title}
                  onChange={(e) =>
                    updatePuzzle(selectedPuzzle.puzzle_number, (p) => ({
                      ...p,
                      title: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-lg bg-[#0b1913] border border-[#c7a052]/40 px-3 py-2 text-sm text-[#f4ebda]"
                />
              </label>

              <label className="block">
                <span className="text-xs text-[#e2c27a]">
                  Crafted Reward Item
                </span>
                <select
                  value={selectedPuzzle.crafting_config.reward_item_id ?? ''}
                  onChange={(e) =>
                    updatePuzzle(selectedPuzzle.puzzle_number, (p) => ({
                      ...p,
                      crafting_config: {
                        ...p.crafting_config,
                        reward_item_id: e.target.value || undefined,
                      },
                    }))
                  }
                  className="mt-1 w-full rounded-lg bg-[#0b1913] border border-[#c7a052]/40 px-3 py-2 text-sm text-[#f4ebda]"
                >
                  <option value="">(None)</option>
                  {pkg.items.map((i) => (
                    <option key={i.item_id} value={i.item_id}>
                      {i.display_name} ({i.item_id})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block">
              <span className="text-xs text-[#e2c27a]">
                Objective Clue (Shown to Player)
              </span>
              <textarea
                id="studio-puzzle-clue"
                rows={2}
                value={selectedPuzzle.crafting_config.objective_hint ?? ''}
                onChange={(e) =>
                  updatePuzzle(selectedPuzzle.puzzle_number, (p) => ({
                    ...p,
                    crafting_config: {
                      ...p.crafting_config,
                      objective_hint: e.target.value,
                    },
                  }))
                }
                className="mt-1 w-full rounded-lg bg-[#0b1913] border border-[#c7a052]/40 px-3 py-2 text-sm text-[#f4ebda]"
              />
            </label>

            {/* Interaction Primitives */}
            <div>
              <span className="text-xs text-[#e2c27a] block mb-1.5">
                Interaction Primitives (Composable)
              </span>
              <div className="flex flex-wrap gap-2">
                {ALL_PRIMITIVES.map((prim) => {
                  const enabled =
                    selectedPuzzle.crafting_config.primitives.includes(prim);
                  return (
                    <button
                      key={prim}
                      type="button"
                      onClick={() =>
                        updatePuzzle(selectedPuzzle.puzzle_number, (p) => {
                          const curr = p.crafting_config.primitives;
                          const next = enabled
                            ? curr.filter((x) => x !== prim)
                            : [...curr, prim];
                          return {
                            ...p,
                            crafting_config: {
                              ...p.crafting_config,
                              primitives: next.length > 0 ? next : [prim],
                            },
                          };
                        })
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        enabled
                          ? 'bg-[#224c37] border-[#66c28f] text-[#eaf9ef]'
                          : 'bg-[#0b1913] border-[#c7a052]/30 text-[#f4ebda]/60'
                      }`}
                    >
                      {prim}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* COLLECT: Click-to-Position Scene Objects */}
            {selectedPuzzle.crafting_config.primitives.includes('COLLECT') && (
              <div className="rounded-xl bg-[#0c1b14] border border-[#c7a052]/30 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#e2c27a]">
                    Scene Objects & Click-to-Position Coordinates
                  </span>
                  <select
                    value={
                      selectedPuzzle.crafting_config.scene_bg_asset_id ?? ''
                    }
                    onChange={(e) =>
                      updatePuzzle(selectedPuzzle.puzzle_number, (p) => ({
                        ...p,
                        crafting_config: {
                          ...p.crafting_config,
                          scene_bg_asset_id: e.target.value,
                        },
                      }))
                    }
                    className="rounded bg-[#08130e] border border-[#c7a052]/35 px-2.5 py-1 text-xs text-[#f4ebda]"
                  >
                    {pkg.assets
                      .filter(
                        (a) =>
                          a.asset_type === 'environment_bg' ||
                          a.asset_type === 'photo'
                      )
                      .map((a) => (
                        <option key={a.asset_id} value={a.asset_id}>
                          Scene: {a.asset_id}
                        </option>
                      ))}
                  </select>
                </div>

                {/* Clickable Scene Preview */}
                <div
                  className="relative w-full aspect-[16/9] max-w-xl rounded-lg overflow-hidden border border-[#c7a052]/50 cursor-crosshair bg-[#071117]"
                  onClick={(e) => {
                    if (!placingItemId) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const x = Math.round(
                      ((e.clientX - rect.left) / rect.width) * 100
                    );
                    const y = Math.round(
                      ((e.clientY - rect.top) / rect.height) * 100
                    );
                    updatePuzzle(selectedPuzzle.puzzle_number, (p) => ({
                      ...p,
                      crafting_config: {
                        ...p.crafting_config,
                        scene_objects: (
                          p.crafting_config.scene_objects ?? []
                        ).map((o) =>
                          o.item_id === placingItemId ? { ...o, x, y } : o
                        ),
                      },
                    }));
                    setPlacingItemId(null);
                  }}
                >
                  <img
                    src={
                      assetMap.get(
                        selectedPuzzle.crafting_config.scene_bg_asset_id ?? ''
                      )?.url ?? '/assets/cabin-desk.jpg'
                    }
                    alt="Scene preview"
                    className="w-full h-full object-cover opacity-75 pointer-events-none"
                  />
                  {(selectedPuzzle.crafting_config.scene_objects ?? []).map(
                    (obj) => {
                      const item = itemMap.get(obj.item_id);
                      const asset = item?.asset_id
                        ? assetMap.get(item.asset_id)
                        : null;
                      return (
                        <button
                          key={obj.id}
                          type="button"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            setPlacingItemId(obj.item_id);
                          }}
                          style={{ left: `${obj.x}%`, top: `${obj.y}%` }}
                          className={`absolute -translate-x-1/2 -translate-y-1/2 px-2 py-1 rounded-full border text-[10px] flex items-center gap-1 cursor-pointer ${
                            placingItemId === obj.item_id
                              ? 'bg-[#d4ae60] text-[#171007] border-white'
                              : 'bg-[#0b1820]/90 text-[#f4ebda] border-[#e2c27a]'
                          }`}
                        >
                          <CraftingArtGlyph asset={asset} size="sm" />
                          <span>
                            {item?.display_name ?? obj.item_id} ({obj.x}%,{' '}
                            {obj.y}%)
                          </span>
                        </button>
                      );
                    }
                  )}
                </div>
                {placingItemId && (
                  <p className="text-xs text-[#f3ca75]">
                    Click anywhere on the scene image above to move &quot;
                    {itemMap.get(placingItemId)?.display_name ?? placingItemId}
                    &quot;.
                  </p>
                )}

                {/* Add / Remove Scene Objects */}
                <div className="flex flex-wrap items-center gap-2">
                  {(selectedPuzzle.crafting_config.scene_objects ?? []).map(
                    (obj) => (
                      <span
                        key={obj.id}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#142a1f] border border-[#c7a052]/30 px-2.5 py-1 text-xs text-[#f4ebda]"
                      >
                        {itemMap.get(obj.item_id)?.display_name ?? obj.item_id}
                        <button
                          type="button"
                          onClick={() =>
                            updatePuzzle(selectedPuzzle.puzzle_number, (p) => ({
                              ...p,
                              crafting_config: {
                                ...p.crafting_config,
                                scene_objects: (
                                  p.crafting_config.scene_objects ?? []
                                ).filter((o) => o.id !== obj.id),
                              },
                            }))
                          }
                          className="text-[#f08b91] hover:text-white cursor-pointer"
                          aria-label={`Remove ${obj.item_id}`}
                        >
                          ×
                        </button>
                      </span>
                    )
                  )}
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const itemId = e.target.value;
                      if (!itemId) return;
                      e.target.value = '';
                      updatePuzzle(selectedPuzzle.puzzle_number, (p) => ({
                        ...p,
                        crafting_config: {
                          ...p.crafting_config,
                          scene_objects: [
                            ...(p.crafting_config.scene_objects ?? []),
                            {
                              id: `obj_${itemId}`,
                              item_id: itemId,
                              x: 50,
                              y: 50,
                            },
                          ],
                        },
                      }));
                    }}
                    className="rounded-lg bg-[#08130e] border border-[#c7a052]/40 px-2.5 py-1 text-xs text-[#e2c27a]"
                  >
                    <option value="">+ Add Scene Relic…</option>
                    {pkg.items
                      .filter((i) => !i.is_crafted_reward)
                      .map((i) => (
                        <option key={i.item_id} value={i.item_id}>
                          {i.display_name} ({i.item_id})
                        </option>
                      ))}
                  </select>
                </div>
              </div>
            )}

            {/* COMBINE: Secret Recipe Selector */}
            {selectedPuzzle.crafting_config.primitives.includes('COMBINE') && (
              <div className="rounded-xl bg-[#0c1b14] border border-[#c7a052]/30 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#e2c27a]">
                    Required Recipe Ingredients (Server-Only Secret)
                  </span>
                  <label className="text-xs text-[#f4ebda]/80 flex items-center gap-1.5">
                    Tray Slots:
                    <input
                      type="number"
                      min={1}
                      max={6}
                      value={selectedPuzzle.crafting_config.combine_slots ?? 3}
                      onChange={(e) =>
                        updatePuzzle(selectedPuzzle.puzzle_number, (p) => ({
                          ...p,
                          crafting_config: {
                            ...p.crafting_config,
                            combine_slots: Math.max(
                              1,
                              Number(e.target.value) || 3
                            ),
                          },
                        }))
                      }
                      className="w-14 rounded bg-[#08130e] border border-[#c7a052]/40 px-2 py-0.5 text-xs text-[#f4ebda]"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(selectedPuzzle.crafting_config.scene_objects ?? []).map(
                    (obj) => {
                      const inRecipe = (
                        selectedPuzzle.crafting_solution.recipe_item_ids ?? []
                      ).includes(obj.item_id);
                      const item = itemMap.get(obj.item_id);
                      return (
                        <button
                          key={obj.item_id}
                          type="button"
                          onClick={() =>
                            updatePuzzle(selectedPuzzle.puzzle_number, (p) => {
                              const curr =
                                p.crafting_solution.recipe_item_ids ?? [];
                              const next = inRecipe
                                ? curr.filter((x) => x !== obj.item_id)
                                : [...curr, obj.item_id];
                              return {
                                ...p,
                                crafting_solution: {
                                  ...p.crafting_solution,
                                  recipe_item_ids: next,
                                },
                              };
                            })
                          }
                          className={`px-3 py-1.5 rounded-lg text-xs border cursor-pointer ${
                            inRecipe
                              ? 'bg-[#224c37] border-[#66c28f] text-[#eaf9ef] font-semibold'
                              : 'bg-[#08130e] border-[#c7a052]/30 text-[#f4ebda]/70'
                          }`}
                        >
                          {inRecipe ? '✓ ' : '+ '}
                          {item?.display_name ?? obj.item_id}
                        </button>
                      );
                    }
                  )}
                </div>
              </div>
            )}

            {/* PLACE: Slot -> Expected Item Mapping */}
            {selectedPuzzle.crafting_config.primitives.includes('PLACE') && (
              <div className="rounded-xl bg-[#0c1b14] border border-[#c7a052]/30 p-4 space-y-2.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#e2c27a] block">
                  Placement Sockets & Authoritative Answers
                </span>
                {(selectedPuzzle.crafting_config.placement_slots ?? []).map(
                  (slot) => (
                    <div
                      key={slot.slot_id}
                      className="flex flex-wrap items-center gap-2"
                    >
                      <input
                        type="text"
                        value={slot.label}
                        onChange={(e) =>
                          updatePuzzle(selectedPuzzle.puzzle_number, (p) => ({
                            ...p,
                            crafting_config: {
                              ...p.crafting_config,
                              placement_slots: (
                                p.crafting_config.placement_slots ?? []
                              ).map((s) =>
                                s.slot_id === slot.slot_id
                                  ? { ...s, label: e.target.value }
                                  : s
                              ),
                            },
                          }))
                        }
                        className="rounded bg-[#08130e] border border-[#c7a052]/35 px-2.5 py-1.5 text-xs text-[#f4ebda]"
                      />
                      <span className="text-xs text-[#e2c27a]">expects →</span>
                      <select
                        value={
                          selectedPuzzle.crafting_solution
                            .expected_placements?.[slot.slot_id] ?? ''
                        }
                        onChange={(e) =>
                          updatePuzzle(selectedPuzzle.puzzle_number, (p) => ({
                            ...p,
                            crafting_solution: {
                              ...p.crafting_solution,
                              expected_placements: {
                                ...(p.crafting_solution.expected_placements ??
                                  {}),
                                [slot.slot_id]: e.target.value,
                              },
                            },
                          }))
                        }
                        className="rounded bg-[#08130e] border border-[#c7a052]/35 px-2.5 py-1.5 text-xs text-[#f4ebda]"
                      >
                        <option value="">Select item…</option>
                        {(selectedPuzzle.crafting_config.scene_objects ?? []).map(
                          (o) => (
                            <option key={o.item_id} value={o.item_id}>
                              {itemMap.get(o.item_id)?.display_name ?? o.item_id}
                            </option>
                          )
                        )}
                      </select>
                    </div>
                  )
                )}
              </div>
            )}

            {/* Per-Trial Private Reward (Letter or Picture — Revealed in Weathered Pirate Frame) */}
            <div
              id="studio-trial-reward-section"
              className="rounded-xl bg-[#0c1b14] border border-[#c7a052]/35 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#e2c27a]">
                  Private Trial Reward (Revealed in Pirate Wooden Frame After Solve)
                </span>
                <select
                  id="studio-reward-type"
                  value={selectedPuzzle.trial_reward?.reward_type ?? 'none'}
                  onChange={(e) => {
                    const nextType = e.target.value as 'none' | 'letter' | 'image';
                    updatePuzzle(selectedPuzzle.puzzle_number, (p) => ({
                      ...p,
                      trial_reward: {
                        reward_type: nextType,
                        reward_title: p.trial_reward?.reward_title ?? p.title,
                        reward_letter_body:
                          nextType === 'letter'
                            ? p.trial_reward?.reward_letter_body ?? ''
                            : null,
                        reward_image_path:
                          nextType === 'image'
                            ? p.trial_reward?.reward_image_path ?? null
                            : null,
                      },
                    }));
                  }}
                  className="rounded bg-[#08130e] border border-[#c7a052]/40 px-2.5 py-1 text-xs text-[#f4ebda]"
                >
                  <option value="none">No Extra Reward</option>
                  <option value="letter">Private Letter</option>
                  <option value="image">Private Picture (PNG, JPEG, WebP)</option>
                </select>
              </div>

              {(selectedPuzzle.trial_reward?.reward_type ?? 'none') !== 'none' && (
                <div className="space-y-2.5">
                  <label className="block">
                    <span className="text-[11px] text-[#e2c27a]">Reward Frame Title</span>
                    <input
                      id="studio-reward-title"
                      type="text"
                      value={selectedPuzzle.trial_reward?.reward_title ?? ''}
                      onChange={(e) =>
                        updatePuzzle(selectedPuzzle.puzzle_number, (p) => ({
                          ...p,
                          trial_reward: {
                            reward_type: p.trial_reward?.reward_type ?? 'letter',
                            reward_title: e.target.value,
                            reward_letter_body:
                              p.trial_reward?.reward_letter_body ?? null,
                            reward_image_path:
                              p.trial_reward?.reward_image_path ?? null,
                          },
                        }))
                      }
                      className="mt-1 w-full rounded-lg bg-[#08130e] border border-[#c7a052]/35 px-3 py-1.5 text-xs text-[#f4ebda]"
                    />
                  </label>

                  {selectedPuzzle.trial_reward?.reward_type === 'letter' && (
                    <label className="block">
                      <span className="text-[11px] text-[#e2c27a]">
                        Private Letter Text (Kept Hidden Until Mie Solves Trial #{selectedPuzzle.puzzle_number})
                      </span>
                      <textarea
                        id="studio-reward-letter-body"
                        rows={4}
                        value={selectedPuzzle.trial_reward?.reward_letter_body ?? ''}
                        onChange={(e) =>
                          updatePuzzle(selectedPuzzle.puzzle_number, (p) => ({
                            ...p,
                            trial_reward: {
                              reward_type: 'letter',
                              reward_title: p.trial_reward?.reward_title ?? p.title,
                              reward_letter_body: e.target.value,
                              reward_image_path: null,
                            },
                          }))
                        }
                        className="mt-1 w-full rounded-lg bg-[#08130e] border border-[#c7a052]/35 px-3 py-2 text-xs text-[#f4ebda]"
                      />
                    </label>
                  )}

                  {selectedPuzzle.trial_reward?.reward_type === 'image' && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#08130e] border border-[#c7a052]/30 p-3">
                      <div className="min-w-0">
                        <p className="text-[11px] text-[#e2c27a]">
                          Private Storage Path (`memories` bucket):
                        </p>
                        <p className="text-xs font-mono text-[#f4ebda]/85 truncate">
                          {selectedPuzzle.trial_reward?.reward_image_path ||
                            'No picture uploaded yet'}
                        </p>
                      </div>
                      <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#d4ae60] text-[#171007] font-semibold text-xs px-3 py-1.5 cursor-pointer shrink-0">
                        <Upload className="w-3.5 h-3.5" />
                        {busy === 'reward_upload'
                          ? 'Uploading…'
                          : 'Upload PNG/JPEG/WebP'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) =>
                            handleRewardImageUpload(
                              e,
                              selectedPuzzle.puzzle_number
                            )
                          }
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 3 Progressive Hints */}
            <div className="rounded-xl bg-[#0c1b14] border border-[#c7a052]/30 p-4 space-y-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#e2c27a] block">
                Three Progressive Hints (Level 1 → Level 3)
              </span>
              {([1, 2, 3] as const).map((tier) => {
                const existing = selectedPuzzle.hints?.find(
                  (h) => h.tier === tier
                );
                return (
                  <label key={tier} className="block">
                    <span className="text-[11px] text-[#e2c27a]">
                      Level {tier} Hint
                    </span>
                    <input
                      id={`studio-hint-l${tier}`}
                      type="text"
                      value={existing?.content ?? ''}
                      onChange={(e) =>
                        updatePuzzle(selectedPuzzle.puzzle_number, (p) => {
                          const curr = p.hints ?? [];
                          const has = curr.some((h) => h.tier === tier);
                          const next = has
                            ? curr.map((h) =>
                                h.tier === tier
                                  ? { ...h, content: e.target.value }
                                  : h
                              )
                            : [
                                ...curr,
                                {
                                  tier,
                                  title: `Level ${tier} Clue`,
                                  content: e.target.value,
                                },
                              ];
                          return { ...p, hints: next };
                        })
                      }
                      className="mt-1 w-full rounded-lg bg-[#08130e] border border-[#c7a052]/35 px-3 py-1.5 text-xs text-[#f4ebda]"
                    />
                  </label>
                );
              })}
            </div>

            {/* Optional Advanced JSON Fallback */}
            {showAdvancedJson && (
              <div className="space-y-2">
                <textarea
                  rows={10}
                  value={advancedJsonText}
                  onChange={(e) => setAdvancedJsonText(e.target.value)}
                  className="w-full font-mono text-xs rounded-lg bg-[#07110d] border border-[#c7a052]/40 p-3 text-[#d8f3e3]"
                />
                <button
                  type="button"
                  onClick={() => {
                    try {
                      const parsed = JSON.parse(advancedJsonText);
                      updatePuzzle(selectedPuzzle.puzzle_number, (p) => ({
                        ...p,
                        crafting_config:
                          parsed.crafting_config ?? p.crafting_config,
                        crafting_solution:
                          parsed.crafting_solution ?? p.crafting_solution,
                      }));
                      setStatusMsg(
                        'Applied Advanced JSON to draft puzzle. Run validation before publishing.'
                      );
                      setErrorMsg(null);
                    } catch (err) {
                      setErrorMsg(
                        `Invalid JSON: ${(err as Error).message}`
                      );
                    }
                  }}
                  className="rounded-lg bg-[#c79844] text-[#171007] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  Apply JSON to Draft
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2: ITEMS & RECIPES REGISTRY
          ===================================================================== */}
      {tab === 'items' && (
        <div className="space-y-4">
          <div className="velvet-panel rounded-xl p-5 space-y-3">
            <h2 className="text-lg font-semibold text-[#f4ebda]">
              Create New Item (Stable ID)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                id="studio-new-item-id"
                type="text"
                placeholder="stable item_id (e.g. matcha_powder)"
                value={newItemId}
                onChange={(e) => setNewItemId(e.target.value)}
                className="rounded-lg bg-[#0b1913] border border-[#c7a052]/40 px-3 py-2 text-xs text-[#f4ebda]"
              />
              <input
                id="studio-new-item-name"
                type="text"
                placeholder="Display Name"
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                className="rounded-lg bg-[#0b1913] border border-[#c7a052]/40 px-3 py-2 text-xs text-[#f4ebda]"
              />
              <select
                value={newItemAssetId}
                onChange={(e) => setNewItemAssetId(e.target.value)}
                className="rounded-lg bg-[#0b1913] border border-[#c7a052]/40 px-3 py-2 text-xs text-[#f4ebda]"
              >
                <option value="">Select Artwork Asset…</option>
                {pkg.assets.map((a) => (
                  <option key={a.asset_id} value={a.asset_id}>
                    {a.asset_id} ({a.glyph_key})
                  </option>
                ))}
              </select>
              <button
                id="studio-create-item-btn"
                type="button"
                onClick={handleCreateItem}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#d4ae60] text-[#171007] font-semibold text-xs px-3 py-2 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Item
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                placeholder="Short narrative description…"
                value={newItemDesc}
                onChange={(e) => setNewItemDesc(e.target.value)}
                className="flex-1 min-w-[220px] rounded-lg bg-[#0b1913] border border-[#c7a052]/40 px-3 py-1.5 text-xs text-[#f4ebda]"
              />
              <label className="inline-flex items-center gap-2 text-xs text-[#e2c27a]">
                <input
                  type="checkbox"
                  checked={newItemIsReward}
                  onChange={(e) => setNewItemIsReward(e.target.checked)}
                />
                Crafted Memory Reward
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {pkg.items.map((item) => {
              const asset = item.asset_id ? assetMap.get(item.asset_id) : null;
              const refs = getItemReferences(item.item_id);
              return (
                <div
                  key={item.item_id}
                  className="velvet-panel rounded-xl p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-lg bg-[#0c1b22] border border-[#c7a052]/40 flex items-center justify-center shrink-0">
                        <CraftingArtGlyph asset={asset} size="sm" />
                      </div>
                      <div>
                        <p className="text-xs font-mono text-[#d4ae60]">
                          {item.item_id}
                        </p>
                        <input
                          type="text"
                          value={item.display_name}
                          onChange={(e) =>
                            setPkg((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    items: prev.items.map((x) =>
                                      x.item_id === item.item_id
                                        ? { ...x, display_name: e.target.value }
                                        : x
                                    ),
                                  }
                                : prev
                            )
                          }
                          className="mt-0.5 rounded bg-[#0a1711] border border-[#c7a052]/25 px-2 py-0.5 text-xs font-semibold text-[#f4ebda] w-full"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={refs.length > 0}
                      title={
                        refs.length > 0
                          ? `Referenced by Trial(s): ${refs.join(', ')}`
                          : 'Delete unreferenced item'
                      }
                      onClick={() =>
                        setPkg((prev) =>
                          prev
                            ? {
                                ...prev,
                                items: prev.items.filter(
                                  (x) => x.item_id !== item.item_id
                                ),
                              }
                            : prev
                        )
                      }
                      className="text-[#f08b91] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#f4ebda]/70">
                    <span>
                      Used in:{' '}
                      {refs.length > 0
                        ? `Trial #${refs.join(', #')}`
                        : 'Unused'}
                    </span>
                    <select
                      value={item.asset_id ?? ''}
                      onChange={(e) =>
                        setPkg((prev) =>
                          prev
                            ? {
                                ...prev,
                                items: prev.items.map((x) =>
                                  x.item_id === item.item_id
                                    ? { ...x, asset_id: e.target.value || null }
                                    : x
                                ),
                              }
                            : prev
                        )
                      }
                      className="rounded bg-[#08130e] border border-[#c7a052]/30 px-1.5 py-0.5 text-[11px] text-[#e2c27a]"
                    >
                      <option value="">No asset</option>
                      {pkg.assets.map((a) => (
                        <option key={a.asset_id} value={a.asset_id}>
                          {a.asset_id}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 3: PRIVATE ASSET LIBRARY
          ===================================================================== */}
      {tab === 'assets' && (
        <div className="space-y-4">
          <div className="velvet-panel rounded-xl p-5 space-y-3">
            <h2 className="text-lg font-semibold text-[#f4ebda]">
              Upload Private Artwork or Picture (Supabase Private Storage)
            </h2>
            <p className="text-xs text-[#f4ebda]/70">
              Uploaded pictures stay strictly private (`public = false`). PNG,
              JPEG, or WebP up to 10 MB (video is not supported). Stable asset
              IDs keep all existing puzzle references intact when replacing
              artwork.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <input
                type="text"
                placeholder="stable asset_id (e.g. art_my_photo)"
                value={newAssetId}
                onChange={(e) => setNewAssetId(e.target.value)}
                className="rounded-lg bg-[#0b1913] border border-[#c7a052]/40 px-3 py-2 text-xs text-[#f4ebda]"
              />
              <select
                value={newAssetType}
                onChange={(e) =>
                  setNewAssetType(
                    e.target.value as AssetRegistryEntry['asset_type']
                  )
                }
                className="rounded-lg bg-[#0b1913] border border-[#c7a052]/40 px-3 py-2 text-xs text-[#f4ebda]"
              >
                <option value="item_art">Item Art</option>
                <option value="environment_bg">Scene Background</option>
                <option value="photo">Personal Photo</option>
              </select>
              <select
                value={uploadBucket}
                onChange={(e) =>
                  setUploadBucket(
                    e.target.value as 'memories' | 'map-fragments'
                  )
                }
                className="rounded-lg bg-[#0b1913] border border-[#c7a052]/40 px-3 py-2 text-xs text-[#f4ebda]"
              >
                <option value="memories">Bucket: memories (private)</option>
                <option value="map-fragments">
                  Bucket: map-fragments (private)
                </option>
              </select>
              <select
                value={newAssetGlyph}
                onChange={(e) => setNewAssetGlyph(e.target.value)}
                className="rounded-lg bg-[#0b1913] border border-[#c7a052]/40 px-3 py-2 text-xs text-[#f4ebda]"
              >
                {GLYPH_KEYS.map((g) => (
                  <option key={g} value={g}>
                    Fallback glyph: {g}
                  </option>
                ))}
              </select>
              <label className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#d4ae60] text-[#171007] font-semibold text-xs px-3 py-2 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {busy === 'upload' ? 'Uploading…' : 'Upload Picture'}
                <input
                  type="file"
                  accept="image/png,image/webp,image/jpeg"
                  className="hidden"
                  onChange={(e) => handleFileUpload(e)}
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {pkg.assets.map((asset) => {
              const previewUrl =
                signedUrls[asset.asset_id] ??
                (asset.url?.startsWith('storage://') ? null : asset.url);
              return (
                <div
                  key={asset.asset_id}
                  className="velvet-panel rounded-xl p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-lg bg-[#0c1b22] border border-[#c7a052]/35 flex items-center justify-center shrink-0 overflow-hidden">
                      <CraftingArtGlyph
                        asset={{ ...asset, url: previewUrl }}
                        size="sm"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-mono text-[#e2c27a] truncate">
                        {asset.asset_id}
                      </p>
                      <p className="text-[11px] text-[#f4ebda]/70 truncate">
                        {asset.asset_type} ·{' '}
                        {asset.url ? 'Custom picture' : `SVG: ${asset.glyph_key}`}
                      </p>
                    </div>
                  </div>
                  <label className="shrink-0 rounded-lg border border-[#c7a052]/40 px-2.5 py-1 text-[11px] text-[#f4ebda] hover:bg-[#193528] cursor-pointer">
                    Replace
                    <input
                      type="file"
                      accept="image/png,image/webp,image/jpeg"
                      className="hidden"
                      onChange={(e) => handleFileUpload(e, asset.asset_id)}
                    />
                  </label>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 4: WORLD & MEMORIES (Landmarks, Discoveries, Fragments)
          ===================================================================== */}
      {tab === 'world' && (
        <div className="space-y-4">
          {/* Map Fragments */}
          <div className="velvet-panel rounded-xl p-5 space-y-3">
            <h2 className="text-lg font-semibold text-[#f4ebda]">
              3 Map Fragments (Final Sanctuary Remains Sealed)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {(pkg.world?.fragments ?? []).map((frag) => (
                <div
                  key={frag.fragment_number}
                  className="rounded-lg bg-[#0c1b14] border border-[#c7a052]/30 p-3 space-y-2"
                >
                  <p className="text-xs font-mono text-[#d4ae60]">
                    Fragment #{frag.fragment_number}
                  </p>
                  <input
                    type="text"
                    value={frag.title}
                    onChange={(e) =>
                      setPkg((prev) =>
                        prev
                          ? {
                              ...prev,
                              world: {
                                ...prev.world,
                                fragments: (prev.world?.fragments ?? []).map(
                                  (f) =>
                                    f.fragment_number === frag.fragment_number
                                      ? { ...f, title: e.target.value }
                                      : f
                                ),
                              },
                            }
                          : prev
                      )
                    }
                    className="w-full rounded bg-[#08130e] border border-[#c7a052]/30 px-2.5 py-1 text-xs text-[#f4ebda]"
                  />
                  <textarea
                    rows={2}
                    value={frag.inscription}
                    onChange={(e) =>
                      setPkg((prev) =>
                        prev
                          ? {
                              ...prev,
                              world: {
                                ...prev.world,
                                fragments: (prev.world?.fragments ?? []).map(
                                  (f) =>
                                    f.fragment_number === frag.fragment_number
                                      ? { ...f, inscription: e.target.value }
                                      : f
                                ),
                              },
                            }
                          : prev
                      )
                    }
                    className="w-full rounded bg-[#08130e] border border-[#c7a052]/30 px-2.5 py-1 text-xs text-[#f4ebda]"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Hidden Discoveries */}
          <div className="velvet-panel rounded-xl p-5 space-y-3">
            <h2 className="text-lg font-semibold text-[#f4ebda]">
              5 Hidden Discoveries & Easter Eggs
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(pkg.world?.discoveries ?? []).map((disc) => (
                <div
                  key={disc.trigger_code}
                  className="rounded-lg bg-[#0c1b14] border border-[#c7a052]/30 p-3 space-y-2"
                >
                  <p className="text-xs font-mono text-[#d4ae60]">
                    {disc.trigger_code}
                  </p>
                  <input
                    type="text"
                    value={disc.title}
                    onChange={(e) =>
                      setPkg((prev) =>
                        prev
                          ? {
                              ...prev,
                              world: {
                                ...prev.world,
                                discoveries: (
                                  prev.world?.discoveries ?? []
                                ).map((d) =>
                                  d.trigger_code === disc.trigger_code
                                    ? { ...d, title: e.target.value }
                                    : d
                                ),
                              },
                            }
                          : prev
                      )
                    }
                    className="w-full rounded bg-[#08130e] border border-[#c7a052]/30 px-2.5 py-1 text-xs text-[#f4ebda]"
                  />
                  <textarea
                    rows={2}
                    value={disc.story_body}
                    onChange={(e) =>
                      setPkg((prev) =>
                        prev
                          ? {
                              ...prev,
                              world: {
                                ...prev.world,
                                discoveries: (
                                  prev.world?.discoveries ?? []
                                ).map((d) =>
                                  d.trigger_code === disc.trigger_code
                                    ? { ...d, story_body: e.target.value }
                                    : d
                                ),
                              },
                            }
                          : prev
                      )
                    }
                    className="w-full rounded bg-[#08130e] border border-[#c7a052]/30 px-2.5 py-1 text-xs text-[#f4ebda]"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Landmarks */}
          <div className="velvet-panel rounded-xl p-5 space-y-3">
            <h2 className="text-lg font-semibold text-[#f4ebda]">
              12 Nautical Landmarks (Normalized Map Coordinates)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {(pkg.world?.landmarks ?? []).map((lm) => (
                <div
                  key={lm.landmark_key}
                  className="rounded-lg bg-[#0c1b14] border border-[#c7a052]/30 p-3 space-y-1.5"
                >
                  <input
                    type="text"
                    value={lm.title}
                    onChange={(e) =>
                      setPkg((prev) =>
                        prev
                          ? {
                              ...prev,
                              world: {
                                ...prev.world,
                                landmarks: (prev.world?.landmarks ?? []).map(
                                  (x) =>
                                    x.landmark_key === lm.landmark_key
                                      ? { ...x, title: e.target.value }
                                      : x
                                ),
                              },
                            }
                          : prev
                      )
                    }
                    className="w-full rounded bg-[#08130e] border border-[#c7a052]/30 px-2 py-1 text-xs font-semibold text-[#f4ebda]"
                  />
                  <textarea
                    rows={2}
                    value={lm.lore_description}
                    onChange={(e) =>
                      setPkg((prev) =>
                        prev
                          ? {
                              ...prev,
                              world: {
                                ...prev.world,
                                landmarks: (prev.world?.landmarks ?? []).map(
                                  (x) =>
                                    x.landmark_key === lm.landmark_key
                                      ? {
                                          ...x,
                                          lore_description: e.target.value,
                                        }
                                      : x
                                ),
                              },
                            }
                          : prev
                      )
                    }
                    className="w-full rounded bg-[#08130e] border border-[#c7a052]/30 px-2 py-1 text-[11px] text-[#f4ebda]/85"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 5: IMPORT / EXPORT (Canonical JSON Content Package)
          ===================================================================== */}
      {tab === 'import_export' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="velvet-panel rounded-xl p-5 space-y-3">
            <h2 className="text-lg font-semibold text-[#f4ebda]">
              Export Configuration Backup (JSON)
            </h2>
            <p className="text-xs text-[#f4ebda]/75 leading-relaxed">
              Exports the canonical `schema_version: 1.0.0` JSON content package
              (assets, items, 12 puzzles, secret recipes, hints, and world
              memories). Configuration-only export: excludes credentials,
              authentication records, player progress, and final invitation
              data.
            </p>
            <button
              id="studio-export-btn"
              type="button"
              onClick={handleExportJsonDownload}
              className="inline-flex items-center gap-2 rounded-lg bg-[#d4ae60] text-[#171007] font-semibold text-xs px-4 py-2.5 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Download JSON Content Package
            </button>
          </div>

          <div className="velvet-panel rounded-xl p-5 space-y-3">
            <h2 className="text-lg font-semibold text-[#f4ebda]">
              Validate & Import JSON Package into Draft
            </h2>
            <label className="inline-flex items-center gap-2 rounded-lg border border-[#c7a052]/40 px-3 py-1.5 text-xs text-[#e2c27a] cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Choose .json File
              <input
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  void f.text().then(handleParseImport);
                }}
              />
            </label>
            <textarea
              id="studio-import-textarea"
              rows={7}
              placeholder="Or paste JSON content package here…"
              value={importText}
              onChange={(e) => handleParseImport(e.target.value)}
              className="w-full font-mono text-xs rounded-lg bg-[#08130e] border border-[#c7a052]/35 p-3 text-[#f4ebda]"
            />
            {importErrors.length > 0 && (
              <div className="rounded-lg bg-[#4d1419] border border-[#e07076]/50 p-3 text-xs text-[#ffd8db] space-y-1">
                <p className="font-semibold">
                  Import Blocked ({importErrors.length} error(s)):
                </p>
                {importErrors.map((err, i) => (
                  <p key={i}>• {err}</p>
                ))}
              </div>
            )}
            {importPreviewPkg && (
              <div className="rounded-lg bg-[#153525] border border-[#52c784]/50 p-3 text-xs text-[#dcf7e6] space-y-2">
                <p className="font-semibold">
                  Valid Package Ready: {importPreviewPkg.title}
                </p>
                <p>
                  {importPreviewPkg.assets.length} assets ·{' '}
                  {importPreviewPkg.items.length} items ·{' '}
                  {importPreviewPkg.puzzles.length} puzzle(s)
                </p>
                <button
                  id="studio-apply-import-btn"
                  type="button"
                  onClick={handleApplyImportToDraft}
                  className="rounded-lg bg-[#d4ae60] text-[#171007] font-semibold px-3 py-1.5 cursor-pointer"
                >
                  Load into Draft (Does Not Publish Yet)
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 6: ISOLATED LIVE PREVIEW & SAFE ATOMIC PUBLISH
          ===================================================================== */}
      {tab === 'preview_publish' && (
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-5 items-start">
          {/* Isolated Real Engine Preview */}
          <div className="space-y-3">
            <div className="velvet-panel rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.2em] text-[#d4ae60] font-semibold">
                  Isolated Live Engine Preview (Zero Impact on Mie&apos;s Progress)
                </p>
                <p className="text-xs text-[#f4ebda]/75">
                  Renders the real `MemoryCraftingWorkbench` and validates via
                  `gm_preview_crafting_action` dry-run RPC.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  id="studio-preview-select"
                  value={previewPuzzleNum}
                  onChange={(e) => {
                    setPreviewPuzzleNum(Number(e.target.value));
                    setPreviewResult(null);
                    setPreviewSolved(false);
                    setPreviewHintsUnlocked([]);
                    setPreviewResetKey((k) => k + 1);
                  }}
                  className="rounded-lg bg-[#0b1913] border border-[#c7a052]/40 px-3 py-1.5 text-xs text-[#f4ebda]"
                >
                  {pkg.puzzles.map((p) => (
                    <option key={p.puzzle_number} value={p.puzzle_number}>
                      Trial #{p.puzzle_number}: {p.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewResult(null);
                    setPreviewSolved(false);
                    setPreviewHintsUnlocked([]);
                    setPreviewResetKey((k) => k + 1);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#c7a052]/35 px-2.5 py-1.5 text-xs text-[#e2c27a] cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Reset Preview
                </button>
              </div>
            </div>

            {previewWorkspace && previewPuzzle && (
              <div className="space-y-4">
                <MemoryCraftingWorkbench
                  key={`preview-${previewPuzzle.puzzle_number}-${previewResetKey}`}
                  workspace={previewWorkspace}
                  config={previewPuzzle.crafting_config}
                  submitting={busy === 'preview_submit'}
                  lastResult={previewResult}
                  submitError={null}
                  onSubmitCrafting={handlePreviewCraftSubmit}
                />
                <ProgressiveHintsPanel
                  hintsEnabled={true}
                  hints={previewWorkspace.hints}
                  onRequestHint={async (tier) => {
                    setPreviewHintsUnlocked((prev) =>
                      prev.includes(tier) ? prev : [...prev, tier]
                    );
                  }}
                />
              </div>
            )}
          </div>

          {/* Publish & Rollback Guard Panel */}
          <div className="velvet-panel rounded-xl p-5 space-y-4">
            <h2 className="text-lg font-semibold text-[#f4ebda] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#d4ae60]" />
              Validate & Publish
            </h2>

            {validation && !validation.valid ? (
              <div className="rounded-lg bg-[#4d1419] border border-[#e07076]/50 p-3 text-xs text-[#ffd8db] space-y-1">
                <p className="font-semibold">
                  Cannot Publish — Fix {validation.errors.length} Error(s):
                </p>
                {validation.errors.map((err, idx) => (
                  <p key={idx}>• {err}</p>
                ))}
              </div>
            ) : (
              <div className="rounded-lg bg-[#153525] border border-[#52c784]/50 p-3 text-xs text-[#dcf7e6]">
                All schema, reference, asset, and recipe solvability checks
                passed.
              </div>
            )}

            {sessionStatus === 'active' && (
              <div className="rounded-lg bg-[#4a2b10] border border-[#e2a952]/60 p-3 text-xs text-[#fbe6c2] space-y-2">
                <p className="font-semibold">
                  Active Adventure Protection Enabled
                </p>
                <p>
                  Mie currently has an active expedition. Pause or seal the
                  session before publishing so recipes do not shift underneath
                  her, or explicitly confirm override below.
                </p>
                <label className="inline-flex items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={overrideActiveSession}
                    onChange={(e) => setOverrideActiveSession(e.target.checked)}
                  />
                  I confirm overriding active-session guard
                </label>
              </div>
            )}

            <label className="flex items-start gap-2 text-xs text-[#f4ebda]/85">
              <input
                id="studio-confirm-publish-checkbox"
                type="checkbox"
                checked={confirmPublish}
                onChange={(e) => setConfirmPublish(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I have validated & previewed this draft and confirm atomic
                publication.
              </span>
            </label>

            <button
              id="studio-publish-btn"
              type="button"
              disabled={
                !validation?.valid ||
                !confirmPublish ||
                busy !== null ||
                (sessionStatus === 'active' && !overrideActiveSession)
              }
              onClick={handlePublishDraft}
              className="w-full rounded-lg bg-gradient-to-r from-[#c79844] via-[#e2b969] to-[#c79844] text-[#171007] font-semibold text-sm py-2.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {busy === 'publish' ? 'Publishing…' : 'Publish Draft Atomically'}
            </button>

            {hasPreviousSnapshot && (
              <div className="pt-3 border-t border-[#c7a052]/20 space-y-2">
                <p className="text-xs text-[#f4ebda]/70">
                  Previous published configuration is stored safely for instant
                  recovery.
                </p>
                <button
                  id="studio-restore-previous-btn"
                  type="button"
                  disabled={busy !== null}
                  onClick={handleRestorePrevious}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#c7a052]/40 py-2 text-xs font-semibold text-[#e2c27a] hover:bg-[#193226] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restore Previous Published Version
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'invitation' && <InvitationStudioPanel sessionId={sessionId} />}
    </section>
  );
}
