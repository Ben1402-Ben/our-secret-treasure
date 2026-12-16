# OUR SECRET TREASURE — Development Plan

## Product Vision
**OUR SECRET TREASURE** is a private, high-security, real-time romantic treasure-hunting web application crafted exclusively for two people:
- **Player**: Mie (mobile-first iPhone Safari experience)
- **Game Master**: Her partner (desktop & mobile real-time control ledger)
- **Difficulty**: Hard (~45-minute curated expedition)
- **Aesthetic**: Museum-grade vintage adventure — antique parchment, dark forest green, antique gold, sepia photography, brass compass, wax seals, handwritten letters, and cinematic transitions.

---

## Phased Engineering Roadmap

### Phase 1 — Foundation, Security, Schema & Base Interfaces *(Current Phase)*
- [x] Inspect workspace and establish clean modular React + TypeScript + Tailwind CSS v4 + Framer Motion + Supabase architecture.
- [x] Configure local Supabase stack (PostgreSQL, GoTrue Auth, PostgREST, Realtime, Storage) with reproducible migrations and seed scripts.
- [x] Design and deploy complete production PostgreSQL schema covering all 3 chapters, 12 puzzles, 3 map fragments, 3-tier hints, wrong-answer relocation, Easter eggs, GM dispatches, and the locked final invitation.
- [x] Enforce strict Row Level Security (RLS) so secret answers, locked hints, secret treasure coordinates, and the final date invitation are mathematically inaccessible to the Player at the database layer.
- [x] Implement Private URL + Password access gate and real Supabase Auth with `player` and `game_master` roles + role escalation prevention.
- [x] Build the vintage design system and bespoke heirloom visual assets (brass compass, wax seal, cartographic treasure map).
- [x] Build foundational Player expedition interface (iPhone-first) and Game Master live control dashboard (desktop & mobile) connected to live PostgreSQL + Supabase Realtime.
- [x] Execute automated security, auth, RLS boundary, Realtime, and browser UI verification.

### Phase 2 — Core Gameplay Engine & Puzzle Mechanics *(Awaiting Approval)*
- Full interactive solver for all 12 hard puzzles across 3 chapters (cipher, riddle, memory, coordinate, visual, and sequence mechanics).
- Server-side `submit_puzzle_answer` RPC with timing-safe/normalized checking, attempt logging, and atomic chapter progression.
- Three-tier hint system (Tier 1 subtle nudge, Tier 2 directional clue, Tier 3 near-solution) with cooldown timers and GM real-time approval/override.
- Wrong-answer treasure relocation engine with dramatic brass-compass alert and live GM relocation controls.

### Phase 3 — Map Fragments, Easter Eggs & Personalized Memories *(Awaiting Approval)*
- Collectible Map Fragments satchel with fragment unlock ceremonies upon completing each chapter.
- Private Supabase Storage upload/signed-URL pipeline for sepia memory photographs, handwritten letters, and map fragment artwork.
- Easter Egg discovery engine (hidden trigger codes, compass-rose interactions, memory keepsake gallery).
- GM Content & Media Manager to customize puzzle copy, secret answers, hints, memories, and photos directly from the dashboard.

### Phase 4 — Final Map Assembly & Secret Romantic Date Invitation *(Awaiting Approval)*
- Interactive drag/snap/rotate final map assembly workbench (touch-optimized for iPhone Safari).
- Server-side verification RPC unlocking `final_invitations` ONLY after all 3 fragments are collected and accurately assembled.
- Wax-sealed cinematic reveal of the secret romantic date invitation with live RSVP confirmation pushed to the Game Master in real time.

### Phase 5 — Production Hardening, Audio/Haptics & Deployment *(Awaiting Approval)*
- Subtle optional Web Audio ambience & tactile micro-animations (respecting `prefers-reduced-motion`).
- Rate limiting on private slug verification and puzzle submission RPCs.
- End-to-end 45-minute full-playthrough dry run, iPhone Safari touch/viewport audit, and Supabase Cloud + Vercel/Cloudflare deployment runbook.
