# OUR SECRET TREASURE — Visual Direction & Immersion Redesign Plan

## 1. Audit of Generic SaaS Patterns Removed from Player Experience
| Legacy Pattern | Location | Replacement in Adventure World |
| :--- | :--- | :--- |
| 3-column KPI metric strip (`Chapter 1/3 • Trials 0/12 • Fragments 0/3`) | `PlayerExpeditionPage.tsx` | Removed completely from main canvas; progress is felt organically through discovered islands, parted sea fog, and collected fragments inside the **Satchel**. |
| Stacked rectangular velvet/parchment dashboard cards | `PlayerExpeditionPage.tsx` | Replaced by two full-bleed environments: **A. The Voyage (Captain's Cabin Desk)** and **B. The World Map (Illustrated Nautical Archipelago)**. |
| Generic sticky app header bar (`backdrop-blur` + pills) | `PlayerExpeditionPage.tsx`, `ChapterPlayPage.tsx` | Replaced by a discreet, minimal **Compass Navigation Dock** (Cabin • World Chart • Journal • Satchel) + tiny ambient lantern/sound/sign-out corner toggle so the world dominates the viewport. |
| Single generic form inside a rounded card for all 12 puzzles | `PuzzleRenderer.tsx` | Replaced by **6 context-specific tactile artifacts**: Wax-Sealed Handwritten Letter (`TEXT_INPUT`), Brass Astrolabe Cipher Slate (`LOGIC_PUZZLE`), Archival Photograph Plate (`IMAGE_QUESTION`), Sepia Keepsake Postcard (`PERSONAL_MEMORY`), Engraved Nautical Medallions (`MULTIPLE_CHOICE`), and Draggable Torn Diary Slips on Hemp Rope (`TIMELINE_ORDER`). |
| Static card-based chapter list | `PlayerExpeditionPage.tsx` | Replaced by interactive **Illustrated Islands** on the Nautical World Map with animated **Sea Fog** covering locked islands that clears upon chapter completion. |
| Silent text-only puzzle completion | `ChapterPlayPage.tsx`, `FragmentAwardModal.tsx` | Added synthesized Web Audio **Discovery Soundscape** (`src/lib/sound.ts`) + warm lantern ember particles + cinematic fragment discovery transitions. |

## 2. Three Primary Player Environments
1. **A. THE VOYAGE — Captain's Cabin (`/expedition` cabin view & `/hunt/:slug` sealed arrival)**
   - Full-bleed weathered oak ship desk illuminated by warm flickering lantern light (`cabin-desk.jpg`), subtle drifting amber dust motes, and midnight ocean porthole.
   - Interactive physical objects directly on the desk:
     - **Wax-Sealed Letter** (primary focal point — tap to unseal/read Mie's handwritten dispatch and set sail onto the World Map).
     - **Rolled Nautical Chart** (opens the Interactive Archipelago World Map).
     - **Glowing Oil Lantern** (opens the Captain's Journal & Live Whispers from the Game Master).
     - **Pocket Compass & Satchel** (inspects bearing and recovered Map Fragments).
2. **B. THE WORLD MAP — Illustrated Nautical Archipelago (`/expedition` map view)**
   - Full-bleed hand-painted sea chart (`world-map.jpg`) with responsive mobile/desktop framing and hand-drawn golden dotted sea routes connecting 3 distinct islands:
     - **Island I — The First Footprint** (Sheltered Lantern Harbor Cove)
     - **Island II — The Lost Memories** (Crescent Atoll — shrouded in drifting animated sea fog while locked)
     - **Island III — The Little Things** (Starlight Cliff Sanctuary — shrouded in storm mist while locked)
   - Clicking an unlocked island sails smoothly into that island's trials (`/expedition/chapter/:chapterNumber`).
3. **C. THE DISCOVERY — Island Trials & Fragment Unlocks (`/expedition/chapter/:chapterNumber`)**
   - Atmospheric twilight harbor cove backdrop (`island-cove.jpg`) with subtle mist & lantern glow.
   - Context-specific tactile puzzle artifacts (including true drag-and-drop via Framer Motion `Reorder` + accessible touch arrows for `TIMELINE_ORDER`).
   - Subtle collapsible **Lantern Hint Scroll** (preserving strict Level 1 → 2 → 3 server-enforced progressive hints).
   - Cinematic **Map Fragment Recovery Ceremony** with golden sunbeams, embers, and harmonic discovery chime.

## 3. Architectural & Security Preservation
- **Zero backend regressions**: All Phase 1 & Phase 2 PostgreSQL tables, `FORCE ROW LEVEL SECURITY` policies, `SECURITY DEFINER` RPCs (`player_enter_expedition`, `player_get_puzzle_workspace`, `submit_puzzle_answer`, `request_puzzle_hint`, `verify_hunt_access_slug`), and Supabase Realtime channels remain 100% intact.
- **Game Master Separation**: `/gm` and `/gm/login` retain their practical, high-density Cartographer's Command Ledger & Content Manager untouched functionally so the GM has maximum operational clarity while Mie plays inside an immersive game world.
