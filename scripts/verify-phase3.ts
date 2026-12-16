import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { config } from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import {
  validateContentPackage,
  type ContentPackageV1,
} from '../src/lib/contentPackage';

config({ path: '.env.local', override: true });

const supabaseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL!;
const anonKey = process.env.VITE_SUPABASE_ANON_KEY!;

const playerEmail = process.env.SEED_PLAYER_EMAIL!;
const playerPassword = process.env.SEED_PLAYER_PASSWORD!;
const gmEmail = process.env.SEED_GM_EMAIL!;
const gmPassword = process.env.SEED_GM_PASSWORD!;

let passed = 0;
let failed = 0;

function assert(condition: boolean, label: string, detail?: string) {
  if (condition) {
    passed += 1;
    console.log(`  [PASS] ${label}`);
  } else {
    failed += 1;
    console.error(`  [FAIL] ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

function makeClient() {
  return createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function run() {
  console.log('\n=== OUR SECRET TREASURE — Phase 3 Living World Verification Suite ===\n');

  const gmClient = makeClient();
  const { error: gmErr } = await gmClient.auth.signInWithPassword({
    email: gmEmail,
    password: gmPassword,
  });
  assert(!gmErr, 'Game Master authenticated');

  const { data: sessionRow } = await gmClient
    .from('game_sessions')
    .select('*')
    .limit(1)
    .single();
  const sessionId: string = sessionRow.id;

  // Start from clean sealed state
  const { error: resetErr } = await gmClient.rpc('gm_update_session_status', {
    p_session_id: sessionId,
    p_new_status: 'sealed',
  });
  assert(!resetErr, 'Clean sealed baseline prepared via GM RPC');

  // Two independent Player clients simulating two browser tabs!
  const playerTab1 = makeClient();
  const playerTab2 = makeClient();
  await playerTab1.auth.signInWithPassword({
    email: playerEmail,
    password: playerPassword,
  });
  await playerTab2.auth.signInWithPassword({
    email: playerEmail,
    password: playerPassword,
  });

  const { data: puzzles } = await playerTab1
    .from('puzzles')
    .select('*')
    .order('puzzle_number', { ascending: true });
  const pByNum = new Map<number, (typeof puzzles)[number]>(
    (puzzles ?? []).map((p) => [p.puzzle_number, p])
  );

  // =========================================================================
  // 1. WORLD NAVIGATION, LANDMARKS & HIDDEN DISCOVERY LOCKS
  // =========================================================================
  console.log('1. World Navigation, Landmarks & Fog-Gated Access');

  const { error: lockedLmBeforeStart } = await playerTab1.rpc(
    'discover_world_landmark',
    { p_landmark_key: 'lantern_harbor' }
  );
  assert(Boolean(lockedLmBeforeStart), 'Landmark on sealed Island I rejected before voyage starts');

  // Enter voyage -> Island I unlocks
  const { error: enterErr } = await playerTab1.rpc('player_enter_expedition', {
    p_session_id: sessionId,
  });
  assert(!enterErr, 'Player entered voyage (Island I unlocked)');

  // Locked Island II landmark still rejected!
  const { error: lockedLm2 } = await playerTab1.rpc('discover_world_landmark', {
    p_landmark_key: 'crescent_cove',
  });
  assert(Boolean(lockedLm2), 'Landmark on fog-shrouded Island II rejected server-side');

  // Island I landmark succeeds & deduplicates
  const { data: lm1First, error: lm1Err } = await playerTab1.rpc(
    'discover_world_landmark',
    { p_landmark_key: 'lantern_harbor' }
  );
  const { data: lm1Dup } = await playerTab1.rpc('discover_world_landmark', {
    p_landmark_key: 'lantern_harbor',
  });
  assert(
    !lm1Err && lm1First?.newly_discovered === true && lm1Dup?.newly_discovered === false,
    'Island I landmark discovered persistently and deduplicated on repeat call'
  );

  // =========================================================================
  // 2. HIDDEN DISCOVERIES (5 TYPES, LOCKS, NO LEAKAGE, DEDUPLICATION)
  // =========================================================================
  console.log('\n2. Hidden Discoveries & Easter Egg Security');

  const { data: beacons } = await playerTab1.rpc(
    'player_get_world_discovery_beacons',
    { p_session_id: sessionId }
  );
  assert(Array.isArray(beacons) && beacons.length === 5, 'All 5 configurable discovery types present');
  assert(
    (beacons as Array<{ story_body: string | null }>).every((b) => b.story_body === null),
    'Undiscovered discovery beacons leak ZERO story_body content'
  );

  // Locked Island II discovery rejected!
  const { error: lockedEgg2 } = await playerTab1.rpc('discover_world_artifact', {
    p_trigger_code: 'THE-BOTTLE-MESSAGE',
  });
  assert(Boolean(lockedEgg2), 'Locked Island II discovery (Bottle Message) rejected while fogged');

  // Cabin Old Letter opens & deduplicates
  const { data: oldLetter1, error: oldLetterErr } = await playerTab1.rpc(
    'discover_world_artifact',
    { p_trigger_code: 'THE-OLD-LETTER' }
  );
  const { data: oldLetter2 } = await playerTab1.rpc('discover_world_artifact', {
    p_trigger_code: 'THE-OLD-LETTER',
  });
  assert(
    !oldLetterErr &&
      oldLetter1?.newly_discovered === true &&
      Boolean(oldLetter1?.story_body) &&
      oldLetter2?.newly_discovered === false,
    'Cabin hidden discovery (The Old Letter) opens and prevents duplicate discovery events'
  );

  // Verify Journal recorded exactly 1 hidden_discovery_found event for THE-OLD-LETTER
  const { data: discEvents } = await playerTab1
    .from('game_events')
    .select('*')
    .eq('event_type', 'hidden_discovery_found');
  assert(
    (discEvents?.length ?? 0) === 1,
    'Duplicate discovery attempt created zero duplicate Journal events'
  );

  // =========================================================================
  // 3. MOVING TREASURE MECHANIC (CRITICAL PHASE 3 REQUIREMENT)
  // =========================================================================
  console.log('\n3. Moving Treasure Mechanic & Cross-Tab Consistency');

  const { data: sessInit } = await playerTab1
    .from('game_sessions')
    .select('*')
    .eq('id', sessionId)
    .single();
  const initialSpot = sessInit.fictional_treasure_spot_id;

  // Invalid (empty) input must NOT relocate treasure!
  const { error: emptySubmitErr } = await playerTab1.rpc('submit_puzzle_answer', {
    p_puzzle_id: pByNum.get(1)!.id,
    p_option_id: '',
  });
  const { data: sessAfterInvalid } = await playerTab1
    .from('game_sessions')
    .select('*')
    .eq('id', sessionId)
    .single();
  assert(
    Boolean(emptySubmitErr) &&
      sessAfterInvalid.fictional_treasure_spot_id === initialSpot &&
      sessAfterInvalid.relocation_count === 0,
    'Invalid empty submission rejected and did NOT relocate fictional treasure'
  );

  // Wrong answer #1 -> MUST relocate to a different spot!
  const { data: wrong1, error: wrong1Err } = await playerTab1.rpc(
    'submit_puzzle_answer',
    { p_puzzle_id: pByNum.get(1)!.id, p_option_id: 'opt_c' }
  );
  const spot1 = wrong1?.treasure_spot?.spot_key;
  assert(
    !wrong1Err &&
      wrong1?.is_correct === false &&
      wrong1?.relocated === true &&
      Boolean(spot1) &&
      spot1 !== initialSpot,
    `Wrong answer #1 relocated fictional treasure (${initialSpot} -> ${spot1})`
  );

  // Wrong answer #2 (repeated wrong attempt) -> MUST relocate to a strictly DIFFERENT spot!
  const { data: wrong2, error: wrong2Err } = await playerTab1.rpc(
    'submit_puzzle_answer',
    { p_puzzle_id: pByNum.get(1)!.id, p_option_id: 'opt_d' }
  );
  const spot2 = wrong2?.treasure_spot?.spot_key;
  assert(
    !wrong2Err &&
      wrong2?.is_correct === false &&
      wrong2?.relocated === true &&
      Boolean(spot2) &&
      spot2 !== spot1,
    `Wrong answer #2 relocated fictional treasure to different consecutive spot (${spot1} -> ${spot2})`
  );

  // Verify Tab 2 sees the EXACT same persisted fictional treasure location!
  const { data: tab2Sess } = await playerTab2
    .from('game_sessions')
    .select('*')
    .eq('id', sessionId)
    .single();
  assert(
    tab2Sess.fictional_treasure_spot_id === spot2 &&
      tab2Sess.relocation_count === 2,
    'Second player tab sees identical persisted treasure spot and relocation_count=2'
  );

  // Verify GM-only real treasure_locations was NEVER exposed to Player
  const { data: gmVaultLeak } = await playerTab1
    .from('treasure_locations')
    .select('*');
  assert(
    (gmVaultLeak?.length ?? 0) === 0,
    'Real GM treasure_locations remains 100% inaccessible (0 rows) after relocations'
  );

  // Correct answer must NOT trigger relocation!
  const { data: right1, error: right1Err } = await playerTab1.rpc(
    'submit_puzzle_answer',
    { p_puzzle_id: pByNum.get(1)!.id, p_option_id: 'opt_a' }
  );
  const { data: sessAfterCorrect } = await playerTab1
    .from('game_sessions')
    .select('*')
    .eq('id', sessionId)
    .single();
  assert(
    !right1Err &&
      right1?.is_correct === true &&
      right1?.relocated === false &&
      sessAfterCorrect.fictional_treasure_spot_id === spot2 &&
      sessAfterCorrect.relocation_count === 2,
    'Correct answer solved Trial #1 and did NOT trigger unintended treasure relocation'
  );

  // =========================================================================
  // 4. MAP ASSEMBLY LOCKED BEFORE 3 FRAGMENTS
  // =========================================================================
  console.log('\n4. Map Assembly Gate (Locked Before 3 Fragments)');

  const { error: earlyPlaceErr } = await playerTab1.rpc('place_map_fragment', {
    p_fragment_number: 1,
    p_slot_number: 1,
  });
  const { error: earlyCompleteErr } = await playerTab1.rpc(
    'complete_map_assembly',
    { p_session_id: sessionId }
  );
  assert(
    Boolean(earlyPlaceErr) && Boolean(earlyCompleteErr),
    'Map placement and assembly strictly rejected before all 3 fragments are collected'
  );

  // =========================================================================
  // 5. COMPLETE ALL 3 CHAPTERS -> COLLECT ALL 3 FRAGMENTS
  // =========================================================================
  console.log('\n5. Complete All 3 Chapters & Verify Fragment Titles + Fog Clearing');

  const remainingAnswers: Array<[number, Record<string, unknown>]> = [
    [2, { p_text_answer: 'iced coffee' }],
    [3, { p_text_answer: 'brass compass' }],
    [4, { p_timeline_order: ['step_1', 'step_2', 'step_3', 'step_4'] }],
    [5, { p_text_answer: 'lantern' }],
    [6, { p_text_answer: 'ramen' }],
    [7, { p_option_id: 'detour_b' }],
    [8, { p_text_answer: 'starlight' }],
    [9, { p_text_answer: 'matcha' }],
    [10, { p_text_answer: 'compass rose' }],
    [11, { p_timeline_order: ['future_1', 'future_2', 'future_3', 'future_4'] }],
    [12, { p_text_answer: '33' }],
  ];

  for (const [num, args] of remainingAnswers) {
    const { data, error } = await playerTab1.rpc('submit_puzzle_answer', {
      p_puzzle_id: pByNum.get(num)!.id,
      ...args,
    });
    assert(!error && data?.is_correct === true, `Solved Trial #${num}`);
  }

  const { data: frags } = await playerTab1
    .from('map_fragments')
    .select('*')
    .order('fragment_number', { ascending: true });
  assert(
    frags?.length === 3 &&
      frags.every((f) => f.is_collected) &&
      frags[0].title === 'Fragment I — The Beginning of Us' &&
      frags[1].title === 'Fragment II — The Memories We Keep' &&
      frags[2].title === 'Fragment III — The Little Things That Matter',
    'All 3 physical Map Fragments collected with exact Phase 3 titles'
  );

  // Now Island II hidden discovery (Bottle Message) CAN be discovered!
  const { data: bottleData, error: bottleErr } = await playerTab1.rpc(
    'discover_world_artifact',
    { p_trigger_code: 'THE-BOTTLE-MESSAGE' }
  );
  assert(
    !bottleErr && bottleData?.newly_discovered === true,
    'Previously fog-locked Island II discovery (Bottle Message) opens once Island II unlocks'
  );

  // =========================================================================
  // 6. SERVER-VALIDATED MAP ASSEMBLY & SEALED FINAL SANCTUARY
  // =========================================================================
  console.log('\n6. Server-Validated Map Assembly & Sealed Final Sanctuary');

  // Mismatched slot returns snapped=false
  const { data: mismatchSnap } = await playerTab1.rpc('place_map_fragment', {
    p_fragment_number: 1,
    p_slot_number: 3,
  });
  assert(mismatchSnap?.snapped === false, 'Misaligned fragment rejected cleanly (snapped=false)');

  // Incomplete assembly rejected before all 3 fragments are placed
  const { data: snap1 } = await playerTab1.rpc('place_map_fragment', {
    p_fragment_number: 1,
    p_slot_number: 1,
  });
  assert(snap1?.snapped === true, 'Fragment 1 snapped into Slot 1');

  const { error: partialAssemblyErr } = await playerTab1.rpc(
    'complete_map_assembly',
    { p_session_id: sessionId }
  );
  assert(
    Boolean(partialAssemblyErr),
    'complete_map_assembly rejected when only 1 of 3 fragments is placed'
  );

  // Place fragments 2 & 3, then complete assembly
  const { data: snap2 } = await playerTab1.rpc('place_map_fragment', {
    p_fragment_number: 2,
    p_slot_number: 2,
  });
  const { data: snap3 } = await playerTab1.rpc('place_map_fragment', {
    p_fragment_number: 3,
    p_slot_number: 3,
  });
  assert(snap2?.snapped === true && snap3?.snapped === true, 'Fragments 2 and 3 snapped cleanly');

  const { data: assembled, error: assembledErr } = await playerTab1.rpc(
    'complete_map_assembly',
    { p_session_id: sessionId }
  );
  assert(
    !assembledErr &&
      assembled?.final_map_assembled === true &&
      assembled?.invitation_unlocked === false &&
      assembled?.sanctuary_sealed === true,
    'Map assembly validated server-side while keeping Final Sanctuary strictly SEALED'
  );

  // CRITICAL SECURITY CHECK: Even AFTER map assembly, final_invitations MUST return 0 rows!
  const { data: leakedInvite } = await playerTab1
    .from('final_invitations')
    .select('*');
  assert(
    (leakedInvite?.length ?? 0) === 0,
    'CRITICAL: final_invitations remains 100% RLS-blocked (0 rows) even after Map Assembly!'
  );

  // Verify persistence in fresh login session
  const freshTab = makeClient();
  await freshTab.auth.signInWithPassword({
    email: playerEmail,
    password: playerPassword,
  });
  const { data: freshSess } = await freshTab
    .from('game_sessions')
    .select('*')
    .eq('id', sessionId)
    .single();
  const { data: freshLm } = await freshTab
    .from('player_landmark_discoveries')
    .select('*');
  assert(
    freshSess.final_map_assembled === true &&
      freshSess.invitation_unlocked === false &&
      freshSess.fictional_treasure_spot_id === spot2 &&
      (freshLm?.length ?? 0) === 1,
    'Map assembly, treasure spot, and landmark discoveries persist across fresh re-login'
  );

  // =========================================================================
  // 7. MEMORY CRAFTING ENGINE — ALL 5 PRIMITIVES + MULTI-PRIMITIVE + SECURITY
  // =========================================================================
  console.log('\n7. Memory Crafting Engine (COLLECT, COMBINE, PLACE, CONNECT, SEQUENCE)');

  // Reset session to clean active state for a pure crafting playthrough
  await gmClient.rpc('gm_update_session_status', {
    p_session_id: sessionId,
    p_new_status: 'sealed',
  });
  await playerTab1.rpc('player_enter_expedition', { p_session_id: sessionId });

  // 7a. Scoped asset loading & zero secret recipe leakage on Trial #1
  const { data: ws1, error: ws1Err } = await playerTab1.rpc(
    'player_get_puzzle_workspace',
    { p_puzzle_id: pByNum.get(1)!.id }
  );
  const ws1Json = JSON.stringify(ws1 ?? {});
  assert(
    !ws1Err &&
      Array.isArray(ws1?.crafting_items) &&
      ws1.crafting_items.length === 5 &&
      Array.isArray(ws1?.crafting_assets) &&
      ws1.crafting_assets.length <= 6 &&
      !ws1Json.includes('recipe_item_ids') &&
      !ws1Json.includes('crafting_solution'),
    'Trial #1 workspace loads ONLY scoped scene items/assets and leaks ZERO secret recipes'
  );

  // 7b. Wrong craft (with cinnamon_bark decoy) triggers Moving Treasure relocation & leaks nothing
  const { data: wrongCraft, error: wrongCraftErr } = await playerTab1.rpc(
    'submit_puzzle_answer',
    {
      p_puzzle_id: pByNum.get(1)!.id,
      p_crafting_action: {
        combined_item_ids: ['coffee_beans', 'cinnamon_bark', 'empty_cup'],
        summary: 'Coffee Beans + Cinnamon + Cup',
      },
    }
  );
  assert(
    !wrongCraftErr &&
      wrongCraft?.is_correct === false &&
      wrongCraft?.relocated === true &&
      !JSON.stringify(wrongCraft).includes('hot_water'),
    'Wrong crafting combination relocates fictional treasure and never leaks missing ingredient'
  );

  // 7c. Vertical Slice E2E: COLLECT + COMBINE (Coffee recipe, order-independent!)
  const { data: rightCoffee, error: rightCoffeeErr } = await playerTab1.rpc(
    'submit_puzzle_answer',
    {
      p_puzzle_id: pByNum.get(1)!.id,
      p_crafting_action: {
        combined_item_ids: ['empty_cup', 'coffee_beans', 'hot_water'],
        summary: 'Empty Cup + Coffee Beans + Hot Water',
      },
    }
  );
  assert(
    !rightCoffeeErr &&
      rightCoffee?.is_correct === true &&
      rightCoffee?.crafted_reward?.item_id === 'brewed_coffee',
    'Trial #1 (COLLECT + COMBINE) crafts Coffee Memory reward and advances progress'
  );

  // 7d. Trial #2: COLLECT + PLACE (Harbor Lantern)
  const { data: rightPlace, error: rightPlaceErr } = await playerTab1.rpc(
    'submit_puzzle_answer',
    {
      p_puzzle_id: pByNum.get(2)!.id,
      p_crafting_action: {
        placements: {
          reservoir_slot: 'oil_flask',
          wick_slot: 'brass_match',
          hood_slot: 'glass_chimney',
        },
        summary: 'Seated 3 lantern parts',
      },
    }
  );
  assert(
    !rightPlaceErr &&
      rightPlace?.is_correct === true &&
      rightPlace?.crafted_reward?.item_id === 'lit_harbor_lantern',
    'Trial #2 (COLLECT + PLACE) validates exact slot placements -> Harbor Lantern Memory'
  );

  // 7e. Trial #3: CONNECT (Compass Calibration)
  const { data: rightConnect, error: rightConnectErr } = await playerTab1.rpc(
    'submit_puzzle_answer',
    {
      p_puzzle_id: pByNum.get(3)!.id,
      p_crafting_action: {
        connections: [
          ['blued_needle', 'finds_north'],
          ['brass_dial', 'marks_bearings'],
          ['hinged_lid', 'protects_glass'],
        ],
        summary: 'Connected 3 compass pairs',
      },
    }
  );
  assert(
    !rightConnectErr &&
      rightConnect?.is_correct === true &&
      rightConnect?.crafted_reward?.item_id === 'calibrated_compass',
    'Trial #3 (CONNECT) validates order-independent symbol pairs -> Calibrated Compass Memory'
  );

  // 7f. Trial #4: SEQUENCE (Four Footprints)
  const { data: rightSeq, error: rightSeqErr } = await playerTab1.rpc(
    'submit_puzzle_answer',
    {
      p_puzzle_id: pByNum.get(4)!.id,
      p_crafting_action: {
        sequence_ids: ['step_1', 'step_2', 'step_3', 'step_4'],
        summary: 'Ordered 4 footprints',
      },
    }
  );
  assert(
    !rightSeqErr &&
      rightSeq?.is_correct === true &&
      rightSeq?.crafted_reward?.item_id === 'first_footprint_seal' &&
      rightSeq?.chapter_completed === true,
    'Trial #4 (SEQUENCE) validates chronological order -> First Footprint Seal + Chapter 1 complete'
  );

  // 7g. Trial #5: Ocean Memory + Trials #6-#11 + Trial #12 Multi-Primitive (COLLECT + COMBINE + PLACE)
  const craftingRemaining: Array<[number, Record<string, unknown>, string]> = [
    [5, { combined_item_ids: ['water_bucket', 'beach_sand', 'seashell'] }, 'ocean_memory'],
    [
      6,
      {
        placements: {
          center_holder: 'candle_taper',
          left_setting: 'porcelain_setting',
          folio_rest: 'menu_card',
        },
      },
      'candlelit_table_memory',
    ],
    [
      7,
      {
        connections: [
          ['sudden_rain', 'shared_umbrella'],
          ['wrong_turn', 'hidden_gem'],
          ['late_lights', 'lost_time'],
        ],
      },
      'detour_keepsake',
    ],
    [8, { combined_item_ids: ['vinyl_record', 'brass_stylus', 'velvet_sleeve'] }, 'midnight_melody_memory'],
    [9, { combined_item_ids: ['matcha_whisk', 'warm_milk', 'ceramic_bowl'] }, 'quiet_ritual_memory'],
    [10, { combined_item_ids: ['brass_lens', 'copper_tube', 'star_prism'] }, 'telescope_memory'],
    [11, { sequence_ids: ['future_1', 'future_2', 'future_3', 'future_4'] }, 'horizon_promise_memory'],
    [
      12,
      {
        combined_item_ids: ['sun_disc', 'moon_disc', 'meridian_ring'],
        placements: {
          dawn_mount: 'sun_disc',
          dusk_mount: 'moon_disc',
          outer_ring: 'meridian_ring',
        },
      },
      'sovereign_astrolabe_memory',
    ],
  ];

  let allCraftingRemainingOk = true;
  for (const [num, action, expectedReward] of craftingRemaining) {
    const { data, error } = await playerTab1.rpc('submit_puzzle_answer', {
      p_puzzle_id: pByNum.get(num)!.id,
      p_crafting_action: action,
    });
    if (error || data?.is_correct !== true || data?.crafted_reward?.item_id !== expectedReward) {
      allCraftingRemainingOk = false;
      console.error(`    Trial #${num} crafting failed:`, error?.message ?? data);
    }
  }
  assert(
    allCraftingRemainingOk,
    'Trials #5-#12 (Ocean Memory, Telescope Memory, & Multi-Primitive COLLECT+COMBINE+PLACE Trial #12) all craft cleanly'
  );

  // =========================================================================
  // 8. MANDATORY ACCEPTANCE TEST #7: ZERO-CODE CONTENT PACKAGE SWAP
  // =========================================================================
  console.log('\n8. Mandatory Acceptance Test #7 — Zero-Code Content Swap');

  const demoPkg = JSON.parse(
    readFileSync(resolve(process.cwd(), 'content/demo-package-v1.json'), 'utf8')
  ) as ContentPackageV1;
  const altPkg = JSON.parse(
    readFileSync(resolve(process.cwd(), 'content/alt-demo-package-v1.json'), 'utf8')
  ) as ContentPackageV1;

  const demoValidation = validateContentPackage(demoPkg);
  const altValidation = validateContentPackage(altPkg);
  assert(
    demoValidation.valid && altValidation.valid,
    'Both JSON content packages pass schema, reference, missing-asset, and recipe solvability validation'
  );

  // Verify Player cannot call GM swap RPC
  const { error: playerSwapErr } = await playerTab1.rpc(
    'gm_apply_crafting_puzzle_config',
    {
      p_puzzle_id: pByNum.get(1)!.id,
      p_title: 'Hacked Title',
    }
  );
  assert(
    Boolean(playerSwapErr),
    'Non-admin Player strictly blocked from gm_apply_crafting_puzzle_config RPC'
  );

  // Reset session & apply alt-demo-package-v1.json (Botanical Sachet) to Trial #1 via config ONLY
  await gmClient.rpc('gm_update_session_status', {
    p_session_id: sessionId,
    p_new_status: 'sealed',
  });
  const altTrial1 = altPkg.puzzles[0];
  const { data: applyAlt, error: applyAltErr } = await gmClient.rpc(
    'gm_apply_crafting_puzzle_config',
    {
      p_puzzle_id: pByNum.get(1)!.id,
      p_assets: altPkg.assets,
      p_items: altPkg.items,
      p_title: altTrial1.title,
      p_prompt: altTrial1.prompt,
      p_crafting_config: altTrial1.crafting_config,
      p_crafting_solution: altTrial1.crafting_solution,
    }
  );
  assert(
    !applyAltErr && applyAlt?.applied === true,
    'GM swapped Trial #1 to Botanical Sachet using ONLY JSON config & assets (zero code edits)'
  );

  await playerTab1.rpc('player_enter_expedition', { p_session_id: sessionId });

  // Old Coffee recipe must now be REJECTED by the exact same engine (items no longer in swapped scene)
  const { data: oldRecipeAttempt, error: oldRecipeErr } = await playerTab1.rpc(
    'submit_puzzle_answer',
    {
      p_puzzle_id: pByNum.get(1)!.id,
      p_crafting_action: {
        combined_item_ids: ['coffee_beans', 'hot_water', 'empty_cup'],
      },
    }
  );
  assert(
    Boolean(oldRecipeErr) || oldRecipeAttempt?.is_correct === false,
    'Same engine rejects old Coffee recipe after config-only swap to Botanical Sachet'
  );

  // New Botanical Sachet recipe must be SOLVED by the exact same engine
  const { data: newRecipeAttempt, error: newRecipeErr } = await playerTab1.rpc(
    'submit_puzzle_answer',
    {
      p_puzzle_id: pByNum.get(1)!.id,
      p_crafting_action: {
        combined_item_ids: ['dried_lavender', 'pressed_rose', 'linen_pouch'],
      },
    }
  );
  assert(
    !newRecipeErr &&
      newRecipeAttempt?.is_correct === true &&
      newRecipeAttempt?.crafted_reward?.item_id === 'botanical_sachet_memory',
    'Same engine solves swapped Botanical Sachet puzzle & awards botanical_sachet_memory with ZERO code edits!'
  );

  // Cleanly restore Trial #1 back to original Coffee demo config
  const demoTrial1 = demoPkg.puzzles[0];
  const { error: restoreErr } = await gmClient.rpc(
    'gm_apply_crafting_puzzle_config',
    {
      p_puzzle_id: pByNum.get(1)!.id,
      p_assets: demoPkg.assets,
      p_items: demoPkg.items,
      p_title: demoTrial1.title,
      p_prompt: demoTrial1.prompt,
      p_crafting_config: demoTrial1.crafting_config,
      p_crafting_solution: demoTrial1.crafting_solution,
    }
  );
  assert(!restoreErr, 'Restored Trial #1 cleanly back to original Coffee demo package');

  // =========================================================================
  // 9. FINAL AUDIT: CRAFTING INTEGRITY, CONCURRENCY, RLS & NEGATIVE VALIDATION
  // =========================================================================
  console.log('\n9. Final Audit — Crafting Integrity, Concurrency, RLS & Negative Content Checks');

  // 9a. Direct Player SELECT on crafting_items & asset_registry MUST return 0 rows (no future spoilers!)
  const { data: directItems } = await playerTab1.from('crafting_items').select('*');
  const { data: directAssets } = await playerTab1.from('asset_registry').select('*');
  assert(
    (directItems?.length ?? 0) === 0 && (directAssets?.length ?? 0) === 0,
    'Player CANNOT directly SELECT crafting_items or asset_registry (0 rows; scoped workspace RPC only)'
  );

  // Reset to clean active state for negative crafting & concurrency tests
  await gmClient.rpc('gm_update_session_status', {
    p_session_id: sessionId,
    p_new_status: 'sealed',
  });
  await playerTab1.rpc('player_enter_expedition', { p_session_id: sessionId });

  const { data: sessBeforeInvalidCraft } = await playerTab1
    .from('game_sessions')
    .select('relocation_count, fictional_treasure_spot_id')
    .eq('id', sessionId)
    .single();

  // 9b. Invalid/forged/cross-scene/duplicate crafting payloads rejected with ZERO penalty or relocation
  const { error: forgedItemErr } = await playerTab1.rpc('submit_puzzle_answer', {
    p_puzzle_id: pByNum.get(1)!.id,
    p_crafting_action: { combined_item_ids: ['forged_magic_item', 'hot_water', 'empty_cup'] },
  });
  const { error: crossSceneErr } = await playerTab1.rpc('submit_puzzle_answer', {
    p_puzzle_id: pByNum.get(1)!.id,
    p_crafting_action: { combined_item_ids: ['sun_disc', 'hot_water', 'empty_cup'] },
  });
  const { error: dupItemErr } = await playerTab1.rpc('submit_puzzle_answer', {
    p_puzzle_id: pByNum.get(1)!.id,
    p_crafting_action: { combined_item_ids: ['coffee_beans', 'coffee_beans', 'empty_cup'] },
  });
  const { error: tooManyErr } = await playerTab1.rpc('submit_puzzle_answer', {
    p_puzzle_id: pByNum.get(1)!.id,
    p_crafting_action: {
      combined_item_ids: ['coffee_beans', 'hot_water', 'empty_cup', 'cinnamon_bark'],
    },
  });

  const { data: sessAfterInvalidCraft } = await playerTab1
    .from('game_sessions')
    .select('relocation_count, fictional_treasure_spot_id')
    .eq('id', sessionId)
    .single();

  assert(
    Boolean(forgedItemErr) &&
      Boolean(crossSceneErr) &&
      Boolean(dupItemErr) &&
      Boolean(tooManyErr) &&
      sessAfterInvalidCraft?.relocation_count === sessBeforeInvalidCraft?.relocation_count &&
      sessAfterInvalidCraft?.fictional_treasure_spot_id ===
        sessBeforeInvalidCraft?.fictional_treasure_spot_id,
    'Forged, cross-scene, duplicate, and oversized crafting payloads rejected with ZERO treasure relocation'
  );

  // 9c. Concurrent duplicate submissions for Trial #1: exactly one awards points, second returns already_solved
  const [c1, c2] = await Promise.all([
    playerTab1.rpc('submit_puzzle_answer', {
      p_puzzle_id: pByNum.get(1)!.id,
      p_crafting_action: {
        combined_item_ids: ['coffee_beans', 'hot_water', 'empty_cup'],
        summary: 'SPOOFED_CLIENT_SUMMARY',
      },
    }),
    playerTab2.rpc('submit_puzzle_answer', {
      p_puzzle_id: pByNum.get(1)!.id,
      p_crafting_action: {
        combined_item_ids: ['coffee_beans', 'hot_water', 'empty_cup'],
      },
    }),
  ]);
  const pointsSum = (c1.data?.points_awarded ?? 0) + (c2.data?.points_awarded ?? 0);
  const oneAlreadySolved =
    Boolean(c1.data?.already_solved) !== Boolean(c2.data?.already_solved);
  assert(
    !c1.error && !c2.error && pointsSum === 100 && oneAlreadySolved,
    'Concurrent duplicate crafting submissions are serialized & idempotent (points awarded once)'
  );

  // Verify client-supplied summary was NOT trusted in puzzle_attempts
  const { data: t1Attempts } = await playerTab1
    .from('puzzle_attempts')
    .select('submitted_answer')
    .eq('puzzle_id', pByNum.get(1)!.id);
  assert(
    (t1Attempts ?? []).every((a) => a.submitted_answer !== 'SPOOFED_CLIENT_SUMMARY'),
    'Server ignores client-supplied attempt summary string'
  );

  // 9d. Incomplete PLACE and invalid slot on Trial #2 rejected with ZERO relocation
  const { error: incompletePlaceErr } = await playerTab1.rpc('submit_puzzle_answer', {
    p_puzzle_id: pByNum.get(2)!.id,
    p_crafting_action: { placements: { reservoir_slot: 'oil_flask' } },
  });
  const { error: badSlotErr } = await playerTab1.rpc('submit_puzzle_answer', {
    p_puzzle_id: pByNum.get(2)!.id,
    p_crafting_action: {
      placements: {
        fake_slot: 'oil_flask',
        wick_slot: 'brass_match',
        hood_slot: 'glass_chimney',
      },
    },
  });
  assert(
    Boolean(incompletePlaceErr) && Boolean(badSlotErr),
    'Incomplete PLACE and invalid placement slot rejected cleanly server-side'
  );

  // 9e. Negative content package validation (missing assets, duplicate IDs, unsolvable recipes)
  const brokenPkg = {
    schema_version: '9.9.9',
    package_id: 'bad-pkg',
    title: 'Broken',
    is_demo: true,
    assets: [
      { asset_id: 'dup_a', asset_type: 'item_art', url: null, glyph_key: 'star', alt_text: '', is_demo: true },
      { asset_id: 'dup_a', asset_type: 'item_art', url: null, glyph_key: '', alt_text: '', is_demo: true },
    ],
    items: [
      { item_id: 'item_x', display_name: 'X', description: '', asset_id: 'missing_asset', is_crafted_reward: false, is_demo: true },
    ],
    puzzles: [
      {
        puzzle_number: 1,
        title: 'Unsolvable',
        prompt: 'Broken',
        crafting_config: {
          primitives: ['COLLECT', 'COMBINE'],
          scene_objects: [{ id: 'o1', item_id: 'item_x', x: 50, y: 50 }],
          combine_slots: 2,
        },
        crafting_solution: {
          recipe_item_ids: ['item_x', 'unreachable_item'],
        },
      },
    ],
  };
  const brokenRes = validateContentPackage(brokenPkg);
  assert(
    !brokenRes.valid &&
      brokenRes.errors.some((e) => e.includes('schema_version')) &&
      brokenRes.errors.some((e) => e.includes('Duplicate asset_id')) &&
      brokenRes.errors.some((e) => e.includes('missing_asset')) &&
      brokenRes.errors.some((e) => e.includes('unsolvable COMBINE')),
    'Content package validator catches bad schema, duplicate IDs, missing assets, and unsolvable recipes'
  );

  // Clean reset back to sealed so subsequent runs & manual tests start clean
  await gmClient.rpc('gm_update_session_status', {
    p_session_id: sessionId,
    p_new_status: 'sealed',
  });

  console.log(`\n=== Phase 3 Results: ${passed} passed, ${failed} failed ===\n`);
  if (failed > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Phase 3 verification suite crashed:', err);
  process.exit(1);
});
