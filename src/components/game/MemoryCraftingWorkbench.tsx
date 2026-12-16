import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Link2,
  Plus,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { CraftingArtGlyph } from './CraftingArtGlyph';
import { PirateRewardFrame } from './PirateRewardFrame';
import { OrnamentalDivider } from '../vintage/OrnamentalDivider';
import { WaxSealEmblem } from '../vintage/WaxSealEmblem';
import { playBrassClick, playPaperRustle } from '../../lib/sound';
import type {
  AssetRegistryEntry,
  CraftingActionPayload,
  CraftingConfig,
  CraftingItem,
  PuzzleWorkspaceData,
  SubmitAnswerResponse,
} from '../../types/database';

interface MemoryCraftingWorkbenchProps {
  workspace: PuzzleWorkspaceData;
  config: CraftingConfig;
  submitting: boolean;
  lastResult: SubmitAnswerResponse | null;
  submitError: string | null;
  onSubmitCrafting: (action: CraftingActionPayload) => Promise<void>;
  onAdvance?: () => void;
  hasNextStep?: boolean;
  nextLabel?: string;
}

const LINK_BADGES = ['I', 'II', 'III', 'IV', 'V'];

/**
 * Reusable, data-driven point-and-click Memory Crafting Engine UI.
 * Supports COLLECT, COMBINE, PLACE, SEQUENCE, CONNECT and any multi-primitive combination
 * driven purely by `crafting_config_json` + scoped `crafting_items` & `crafting_assets`.
 * Zero network calls during exploration, selection, or placement; validates only committed actions.
 */
