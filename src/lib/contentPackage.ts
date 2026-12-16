import type {
  AssetRegistryEntry,
  CraftingConfig,
  CraftingItem,
  CraftingPrimitive,
  TrialReward,
} from '../types/database';

export const CONTENT_PACKAGE_SCHEMA_VERSION = '1.0.0';

const VIDEO_EXT_RE = /\.(mp4|mov|webm|mkv|avi|m4v)(\?.*)?$/i;

const VALID_PRIMITIVES = new Set<CraftingPrimitive>([
  'COLLECT',
  'COMBINE',
  'SEQUENCE',
  'PLACE',
  'CONNECT',
]);

const VALID_ASSET_TYPES = new Set([
  'item_art',
  'environment_bg',
  'photo',
  'icon',
]);

export interface CraftingSolution {
  recipe_item_ids?: string[];
  expected_placements?: Record<string, string>;
  expected_sequence?: string[];
  expected_connections?: [string, string][];
}

export interface ContentPackagePuzzle {
  puzzle_number: number;
  title: string;
  story_intro?: string;
  prompt: string;
  crafting_config: CraftingConfig;
  crafting_solution: CraftingSolution;
  trial_reward?: TrialReward;
  hints?: { tier: 1 | 2 | 3; title: string; content: string }[];
}

export interface ContentPackageWorld {
  landmarks?: {
    landmark_key: string;
    title: string;
    subtitle: string;
    lore_description: string;
    map_x: number;
    map_y: number;
  }[];
  discoveries?: {
    trigger_code: string;
    title: string;
    memory_date: string;
    story_body: string;
    photo_storage_path: string | null;
  }[];
  fragments?: {
    fragment_number: number;
    title: string;
    inscription: string;
    memory_note: string;
    storage_path: string | null;
  }[];
}

export interface ContentPackageV1 {
  schema_version: string;
  package_id: string;
  title: string;
  is_demo: boolean;
  assets: AssetRegistryEntry[];
  items: CraftingItem[];
  puzzles: ContentPackagePuzzle[];
  world?: ContentPackageWorld;
}

export interface ContentValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  summary: {
    assets: number;
    items: number;
    puzzles: number;
  };
}

/**
 * Pure, dependency-free validator for OUR SECRET TREASURE JSON content packages.
 * Verifies:
 *  1. Schema version & stable ID format (no duplicates).
 *  2. Reference integrity (every item_id and asset_id referenced exists).
 *  3. Missing-asset detection (flags assets without url and without valid glyph_key).
 *  4. Recipe solvability (every secret solution ingredient/slot/node/pair is obtainable from crafting_config).
 */
