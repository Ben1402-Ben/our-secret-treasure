# OUR SECRET TREASURE — Phase 6 Verification Report

- **Branch:** `phase6/final-sanctuary` (local only — awaiting owner approval before push)
- **Base Commit:** `33dcb9d` (`phase5/production-readiness`)
- **Migrations Added (Additive Only):**
  - `supabase/migrations/20261216000012_phase6_final_sanctuary.sql`
  - `supabase/migrations/20261216000013_phase6_sanctuary_event_type.sql`

## 1. Automated Verification Summary (**188 / 188 PASS**)

| Check | Command | Result |
| --- | --- | --- |
| Content Validation | `npm run validate:content` | **PASS** (demo + alt packages) |
| Lint | `npm run lint` | **PASS** (0 errors, 0 warnings) |
| TypeScript | `npm run typecheck` | **PASS** |
| Production Build | `npm run build` | **PASS** (`FinalInvitationCard` chunk: 6.39 kB / 2.48 kB gzip) |
| Phase 1 Regression | `npm run verify:phase1` | **39 / 39 PASS** |
| Phase 2 Regression | `npm run verify:phase2` | **44 / 44 PASS** |
| Phase 3 Regression | `npm run verify:phase3` | **57 / 57 PASS** |
| Phase 4 Regression | `npm run verify:phase4` | **24 / 24 PASS** |
| Phase 5 Regression | `npm run verify:phase5` | **10 / 10 PASS** |
| Phase 6 Sanctuary & Invitation | `npm run verify:phase6` | **14 / 14 PASS** |

## 2. Phase 6 Security & Concurrency Guarantees Verified

1. **Server-Enforced Early Access Blocking:** Direct calls to `player_open_final_sanctuary` before completing all 12 trials, collecting all 3 map fragments, and completing map assembly are rejected server-side (`42501`).
2. **RLS & Private Storage Media Privacy:** `final_invitations` returns `0 rows` and `memories/rewards/demo-sanctuary-invitation.jpg` returns `null` for both `anon` and `Player` until all completion gates AND `is_released = true` AND `invitation_unlocked = true` are confirmed.
3. **Owner Draft & Preview Isolation:** Saving an invitation draft (`gm_save_invitation_draft`) or viewing the live Owner Preview (`FinalInvitationCard previewMode`) never unlocks or exposes the invitation to Mie.
4. **Distinct Release Confirmation & Video Rejection:** `gm_publish_invitation` rejects `p_release = true` without explicit `p_confirm_release = true` and rejects video file extensions.
5. **Concurrent Unlock Idempotency:** Three simultaneous `player_open_final_sanctuary` calls are serialized via `FOR UPDATE` on `game_sessions`, all succeed cleanly, and log exactly 1 `sanctuary_opened` journal event.
6. **Persistent Revisit:** After a fresh sign-in or page reload, Mie revisits the unsealed invitation and private image directly without replaying any trial.
7. **Clean Re-Seal:** Revoking release (`p_release = false`) resets `invitation_unlocked = false`, returning `0 rows` on `final_invitations` and re-locking Storage media.

## 3. Browser Walkthrough Results

- **Desktop (`1280×800`, Chromium):** Verified completed World Map → `#map-final-sanctuary-marker` ("Open Sanctuary") → `#unseal-sanctuary-btn` ("Break the Sovereign Wax Seal") → weathered pirate-frame `#final-invitation-card` + signed private image → page reload (`F5`) → instant revisit via `"Sanctuary • Open"` → `/gm/content` Final Invitation tab with live Owner Preview and distinct release confirmation checkbox. **0 console errors.**
- **Emulated Mobile (`390×844`, Chromium):** Verified `#final-invitation-card` and `#final-invitation-image` fit cleanly with **0px horizontal overflow** and **0 console errors**.
- **Physical iPhone Safari:** **Not tested** (unavailable in this remote Linux VM; recommended as a quick final check on a real device before the real evening).
