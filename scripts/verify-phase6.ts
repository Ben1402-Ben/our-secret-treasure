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
  console.log('\n=== OUR SECRET TREASURE — Phase 6 Final Sanctuary & Invitation Suite ===\n');

  const anonClient = makeClient();
  const gmClient = makeClient();
  const playerClient = makeClient();

  await gmClient.auth.signInWithPassword({ email: gmEmail, password: gmPassword });
  await playerClient.auth.signInWithPassword({ email: playerEmail, password: playerPassword });

  const { data: sess } = await gmClient
    .from('game_sessions')
    .select('id')
    .limit(1)
    .single();
  const sessionId = sess!.id;

  // Save original published invitation state so we can restore cleanly at the end
  const { data: initialStudio } = await gmClient.rpc(
    'gm_get_invitation_studio_state',
    { p_session_id: sessionId }
  );
  const originalPublished = (initialStudio as { published: Record<string, unknown> })
    .published;

  // Start from clean sealed state with invitation unreleased
  await gmClient.rpc('gm_update_session_status', {
    p_session_id: sessionId,
    p_new_status: 'sealed',
  });
  await gmClient.rpc('gm_publish_invitation', {
    p_session_id: sessionId,
    p_invitation_json: originalPublished,
    p_release: false,
    p_mode: 'demo',
    p_confirm_release: false,
  });

  // -------------------------------------------------------------------------
  // 1. Early Access Rejection & Media Privacy Before Completion
  // -------------------------------------------------------------------------
  console.log('1. Early Access Blocking & Private Storage RLS');

  const { error: earlyOpenErr } = await playerClient.rpc(
    'player_open_final_sanctuary',
    { p_session_id: sessionId }
  );
  assert(
    Boolean(earlyOpenErr),
    'Early call to player_open_final_sanctuary is rejected server-side before 12 trials + 3 fragments + map assembly'
  );

  const { data: earlyAnonInv } = await anonClient
    .from('final_invitations')
    .select('*');
  const { data: earlyPlayerInv } = await playerClient
    .from('final_invitations')
    .select('*');
  assert(
    (earlyAnonInv?.length ?? 0) === 0 && (earlyPlayerInv?.length ?? 0) === 0,
    'final_invitations returns 0 rows to anon and Player before unlock'
  );

  const { data: earlyAnonImg } = await anonClient.storage
    .from('memories')
    .download('rewards/demo-sanctuary-invitation.jpg');
  const { data: earlyPlayerImg } = await playerClient.storage
    .from('memories')
    .download('rewards/demo-sanctuary-invitation.jpg');
  assert(
    earlyAnonImg === null && earlyPlayerImg === null,
    'Private Sanctuary picture in Storage is blocked for anon and Player before unlock'
  );

  const { error: pStudioErr } = await playerClient.rpc(
    'gm_get_invitation_studio_state',
    { p_session_id: sessionId }
  );
  const { error: pDraftErr } = await playerClient.rpc(
    'gm_save_invitation_draft',
    { p_session_id: sessionId, p_draft_json: { headline: 'Hack' } }
  );
  const { error: pPubErr } = await playerClient.rpc('gm_publish_invitation', {
    p_session_id: sessionId,
    p_invitation_json: { headline: 'Hack' },
    p_release: true,
    p_mode: 'demo',
    p_confirm_release: true,
  });
  assert(
    Boolean(pStudioErr && pDraftErr && pPubErr),
    'Player is strictly blocked from all 3 GM Invitation Studio RPCs'
  );

  // -------------------------------------------------------------------------
  // 2. Owner Draft, Preview Isolation & Distinct Release Confirmation
  // -------------------------------------------------------------------------
  console.log('\n2. Owner Studio Draft Isolation & Explicit Release Safeguards');

  const { error: draftOkErr } = await gmClient.rpc('gm_save_invitation_draft', {
    p_session_id: sessionId,
    p_draft_json: {
      ...originalPublished,
      headline: 'Draft Only — Never Visible to Mie',
    },
  });
  const { data: afterDraftSession } = await gmClient
    .from('game_sessions')
    .select('invitation_unlocked')
    .eq('id', sessionId)
    .single();
  const { data: afterDraftPlayerInv } = await playerClient
    .from('final_invitations')
    .select('*');
  assert(
    !draftOkErr &&
      afterDraftSession?.invitation_unlocked === false &&
      (afterDraftPlayerInv?.length ?? 0) === 0,
    'Saving an Owner invitation draft stays isolated and does not unlock or expose anything to Mie'
  );

  const { error: unconfirmedErr } = await gmClient.rpc('gm_publish_invitation', {
    p_session_id: sessionId,
    p_invitation_json: originalPublished,
    p_release: true,
    p_mode: 'demo',
    p_confirm_release: false,
  });
  assert(
    Boolean(unconfirmedErr),
    'gm_publish_invitation rejects p_release=true without explicit p_confirm_release=true'
  );

  const { error: videoErr } = await gmClient.rpc('gm_publish_invitation', {
    p_session_id: sessionId,
    p_invitation_json: {
      ...originalPublished,
      image_storage_path: 'rewards/forbidden-video.mp4',
    },
    p_release: false,
    p_mode: 'demo',
    p_confirm_release: false,
  });
  assert(
    Boolean(videoErr),
    'gm_publish_invitation rejects video file extensions for invitation media'
  );

  // -------------------------------------------------------------------------
  // 3. Complete All 12 Trials, 3 Fragments & Map Assembly (Still Unreleased)
  // -------------------------------------------------------------------------
  console.log('\n3. Full Adventure Completion & Unreleased Sanctuary Gate');

  await playerClient.rpc('player_enter_expedition', { p_session_id: sessionId });
  const { data: puzzles } = await gmClient
    .from('puzzles')
    .select('id, puzzle_number')
    .order('puzzle_number', { ascending: true });
  const pByNum = new Map((puzzles ?? []).map((p) => [p.puzzle_number, p.id]));

  const actions: Array<[number, Record<string, unknown>]> = [
    [1, { combined_item_ids: ['coffee_beans', 'hot_water', 'empty_cup'] }],
    [2, { placements: { reservoir_slot: 'oil_flask', wick_slot: 'brass_match', hood_slot: 'glass_chimney' } }],
    [3, { connections: [['brass_dial', 'marks_bearings'], ['blued_needle', 'finds_north'], ['hinged_lid', 'protects_glass']] }],
    [4, { sequence_ids: ['step_1', 'step_2', 'step_3', 'step_4'] }],
    [5, { combined_item_ids: ['water_bucket', 'beach_sand', 'seashell'] }],
    [6, { placements: { center_holder: 'candle_taper', left_setting: 'porcelain_setting', folio_rest: 'menu_card' } }],
    [7, { connections: [['sudden_rain', 'shared_umbrella'], ['wrong_turn', 'hidden_gem'], ['late_lights', 'lost_time']] }],
    [8, { combined_item_ids: ['vinyl_record', 'brass_stylus', 'velvet_sleeve'] }],
    [9, { combined_item_ids: ['matcha_whisk', 'warm_milk', 'ceramic_bowl'] }],
    [10, { combined_item_ids: ['brass_lens', 'copper_tube', 'star_prism'] }],
    [11, { sequence_ids: ['future_1', 'future_2', 'future_3', 'future_4'] }],
    [12, {
      combined_item_ids: ['sun_disc', 'moon_disc', 'meridian_ring'],
      placements: { dawn_mount: 'sun_disc', dusk_mount: 'moon_disc', outer_ring: 'meridian_ring' },
    }],
  ];

  for (const [num, act] of actions) {
    await playerClient.rpc('submit_puzzle_answer', {
      p_puzzle_id: pByNum.get(num)!,
      p_crafting_action: act,
    });
  }

  // Test: Even with 12 trials solved and 3 fragments collected, BEFORE map assembly it must still be blocked
  const { error: preAssemblyErr } = await playerClient.rpc(
    'player_open_final_sanctuary',
    { p_session_id: sessionId }
  );
  assert(
    Boolean(preAssemblyErr),
    'player_open_final_sanctuary is still blocked before map assembly is completed'
  );

  for (const n of [1, 2, 3]) {
    await playerClient.rpc('place_map_fragment', {
      p_fragment_number: n,
      p_slot_number: n,
    });
  }
  const { data: assembledRes, error: assembledErr } = await playerClient.rpc(
    'complete_map_assembly',
    { p_session_id: sessionId }
  );

  // While is_released = false, Sanctuary stays closed & private
  const { data: unreleasedRes, error: unreleasedErr } = await playerClient.rpc(
    'player_open_final_sanctuary',
    { p_session_id: sessionId }
  );
  const { data: unreleasedInv } = await playerClient
    .from('final_invitations')
    .select('*');
  const { data: unreleasedImg } = await playerClient.storage
    .from('memories')
    .download('rewards/demo-sanctuary-invitation.jpg');
  assert(
    unreleasedRes?.unlocked === false &&
      unreleasedRes?.released === false &&
      (unreleasedInv?.length ?? 0) === 0 &&
      unreleasedImg === null,
    'After map assembly, unreleased invitation stays sealed (unlocked=false, 0 rows, image blocked)',
    JSON.stringify({ assembledRes, assembledErr, unreleasedRes, unreleasedErr })
  );

  // -------------------------------------------------------------------------
  // 4. Explicit Release + Concurrent Unlock Safety + Media Access
  // -------------------------------------------------------------------------
  console.log('\n4. Explicit Release, Concurrent Unlock Safety & Private Media');

  const { data: relRes, error: relErr } = await gmClient.rpc(
    'gm_publish_invitation',
    {
      p_session_id: sessionId,
      p_invitation_json: originalPublished,
      p_release: true,
      p_mode: 'demo',
      p_confirm_release: true,
    }
  );
  assert(
    !relErr && relRes?.is_released === true && relRes?.invitation_mode === 'demo',
    'Owner explicitly confirms and releases fictional demo invitation'
  );

  // Fire 3 simultaneous unlock requests to verify FOR UPDATE serialization & idempotency
  const concurrent = await Promise.all([
    playerClient.rpc('player_open_final_sanctuary', { p_session_id: sessionId }),
    playerClient.rpc('player_open_final_sanctuary', { p_session_id: sessionId }),
    playerClient.rpc('player_open_final_sanctuary', { p_session_id: sessionId }),
  ]);
  const allUnlocked = concurrent.every(
    (r) => !r.error && r.data?.unlocked === true && r.data?.invitation?.headline
  );
  const { data: openEvents } = await gmClient
    .from('game_events')
    .select('id')
    .eq('session_id', sessionId)
    .eq('event_type', 'sanctuary_opened');
  assert(
    allUnlocked && (openEvents?.length ?? 0) === 1,
    'Three simultaneous player_open_final_sanctuary calls succeed safely and log exactly 1 sanctuary_opened event',
    JSON.stringify({ concurrent, openEventsCount: openEvents?.length })
  );

  const { data: unlockedImg } = await playerClient.storage
    .from('memories')
    .download('rewards/demo-sanctuary-invitation.jpg');
  assert(
    unlockedImg !== null && unlockedImg.size > 0,
    'After Sanctuary unlock, Mie can download the private Sanctuary invitation picture from Storage'
  );

  // -------------------------------------------------------------------------
  // 5. Revisit After Fresh Sign-In Without Replaying + Clean Revoke/Reset
  // -------------------------------------------------------------------------
  console.log('\n5. Persistent Revisit After Fresh Sign-In & Clean Re-Seal');

  const revisitClient = makeClient();
  await revisitClient.auth.signInWithPassword({
    email: playerEmail,
    password: playerPassword,
  });

  const { data: revisitSession } = await revisitClient
    .from('game_sessions')
    .select('final_map_assembled, invitation_unlocked')
    .eq('id', sessionId)
    .single();
  const { data: revisitInv } = await revisitClient
    .from('final_invitations')
    .select('headline, venue_name, date_time_label, image_storage_path')
    .eq('session_id', sessionId);
  const { data: revisitImg } = await revisitClient.storage
    .from('memories')
    .download('rewards/demo-sanctuary-invitation.jpg');

  assert(
    revisitSession?.final_map_assembled === true &&
      revisitSession?.invitation_unlocked === true &&
      (revisitInv?.length ?? 0) === 1 &&
      Boolean(revisitInv?.[0]?.headline?.includes('Eastern Horizon')) &&
      revisitImg !== null,
    'After fresh sign-in, Mie revisits the unlocked invitation and its private picture without replaying'
  );

  // Owner revoking release re-seals the Sanctuary cleanly
  await gmClient.rpc('gm_publish_invitation', {
    p_session_id: sessionId,
    p_invitation_json: originalPublished,
    p_release: false,
    p_mode: 'demo',
    p_confirm_release: false,
  });
  const { data: resealedInv } = await revisitClient
    .from('final_invitations')
    .select('*');
  const { data: resealedImg } = await revisitClient.storage
    .from('memories')
    .download('rewards/demo-sanctuary-invitation.jpg');
  assert(
    (resealedInv?.length ?? 0) === 0 && resealedImg === null,
    'Revoking release re-seals final_invitations (0 rows) and re-locks private Storage media'
  );

  // Restore clean sealed baseline for subsequent runs
  await gmClient.rpc('gm_update_session_status', {
    p_session_id: sessionId,
    p_new_status: 'sealed',
  });
  await gmClient.rpc('gm_reset_rate_limits');

  console.log(`\n=== Phase 6 Results: ${passed} passed, ${failed} failed ===\n`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Phase 6 verification suite crashed:', err);
  process.exit(1);
});