export function validateContentPackage(
  raw: unknown
): ContentValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!raw || typeof raw !== 'object') {
    return {
      valid: false,
      errors: ['Content package must be a JSON object.'],
      warnings,
      summary: { assets: 0, items: 0, puzzles: 0 },
    };
  }

  const pkg = raw as Partial<ContentPackageV1>;

  if (pkg.schema_version !== CONTENT_PACKAGE_SCHEMA_VERSION) {
    errors.push(
      `Unsupported schema_version "${String(pkg.schema_version)}". Expected "${CONTENT_PACKAGE_SCHEMA_VERSION}".`
    );
  }

  if (!pkg.package_id || !/^[a-z0-9_-]+$/.test(pkg.package_id)) {
    errors.push(
      'package_id is required and must use stable lowercase alphanumeric/dash/underscore characters.'
    );
  }

  const assets = Array.isArray(pkg.assets) ? pkg.assets : [];
  const items = Array.isArray(pkg.items) ? pkg.items : [];
  const puzzles = Array.isArray(pkg.puzzles) ? pkg.puzzles : [];

  const assetIds = new Set<string>();
  for (const asset of assets) {
    if (!asset?.asset_id || !/^[a-z0-9_-]+$/.test(asset.asset_id)) {
      errors.push(`Invalid or missing stable asset_id: "${String(asset?.asset_id)}".`);
      continue;
    }
    if (assetIds.has(asset.asset_id)) {
      errors.push(`Duplicate asset_id "${asset.asset_id}".`);
    }
    assetIds.add(asset.asset_id);

    if (!VALID_ASSET_TYPES.has(asset.asset_type)) {
      errors.push(`Asset "${asset.asset_id}" has invalid asset_type "${String(asset.asset_type)}".`);
    }
    if (asset.url && VIDEO_EXT_RE.test(asset.url)) {
      errors.push(`Video assets are not supported: asset "${asset.asset_id}" references "${asset.url}".`);
    }
    if (!asset.url && !asset.glyph_key) {
      errors.push(`Missing artwork: asset "${asset.asset_id}" has neither url nor glyph_key.`);
    }
    if (!asset.url && asset.asset_type === 'environment_bg') {
      warnings.push(`Environment background "${asset.asset_id}" has no url; fallback scene will be used.`);
    }
  }

  const itemIds = new Set<string>();
  for (const item of items) {
    if (!item?.item_id || !/^[a-z0-9_-]+$/.test(item.item_id)) {
      errors.push(`Invalid or missing stable item_id: "${String(item?.item_id)}".`);
      continue;
    }
    if (itemIds.has(item.item_id)) {
      errors.push(`Duplicate item_id "${item.item_id}".`);
    }
    itemIds.add(item.item_id);

    if (!item.display_name?.trim()) {
      errors.push(`Item "${item.item_id}" is missing display_name.`);
    }
    if (item.asset_id && !assetIds.has(item.asset_id)) {
      errors.push(
        `Missing asset reference: item "${item.item_id}" references unknown asset_id "${item.asset_id}".`
      );
    }
  }

  if (puzzles.length === 0) {
    errors.push('Content package must contain at least one puzzle.');
  }

  for (const puzzle of puzzles) {
    const label = `Puzzle #${puzzle.puzzle_number ?? '?'} ("${puzzle.title ?? 'untitled'}")`;
    const cfg = puzzle.crafting_config;
    const sol = puzzle.crafting_solution;

    if (!cfg || !Array.isArray(cfg.primitives) || cfg.primitives.length === 0) {
      errors.push(`${label}: crafting_config.primitives must be a non-empty array.`);
      continue;
    }
    for (const p of cfg.primitives) {
      if (!VALID_PRIMITIVES.has(p)) {
        errors.push(`${label}: unknown primitive "${String(p)}".`);
      }
    }

    if (cfg.scene_bg_asset_id && !assetIds.has(cfg.scene_bg_asset_id)) {
      errors.push(
        `${label}: scene_bg_asset_id "${cfg.scene_bg_asset_id}" not found in assets.`
      );
    }

    if (cfg.reward_item_id && !itemIds.has(cfg.reward_item_id)) {
      errors.push(
        `${label}: reward_item_id "${cfg.reward_item_id}" not found in items.`
      );
    }

    const collectibleIds = new Set<string>();
    for (const obj of cfg.scene_objects ?? []) {
      if (!itemIds.has(obj.item_id)) {
        errors.push(`${label}: scene_object "${obj.id}" references unknown item_id "${obj.item_id}".`);
      } else {
        collectibleIds.add(obj.item_id);
      }
      if (obj.x < 0 || obj.x > 100 || obj.y < 0 || obj.y > 100) {
        errors.push(`${label}: scene_object "${obj.id}" coordinates (${obj.x}, ${obj.y}) must be 0..100.`);
      }
    }

    if (!sol) {
      errors.push(`${label}: crafting_solution is required.`);
      continue;
    }

    // Solvability Check 1: COMBINE
    if (cfg.primitives.includes('COMBINE')) {
      if (!Array.isArray(sol.recipe_item_ids) || sol.recipe_item_ids.length === 0) {
        errors.push(`${label}: COMBINE primitive requires non-empty crafting_solution.recipe_item_ids.`);
      } else {
        const limit = cfg.combine_slots ?? 3;
        if (sol.recipe_item_ids.length > limit) {
          errors.push(
            `${label}: unsolvable COMBINE — recipe needs ${sol.recipe_item_ids.length} items but combine_slots is ${limit}.`
          );
        }
        for (const reqId of sol.recipe_item_ids) {
          if (!itemIds.has(reqId)) {
            errors.push(`${label}: recipe_item_ids references unknown item_id "${reqId}".`);
          }
          if (cfg.primitives.includes('COLLECT') && !collectibleIds.has(reqId)) {
            errors.push(
              `${label}: unsolvable COMBINE — required ingredient "${reqId}" is not placed in scene_objects.`
            );
          }
        }
      }
    }

    // Solvability Check 2: PLACE
    if (cfg.primitives.includes('PLACE')) {
      const slotIds = new Set((cfg.placement_slots ?? []).map((s) => s.slot_id));
      const expected = sol.expected_placements ?? {};
      const entries = Object.entries(expected);
      if (entries.length === 0) {
        errors.push(`${label}: PLACE primitive requires crafting_solution.expected_placements.`);
      }
      for (const [slotId, itemId] of entries) {
        if (!slotIds.has(slotId)) {
          errors.push(`${label}: unsolvable PLACE — slot_id "${slotId}" missing from placement_slots.`);
        }
        if (!itemIds.has(itemId)) {
          errors.push(`${label}: expected_placements references unknown item_id "${itemId}".`);
        }
        if (cfg.primitives.includes('COLLECT') && !collectibleIds.has(itemId)) {
          errors.push(
            `${label}: unsolvable PLACE — required item "${itemId}" is not placed in scene_objects.`
          );
        }
      }
    }

    // Solvability Check 3: SEQUENCE
    if (cfg.primitives.includes('SEQUENCE')) {
      const nodeIds = new Set((cfg.sequence_nodes ?? []).map((n) => n.node_id));
      for (const node of cfg.sequence_nodes ?? []) {
        if (node.asset_id && !assetIds.has(node.asset_id)) {
          errors.push(`${label}: sequence_node "${node.node_id}" references unknown asset_id "${node.asset_id}".`);
        }
      }
      const seq = sol.expected_sequence ?? [];
      if (seq.length === 0 || seq.length !== nodeIds.size) {
        errors.push(`${label}: unsolvable SEQUENCE — expected_sequence length must match sequence_nodes.`);
      }
      for (const nid of seq) {
        if (!nodeIds.has(nid)) {
          errors.push(`${label}: unsolvable SEQUENCE — "${nid}" not present in sequence_nodes.`);
        }
      }
    }

    // Solvability Check 4: CONNECT
    if (cfg.primitives.includes('CONNECT')) {
      const leftIds = new Set((cfg.connect_pairs?.left ?? []).map((l) => l.id));
      const rightIds = new Set((cfg.connect_pairs?.right ?? []).map((r) => r.id));
      const conns = sol.expected_connections ?? [];
      if (conns.length === 0 || conns.length !== leftIds.size) {
        errors.push(`${label}: unsolvable CONNECT — expected_connections count must match left endpoints.`);
      }
      for (const [l, r] of conns) {
        if (!leftIds.has(l) || !rightIds.has(r)) {
          errors.push(`${label}: unsolvable CONNECT — pair [${l}, ${r}] not present in connect_pairs.`);
        }
      }
    }

    // Per-Trial Private Reward Check (letter or PNG/JPEG/WebP image only; no video)
    if (puzzle.trial_reward) {
      const tr = puzzle.trial_reward;
      if (!['none', 'letter', 'image'].includes(tr.reward_type)) {
        errors.push(`${label}: unsupported trial_reward.reward_type "${String(tr.reward_type)}".`);
      }
      if (tr.reward_type === 'letter' && !tr.reward_letter_body?.trim()) {
        errors.push(`${label}: letter reward requires non-empty reward_letter_body.`);
      }
      if (tr.reward_type === 'image') {
        if (!tr.reward_image_path?.trim()) {
          errors.push(`${label}: image reward requires reward_image_path.`);
        } else if (VIDEO_EXT_RE.test(tr.reward_image_path)) {
          errors.push(`${label}: video files are not allowed for trial_reward.reward_image_path.`);
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    summary: {
      assets: assets.length,
      items: items.length,
      puzzles: puzzles.length,
    },
  };
}
