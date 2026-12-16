import { config } from 'dotenv';
import { createClient } from '@supabase/supabase-js';

config({ path: '.env.local', override: true });

const supabaseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL!;
const anonKey = process.env.VITE_SUPABASE_ANON_KEY!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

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

async function run() {
  console.log('\n=== OUR SECRET TREASURE — Phase 1 Verification Suite ===\n');

  // 1. Anon / Unauthenticated Boundary Checks
  console.log('1. Unauthenticated (anon) Access & Private Slug RPC');
  const anon = makeClient();

  const { data: badSlug } = await anon.rpc('verify_hunt_access_slug', {
    p_slug: 'invalid-wrong-slug-000',
  });
  assert(badSlug?.valid === false, 'Invalid private slug rejected');

  const { data: goodSlug } = await anon.rpc('verify_hunt_access_slug', {
    p_slug: privateSlug,
  });
  assert(
    goodSlug?.valid === true && goodSlug?.player_name === 'Mie',
    'Valid private slug verified via SECURITY DEFINER RPC'
  );

  for (const table of [
    'game_sessions',
    'game_session_secrets',
    'chapters',
    'puzzles',
    'puzzle_secrets',
    'puzzle_hints',
    'treasure_locations',
    'final_invitations',
    'gm_dispatches',
  ]) {
    const { data } = await anon.from(table).select('*');
    assert(
      (data?.length ?? 0) === 0,
      `Anon cannot read table "${table}" (returned ${data?.length ?? 0} rows)`
    );
  }

  // 2. Authentication & Wrong Password Rejection
  console.log('\n2. Real Supabase Auth & Role Verification');
  const playerClient = makeClient();
  const { error: badPassErr } = await playerClient.auth.signInWithPassword({
    email: playerEmail,
    password: 'wrong-password-123',
  });
  assert(Boolean(badPassErr), 'Wrong player password rejected by GoTrue');

  const { data: playerAuth, error: playerErr } =
    await playerClient.auth.signInWithPassword({
      email: playerEmail,
      password: playerPassword,
    });
  assert(!playerErr && Boolean(playerAuth.user), 'Player (Mie) authenticated');

  const { data: playerProfile } = await playerClient
    .from('profiles')
    .select('*')
    .eq('id', playerAuth.user!.id)
    .single();
  assert(playerProfile?.role === 'player', 'Player role verified in public.profiles');

  const gmClient = makeClient();
  const { data: gmAuth, error: gmErr } = await gmClient.auth.signInWithPassword({
    email: gmEmail,
    password: gmPassword,
  });
  assert(!gmErr && Boolean(gmAuth.user), 'Game Master authenticated');

  const { data: gmProfile } = await gmClient
    .from('profiles')
    .select('*')
    .eq('id', gmAuth.user!.id)
    .single();
  assert(gmProfile?.role === 'game_master', 'Game Master role verified in public.profiles');

  // 3. Player Data Visibility & Strict Secret Vault Isolation
  console.log('\n3. Player RLS Boundaries (Zero Secret Leakage)');
  const { data: pSessions } = await playerClient.from('game_sessions').select('*');
  const { data: pChapters } = await playerClient.from('chapters').select('*');
  const { data: pPuzzles } = await playerClient.from('puzzles').select('*');
  const { data: pFragments } = await playerClient.from('map_fragments').select('*');

  assert((pSessions?.length ?? 0) === 1, 'Player can read game session overview (1 row)');
  assert((pChapters?.length ?? 0) === 3, 'Player can read 3 chapters');
  assert((pPuzzles?.length ?? 0) === 12, 'Player can read 12 puzzle prompts (no answers)');
  assert((pFragments?.length ?? 0) === 3, 'Player can read 3 map fragment slots');

  // Secret tables MUST return 0 rows to Player!
  const secretChecks = [
    'puzzle_secrets',
    'game_session_secrets',
    'treasure_locations',
    'final_invitations',
    'puzzle_hints',
    'easter_eggs',
    'gm_audit_logs',
  ];
  for (const table of secretChecks) {
    const { data } = await playerClient.from(table).select('*');
    assert(
      (data?.length ?? 0) === 0,
      `Player CANNOT read protected/locked table "${table}" (0 rows)`
    );
  }

  // 4. Player Privilege Escalation & Mutation Denial
  console.log('\n4. Privilege Escalation & Unauthorized Mutation Defense');
  const { error: escalateErr } = await playerClient
    .from('profiles')
    .update({ role: 'game_master' })
    .eq('id', playerAuth.user!.id);
  assert(
    Boolean(escalateErr),
    'Player blocked from escalating own role to game_master via DB trigger'
  );

  const sessionId = pSessions![0].id;
  const { error: playerGmRpcErr } = await playerClient.rpc(
    'gm_update_session_status',
    { p_session_id: sessionId, p_new_status: 'active' }
  );
  assert(
    Boolean(playerGmRpcErr),
    'Player blocked from invoking gm_update_session_status RPC'
  );

  const { error: playerDispatchErr } = await playerClient.rpc('gm_send_dispatch', {
    p_session_id: sessionId,
    p_title: 'Spoofed',
    p_message: 'Should fail',
  });
  assert(Boolean(playerDispatchErr), 'Player blocked from invoking gm_send_dispatch RPC');

  // Verify player cannot silently unlock final_invitations on game_sessions
  const { data: spoofUpdate } = await playerClient
    .from('game_sessions')
    .update({ final_map_assembled: true, invitation_unlocked: true })
    .eq('id', sessionId)
    .select();
  assert(
    (spoofUpdate?.length ?? 0) === 0,
    'Player blocked from mutating game_sessions unlock flags'
  );

  // 5. Game Master Full Access & Private Storage Buckets
  console.log('\n5. Game Master Privileges & Private Storage Verification');
  const { data: gmSecrets } = await gmClient.from('puzzle_secrets').select('*');
  const { data: gmLocations } = await gmClient.from('treasure_locations').select('*');
  const { data: gmInvite } = await gmClient.from('final_invitations').select('*');
  const { data: gmHints } = await gmClient.from('puzzle_hints').select('*');

  assert((gmSecrets?.length ?? 0) === 12, 'GM can read all 12 puzzle_secrets');
  assert((gmLocations?.length ?? 0) === 4, 'GM can read all 4 treasure_locations');
  assert((gmInvite?.length ?? 0) === 1, 'GM can read sealed final_invitations');
  assert((gmHints?.length ?? 0) === 36, 'GM can read all 36 three-tier hints');

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: buckets } = await admin.storage.listBuckets();
  const bucketMap = new Map((buckets ?? []).map((b) => [b.id, b]));
  for (const name of ['memories', 'map-fragments', 'letters']) {
    const b = bucketMap.get(name);
    assert(
      Boolean(b) && b!.public === false,
      `Private storage bucket "${name}" exists with public=false`
    );
  }

  // 6. Live Supabase Realtime Verification (GM -> Player)
  console.log('\n6. Live Supabase Realtime Broadcast (GM -> Player)');
  await playerClient.realtime.setAuth(playerAuth.session!.access_token);
  const realtimeReceived = await new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(false), 10000);
    let dispatched = false;
    const channel = playerClient
      .channel('phase1-verify-realtime')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'gm_dispatches' },
        (payload) => {
          if (payload.new && (payload.new as { title?: string }).title === 'Phase 1 Realtime Probe') {
            clearTimeout(timer);
            void playerClient.removeChannel(channel);
            resolve(true);
          }
        }
      )
      .subscribe(async (status, err) => {
        if (err) {
          console.error('    [Realtime error]', status, err.message);
        }
        if (status === 'SUBSCRIBED' && !dispatched) {
          dispatched = true;
          await new Promise((r) => setTimeout(r, 400));
          await gmClient.rpc('gm_send_dispatch', {
            p_session_id: sessionId,
            p_title: 'Phase 1 Realtime Probe',
            p_message: 'Verified real-time Postgres CDC delivery.',
            p_type: 'system',
          });
        }
      });
  });

  assert(realtimeReceived, 'Player received live GM dispatch over Supabase Realtime');

  // Clean up test probe dispatch & ensure clean sealed initial state
  await admin
    .from('gm_dispatches')
    .delete()
    .eq('title', 'Phase 1 Realtime Probe');

  console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
  if (failed > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Verification suite crashed:', err);
  process.exit(1);
});
