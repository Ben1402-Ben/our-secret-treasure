# OUR SECRET TREASURE — System Architecture

## 1. High-Level Overview
```
┌──────────────────────────────────────────────────────────────────────┐
│                   React 19 + TypeScript + Vite SPA                   │
│       Tailwind CSS v4 Design System  •  Framer Motion Transitions    │
├─────────────────────────────────┬────────────────────────────────────┤
│     Player Experience (Mie)     │    Game Master Ledger (Partner)    │
│   /  •  /hunt/:slug  •  /expedition   /gm/login  •  /gm              │
│   iPhone-first (390px+, safe-area)    Desktop & Mobile Responsive    │
└────────────────┬────────────────┴─────────────────┬──────────────────┘
                 │   Supabase JS v2 (JWT + Realtime) │
                 ▼                                   ▼
┌──────────────────────────────────────────────────────────────────────┐
│                         Supabase Platform                            │
│  ┌──────────────┐  ┌──────────────────┐  ┌────────────────────────┐ │
│  │ GoTrue Auth  │  │ PostgREST + RPCs │  │   Supabase Realtime    │ │
│  │ (JWT/bcrypt) │  │ (SECURITY DEFINER│  │ (Postgres CDC streams) │ │
│  └──────┬───────┘  └────────┬─────────┘  └───────────┬────────────┘ │
│         └───────────────────┼────────────────────────┘              │
│                             ▼                                       │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │              PostgreSQL 17 with FORCE RLS                     │  │
│  │  Public-to-Player (scoped)   │   Zero-Player-Access Vaults    │  │
│  │  • profiles                  │   • game_session_secrets       │  │
│  │  • game_sessions             │   • puzzle_secrets             │  │
│  │  • chapters                  │   • treasure_locations         │  │
│  │  • puzzles                   │   • final_invitations (locked) │  │
│  │  • map_fragments             │   • gm_audit_logs              │  │
│  │  • player_hint_unlocks       │   • locked puzzle_hints        │  │
│  │  • gm_dispatches             │   • undiscovered easter_eggs   │  │
│  └──────────────────────────────┴────────────────────────────────┘  │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │         Supabase Storage (Private Buckets + RLS)              │  │
│  │       • memories    • map-fragments    • letters              │  │
│  └───────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────┘
```

## 2. Folder Structure
```text
our-secret-treasure/
├── docs/
│   ├── ARCHITECTURE.md          # System architecture & security boundaries
│   ├── DEVELOPMENT_PLAN.md      # 5-phase engineering roadmap
│   └── DEV_LOG.md               # Chronological build & verification log
├── public/
│   └── assets/                  # Bespoke heirloom imagery (compass, seal, map)
├── scripts/
│   ├── seed-users.ts            # Idempotent Supabase Auth user & role seeder
│   └── verify-phase1.ts         # Automated DB, Auth, RLS, Storage & Realtime test suite
├── supabase/
│   ├── config.toml              # Local Supabase configuration
│   ├── migrations/
│   │   └── 20261216000001_phase1_foundation.sql
│   └── seed.sql                 # Idempotent 3-chapter, 12-puzzle, 3-fragment dataset
└── src/
    ├── components/
    │   ├── auth/                # ProtectedRoute, RoleGuard
    │   └── vintage/             # ParchmentCard, WaxSeal, BrassCompass, OrnamentalDivider, HandwrittenLetter
    ├── context/
    │   └── AuthContext.tsx      # Real Supabase Auth session + DB profile role loader
    ├── hooks/
    │   └── useGameRealtime.ts   # Live Supabase Realtime subscriptions for session, chapters & dispatches
    ├── lib/
    │   └── supabase.ts          # Typed Supabase client initialization
    ├── pages/
    │   ├── PrivateGatePage.tsx  # Private URL (/hunt/:slug) + password access gate
    │   ├── GmLoginPage.tsx      # Dedicated Game Master authentication screen
    │   ├── PlayerExpeditionPage.tsx # iPhone-first Player adventure hub (Phase 1)
    │   └── GameMasterDashboardPage.tsx # Desktop/mobile GM command ledger (Phase 1)
    ├── types/
    │   └── database.ts          # Strongly-typed PostgreSQL domain models
    ├── App.tsx                  # Route tree + Framer Motion transitions
    ├── index.css                # Vintage design tokens, typography, parchment textures
    └── main.tsx                 # Entrypoint
```

## 3. Defense-in-Depth Security Boundaries
1. **Zero Secret Leakage**:
   - `puzzle_secrets` has **zero** `SELECT` policies for `player` or `anon`. Answer verification will execute solely inside `SECURITY DEFINER` PostgreSQL RPCs.
   - `game_session_secrets` holds the private access slug and active hidden treasure location; `player` and `anon` have **zero** `SELECT` access.
   - `final_invitations` is guarded by a PostgreSQL RLS predicate requiring `game_sessions.final_map_assembled = true AND game_sessions.invitation_unlocked = true`. Even direct PostgREST queries using a valid Player JWT return 0 rows until unlocked.
   - `puzzle_hints` only returns rows to `player` if an explicit unlock record exists in `player_hint_unlocks`.
   - `easter_eggs` only returns discovered rows to `player`, preventing inspection of undiscovered trigger codes.
2. **Role Integrity**:
   - `profiles.role` is immutable to non-GM users via a `BEFORE UPDATE` PostgreSQL trigger (`prevent_profile_role_escalation`), closing self-elevation attacks even if a player updates their own profile display name.
   - `public.current_user_role()` is a `SECURITY DEFINER` function with `SET search_path = public` so RLS policies evaluate roles cleanly without recursion.
3. **Private URL + Password Authentication**:
   - Private URLs take the form `/hunt/<private_slug>`.
   - An explicit RPC `verify_hunt_access_slug(p_slug text)` validates the slug server-side without granting table `SELECT` privileges to `anon`, returning only the display title, player name, and internal login identifier required for GoTrue `signInWithPassword`.
4. **Private Storage Buckets**:
   - `memories`, `map-fragments`, and `letters` buckets are created with `public = false`.
   - Authenticated access is gated via `storage.objects` RLS policies.