export function MemoryCraftingWorkbench({
  workspace,
  config,
  submitting,
  lastResult,
  submitError,
  onSubmitCrafting,
  onAdvance,
  hasNextStep = false,
  nextLabel = 'Proceed to Next Trial',
}: MemoryCraftingWorkbenchProps) {
  const { puzzle, crafting_items, crafting_assets } = workspace;
  const isSolved = puzzle.status === 'solved';

  const hasCollect = config.primitives.includes('COLLECT');
  const hasCombine = config.primitives.includes('COMBINE');
  const hasPlace = config.primitives.includes('PLACE');
  const hasSequence = config.primitives.includes('SEQUENCE');
  const hasConnect = config.primitives.includes('CONNECT');

  const itemMap = useMemo(() => {
    const map = new Map<string, CraftingItem>();
    for (const item of crafting_items ?? []) {
      map.set(item.item_id, item);
    }
    return map;
  }, [crafting_items]);

  const assetMap = useMemo(() => {
    const map = new Map<string, AssetRegistryEntry>();
    for (const asset of crafting_assets ?? []) {
      map.set(asset.asset_id, asset);
    }
    return map;
  }, [crafting_assets]);

  const getItemAsset = (itemId?: string | null): AssetRegistryEntry | null => {
    if (!itemId) return null;
    const item = itemMap.get(itemId);
    if (!item?.asset_id) return null;
    return assetMap.get(item.asset_id) ?? null;
  };

  const sceneBgUrl = config.scene_bg_asset_id
    ? assetMap.get(config.scene_bg_asset_id)?.url ?? '/assets/cabin-desk.jpg'
    : '/assets/cabin-desk.jpg';

  const rewardItem = config.reward_item_id
    ? itemMap.get(config.reward_item_id) ?? null
    : null;
  const rewardAsset = rewardItem?.asset_id
    ? assetMap.get(rewardItem.asset_id) ?? null
    : null;

  // Local client interaction state (zero network chatter until Confirm)
  const [collectedIds, setCollectedIds] = useState<string[]>([]);
  const [combinedIds, setCombinedIds] = useState<string[]>([]);
  const [heldItemId, setHeldItemId] = useState<string | null>(null);
  const [placements, setPlacements] = useState<Record<string, string>>({});
  const [sequenceIds, setSequenceIds] = useState<string[]>([]);
  const [selectedLeftId, setSelectedLeftId] = useState<string | null>(null);
  const [connections, setConnections] = useState<[string, string][]>([]);

  const combineLimit = config.combine_slots ?? 3;
  const sceneObjects = config.scene_objects ?? [];
  const placementSlots = config.placement_slots ?? [];
  const sequenceNodes = config.sequence_nodes ?? [];
  const connectLeft = config.connect_pairs?.left ?? [];
  const connectRight = config.connect_pairs?.right ?? [];

  // Handlers
  function handleCollectObject(itemId: string) {
    if (isSolved || collectedIds.includes(itemId)) return;
    playPaperRustle();
    setCollectedIds((prev) => [...prev, itemId]);
    if (hasPlace && !heldItemId) {
      setHeldItemId(itemId);
    }
  }

  function handleToggleCombine(itemId: string) {
    if (isSolved) return;
    playBrassClick();
    setCombinedIds((prev) => {
      if (prev.includes(itemId)) {
        return prev.filter((id) => id !== itemId);
      }
      if (prev.length >= combineLimit) return prev;
      return [...prev, itemId];
    });
  }

  function handleSelectForPlace(itemId: string) {
    if (isSolved) return;
    playBrassClick();
    setHeldItemId((prev) => (prev === itemId ? null : itemId));
  }

  function handleTapPlacementSlot(slotId: string) {
    if (isSolved) return;
    const existing = placements[slotId];
    if (heldItemId) {
      playBrassClick();
      setPlacements((prev) => {
        const next = { ...prev };
        // Ensure each item occupies at most one slot
        for (const [k, v] of Object.entries(next)) {
          if (v === heldItemId) delete next[k];
        }
        next[slotId] = heldItemId;
        return next;
      });
      setHeldItemId(null);
      return;
    }
    if (existing) {
      playBrassClick();
      setPlacements((prev) => {
        const next = { ...prev };
        delete next[slotId];
        return next;
      });
    }
  }

  function handleToggleSequenceNode(nodeId: string) {
    if (isSolved) return;
    playBrassClick();
    setSequenceIds((prev) => {
      if (prev.includes(nodeId)) {
        return prev.filter((id) => id !== nodeId);
      }
      return [...prev, nodeId];
    });
  }

  function handleSelectConnectLeft(leftId: string) {
    if (isSolved) return;
    playBrassClick();
    // If already connected, unlink it so the player can re-pair cleanly
    if (connections.some(([l]) => l === leftId)) {
      setConnections((prev) => prev.filter(([l]) => l !== leftId));
      setSelectedLeftId(leftId);
      return;
    }
    setSelectedLeftId((prev) => (prev === leftId ? null : leftId));
  }

  function handleSelectConnectRight(rightId: string) {
    if (isSolved) return;
    if (!selectedLeftId) {
      // Allow clicking a connected right item to unlink
      if (connections.some(([, r]) => r === rightId)) {
        playBrassClick();
        setConnections((prev) => prev.filter(([, r]) => r !== rightId));
      }
      return;
    }
    playBrassClick();
    setConnections((prev) => [
      ...prev.filter(([l, r]) => l !== selectedLeftId && r !== rightId),
      [selectedLeftId, rightId],
    ]);
    setSelectedLeftId(null);
  }

  function handleResetBoard() {
    if (isSolved) return;
    playBrassClick();
    setCombinedIds([]);
    setPlacements({});
    setHeldItemId(null);
    setSequenceIds([]);
    setConnections([]);
    setSelectedLeftId(null);
  }

  // Readiness check for committed server submission
  const isCombineReady = !hasCombine || combinedIds.length > 0;
  const isPlaceReady =
    !hasPlace || Object.keys(placements).length === placementSlots.length;
  const isSequenceReady =
    !hasSequence || sequenceIds.length === sequenceNodes.length;
  const isConnectReady =
    !hasConnect || connections.length === connectLeft.length;

  const canCommit =
    !isSolved &&
    !submitting &&
    isCombineReady &&
    isPlaceReady &&
    isSequenceReady &&
    isConnectReady;

  async function handleCommitCraft() {
    if (!canCommit) return;
    const payload: CraftingActionPayload = {};
    const summaryParts: string[] = [];

    if (hasCombine) {
      payload.combined_item_ids = combinedIds;
      summaryParts.push(
        `Combined: ${combinedIds
          .map((id) => itemMap.get(id)?.display_name ?? id)
          .join(' + ')}`
      );
    }
    if (hasPlace) {
      payload.placements = placements;
      summaryParts.push(`Placed ${Object.keys(placements).length} relics`);
    }
    if (hasSequence) {
      payload.sequence_ids = sequenceIds;
      summaryParts.push(`Sequence: ${sequenceIds.join(' -> ')}`);
    }
    if (hasConnect) {
      payload.connections = connections;
      summaryParts.push(`Connected ${connections.length} pairs`);
    }

    payload.summary = summaryParts.join(' | ');
    await onSubmitCrafting(payload);
  }

  const primaryActionLabel = hasCombine && hasPlace
    ? 'Bind & Seat Memory'
    : hasCombine
      ? 'Craft Memory'
      : hasPlace
        ? 'Confirm Relic Placement'
        : hasSequence
          ? 'Lock Chronological Order'
          : 'Forge Symbol Links';

  const resolvedReward = lastResult?.crafted_reward ?? (
    isSolved && rewardItem
      ? {
          item_id: rewardItem.item_id,
          display_name: rewardItem.display_name,
          description: rewardItem.description,
          asset_url: rewardAsset?.url ?? null,
          glyph_key: rewardAsset?.glyph_key ?? 'sparkle',
        }
      : null
  );

  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="brass-cipher-tablet brass-double-frame p-4 sm:p-7"
      data-testid="memory-crafting-workbench"
    >
      <div className="relative z-10">
        {/* Header & Primitive Badges */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.24em] font-semibold text-[#f3c674] flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5" />
              Trial {puzzle.puzzle_number} · Memory Crafting
            </p>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-[#f6e8ca] leading-tight">
              {puzzle.title}
            </h2>
          </div>
          {isSolved ? (
            <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-[#244e39] border border-[#56a87a]/50 text-[#e7f7ec] px-3 py-1 text-[11px] uppercase tracking-[0.16em] font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Crafted
            </span>
          ) : (
            <WaxSealEmblem size="sm" />
          )}
        </div>

        {/* Story & Objective Whisper */}
        <p className="mt-3 text-[15px] leading-relaxed text-[#e8d9bc]/90 italic">
          {puzzle.story_intro}
        </p>

        {config.objective_hint && (
          <div className="mt-3 rounded-lg bg-[#0d1d26]/75 border border-[#c9a354]/35 px-3.5 py-2.5 flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-[#f0c774] shrink-0 mt-0.5" />
            <p className="text-sm text-[#f4e4c1] leading-snug">
              {config.objective_hint}
            </p>
          </div>
        )}

        <OrnamentalDivider className="my-4" />

        {/* =================================================================
            1. COLLECT: Illustrated Point-and-Click Discovery Scene
            ================================================================= */}
        {hasCollect && sceneObjects.length > 0 && (
          <div className="mb-5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[11px] uppercase tracking-[0.2em] text-[#e5c074] font-semibold">
                1 · Explore the Scene
              </span>
              <span className="text-xs text-[#d6c29d]">
                Collected {collectedIds.length} / {sceneObjects.length} relics
              </span>
            </div>

            <div className="relative w-full aspect-[16/10] sm:aspect-[16/9] rounded-xl overflow-hidden border-2 border-[#b5893d]/60 shadow-[inset_0_0_40px_rgba(0,0,0,0.75)] bg-[#071117]">
              <img
                src={sceneBgUrl}
                alt="Interactive discovery scene"
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover opacity-80 select-none pointer-events-none"
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-[#061017]/80 via-transparent to-[#061017]/35 pointer-events-none"
                aria-hidden="true"
              />

              {sceneObjects.map((obj) => {
                const item = itemMap.get(obj.item_id);
                const asset = getItemAsset(obj.item_id);
                const isCollected = collectedIds.includes(obj.item_id);

                return (
                  <motion.button
                    key={obj.id}
                    type="button"
                    data-scene-object={obj.item_id}
                    disabled={isSolved || isCollected}
                    onClick={() => handleCollectObject(obj.item_id)}
                    whileHover={!isCollected && !isSolved ? { scale: 1.08 } : undefined}
                    whileTap={!isCollected && !isSolved ? { scale: 0.94 } : undefined}
                    style={{
                      left: `${obj.x}%`,
                      top: `${obj.y}%`,
                    }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 group focus:outline-none ${
                      isCollected
                        ? 'opacity-35 cursor-default'
                        : 'cursor-pointer'
                    }`}
                  >
                    <span
                      className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center border-2 transition-all ${
                        isCollected
                          ? 'bg-[#12242c]/70 border-[#5ea57c]/60'
                          : 'bg-[#12212b]/90 border-[#e4bc6e] shadow-[0_0_18px_rgba(240,199,116,0.55)] group-hover:shadow-[0_0_26px_rgba(247,212,130,0.85)]'
                      }`}
                    >
                      <CraftingArtGlyph
                        asset={asset}
                        alt={item?.display_name ?? obj.item_id}
                        size="sm"
                      />
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#071118]/90 border border-[#c89e4f]/50 text-[10px] sm:text-[11px] font-medium text-[#f6e6c4] whitespace-nowrap shadow">
                      {isCollected ? '✓ In Satchel' : item?.display_name ?? obj.item_id}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </div>
        )}

        {/* =================================================================
            COLLECTED SATCHEL BAR (for COMBINE and/or PLACE)
            ================================================================= */}
        {hasCollect && (hasCombine || hasPlace) && (
          <div className="mb-5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[11px] uppercase tracking-[0.2em] text-[#e5c074] font-semibold">
                Satchel Relics
              </span>
              <span className="text-xs text-[#d6c29d]">
                {hasCombine && hasPlace
                  ? 'Tap to add to tray or hold to seat'
                  : hasCombine
                    ? 'Tap relics to add to the crafting tray'
                    : 'Tap a relic, then tap its matching slot'}
              </span>
            </div>

            {collectedIds.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#c9a354]/35 bg-[#09151d]/60 px-4 py-3 text-center text-xs text-[#cbb896] italic">
                Tap glowing objects in the scene above to gather them into your satchel.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {collectedIds.map((itemId) => {
                  const item = itemMap.get(itemId);
                  const asset = getItemAsset(itemId);
                  const inTray = combinedIds.includes(itemId);
                  const isHeld = heldItemId === itemId;
                  const isPlaced = Object.values(placements).includes(itemId);

                  return (
                    <div
                      key={itemId}
                      className={`rounded-lg border p-2.5 flex flex-col items-center text-center transition-all ${
                        isHeld || inTray
                          ? 'bg-[#2a2112]/90 border-[#f2c978] shadow-[0_0_12px_rgba(242,201,120,0.28)]'
                          : 'bg-[#0c1b24]/85 border-[#c9a354]/35'
                      }`}
                    >
                      <CraftingArtGlyph
                        asset={asset}
                        alt={item?.display_name ?? itemId}
                        size="sm"
                      />
                      <span className="mt-1.5 text-xs font-semibold text-[#f5e7ca] leading-tight">
                        {item?.display_name ?? itemId}
                      </span>

                      <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                        {hasCombine && (
                          <button
                            type="button"
                            data-satchel-combine={itemId}
                            disabled={isSolved}
                            onClick={() => handleToggleCombine(itemId)}
                            className={`min-h-[36px] px-3 py-1.5 rounded text-[11px] uppercase tracking-wider font-semibold cursor-pointer transition ${
                              inTray
                                ? 'bg-[#7d252a] text-[#fff2d6]'
                                : 'bg-[#c59642] text-[#171007] hover:bg-[#ddb05c]'
                            }`}
                          >
                            {inTray ? 'Remove' : 'Combine'}
                          </button>
                        )}
                        {hasPlace && (
                          <button
                            type="button"
                            data-satchel-hold={itemId}
                            disabled={isSolved}
                            onClick={() => handleSelectForPlace(itemId)}
                            className={`min-h-[36px] px-3 py-1.5 rounded text-[11px] uppercase tracking-wider font-semibold cursor-pointer transition ${
                              isHeld
                                ? 'bg-[#f4ce7c] text-[#171007]'
                                : isPlaced
                                  ? 'bg-[#1e4a35] text-[#dff7e8]'
                                  : 'bg-[#1c3340] border border-[#c9a354]/50 text-[#f3e3c2]'
                            }`}
                          >
                            {isHeld ? 'Holding…' : isPlaced ? 'Seated' : 'Hold'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* =================================================================
            2. COMBINE: Brass Recipe Crafting Tray
            ================================================================= */}
        {hasCombine && (
          <div className="mb-5 rounded-xl bg-[#0a161e]/85 border border-[#c9a354]/45 p-4">
            <p className="text-[11px] uppercase tracking-[0.2em] text-[#e5c074] font-semibold mb-3">
              Brass Crafting Tray ({combinedIds.length} / {combineLimit})
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
              {Array.from({ length: combineLimit }).map((_, idx) => {
                const itemId = combinedIds[idx];
                const item = itemId ? itemMap.get(itemId) : null;
                const asset = getItemAsset(itemId);

                return (
                  <div key={idx} className="flex items-center gap-2 sm:gap-3">
                    <button
                      type="button"
                      disabled={!itemId || isSolved}
                      onClick={() => itemId && handleToggleCombine(itemId)}
                      data-combine-slot={idx}
                      className={`w-22 h-22 sm:w-24 sm:h-24 rounded-xl border-2 flex flex-col items-center justify-center p-2 text-center transition ${
                        itemId
                          ? 'bg-[#1b272c] border-[#e6be70] cursor-pointer hover:border-[#f7d893]'
                          : 'bg-[#071016]/70 border-dashed border-[#c9a354]/35 cursor-default'
                      }`}
                    >
                      {itemId ? (
                        <>
                          <CraftingArtGlyph
                            asset={asset}
                            alt={item?.display_name ?? itemId}
                            size="sm"
                          />
                          <span className="mt-1 text-[10px] font-semibold text-[#f5e7ca] leading-tight line-clamp-2">
                            {item?.display_name ?? itemId}
                          </span>
                        </>
                      ) : (
                        <span className="text-[10px] uppercase tracking-wider text-[#8f7d5e]">
                          Slot {idx + 1}
                        </span>
                      )}
                    </button>
                    {idx < combineLimit - 1 && (
                      <Plus className="w-4 h-4 text-[#c9a354]/70 shrink-0" />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* =================================================================
            3. PLACE: Target Housing Slots (Tap-to-Place)
            ================================================================= */}
        {hasPlace && placementSlots.length > 0 && (
          <div className="mb-5 rounded-xl bg-[#0a161e]/85 border border-[#c9a354]/45 p-4">
            <p className="text-[11px] uppercase tracking-[0.2em] text-[#e5c074] font-semibold mb-1">
              Relic Placement Slots
            </p>
            <p className="text-xs text-[#cbb896] mb-3">
              {heldItemId
                ? `Tap a slot below to seat "${itemMap.get(heldItemId)?.display_name ?? heldItemId}".`
                : 'Select "Hold" on a collected relic above, then tap its matching slot.'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {placementSlots.map((slot) => {
                const seatedId = placements[slot.slot_id];
                const seatedItem = seatedId ? itemMap.get(seatedId) : null;
                const seatedAsset = getItemAsset(seatedId);

                return (
                  <button
                    key={slot.slot_id}
                    type="button"
                    data-placement-slot={slot.slot_id}
                    disabled={isSolved}
                    onClick={() => handleTapPlacementSlot(slot.slot_id)}
                    className={`rounded-xl border-2 p-3 flex flex-col items-center justify-center min-h-[104px] text-center transition cursor-pointer ${
                      seatedId
                        ? 'bg-[#192b24] border-[#6bb589]'
                        : heldItemId
                          ? 'bg-[#1a2217] border-[#f2c978] animate-pulse'
                          : 'bg-[#081219]/80 border-dashed border-[#c9a354]/40'
                    }`}
                  >
                    <span className="text-[10px] uppercase tracking-[0.18em] text-[#d9b872] font-semibold">
                      {slot.label}
                    </span>
                    {seatedId ? (
                      <div className="mt-2 flex flex-col items-center">
                        <CraftingArtGlyph
                          asset={seatedAsset}
                          alt={seatedItem?.display_name ?? seatedId}
                          size="sm"
                        />
                        <span className="mt-1 text-xs font-semibold text-[#eaf7ee]">
                          {seatedItem?.display_name ?? seatedId}
                        </span>
                      </div>
                    ) : (
                      <span className="mt-2 text-xs text-[#8f7d5e] italic">
                        {heldItemId ? 'Tap to Seat Here' : 'Empty Socket'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* =================================================================
            4. SEQUENCE: Chronological Tap-to-Order Relics
            ================================================================= */}
        {hasSequence && sequenceNodes.length > 0 && (
          <div className="mb-5">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="text-[11px] uppercase tracking-[0.2em] text-[#e5c074] font-semibold">
                Tap Relics in Order ({sequenceIds.length} / {sequenceNodes.length})
              </span>
              {sequenceIds.length > 0 && !isSolved && (
                <button
                  type="button"
                  onClick={() => {
                    playBrassClick();
                    setSequenceIds([]);
                  }}
                  className="text-xs text-[#e5c074] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Reset Order
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {sequenceNodes.map((node) => {
                const pos = sequenceIds.indexOf(node.node_id);
                const selected = pos !== -1;
                const asset = node.asset_id
                  ? assetMap.get(node.asset_id) ?? null
                  : getItemAsset(node.item_id);

                return (
                  <button
                    key={node.node_id}
                    type="button"
                    data-sequence-node={node.node_id}
                    disabled={isSolved}
                    onClick={() => handleToggleSequenceNode(node.node_id)}
                    className={`rounded-xl border-2 p-3.5 flex items-center gap-3 text-left transition cursor-pointer ${
                      selected
                        ? 'bg-[#292012] border-[#f2c978] shadow-[0_0_14px_rgba(242,201,120,0.22)]'
                        : 'bg-[#0b1922]/85 border-[#c9a354]/35 hover:border-[#e5c074]/70'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold shrink-0 border ${
                        selected
                          ? 'bg-[#e3b866] text-[#171007] border-[#fff0c4]'
                          : 'bg-[#071117] text-[#a5916d] border-[#c9a354]/40'
                      }`}
                    >
                      {selected ? pos + 1 : '·'}
                    </span>
                    <CraftingArtGlyph asset={asset} size="sm" />
                    <span className="text-sm font-medium text-[#f5e7ca] leading-snug">
                      {node.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* =================================================================
            5. CONNECT: Tap-to-Link Symbol Pairs
            ================================================================= */}
        {hasConnect && connectLeft.length > 0 && (
          <div className="mb-5">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="text-[11px] uppercase tracking-[0.2em] text-[#e5c074] font-semibold flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5" />
                Connect Matching Pairs ({connections.length} / {connectLeft.length})
              </span>
              <span className="text-xs text-[#cbb896]">
                {selectedLeftId ? 'Now tap its match on the right →' : 'Tap a relic on the left'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Left column */}
              <div className="space-y-2">
                {connectLeft.map((left) => {
                  const pairIdx = connections.findIndex(([l]) => l === left.id);
                  const isActive = selectedLeftId === left.id;
                  const asset = getItemAsset(left.item_id);

                  return (
                    <button
                      key={left.id}
                      type="button"
                      data-connect-left={left.id}
                      disabled={isSolved}
                      onClick={() => handleSelectConnectLeft(left.id)}
                      className={`w-full rounded-xl border-2 px-3.5 py-3 flex items-center justify-between gap-2 text-left transition cursor-pointer ${
                        isActive
                          ? 'bg-[#2c2212] border-[#f6ce7a] shadow-[0_0_12px_rgba(246,206,122,0.3)]'
                          : pairIdx !== -1
                            ? 'bg-[#172b24] border-[#66b085]'
                            : 'bg-[#0b1922]/85 border-[#c9a354]/35 hover:border-[#e5c074]/70'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <CraftingArtGlyph asset={asset} size="sm" />
                        <span className="text-sm font-medium text-[#f5e7ca]">
                          {left.label}
                        </span>
                      </span>
                      {pairIdx !== -1 && (
                        <span className="px-2 py-0.5 rounded-full bg-[#e3b866] text-[#171007] text-[10px] font-bold">
                          Link {LINK_BADGES[pairIdx] ?? pairIdx + 1}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Right column */}
              <div className="space-y-2">
                {connectRight.map((right) => {
                  const pairIdx = connections.findIndex(([, r]) => r === right.id);
                  return (
                    <button
                      key={right.id}
                      type="button"
                      data-connect-right={right.id}
                      disabled={isSolved}
                      onClick={() => handleSelectConnectRight(right.id)}
                      className={`w-full rounded-xl border-2 px-3.5 py-3 flex items-center justify-between gap-2 text-left transition cursor-pointer ${
                        pairIdx !== -1
                          ? 'bg-[#172b24] border-[#66b085]'
                          : selectedLeftId
                            ? 'bg-[#162229] border-[#e5c074]/75 hover:bg-[#232c1d]'
                            : 'bg-[#0b1922]/85 border-[#c9a354]/35'
                      }`}
                    >
                      <span className="text-sm font-medium text-[#f5e7ca]">
                        {right.label}
                      </span>
                      {pairIdx !== -1 && (
                        <span className="px-2 py-0.5 rounded-full bg-[#e3b866] text-[#171007] text-[10px] font-bold shrink-0">
                          Link {LINK_BADGES[pairIdx] ?? pairIdx + 1}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* =================================================================
            FEEDBACK & MOVING TREASURE RELOCATION ALERT
            ================================================================= */}
        <AnimatePresence mode="wait">
          {submitError && (
            <motion.div
              key="craft-error"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="mb-4 rounded-lg bg-[#5e151b]/90 border border-[#d66a71]/60 px-4 py-3 text-sm text-[#ffe8e8]"
            >
              {submitError}
            </motion.div>
          )}

          {lastResult && !lastResult.is_correct && (
            <motion.div
              key={`wrong-${lastResult.wrong_attempt_count ?? 0}`}
              id="treasure-relocated-alert"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="mb-4 rounded-xl bg-[#3d1519]/90 border border-[#d88959]/60 p-4 text-[#fcebd8]"
            >
              <p className="text-xs uppercase tracking-[0.2em] text-[#f4be75] font-semibold">
                {lastResult.relocated
                  ? 'The Tides Have Shifted · Treasure Relocated'
                  : 'Not Quite Right'}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed">
                {lastResult.relocation_message ?? lastResult.feedback}
              </p>
              {lastResult.treasure_spot && (
                <p className="mt-2 text-xs text-[#e9c88a] italic">
                  Compass Bearing: {lastResult.treasure_spot.label} —{' '}
                  {lastResult.treasure_spot.compass_whisper}
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* =================================================================
            CRAFTED MEMORY REWARD CELEBRATION (ON SOLVED)
            ================================================================= */}
        {isSolved && resolvedReward && (
          <motion.div
            id="crafted-memory-reward"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="mb-4 rounded-xl bg-gradient-to-br from-[#1b3629] via-[#132920] to-[#0e1f19] border-2 border-[#e4bc6e]/80 p-5 text-center shadow-[0_0_28px_rgba(228,188,110,0.2)]"
          >
            <div className="mx-auto w-16 h-16 rounded-full bg-[#0b1812] border-2 border-[#f2cc7c] flex items-center justify-center shadow-[0_0_20px_rgba(242,204,124,0.35)]">
              <CraftingArtGlyph
                asset={
                  resolvedReward.asset_url
                    ? {
                        asset_id: resolvedReward.item_id,
                        asset_type: 'item_art',
                        url: resolvedReward.asset_url,
                        glyph_key: resolvedReward.glyph_key,
                        alt_text: resolvedReward.display_name,
                        is_demo: true,
                      }
                    : null
                }
                glyphKey={resolvedReward.glyph_key}
                alt={resolvedReward.display_name}
                size="md"
              />
            </div>
            <p className="mt-3 text-[11px] uppercase tracking-[0.24em] text-[#f2cc7c] font-semibold">
              Memory Crafted
            </p>
            <h3 className="mt-1 font-display text-xl sm:text-2xl font-semibold text-[#faf0d7]">
              {resolvedReward.display_name}
            </h3>
            <p className="mt-2 text-sm text-[#dcebd9] leading-relaxed max-w-md mx-auto">
              {resolvedReward.description}
            </p>
            {puzzle.success_feedback && (
              <p className="mt-2 text-xs italic text-[#d8c49a]">
                “{puzzle.success_feedback}”
              </p>
            )}
          </motion.div>
        )}

        {/* Per-Trial Private Reward (Letter or Picture in Weathered Pirate Wooden Frame) */}
        {isSolved &&
          (lastResult?.trial_reward ?? workspace.trial_reward) &&
          (lastResult?.trial_reward ?? workspace.trial_reward)!.reward_type !==
            'none' && (
            <div className="mb-4">
              <PirateRewardFrame
                reward={(lastResult?.trial_reward ?? workspace.trial_reward)!}
              />
            </div>
          )}

        {/* =================================================================
            ACTION BAR
            ================================================================= */}
        {!isSolved ? (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={handleResetBoard}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-[#c9a354]/40 text-xs uppercase tracking-[0.16em] text-[#e5cfa4] hover:bg-[#162731] cursor-pointer transition"
            >
              <X className="w-3.5 h-3.5" />
              Clear Tray
            </button>

            <button
              id="crafting-submit-btn"
              type="button"
              disabled={!canCommit}
              onClick={handleCommitCraft}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-gradient-to-r from-[#c79844] via-[#e2b969] to-[#c79844] text-[#171007] font-semibold text-sm tracking-wide shadow-lg disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer hover:brightness-105 transition"
            >
              <Sparkles className="w-4 h-4" />
              {submitting ? 'Consulting the Archive…' : primaryActionLabel}
            </button>
          </div>
        ) : (
          onAdvance && (
            <div className="flex justify-end pt-1">
              <button
                id="crafting-advance-btn"
                type="button"
                onClick={onAdvance}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-gradient-to-r from-[#c79844] via-[#e2b969] to-[#c79844] text-[#171007] font-semibold text-sm tracking-wide shadow-lg cursor-pointer hover:brightness-105 transition"
              >
                {hasNextStep ? nextLabel : 'Return to Nautical Chart'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )
        )}
      </div>
    </motion.article>
  );
}
