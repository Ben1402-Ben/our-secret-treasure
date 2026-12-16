# OUR SECRET TREASURE

A private, vintage romantic treasure-hunting web application crafted for two people — **Mie** (Player) and **her partner** (Game Master).

## Tech Stack
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Framer Motion, React Router, Lucide Icons
- **Backend**: Supabase (PostgreSQL 17 with `FORCE ROW LEVEL SECURITY`, GoTrue Auth, PostgREST, Supabase Realtime, Private Supabase Storage)

## Quick Start (Local Development)

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Start local Supabase stack**
   ```bash
   npx supabase start -x imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor
   ```

3. **Seed Player (Mie) & Game Master Auth Accounts**
   ```bash
   npm run db:seed-users
   ```

4. **Run Automated Phase 1 Security, Auth, RLS & Realtime Verification**
   ```bash
   npm run verify:phase1
   ```

5. **Run Application**
   ```bash
   npm run dev
   ```

## Documentation
- [Development Plan](docs/DEVELOPMENT_PLAN.md)
- [System Architecture & Security Model](docs/ARCHITECTURE.md)
- [Development Log](docs/DEV_LOG.md)
