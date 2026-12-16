import { config } from 'dotenv';
import { createClient } from '@supabase/supabase-js';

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
  console.log('\n=== OUR SECRET TREASURE — Phase 2 Game Engine Verification Suite ===\n');

  const gmClient = makeClient();
  const { error: gmLoginErr } = await gmClient.auth.signInWithPassword({
    email: gmEmail,
    password: gmPassword,
  });
  assert(!gmLoginErr, 'Game Master authenticated');

  const { data: sessionRow } = await gmClient
    .from('game_sessions')
    .select('*')
    .limit(1)
    .single();
  const sessionId: string = sessionRow.id;

  // Ensure clean sealed baseline before starting Phase 2 playthrough
  const { error: resetErr } = await gmClient.rpc('gm_update_session_status', {
    p_session_id: sessionId,
    p_new_status: 'sealed',
  });
  assert(!resetErr, 'Clean reset to sealed baseline via GM RPC');

  const playerClient = makeClient();
  const { error: pLoginErr } = await playerClient.auth.signInWithPassword({
    email: playerEmail,
    password: playerPassword,
  });
  assert(!pLoginErr, 'Player (Mie) authenticated');

  // Load ordered chapters and puzzles
  const { data: chapters } = await playerClient
    .from('chapters')
    .select('*')
    .order('chapter_number', { ascending: true });
  const { data: puzzles } = await playerClient
    .from('puzzles')
    .select('*')
    .order('puzzle_number', { ascending: true });

  assert(
    chapters?.length === 3 &&
      chapters[0].title === 'The First Footprint' &&
      chapters[1].title === 'The Lost Memories' &&
      chapters[2].title === 'The Little Things',
    'All 3 required chapters present with exact Phase 2 titles'
  );
  assert(puzzles?.length === 12, 'Exactly 12 puzzles loaded (4 per chapter)');

  const pByNum = new Map<number, (typeof puzzles)[number]>(
    (puzzles ?? []).map((p) => [p.puzzle_number, p])
  );

  // Requirement 13 (pre-check): Verify raw puzzles payload has zero secret columns
  const rawPuzzlesJson = JSON.stringify(puzzles);
  assert(
    !rawPuzzlesJson.includes('accepted_answers') &&
      !rawPuzzlesJson.includes('correct_option_id') &&
      !rawPuzzlesJson.includes('expected_order') &&
      !rawPuzzlesJson.includes('solution_explanation'),
    'Player puzzles query contains ZERO secret answer fields'
  );

  // TEST 1: Player can enter Chapter 1
  console.log('\n1. Entering Chapter 1 & Direct Locked Puzzle Protection');
  const { data: enterRes, error: enterErr } = await playerClient.rpc(
    'player_enter_expedition',
    { p_session_id: sessionId }
  );
  assert(
    !enterErr && enterRes?.session_status === 'active' && enterRes?.current_chapter_number === 1,
    'Test #1: Player entered Chapter 1 (session active, Chapter 1 & Trial 1 unlocked)'
  );

  // TEST 6: Locked puzzles cannot be accessed directly
  const { error: lockedWsErr } = await playerClient.rpc(
    'player_get_puzzle_workspace',
    { p_puzzle_id: pByNum.get(2)!.id }
  );
  assert(Boolean(lockedWsErr), 'Test #6a: Locked Puzzle #2 rejected by player_get_puzzle_workspace');

  const { error: lockedCh2Err } = await playerClient.rpc(
    'player_get_puzzle_workspace',
    { p_puzzle_id: pByNum.get(5)!.id }
  );
  assert(Boolean(lockedCh2Err), 'Test #6b: Locked Chapter 2 Puzzle #5 rejected directly');

  const { error: lockedSubmitErr } = await playerClient.rpc('submit_puzzle_answer', {
    p_puzzle_id: pByNum.get(5)!.id,
    p_text_answer: 'lantern',
  });
  assert(Boolean(lockedSubmitErr), 'Test #6c: Submitting directly to locked puzzle rejected server-side');

  // TEST 10: Hints unlock in the correct progressive order (1 -> 2 -> 3)
  console.log('\n2. Progressive 3-Tier Hint Unlocking');
  const p1Id = pByNum.get(1)!.id;

  const { error: hintSkip2Err } = await playerClient.rpc('request_puzzle_hint', {
    p_puzzle_id: p1Id,
    p_tier: 2,
  });
  assert(Boolean(hintSkip2Err), 'Test #10a: Level 2 hint blocked before Level 1 is unlocked');

  const { error: hintSkip3Err } = await playerClient.rpc('request_puzzle_hint', {
    p_puzzle_id: p1Id,
    p_tier: 3,
  });
  assert(Boolean(hintSkip3Err), 'Test #10b: Level 3 hint blocked before Level 2 is unlocked');

  const { error: lockedHintErr } = await playerClient.rpc('request_puzzle_hint', {
    p_puzzle_id: pByNum.get(2)!.id,
    p_tier: 1,
  });
  assert(Boolean(lockedHintErr), 'Test #10c: Hint request on locked Puzzle #2 blocked');

  const { data: h1, error: h1Err } = await playerClient.rpc('request_puzzle_hint', {
    p_puzzle_id: p1Id,
    p_tier: 1,
  });
  assert(!h1Err && h1?.tier === 1 && Boolean(h1?.content), 'Test #10d: Level 1 (Topic Hint) unlocked');

  const { data: h2, error: h2Err } = await playerClient.rpc('request_puzzle_hint', {
    p_puzzle_id: p1Id,
    p_tier: 2,
  });
  assert(!h2Err && h2?.tier === 2 && Boolean(h2?.content), 'Test #10e: Level 2 (Specific Clue) unlocked after Level 1');

  const { data: h3, error: h3Err } = await playerClient.rpc('request_puzzle_hint', {
    p_puzzle_id: p1Id,
    p_tier: 3,
  });
  assert(!h3Err && h3?.tier === 3 && Boolean(h3?.content), 'Test #10f: Level 3 (Near-Solution) unlocked after Level 2');

  // TEST 2, 4, 5: Wrong answer rejection + no leakage + Multiple Choice correct
  console.log('\n3. Multiple Choice, Wrong Answer Recording & Zero Leakage');
  const { data: mcWrong, error: mcWrongErr } = await playerClient.rpc('submit_puzzle_answer', {
    p_puzzle_id: p1Id,
    p_option_id: 'opt_c',
  });
  const mcWrongStr = JSON.stringify(mcWrong);
  assert(
    !mcWrongErr && mcWrong?.is_correct === false && mcWrong?.puzzle_status === 'active',
    'Test #4a: Incorrect Multiple Choice answer rejected and puzzle kept active'
  );
  assert(
    !mcWrongStr.includes('opt_a') &&
      !mcWrongStr.includes('Conservatory Terrace') &&
      !mcWrongStr.includes('Lantern Conservatory'),
    'Test #5a: Incorrect answer response leaks neither correct option nor real venue'
  );

  const { data: p1Attempts } = await playerClient
    .from('puzzle_attempts')
    .select('*')
    .eq('puzzle_id', p1Id);
  assert((p1Attempts?.length ?? 0) === 1 && p1Attempts![0].is_correct === false, 'Test #4b: Incorrect attempt recorded in puzzle_attempts');

  const { data: mcCorrect, error: mcCorrectErr } = await playerClient.rpc('submit_puzzle_answer', {
    p_puzzle_id: p1Id,
    p_option_id: 'opt_a',
  });
  assert(
    !mcCorrectErr && mcCorrect?.is_correct === true && mcCorrect?.next_puzzle_id === pByNum.get(2)!.id,
    'Test #2: Player solved MULTIPLE_CHOICE puzzle #1 and unlocked Puzzle #2'
  );

  // TEST 3: Text Input accepted variant & safe normalization
  console.log('\n4. Text Input Accepted Variants & Safe Normalization');
  const p2Id = pByNum.get(2)!.id;

  // Overly aggressive normalization check: "coffee-shop" must NOT match "coffee"
  const { data: p2DistinctWrong } = await playerClient.rpc('submit_puzzle_answer', {
    p_puzzle_id: p2Id,
    p_text_answer: 'coffee-shop',
  });
  assert(
    p2DistinctWrong?.is_correct === false,
    'Safe normalization rejects distinct answer "coffee-shop" (no over-aggressive matching)'
  );
  assert(
    !JSON.stringify(p2DistinctWrong).toLowerCase().includes('espresso') &&
      !JSON.stringify(p2DistinctWrong).toLowerCase().includes('iced coffee'),
    'Test #5b: Text wrong-answer response never leaks accepted answer variants'
  );

  // Accepted variant with mixed case & extra internal/outer whitespace
  const { data: p2VariantOk, error: p2VariantErr } = await playerClient.rpc(
    'submit_puzzle_answer',
    {
      p_puzzle_id: p2Id,
      p_text_answer: '   ICED    COFFEE   ',
    }
  );
  assert(
    !p2VariantErr && p2VariantOk?.is_correct === true,
    'Test #3: TEXT_INPUT accepted normalized variant "   ICED    COFFEE   " -> "iced coffee"'
  );

  // TEST 7, 8, 9: Complete Chapter 1 (IMAGE_QUESTION + TIMELINE_ORDER), verify Fragment 1 & duplicate protection
  console.log('\n5. Chapter 1 Completion, Fragment 1 Award & Duplicate Reward Protection');
  const { data: p3Ok } = await playerClient.rpc('submit_puzzle_answer', {
    p_puzzle_id: pByNum.get(3)!.id,
    p_text_answer: 'Brass Compass',
  });
  assert(p3Ok?.is_correct === true, 'Solved IMAGE_QUESTION Puzzle #3 ("Brass Compass")');

  // Wrong timeline order first
  const { data: p4Wrong } = await playerClient.rpc('submit_puzzle_answer', {
    p_puzzle_id: pByNum.get(4)!.id,
    p_timeline_order: ['step_2', 'step_1', 'step_3', 'step_4'],
  });
  assert(p4Wrong?.is_correct === false, 'Wrong TIMELINE_ORDER sequence rejected');

  // Correct timeline order completes Chapter 1
  const { data: p4Ok } = await playerClient.rpc('submit_puzzle_answer', {
    p_puzzle_id: pByNum.get(4)!.id,
    p_timeline_order: ['step_1', 'step_2', 'step_3', 'step_4'],
  });
  assert(
    p4Ok?.is_correct === true &&
      p4Ok?.chapter_completed === true &&
      p4Ok?.unlocked_chapter_number === 2,
    'Test #7a: Chapter 1 completion unlocked Chapter 2'
  );
  assert(
    p4Ok?.awarded_fragment?.fragment_number === 1,
    'Test #8a: Completing Chapter 1 awarded unique Fragment 1'
  );

  // TEST 9: Re-submit completed Chapter 1 final puzzle -> ZERO duplicate fragment or duplicate points
  const { data: progressBeforeDup } = await playerClient
    .from('player_progress')
    .select('*')
    .single();
  const { data: dupRes } = await playerClient.rpc('submit_puzzle_answer', {
    p_puzzle_id: pByNum.get(4)!.id,
    p_timeline_order: ['step_1', 'step_2', 'step_3', 'step_4'],
  });
  const { data: progressAfterDup } = await playerClient
    .from('player_progress')
    .select('*')
    .single();
  const { data: fragsAfterCh1 } = await playerClient
    .from('map_fragments')
    .select('*')
    .eq('is_collected', true);

  assert(
    dupRes?.already_solved === true &&
      dupRes?.awarded_fragment === null &&
      dupRes?.points_awarded === 0 &&
      progressAfterDup?.total_points === progressBeforeDup?.total_points &&
      (fragsAfterCh1?.length ?? 0) === 1,
    'Test #9: Duplicate chapter completion awards zero duplicate fragments and zero duplicate points'
  );

  // TEST 11: Progress survives logout & fresh re-login
  console.log('\n6. Persistence Across Logout & Fresh Re-Login');
  await playerClient.auth.signOut();
  const freshPlayer = makeClient();
  const { error: reloginErr } = await freshPlayer.auth.signInWithPassword({
    email: playerEmail,
    password: playerPassword,
  });
  assert(!reloginErr, 'Player re-authenticated in a brand-new client session');

  const { data: persistedProgress } = await freshPlayer
    .from('player_progress')
    .select('*')
    .single();
  const { data: persistedCh2 } = await freshPlayer
    .from('chapters')
    .select('*')
    .eq('chapter_number', 2)
    .single();
  const { data: persistedP1Ws } = await freshPlayer.rpc('player_get_puzzle_workspace', {
    p_puzzle_id: p1Id,
  });

  assert(
    persistedProgress?.completed_puzzle_ids?.length === 4 &&
      persistedProgress?.total_hints_used === 3 &&
      persistedCh2?.status === 'active' &&
      persistedP1Ws?.hints?.filter((h: { is_unlocked: boolean }) => h.is_unlocked).length === 3,
    'Test #11: Completed puzzles, Chapter 2 unlock, Fragment 1, and 3 unlocked hints survive logout/re-login'
  );

  // Complete Chapter 2 (LOGIC_PUZZLE, PERSONAL_MEMORY, MULTIPLE_CHOICE, TEXT_INPUT) -> Fragment 2 & Chapter 3
  console.log('\n7. Complete Chapters 2 & 3 -> Fragments 2 & 3 (Final Invitation Still Locked!)');
  const ch2Submissions: Array<[number, Record<string, unknown>]> = [
    [5, { p_text_answer: 'lantern' }],
    [6, { p_text_answer: 'ramen' }],
    [7, { p_option_id: 'detour_b' }],
    [8, { p_text_answer: 'Starlight' }],
  ];
  let ch2Final: Record<string, unknown> | null = null;
  for (const [num, args] of ch2Submissions) {
    const { data, error } = await freshPlayer.rpc('submit_puzzle_answer', {
      p_puzzle_id: pByNum.get(num)!.id,
      ...args,
    });
    assert(!error && data?.is_correct === true, `Solved Chapter 2 Trial #${num}`);
    ch2Final = data;
  }
  assert(
    ch2Final?.chapter_completed === true &&
      ch2Final?.unlocked_chapter_number === 3 &&
      (ch2Final?.awarded_fragment as { fragment_number?: number } | null)?.fragment_number === 2,
    'Test #7b & #8b: Chapter 2 completed -> Fragment 2 awarded & Chapter 3 unlocked'
  );

  // Complete Chapter 3 (PERSONAL_MEMORY, IMAGE_QUESTION, TIMELINE_ORDER, LOGIC_PUZZLE) -> Fragment 3
  const ch3Submissions: Array<[number, Record<string, unknown>]> = [
    [9, { p_text_answer: 'matcha latte' }],
    [10, { p_text_answer: 'compass rose' }],
    [11, { p_timeline_order: ['future_1', 'future_2', 'future_3', 'future_4'] }],
    [12, { p_text_answer: '33' }],
  ];
  let ch3Final: Record<string, unknown> | null = null;
  for (const [num, args] of ch3Submissions) {
    const { data, error } = await freshPlayer.rpc('submit_puzzle_answer', {
      p_puzzle_id: pByNum.get(num)!.id,
      ...args,
    });
    assert(!error && data?.is_correct === true, `Solved Chapter 3 Trial #${num}`);
    ch3Final = data;
  }
  assert(
    ch3Final?.chapter_completed === true &&
      ch3Final?.expedition_completed === true &&
      (ch3Final?.awarded_fragment as { fragment_number?: number } | null)?.fragment_number === 3,
    'Test #8c: Chapter 3 completed -> Fragment 3 awarded & expedition completed'
  );

  // Verify final_invitations is STILL mathematically locked even after all 3 fragments!
  const { data: finalInviteCheck } = await freshPlayer
    .from('final_invitations')
    .select('*');
  assert(
    (finalInviteCheck?.length ?? 0) === 0,
    'Final invitation remains strictly locked by RLS until Phase 4 map assembly'
  );

  // TEST 12 & 13: Non-admin blocked from ALL Game Master RPCs + GM operations succeed
  console.log('\n8. Game Master Authorization & Content Management RPCs');
  const { error: pGmBundleErr } = await freshPlayer.rpc('gm_get_puzzle_admin_bundle', {
    p_puzzle_id: p1Id,
  });
  const { error: pGmChapterErr } = await freshPlayer.rpc('gm_update_chapter', {
    p_chapter_id: chapters![0].id,
    p_title: 'Hacked',
    p_subtitle: 'Hacked',
    p_theme: 'Hacked',
    p_description: 'Hacked',
    p_epigraph: 'Hacked',
    p_is_active: true,
  });
  const { error: pGmHintErr } = await freshPlayer.rpc('gm_upsert_puzzle_hint', {
    p_puzzle_id: p1Id,
    p_tier: 1,
    p_title: 'Hacked',
    p_content: 'Hacked',
    p_requires_gm_approval: false,
    p_is_active: true,
  });
  const { error: pGmReorderErr } = await freshPlayer.rpc('gm_reorder_chapter_puzzles', {
    p_chapter_id: chapters![0].id,
    p_ordered_puzzle_ids: [
      pByNum.get(1)!.id,
      pByNum.get(2)!.id,
      pByNum.get(3)!.id,
      pByNum.get(4)!.id,
    ],
  });
  assert(
    Boolean(pGmBundleErr) &&
      Boolean(pGmChapterErr) &&
      Boolean(pGmHintErr) &&
      Boolean(pGmReorderErr),
    'Test #12: Non-admin Player blocked from all Game Master content management RPCs'
  );

  const { data: gmBundle, error: gmBundleErr } = await gmClient.rpc(
    'gm_get_puzzle_admin_bundle',
    { p_puzzle_id: p2Id }
  );
  assert(
    !gmBundleErr &&
      Array.isArray(gmBundle?.secret?.accepted_answers) &&
      gmBundle.hints.length === 3,
    'Game Master can read full puzzle admin bundle (answers + 3 hints)'
  );

  // Test GM puzzle reorder round-trip & restore original order
  const ch1Ids = [
    pByNum.get(1)!.id,
    pByNum.get(2)!.id,
    pByNum.get(3)!.id,
    pByNum.get(4)!.id,
  ];
  const { error: reorderSwapErr } = await gmClient.rpc('gm_reorder_chapter_puzzles', {
    p_chapter_id: chapters![0].id,
    p_ordered_puzzle_ids: [ch1Ids[1], ch1Ids[0], ch1Ids[2], ch1Ids[3]],
  });
  const { error: reorderRestoreErr } = await gmClient.rpc('gm_reorder_chapter_puzzles', {
    p_chapter_id: chapters![0].id,
    p_ordered_puzzle_ids: ch1Ids,
  });
  assert(
    !reorderSwapErr && !reorderRestoreErr,
    'Game Master can reorder puzzles atomically without unique constraint conflicts'
  );

  // Cleanly reset back to sealed so Phase 1 & browser tests start from a fresh slate
  await gmClient.rpc('gm_update_session_status', {
    p_session_id: sessionId,
    p_new_status: 'sealed',
  });

  console.log(`\n=== Phase 2 Results: ${passed} passed, ${failed} failed ===\n`);
  if (failed > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Phase 2 verification suite crashed:', err);
  process.exit(1);
});
