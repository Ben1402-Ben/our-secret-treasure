import { config } from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import type { ContentPackageV1 } from '../src/lib/contentPackage';

config({ path: '.env.local', override: true });

const supabaseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL!;
const anonKey = process.env.VITE_SUPABASE_ANON_KEY!;
const playerEmail = process.env.SEED_PLAYER_EMAIL!;
const playerPassword = process.env.SEED_PLAYER_PASSWORD!;
const gmEmail = process.env.SEED_GM_EMAIL!;
const gmPassword = process.env.SEED_GM_PASSWORD!;
const privateSlug = process.env.SEED_PRIVATE_SLUG!;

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

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64'
);

async function run() {
  console.log('\n=== OUR SECRET TREASURE — Phase 5 Production Readiness Suite ===\n');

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

  await gmClient.rpc('gm_update_session_status', {
    p_session_id: sessionId,
    p_new_status: 'sealed',
  });
  await gmClient.rpc('gm_reset_rate_limits');

  // -------------------------------------------------------------------------
  // 1. Practical Abuse Protection on Private Link Verification
  // -------------------------------------------------------------------------
  console.log('1. Private-Link Brute-Force Rate Limiting & RLS');

  const { data: anonRl } = await anonClient.from('rpc_rate_limits').select('*');
  const { data: playerRl } = await playerClient.from('rpc_rate_limits').select('*');
  assert(
    (anonRl?.length ?? 0) === 0 && (playerRl?.length ?? 0) === 0,
    'rpc_rate_limits is strictly hidden from anon and Player (FORCE RLS: 0 rows)'
  );

  // Fire 20 invalid slug probes, then verify 21st is rate-limited
  for (let i = 0; i < 20; i += 1) {
    await anonClient.rpc('verify_hunt_access_slug', {
      p_slug: `invalid-probe-${i}`,
    });
  }
  const { data: throttledRes } = await anonClient.rpc('verify_hunt_access_slug', {
    p_slug: privateSlug,
  });
  assert(
    throttledRes?.valid === false && throttledRes?.rate_limited === true,
    'Brute-force invalid slug probing triggers server-side rate_limited=true after 20 failures'
  );

  const { error: playerResetErr } = await playerClient.rpc('gm_reset_rate_limits');
  assert(Boolean(playerResetErr), 'Player blocked from calling gm_reset_rate_limits');

  await gmClient.rpc('gm_reset_rate_limits');
  const { data: recoveredSlug } = await anonClient.rpc('verify_hunt_access_slug', {
    p_slug: privateSlug,
  });
  assert(
    recoveredSlug?.valid === true && recoveredSlug?.rate_limited === false,
    'Valid private slug succeeds cleanly after rate-limit window reset'
  );

  // -------------------------------------------------------------------------
  // 2. Draft Reward Secrecy (Unpublished Letters & Pictures Stay Private)
  // -------------------------------------------------------------------------
  console.log('\n2. Draft Reward Secrecy');

  const draftImgPath = `rewards/phase5-draft-secret-${Date.now()}.png`;
  await gmClient.storage
    .from('memories')
    .upload(draftImgPath, TINY_PNG, { contentType: 'image/png', upsert: true });

  const { data: exported } = await gmClient.rpc('gm_export_content_package', {
    p_session_id: sessionId,
  });
  const draftPkg = structuredClone(exported as ContentPackageV1);
  draftPkg.puzzles = draftPkg.puzzles.map((p) =>
    p.puzzle_number === 3
      ? {
          ...p,
          trial_reward: {
            reward_type: 'image',
            reward_title: 'Unpublished Draft Secret',
            reward_letter_body: null,
            reward_image_path: draftImgPath,
          },
        }
      : p
  );
  await gmClient.rpc('gm_save_content_draft', {
    p_session_id: sessionId,
    p_draft_json: draftPkg,
  });

  const { data: playerDraftDownload } = await playerClient.storage
    .from('memories')
    .download(draftImgPath);
  assert(
    playerDraftDownload === null,
    'Draft reward picture in private Storage is 100% blocked from Player'
  );

  // Clean draft & draft image
  await gmClient.rpc('gm_save_content_draft', {
    p_session_id: sessionId,
    p_draft_json: null,
  });
  await gmClient.storage.from('memories').remove([draftImgPath]);

  // -------------------------------------------------------------------------
  // 3. Full 12-Trial Mie Adventure + Save/Resume + Revisit Rewards + Assembly
  // -------------------------------------------------------------------------
  console.log('\n3. Full 12-Trial Adventure, Save/Resume & Revisit Unlocked Rewards');

  await playerClient.rpc('player_enter_expedition', { p_session_id: sessionId });
  const { data: puzzles } = await playerClient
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

  // Solve Trials 1 & 2 first
  for (const [num, act] of actions.slice(0, 2)) {
    const { data, error } = await playerClient.rpc('submit_puzzle_answer', {
      p_puzzle_id: pByNum.get(num)!,
      p_crafting_action: act,
    });
    assert(!error && data?.is_correct === true, `Solved Trial #${num}`);
  }

  // Fresh re-login mid-voyage -> verify Mie can revisit BOTH unlocked rewards!
  const resumedClient = makeClient();
  await resumedClient.auth.signInWithPassword({ email: playerEmail, password: playerPassword });

  const { data: revisitT1 } = await resumedClient.rpc('player_get_puzzle_workspace', {
    p_puzzle_id: pByNum.get(1)!,
  });
  const { data: revisitT2 } = await resumedClient.rpc('player_get_puzzle_workspace', {
    p_puzzle_id: pByNum.get(2)!,
  });
  const { data: revisitT2Img } = await resumedClient.storage
    .from('memories')
    .download('rewards/demo-trial-2-keepsake.jpg');

  assert(
    revisitT1?.trial_reward?.reward_type === 'letter' &&
      Boolean(revisitT1?.trial_reward?.reward_letter_body?.includes('Dearest Mie')) &&
      revisitT2?.trial_reward?.reward_type === 'image' &&
      revisitT2Img !== null,
    'After fresh re-login, Mie can revisit both Trial 1 Letter and Trial 2 Private Picture'
  );

  // Complete remaining Trials 3-12 on resumed session
  let allRemainingOk = true;
  for (const [num, act] of actions.slice(2)) {
    const { data, error } = await resumedClient.rpc('submit_puzzle_answer', {
      p_puzzle_id: pByNum.get(num)!,
      p_crafting_action: act,
    });
    if (error || data?.is_correct !== true) {
      allRemainingOk = false;
    }
  }
  assert(allRemainingOk, 'Completed all remaining Trials #3-#12 across all 3 islands');

  // Assemble all 3 map fragments & verify Final Sanctuary remains strictly sealed!
  for (const n of [1, 2, 3]) {
    await resumedClient.rpc('place_map_fragment', {
      p_fragment_number: n,
      p_slot_number: n,
    });
  }
  const { data: assembled } = await resumedClient.rpc('complete_map_assembly', {
    p_session_id: sessionId,
  });
  const { data: inviteLeak } = await resumedClient
    .from('final_invitations')
    .select('*');
  assert(
    assembled?.final_map_assembled === true &&
      assembled?.sanctuary_sealed === true &&
      (inviteLeak?.length ?? 0) === 0,
    'Full 12-trial adventure -> 3 fragments -> Map Assembly complete with Final Sanctuary strictly sealed (0 rows)'
  );

  // Cleanly restore sealed baseline
  await gmClient.rpc('gm_update_session_status', {
    p_session_id: sessionId,
    p_new_status: 'sealed',
  });
  await gmClient.rpc('gm_reset_rate_limits');

  console.log(`\n=== Phase 5 Results: ${passed} passed, ${failed} failed ===\n`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Phase 5 verification suite crashed:', err);
  process.exit(1);
});
