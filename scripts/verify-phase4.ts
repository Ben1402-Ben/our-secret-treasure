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

// Minimal valid 1x1 transparent PNG
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64'
);

async function run() {
  console.log('\n=== OUR SECRET TREASURE — Phase 4 Content Studio Verification Suite ===\n');

  const gmClient = makeClient();
  const { error: gmErr } = await gmClient.auth.signInWithPassword({
    email: gmEmail,
    password: gmPassword,
  });
  assert(!gmErr, 'Administrator authenticated');

  const playerClient = makeClient();
  const { error: pErr } = await playerClient.auth.signInWithPassword({
    email: playerEmail,
    password: playerPassword,
  });
  assert(!pErr, 'Player (Mie) authenticated');

  const { data: sessionRow } = await gmClient
    .from('game_sessions')
    .select('id')
    .limit(1)
    .single();
  const sessionId = sessionRow!.id;

  // Ensure clean sealed baseline
  await gmClient.rpc('gm_update_session_status', {
    p_session_id: sessionId,
    p_new_status: 'sealed',
  });

  // -------------------------------------------------------------------------
  // 1. Authorization & Player Isolation
  // -------------------------------------------------------------------------
  console.log('1. Administrator Authorization & Player Rejection');

  const { data: playerStudioRows } = await playerClient
    .from('content_studio_state')
    .select('*');
  assert(
    (playerStudioRows?.length ?? 0) === 0,
    'Player cannot read content_studio_state (FORCE RLS: 0 rows)'
  );

  const [expErr, draftErr, pubErr, restErr, prevErr, delItemErr, delAssetErr] =
    await Promise.all([
      playerClient.rpc('gm_export_content_package', { p_session_id: sessionId }),
      playerClient.rpc('gm_save_content_draft', { p_session_id: sessionId, p_draft_json: {} }),
      playerClient.rpc('gm_publish_content_package', { p_session_id: sessionId, p_package_json: {} }),
      playerClient.rpc('gm_restore_previous_published', { p_session_id: sessionId }),
      playerClient.rpc('gm_preview_crafting_action', {
        p_crafting_config: {},
        p_crafting_solution: {},
        p_crafting_action: {},
      }),
      playerClient.rpc('gm_delete_crafting_item', { p_item_id: 'coffee_beans' }),
      playerClient.rpc('gm_delete_asset', { p_asset_id: 'art_coffee_beans' }),
    ]);

  assert(
    Boolean(expErr.error) &&
      Boolean(draftErr.error) &&
      Boolean(pubErr.error) &&
      Boolean(restErr.error) &&
      Boolean(prevErr.error) &&
      Boolean(delItemErr.error) &&
      Boolean(delAssetErr.error),
    'Player strictly blocked from all 7 Phase 4 Content Studio RPCs'
  );

  const { error: playerUploadErr } = await playerClient.storage
    .from('memories')
    .upload('studio/unauthorized.png', TINY_PNG, { contentType: 'image/png' });
  assert(
    Boolean(playerUploadErr),
    'Player strictly blocked from uploading to private Storage'
  );

  // -------------------------------------------------------------------------
  // 2. Canonical JSON Export & Zero Secret/Credential Leakage
  // -------------------------------------------------------------------------
  console.log('\n2. Canonical Content Export & Validation');

  const { data: exportedRaw, error: exportErr } = await gmClient.rpc(
    'gm_export_content_package',
    { p_session_id: sessionId }
  );
  const exported = exportedRaw as ContentPackageV1;
  const exportJson = JSON.stringify(exported ?? {});
  const exportValid = validateContentPackage(exported);

  assert(
    !exportErr &&
      exportValid.valid &&
      exported.puzzles.length === 12 &&
      (exported.world?.landmarks?.length ?? 0) === 12 &&
      (exported.world?.discoveries?.length ?? 0) === 5 &&
      (exported.world?.fragments?.length ?? 0) === 3,
    'gm_export_content_package exports complete valid 12-trial + world package'
  );

  assert(
    !exportJson.includes('password') &&
      !exportJson.includes('private_slug') &&
      !exportJson.includes('venue_name') &&
      !exportJson.includes('service_role'),
    'Exported content package excludes credentials, player progress, and final invitation'
  );

  // -------------------------------------------------------------------------
  // 3. Private Asset Upload & Reference Integrity
  // -------------------------------------------------------------------------
  console.log('\n3. Private Asset Upload & Reference Integrity');

  const testUploadPath = `studio/phase4-test-${Date.now()}.png`;
  const { error: gmUploadErr } = await gmClient.storage
    .from('memories')
    .upload(testUploadPath, TINY_PNG, { contentType: 'image/png', upsert: true });
  assert(!gmUploadErr, 'Admin uploaded PNG to private Storage bucket "memories"');

  const { data: playerDownload } = await playerClient.storage
    .from('memories')
    .download(testUploadPath);
  assert(
    playerDownload === null,
    'Player cannot directly download unreleased private media from Storage'
  );

  const { error: refItemDelErr } = await gmClient.rpc('gm_delete_crafting_item', {
    p_item_id: 'coffee_beans',
  });
  const { error: refAssetDelErr } = await gmClient.rpc('gm_delete_asset', {
    p_asset_id: 'art_coffee_beans',
  });
  assert(
    Boolean(refItemDelErr) && Boolean(refAssetDelErr),
    'Reference-guarded delete blocks removing items/assets still used by puzzles'
  );

  // -------------------------------------------------------------------------
  // 4. Draft Isolation & Isolated Live Preview (Zero Impact on Mie)
  // -------------------------------------------------------------------------
  console.log('\n4. Draft Isolation & Isolated Preview');

  const altPkg = JSON.parse(
    readFileSync(resolve(process.cwd(), 'content/alt-demo-package-v1.json'), 'utf8')
  ) as ContentPackageV1;
  const altTrial1 = altPkg.puzzles[0];

  // Build personalized draft replacing Trial #1 with Botanical Sachet + custom hints + custom discovery photo + moved coordinate
  const draftPkg: ContentPackageV1 = structuredClone(exported);
  for (const a of altPkg.assets) {
    if (!draftPkg.assets.some((x) => x.asset_id === a.asset_id)) {
      draftPkg.assets.push(a);
    }
  }
  // Replace an icon URL on art_dried_lavender with our private uploaded asset
  draftPkg.assets = draftPkg.assets.map((a) =>
    a.asset_id === 'art_dried_lavender'
      ? { ...a, url: `storage://memories/${testUploadPath}` }
      : a
  );
  for (const i of altPkg.items) {
    if (!draftPkg.items.some((x) => x.item_id === i.item_id)) {
      draftPkg.items.push(i);
    }
  }
  draftPkg.puzzles = draftPkg.puzzles.map((p) =>
    p.puzzle_number === 1
      ? {
          ...p,
          title: altTrial1.title,
          prompt: altTrial1.prompt,
          crafting_config: {
            ...altTrial1.crafting_config,
            scene_objects: altTrial1.crafting_config.scene_objects?.map((o) =>
              o.item_id === 'dried_lavender' ? { ...o, x: 30, y: 55 } : o
            ),
          },
          crafting_solution: altTrial1.crafting_solution,
          hints: [
            { tier: 1, title: 'Topic Hint', content: '[DEMO] Look for fragrant dried blooms and linen.' },
            { tier: 2, title: 'Specific Clue', content: '[DEMO] Leave out the heavy slate pebble.' },
            { tier: 3, title: 'Near-Solution', content: '[DEMO] Combine Dried Lavender + Pressed Rose + Linen Pouch.' },
          ],
        }
      : p
  );
  if (draftPkg.world?.discoveries?.[0]) {
    draftPkg.world.discoveries[0].photo_storage_path = testUploadPath;
  }

  const draftValidation = validateContentPackage(draftPkg);
  assert(draftValidation.valid, 'Personalized Botanical Sachet draft passes full validation');

  const { error: saveDraftErr } = await gmClient.rpc('gm_save_content_draft', {
    p_session_id: sessionId,
    p_draft_json: draftPkg,
  });
  assert(!saveDraftErr, 'Draft saved cleanly via gm_save_content_draft');

  // Verify live published Trial #1 is STILL untouched ("Where Our Story Began")
  const { data: liveP1Before } = await gmClient
    .from('puzzles')
    .select('id, title')
    .eq('puzzle_number', 1)
    .single();
  assert(
    liveP1Before?.title === 'Where Our Story Began',
    'Draft isolation verified: published Trial #1 remains untouched while draft is saved'
  );

  // Test isolated live Preview RPC (wrong craft + right craft -> ZERO impact on Mie!)
  const draftP1 = draftPkg.puzzles.find((p) => p.puzzle_number === 1)!;
  const { data: prevWrong } = await gmClient.rpc('gm_preview_crafting_action', {
    p_crafting_config: draftP1.crafting_config,
    p_crafting_solution: draftP1.crafting_solution,
    p_crafting_action: { combined_item_ids: ['dried_lavender', 'sea_pebble', 'linen_pouch'] },
  });
  const { data: prevRight } = await gmClient.rpc('gm_preview_crafting_action', {
    p_crafting_config: draftP1.crafting_config,
    p_crafting_solution: draftP1.crafting_solution,
    p_crafting_action: { combined_item_ids: ['dried_lavender', 'pressed_rose', 'linen_pouch'] },
  });
  const { data: attemptsAfterPreview } = await gmClient
    .from('puzzle_attempts')
    .select('id')
    .eq('session_id', sessionId);
  assert(
    prevWrong?.is_correct === false &&
      prevRight?.is_correct === true &&
      (attemptsAfterPreview?.length ?? 0) === 0,
    'Isolated preview validates wrong & right crafts with ZERO writes to player attempts/progress'
  );

  // -------------------------------------------------------------------------
  // 5. Active-Session Protection & Invalid Import Atomic Rollback
  // -------------------------------------------------------------------------
  console.log('\n5. Active-Session Protection & Invalid Import Rollback');

  await playerClient.rpc('player_enter_expedition', { p_session_id: sessionId });
  const { error: activeGuardErr } = await gmClient.rpc('gm_publish_content_package', {
    p_session_id: sessionId,
    p_package_json: draftPkg,
    p_force_active: false,
  });
  assert(
    Boolean(activeGuardErr),
    'Active-session guard blocks publishing gameplay changes while Mie is actively playing'
  );

  // Seal session before testing invalid import rollback & clean publish
  await gmClient.rpc('gm_update_session_status', {
    p_session_id: sessionId,
    p_new_status: 'sealed',
  });

  const brokenImport = structuredClone(draftPkg);
  brokenImport.puzzles.push({
    ...draftP1,
    puzzle_number: 999,
    title: 'Invalid Nonexistent Puzzle',
  });
  const { error: badImportErr } = await gmClient.rpc('gm_publish_content_package', {
    p_session_id: sessionId,
    p_package_json: brokenImport,
  });
  const { data: liveP1AfterBad } = await gmClient
    .from('puzzles')
    .select('title')
    .eq('puzzle_number', 1)
    .single();
  assert(
    Boolean(badImportErr) && liveP1AfterBad?.title === 'Where Our Story Began',
    'Invalid content import rolls back atomically with zero partial mutations'
  );

  // -------------------------------------------------------------------------
  // 6. Safe Publish, Admin-Offline Playthrough & 1-Click Rollback
  // -------------------------------------------------------------------------
  console.log('\n6. Safe Publish, Admin-Offline Play & Atomic Restore');

  const { data: pubData, error: pubOkErr } = await gmClient.rpc(
    'gm_publish_content_package',
    {
      p_session_id: sessionId,
      p_package_json: draftPkg,
    }
  );
  assert(!pubOkErr && pubData?.published === true, 'Personalized draft published atomically');

  // Sign out Admin to prove Player gameplay is 100% independent of Admin availability!
  await gmClient.auth.signOut();
  await playerClient.rpc('player_enter_expedition', { p_session_id: sessionId });

  const { data: p1Ws } = await playerClient.rpc('player_get_puzzle_workspace', {
    p_puzzle_id: liveP1Before!.id,
  });
  const { data: solveSwapped, error: solveSwappedErr } = await playerClient.rpc(
    'submit_puzzle_answer',
    {
      p_puzzle_id: liveP1Before!.id,
      p_crafting_action: {
        combined_item_ids: ['dried_lavender', 'pressed_rose', 'linen_pouch'],
      },
    }
  );
  const { data: sealedInvite } = await playerClient
    .from('final_invitations')
    .select('*');

  assert(
    p1Ws?.puzzle?.title === 'The Pressed Botanical Sachet' &&
      !solveSwappedErr &&
      solveSwapped?.is_correct === true &&
      solveSwapped?.crafted_reward?.item_id === 'botanical_sachet_memory',
    'Zero-code personalization works live while Admin is completely offline!'
  );
  assert(
    (sealedInvite?.length ?? 0) === 0,
    'Final Sanctuary remains strictly sealed (0 rows in final_invitations)'
  );

  // Re-authenticate Admin and 1-click restore previous published configuration
  await gmClient.auth.signInWithPassword({ email: gmEmail, password: gmPassword });
  await gmClient.rpc('gm_update_session_status', {
    p_session_id: sessionId,
    p_new_status: 'sealed',
  });
  const { data: restoredData, error: restoreErr } = await gmClient.rpc(
    'gm_restore_previous_published',
    { p_session_id: sessionId }
  );
  const { data: p1Restored } = await gmClient
    .from('puzzles')
    .select('title')
    .eq('puzzle_number', 1)
    .single();
  assert(
    !restoreErr &&
      restoredData?.published === true &&
      p1Restored?.title === 'Where Our Story Began',
    '1-click gm_restore_previous_published restores original Coffee demo configuration cleanly'
  );

  // -------------------------------------------------------------------------
  // 7. Per-Trial Private Rewards (Letter on Trial 1, Picture on Trial 2) & No Video
  // -------------------------------------------------------------------------
  console.log('\n7. Per-Trial Private Rewards (Letter & Picture) + Video Rejection');

  // 7a. Video upload rejected by Storage bucket policy & validator
  const { error: videoUploadErr } = await gmClient.storage
    .from('memories')
    .upload('rewards/illegal-video.mp4', Buffer.from('fake-mp4'), {
      contentType: 'video/mp4',
    });
  const videoPkgCheck = validateContentPackage({
    ...exported,
    assets: [
      ...exported.assets,
      {
        asset_id: 'bad_vid',
        asset_type: 'photo',
        url: 'https://example.com/clip.mp4',
        glyph_key: 'star',
        alt_text: 'video',
        is_demo: true,
      },
    ],
  });
  assert(
    Boolean(videoUploadErr) && !videoPkgCheck.valid,
    'Video upload (video/mp4) and video JSON import are strictly rejected'
  );

  // 7b. Start clean expedition: Trial 1 letter & Trial 2 picture MUST be hidden before solve!
  await playerClient.rpc('player_enter_expedition', { p_session_id: sessionId });
  const { data: p2Row } = await gmClient
    .from('puzzles')
    .select('id')
    .eq('puzzle_number', 2)
    .single();

  const { data: t1BeforeSolve } = await playerClient.rpc(
    'player_get_puzzle_workspace',
    { p_puzzle_id: liveP1Before!.id }
  );
  const { data: t2ImgBeforeSolve } = await playerClient.storage
    .from('memories')
    .download('rewards/demo-trial-2-keepsake.jpg');
  assert(
    t1BeforeSolve?.trial_reward === null && t2ImgBeforeSolve === null,
    'Private Trial 1 letter and Trial 2 picture are strictly hidden/blocked BEFORE solve'
  );

  // 7c. Solve Trial 1 -> reveals private Letter!
  const { data: solveT1 } = await playerClient.rpc('submit_puzzle_answer', {
    p_puzzle_id: liveP1Before!.id,
    p_crafting_action: {
      combined_item_ids: ['coffee_beans', 'hot_water', 'empty_cup'],
    },
  });
  assert(
    solveT1?.is_correct === true &&
      solveT1?.trial_reward?.reward_type === 'letter' &&
      Boolean(solveT1?.trial_reward?.reward_letter_body?.includes('Dearest Mie')),
    'Solving Trial 1 reveals its private Letter reward'
  );

  // 7d. Solve Trial 2 -> reveals private Picture AND unlocks Storage RLS for that image!
  const { data: solveT2 } = await playerClient.rpc('submit_puzzle_answer', {
    p_puzzle_id: p2Row!.id,
    p_crafting_action: {
      placements: {
        reservoir_slot: 'oil_flask',
        wick_slot: 'brass_match',
        hood_slot: 'glass_chimney',
      },
    },
  });
  const { data: t2ImgAfterSolve, error: t2ImgErr } = await playerClient.storage
    .from('memories')
    .download('rewards/demo-trial-2-keepsake.jpg');
  assert(
    solveT2?.is_correct === true &&
      solveT2?.trial_reward?.reward_type === 'image' &&
      solveT2?.trial_reward?.reward_image_path ===
        'rewards/demo-trial-2-keepsake.jpg' &&
      !t2ImgErr &&
      t2ImgAfterSolve !== null,
    'Solving Trial 2 reveals its private Picture reward and unlocks Storage RLS cleanly'
  );

  // Reset back to clean sealed state & remove temporary test file
  await gmClient.rpc('gm_update_session_status', {
    p_session_id: sessionId,
    p_new_status: 'sealed',
  });
  await gmClient.storage.from('memories').remove([testUploadPath]);

  console.log(`\n=== Phase 4 Results: ${passed} passed, ${failed} failed ===\n`);
  if (failed > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Phase 4 verification suite crashed:', err);
  process.exit(1);
});
