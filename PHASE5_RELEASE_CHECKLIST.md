# PHASE 5 — PRODUCTION READINESS & RELEASE CHECKLIST

**Base Commit:** `4b78c85` (`phase4/content-studio-rewards`)  
**Working Branch:** `phase5/production-readiness` (local only; not pushed or deployed)

---

## 1. Automated Verification Summary (`174 / 174 PASS`)

| Check / Suite | Command | Result |
| --- | --- | --- |
| Content Package Validator | `npm run validate:content` | **PASS** |
| Linter (`oxlint`) | `npm run lint` | **PASS** (0 errors, 0 warnings) |
| TypeScript | `npm run typecheck` | **PASS** |
| Production Build | `npm run build` | **PASS** |
| Phase 1 Suite | `npm run verify:phase1` | **39 / 39 PASS** |
| Phase 2 Suite | `npm run verify:phase2` | **44 / 44 PASS** |
| Phase 3 Suite | `npm run verify:phase3` | **57 / 57 PASS** |
| Phase 4 Suite | `npm run verify:phase4` | **24 / 24 PASS** |
| Phase 5 Suite | `npm run verify:phase5` | **10 / 10 PASS** |
| **Total Automated Assertions** | — | **174 / 174 PASS** |

---

## 2. Browser & Device Verification (Emulated vs. Physical)

- **Desktop (`1280×800`, Headless Chromium):** PASS — Trial 1 private Letter & Trial 2 private Picture revealed inside weathered pirate wooden frame (`PirateRewardFrame`) only after solve; `/gm/content` draft/preview/reward editor verified; **0 console errors**.
- **Emulated Mobile (`390×844`, Headless Chromium):** PASS — Captain's Cabin, Trial 1 solved Letter frame, post-reload (`F5`) revisit of Trial 1 Letter frame, and Nautical World Map zoom-in/zoom-out/reset all verified with **0px horizontal overflow** and **0 console errors** during Mie's walkthrough. *(One benign `403` on `/auth/v1/logout` occurred when signing out a stale GM token, and the UI recovered cleanly to `/gm/login`.)*
- **Physical iPhone with Safari:** **NOT TESTED** (no physical iPhone/WebKit device is available in this Linux container). Recommended as a final smoke test on staging before Mie's live run.

---

## 3. Release Checklist & Remaining Blockers

- [x] All 12 trials playable end-to-end across 3 islands with save/resume, hints, fragments, and map assembly (`verify:phase5` PASS).
- [x] Trial 1 Letter & Trial 2 Picture stay strictly private before solve, reveal inside weathered pirate wooden frame after solve, and remain revisitable after refresh/re-login.
- [x] Video upload & import completely removed (PNG, JPEG, WebP only).
- [x] Private-link brute-force rate limiting (`verify_hunt_access_slug`: 20 failed probes/60s) active and verified (`FORCE RLS` on `rpc_rate_limits`).
- [x] Optional audio cues & subtle haptics respect mute preference and `prefers-reduced-motion`.
- [x] Final Sanctuary remains strictly sealed (`final_invitations` returns `0 rows` to Player).
- [ ] **Owner Action / Blocker 1 — Legacy Demo Credentials in History (`4ce6ee4`):** Decide whether to rewrite history to scrub the two local-dev fallback passwords in commit `4ce6ee4` before pushing to GitHub, and rotate all passwords/slugs before production.
- [ ] **Owner Action / Blocker 2 — Real Personal Content:** Replace `[DEMO]` trials, hints, letters, and private photographs via `/gm/content` in production only after owner approval.
- [ ] **Owner Action / Blocker 3 — Final Sanctuary Unlock Approval:** Keep Final Sanctuary sealed until separately approved for release.
- [ ] **Owner Action / Blocker 4 — Physical iPhone Safari Smoke Test:** Run a 2-minute check on a real iPhone Safari browser on the private staging URL before launch.
