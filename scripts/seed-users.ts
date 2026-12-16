import 'dotenv/config';
import { config } from 'dotenv';
import { createClient } from '@supabase/supabase-js';

config({ path: '.env.local', override: true });

const supabaseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');
  process.exit(1);
}

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

interface SeedAccount {
  email: string;
  password: string;
  displayName: string;
  role: 'player' | 'game_master';
}

const playerPassword = process.env.SEED_PLAYER_PASSWORD;
const gmPassword = process.env.SEED_GM_PASSWORD;

if (!playerPassword || !gmPassword) {
  console.error(
    'Missing SEED_PLAYER_PASSWORD or SEED_GM_PASSWORD in .env.local'
  );
  process.exit(1);
}

const accounts: SeedAccount[] = [
  {
    email: process.env.SEED_PLAYER_EMAIL ?? 'mie@oursecrettreasure.local',
    password: playerPassword,
    displayName: 'Mie',
    role: 'player',
  },
  {
    email: process.env.SEED_GM_EMAIL ?? 'gamemaster@oursecrettreasure.local',
    password: gmPassword,
    displayName: 'Game Master',
    role: 'game_master',
  },
];

async function upsertUser(account: SeedAccount) {
  const { data: listData, error: listErr } = await admin.auth.admin.listUsers();
  if (listErr) throw listErr;

  const existing = listData.users.find(
    (u) => u.email?.toLowerCase() === account.email.toLowerCase()
  );

  let userId: string;

  if (existing) {
    const { data: updated, error: updateErr } =
      await admin.auth.admin.updateUserById(existing.id, {
        password: account.password,
        email_confirm: true,
        app_metadata: { role: account.role },
        user_metadata: { display_name: account.displayName },
      });
    if (updateErr || !updated.user) throw updateErr ?? new Error('Update failed');
    userId = updated.user.id;
    console.log(`Updated existing ${account.role} account: ${account.email}`);
  } else {
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email: account.email,
      password: account.password,
      email_confirm: true,
      app_metadata: { role: account.role },
      user_metadata: { display_name: account.displayName },
    });
    if (createErr || !created.user) throw createErr ?? new Error('Create failed');
    userId = created.user.id;
    console.log(`Created ${account.role} account: ${account.email}`);
  }

  const { error: profileErr } = await admin.from('profiles').upsert(
    {
      id: userId,
      role: account.role,
      display_name: account.displayName,
    },
    { onConflict: 'id' }
  );

  if (profileErr) throw profileErr;
  console.log(`Synced public.profiles (${account.role}) for ${account.displayName}`);
}

async function main() {
  for (const account of accounts) {
    await upsertUser(account);
  }
  console.log('All Phase 1 users and profiles seeded successfully.');
}

main().catch((err) => {
  console.error('Failed to seed users:', err);
  process.exit(1);
});
