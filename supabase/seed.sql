-- ============================================================================
-- OUR SECRET TREASURE — Idempotent Seed Data (Phase 2 Game Engine)
-- 3 Chapters (The First Footprint, The Lost Memories, The Little Things)
-- 12 Puzzles across all 6 puzzle types with clearly labeled editable placeholders
-- 36 Three-Tier Progressive Hints • 3 Collectible Map Fragments
-- 4 GM-Only Relocation Vaults • 3 Easter Eggs • 1 Locked Final Date Invitation
-- ============================================================================

DO $$
DECLARE
  v_session_id uuid := '11111111-1111-4111-8111-111111111111';
  v_ch1_id uuid := '22222222-2222-4222-8222-222222222201';
  v_ch2_id uuid := '22222222-2222-4222-8222-222222222202';
  v_ch3_id uuid := '22222222-2222-4222-8222-222222222203';
  v_loc1_id uuid := '33333333-3333-4333-8333-333333333301';
  v_loc2_id uuid := '33333333-3333-4333-8333-333333333302';
  v_loc3_id uuid := '33333333-3333-4333-8333-333333333303';
  v_loc4_id uuid := '33333333-3333-4333-8333-333333333304';
  v_p uuid[];
BEGIN
  v_p := ARRAY[
    '44444444-4444-4444-8444-444444444401'::uuid,
    '44444444-4444-4444-8444-444444444402'::uuid,
    '44444444-4444-4444-8444-444444444403'::uuid,
    '44444444-4444-4444-8444-444444444404'::uuid,
    '44444444-4444-4444-8444-444444444405'::uuid,
    '44444444-4444-4444-8444-444444444406'::uuid,
    '44444444-4444-4444-8444-444444444407'::uuid,
    '44444444-4444-4444-8444-444444444408'::uuid,
    '44444444-4444-4444-8444-444444444409'::uuid,
    '44444444-4444-4444-8444-444444444410'::uuid,
    '44444444-4444-4444-8444-444444444411'::uuid,
    '44444444-4444-4444-8444-444444444412'::uuid
  ];

  -- 1. Master Game Session
  INSERT INTO public.game_sessions (
    id, title, subtitle, player_name, difficulty, target_duration_minutes,
    status, current_chapter_number, hints_enabled,
    welcome_letter_title, welcome_letter_body, welcome_letter_signoff
  ) VALUES (
    v_session_id,
    'Our Secret Treasure',
    'A Private Cartographic Expedition Crafted Exclusively for Mie',
    'Mie',
    'Hard',
    45,
    'sealed',
    1,
    true,
    'My Dearest Mie,',
    E'Hidden across three chapters and twelve ciphered trials lies a single chart torn into three antique fragments.\n\nEach chapter guards a piece of our story—from our first footprint, through our lost memories, down to the quiet little things I notice every day. Complete each chapter to recover its map fragment.\n\nTread carefully, my love: wrong answers awaken decoy trails and keep the wax seal shut. When a clue feels distant, open a progressive hint—from a gentle topic whisper down to near-solution guidance.',
    'Forever yours, Your Game Master'
  ) ON CONFLICT (id) DO NOTHING;

  -- 2. Treasure Relocation Locations (GM-Only Vault — NEVER exposed to Player)
  INSERT INTO public.treasure_locations (id, session_id, codename, public_clue, secret_location_details, coordinates_label, sort_order, is_active) VALUES
    (v_loc1_id, v_session_id, 'The Lantern Conservatory', 'Where glass holds the evening dew and brass catches the first star.', '[GM PLACEHOLDER] Primary Vault — Customize real hiding spot in GM vault.', '10°46''36"N 106°42''03"E', 1, true),
    (v_loc2_id, v_session_id, 'The Cedar Keepsake Drawer', 'Where folded postcards smell faintly of cedar and rain.', '[GM PLACEHOLDER] Relocation Vault A — Customize in GM vault.', '10°46''41"N 106°41''58"E', 2, false),
    (v_loc3_id, v_session_id, 'The Midnight Vinyl Alcove', 'Where soft jazz needles wait beneath velvet dust.', '[GM PLACEHOLDER] Relocation Vault B — Customize in GM vault.', '10°46''29"N 106°42''11"E', 3, false),
    (v_loc4_id, v_session_id, 'The Silver Tea Caddy', 'Where bergamot leaves sleep beside two porcelain cups.', '[GM PLACEHOLDER] Relocation Vault C — Customize in GM vault.', '10°46''45"N 106°42''07"E', 4, false)
  ON CONFLICT (id) DO NOTHING;

  -- 3. Game Session Secrets (GM-Only Vault)
  INSERT INTO public.game_session_secrets (
    session_id, private_slug, player_login_email, active_treasure_location_id, relocation_threshold, gm_notes
  ) VALUES (
    v_session_id,
    'mie-golden-compass-1924',
    'mie@oursecrettreasure.local',
    v_loc1_id,
    2,
    'Private URL path: /hunt/mie-golden-compass-1924. Customize all [GM PLACEHOLDER] prompts and answers via the Game Master Content Manager before live play.'
  ) ON CONFLICT (session_id) DO NOTHING;

  -- 4. Three Chapters (Exact Phase 2 Specification)
  INSERT INTO public.chapters (
    id, session_id, chapter_number, roman_numeral, title, subtitle, theme, description, epigraph, letter_title, letter_body, status, is_active
  ) VALUES
    (
      v_ch1_id, v_session_id, 1, 'I',
      'The First Footprint',
      'Where our compass first caught true north',
      'Beginning of the relationship, first meeting, first impressions, early memories.',
      'Return to the very beginning—our first meeting, first impressions, and the earliest footprints that started this chart.',
      '“Every long voyage begins with a single footprint neither traveler ever forgets.”',
      'Chapter I — The First Footprint',
      E'Four sealed trials rest inside this opening folio. Solve all four to recover Map Fragment I and unlock the next chapter of our archive.',
      'locked', true
    ),
    (
      v_ch2_id, v_session_id, 2, 'II',
      'The Lost Memories',
      'Postcards, detours, laughter, and midnight talks',
      'Trips, memorable dates, restaurants, funny incidents, conversations, and shared experiences.',
      'Trace our favorite trips, memorable dates, late-night conversations, and the unscripted moments that turned into our best stories.',
      '“Memory is an ink that darkens only when held near candlelight.”',
      'Chapter II — The Lost Memories',
      E'You have claimed the first fragment, Mie. Four harder trials await inside the archive of shared journeys and unforgettable evenings.',
      'locked', true
    ),
    (
      v_ch3_id, v_session_id, 3, 'III',
      'The Little Things',
      'Quiet habits, unspoken wishes, and tomorrow''s horizon',
      'Personal preferences, habits, dreams, small details, and future plans.',
      'The final folio honors the smallest details—personal preferences, quiet rituals, shared dreams, and the future we are drawing together.',
      '“Three torn edges, one unbroken promise.”',
      'Chapter III — The Little Things',
      E'Only four trials stand between you and the final fragment. Trust every quiet detail you know about us.',
      'locked', true
    )
  ON CONFLICT (id) DO NOTHING;

  -- 5. Twelve Puzzles (4 per Chapter, covering all 6 Phase 2 types; clearly labeled editable placeholders where personal info is needed)
  INSERT INTO public.puzzles (
    id, session_id, chapter_id, puzzle_number, order_in_chapter,
    title, story_intro, prompt, instructions, puzzle_type, difficulty, points,
    media_url, media_caption, options_json,
    wrong_feedback, decoy_clue, success_feedback, unlock_requirement, status, is_active
  ) VALUES
    -- ================= CHAPTER 1: THE FIRST FOOTPRINT =================
    (
      v_p[1], v_session_id, v_ch1_id, 1, 1,
      'The First Bearing',
      '[GM PLACEHOLDER — Replace with a short intro about how you and Mie first met.] An unmarked postcard rests at the front of the folio, recalling the atmosphere of our very first meeting.',
      '[GM PLACEHOLDER] Which setting best marks the moment our story officially began? (Game Master: customize all four choices & answer key in Content Manager.)',
      'Choose the single plaque that matches our first chapter, then break the seal.',
      'MULTIPLE_CHOICE', 'Medium', 100,
      NULL, NULL,
      '[
        {"id": "opt_a", "label": "[Placeholder A] A rainy evening coffee shop"},
        {"id": "opt_b", "label": "[Placeholder B] A sunlit bookshop corner"},
        {"id": "opt_c", "label": "[Placeholder C] A bustling rooftop gathering"},
        {"id": "opt_d", "label": "[Placeholder D] A quiet riverside walk"}
      ]'::jsonb,
      'The wax seal remains firm. Think back to the very first impression—not the stories that came later.',
      'Decoy Whisper: A faded receipt mentions an umbrella left by a doorway, though the street name has washed away in ink.',
      'Correct! The opening wax seal parts cleanly—your first footprint is charted.',
      'chapter_unlocked', 'locked', true
    ),
    (
      v_p[2], v_session_id, v_ch1_id, 2, 2,
      'The First Impression Ledger',
      '[GM PLACEHOLDER — Replace with a brief note about your first impression or first shared drink/phrase.] Scratched in sepia ink along the margin is a single word tied to our earliest conversation.',
      '[GM PLACEHOLDER] Enter the word that sparked our first long conversation (editable placeholder accepts variants such as "coffee" or "iced coffee" until customized by GM).',
      'Type your answer clearly. Extra spaces or letter casing will not penalize you.',
      'TEXT_INPUT', 'Hard', 120,
      NULL, NULL, '[]'::jsonb,
      'Not quite the word written in the margin. Pause and recall what sat between us on that first day.',
      'Decoy Whisper: The compass needle briefly points toward a teacup sketched in the corner, then settles back.',
      'Spot on! The ink darkens in confirmation and reveals the next keepsake.',
      'previous_puzzle', 'locked', true
    ),
    (
      v_p[3], v_session_id, v_ch1_id, 3, 3,
      'Sepia Keepsake I',
      '[GM PLACEHOLDER — Replace media URL with an early sepia photo or meaningful object from your beginning.] Beneath translucent vellum lies a photograph preserved from our earliest days.',
      '[GM PLACEHOLDER] Study the heirloom photograph closely: what antique navigation instrument rests on the dark green velvet?',
      'Inspect the sepia frame carefully and enter the single object name.',
      'IMAGE_QUESTION', 'Hard', 130,
      '/assets/compass.jpg',
      '[GM Placeholder Photo — Replace with a real early memory image in Content Manager]',
      '[]'::jsonb,
      'Look again at the photograph—focus on the brass heirloom resting at the center of the frame.',
      'Decoy Whisper: A faint smudge on the lens hides the engraved degree ring, teasing your eye toward the velvet folds.',
      'Sharp eyes, Mie! Every bearing on the dial aligns with the next card.',
      'previous_puzzle', 'locked', true
    ),
    (
      v_p[4], v_session_id, v_ch1_id, 4, 4,
      'Footprints in Sequence',
      '[GM PLACEHOLDER — Replace these four timeline cards with four real early-relationship milestones in GM Content Manager.] Four torn diary slips fell out of order when the envelope was sealed.',
      '[GM PLACEHOLDER] Arrange these four early milestones from earliest (1) to latest (4) to complete Chapter I and claim Map Fragment I.',
      'Use the Up and Down brass arrows to place all four moments in chronological order, then lock the sequence.',
      'TIMELINE_ORDER', 'Hard', 150,
      NULL, NULL,
      '[
        {"id": "step_3", "label": "[Placeholder Milestone 3] Our first late-night walk home", "detail": "Editable milestone slip"},
        {"id": "step_1", "label": "[Placeholder Milestone 1] The first message or introduction", "detail": "Editable milestone slip"},
        {"id": "step_4", "label": "[Placeholder Milestone 4] The moment we knew this was special", "detail": "Editable milestone slip"},
        {"id": "step_2", "label": "[Placeholder Milestone 2] Our very first coffee or meal together", "detail": "Editable milestone slip"}
      ]'::jsonb,
      'One or more diary slips are out of chronological order. Re-read the earliest spark and trace forward.',
      'Decoy Whisper: The ink dates on the reverse are smudged—only your own memory knows which footprint landed first.',
      'All four footprints align! Chapter I is complete and Map Fragment I is yours.',
      'previous_puzzle', 'locked', true
    ),

    -- ================= CHAPTER 2: THE LOST MEMORIES =================
    (
      v_p[5], v_session_id, v_ch2_id, 5, 1,
      'The Cartographer''s Compass Cipher',
      'Inside the second folio rests a brass cipher wheel used by travelers who refused to lose their favorite evenings to time.',
      'A ciphered postcard reads "NRETNAL" written backward in a mirror. Decode the seven-letter word that lights every quiet evening walk.',
      'Read the cipher carefully and enter the decoded single word.',
      'LOGIC_PUZZLE', 'Hard', 140,
      NULL, NULL, '[]'::jsonb,
      'The cipher wheel clicks but refuses to turn. Try reading the etched letters from right to left.',
      'Decoy Whisper: A marginal note mentions a lighthouse on a distant cape—pure folklore meant to distract hasty readers.',
      'Brilliant deduction! The lantern lights the rest of Chapter II.',
      'chapter_unlocked', 'locked', true
    ),
    (
      v_p[6], v_session_id, v_ch2_id, 6, 2,
      'The Unforgettable Table',
      '[GM PLACEHOLDER — Personalize with a memorable restaurant, trip, or shared meal.] A folded menu stub sits tucked inside a sepia envelope marked "Favorite Evening".',
      '[GM PLACEHOLDER] What dish, restaurant, or trip city belongs to this favorite shared memory? (Editable placeholder currently accepts "pasta" or "ramen" until customized by GM.)',
      'Recall our shared experience and enter the answer (multiple variants are supported).',
      'PERSONAL_MEMORY', 'Hard', 150,
      NULL, NULL, '[]'::jsonb,
      'Close—that memory belongs to another evening. Think of the table where we laughed longest.',
      'Decoy Whisper: A waiter''s pencil sketch shows two empty glasses beside a folded napkin, offering no street address.',
      'Yes! Some tables stay warm in memory forever.',
      'previous_puzzle', 'locked', true
    ),
    (
      v_p[7], v_session_id, v_ch2_id, 7, 3,
      'The Rainy-Day Detour',
      '[GM PLACEHOLDER — Personalize with a funny shared incident or unexpected trip detour.] Every great journey has one unscripted plot twist we still laugh about.',
      '[GM PLACEHOLDER] Which unexpected detour turned an ordinary outing into one of our funniest memories? (Customize choices in GM Content Manager.)',
      'Select the memory plaque that matches the story.',
      'MULTIPLE_CHOICE', 'Medium', 120,
      NULL, NULL,
      '[
        {"id": "detour_a", "label": "[Placeholder A] Getting caught in sudden rain without an umbrella"},
        {"id": "detour_b", "label": "[Placeholder B] Taking the completely wrong turn and finding a hidden gem"},
        {"id": "detour_c", "label": "[Placeholder C] Ordering way too much food and refusing to admit defeat"},
        {"id": "detour_d", "label": "[Placeholder D] Losing track of time talking until the lights dimmed"}
      ]'::jsonb,
      'That detour was memorable too, but it is not the one sealed inside this envelope.',
      'Decoy Whisper: A phantom compass bearing drifts east toward an old train platform that never existed on our route.',
      'Exactly right—still one of my favorite stories to retell.',
      'previous_puzzle', 'locked', true
    ),
    (
      v_p[8], v_session_id, v_ch2_id, 8, 4,
      'Echoes of Midnight Talk',
      '[GM PLACEHOLDER — Replace with a memorable inside joke, song, or shared conversation phrase.] Written lightly in pencil at the bottom of a postcard is a phrase only the two of us remember.',
      '[GM PLACEHOLDER] Enter the secret word from our late-night conversation archive (editable placeholder accepts "starlight" or "midnight" until customized by GM).',
      'Enter the word or accepted phrase to complete Chapter II and unlock Map Fragment II.',
      'TEXT_INPUT', 'Hard', 160,
      NULL, NULL, '[]'::jsonb,
      'The parchment stays silent—try another word from those quiet midnight hours.',
      'Decoy Whisper: An antique postcard stamp shows a crescent moon, hinting at time rather than place.',
      'Chapter II is unlocked in full! Map Fragment II slides into your satchel.',
      'previous_puzzle', 'locked', true
    ),

    -- ================= CHAPTER 3: THE LITTLE THINGS =================
    (
      v_p[9], v_session_id, v_ch3_id, 9, 1,
      'Her Quiet Ritual',
      '[GM PLACEHOLDER — Personalize with Mie''s favorite small habit, comfort drink, or tiny daily detail.] The final chapter is not about grand landmarks—it is about the small details I notice when you think no one is watching.',
      '[GM PLACEHOLDER] What small comfort ritual or favorite treat always brightens your day? (Editable placeholder accepts "matcha" or "tea" until customized by GM.)',
      'Enter the small everyday detail to break the first seal of Chapter III.',
      'PERSONAL_MEMORY', 'Hard', 150,
      NULL, NULL, '[]'::jsonb,
      'Almost—think of the quiet little ritual that never fails to bring a smile.',
      'Decoy Whisper: A pressed botanical leaf falls from the page, carrying a faint scent of bergamot.',
      'Not a single small detail goes unnoticed. Onward to the next trial!',
      'chapter_unlocked', 'locked', true
    ),
    (
      v_p[10], v_session_id, v_ch3_id, 10, 2,
      'The Horizon Postcard',
      '[GM PLACEHOLDER — Replace media URL with a photo of a dream destination or shared future wish.] Folded beside a ribbon is a sepia map pointing toward places we still want to see together.',
      '[GM PLACEHOLDER] Inspect this vintage chart carefully: what ornate directional emblem sits in the upper-right corner guiding the voyage?',
      'Examine the image and enter the two-word (or single-word) cartographic symbol.',
      'IMAGE_QUESTION', 'Hard', 150,
      '/assets/treasure-map.jpg',
      '[GM Placeholder Photo — Replace with a dream destination or personal detail image in Content Manager]',
      '[]'::jsonb,
      'Look toward the upper-right quadrant of the chart—where N, E, S, and W converge.',
      'Decoy Whisper: A dotted ship trail circles an uncharted cove in the southwest, leading nowhere near the true emblem.',
      'True north found! Two final trials stand before the third fragment.',
      'previous_puzzle', 'locked', true
    ),
    (
      v_p[11], v_session_id, v_ch3_id, 11, 3,
      'Steps Toward Tomorrow',
      '[GM PLACEHOLDER — Customize with 4 shared future plans or dream evening milestones in GM Content Manager.] Four cards sketched in gold ink outline the arc of a perfect future chapter together.',
      '[GM PLACEHOLDER] Order these four future wishes from the first quiet step (1) to the crowning promise (4).',
      'Arrange all four cards using the brass Up/Down controls, then confirm the order.',
      'TIMELINE_ORDER', 'Hard', 160,
      NULL, NULL,
      '[
        {"id": "future_2", "label": "[Placeholder Wish 2] A slow trip somewhere new with no alarm clocks", "detail": "Editable future plan"},
        {"id": "future_4", "label": "[Placeholder Wish 4] Growing old while still leaving secret notes for each other", "detail": "Editable future plan"},
        {"id": "future_1", "label": "[Placeholder Wish 1] Sharing a quiet unhurried evening together tonight", "detail": "Editable future plan"},
        {"id": "future_3", "label": "[Placeholder Wish 3] Building a cozy home filled with our favorite rituals", "detail": "Editable future plan"}
      ]'::jsonb,
      'The golden cards hesitate—recheck the progression from tonight toward the years ahead.',
      'Decoy Whisper: Wax droplets mask the Roman numerals along the border, leaving only the heart of each wish.',
      'Every step toward tomorrow is aligned. One last lock guards Map Fragment III.',
      'previous_puzzle', 'locked', true
    ),
    (
      v_p[12], v_session_id, v_ch3_id, 12, 4,
      'The Three-Fold Sovereign Lock',
      'At the bottom of Chapter III sits a heavy brass lock engraved with the geometry of this entire expedition.',
      'Multiply the 3 chapters by the 12 trials, then subtract the 3 map fragments you have sought. Enter the resulting two-digit key to claim the final fragment.',
      'Calculate carefully and enter the exact two-digit number.',
      'LOGIC_PUZZLE', 'Master', 200,
      NULL, NULL, '[]'::jsonb,
      'The sovereign tumblers do not align yet. Check the arithmetic: (chapters × trials) − fragments.',
      'Decoy Whisper: Someone scribbled "36" in the corner and crossed it out—forgetting to subtract the three fragments.',
      'The final brass tumbler clicks home! Map Fragment III is yours—all three pieces of the chart have been recovered.',
      'previous_puzzle', 'locked', true
    )
  ON CONFLICT (id) DO NOTHING;

  -- 6. Puzzle Secrets (STRICTLY SERVER-ONLY VAULT — ZERO PLAYER ACCESS!)
  INSERT INTO public.puzzle_secrets (
    puzzle_id, accepted_answers, correct_option_id, expected_order, normalization_mode, relocates_treasure_on_wrong, solution_explanation
  ) VALUES
    (v_p[1], '{}'::text[], 'opt_a', NULL, 'trim_lower', true, '[GM Placeholder] Default correct option: opt_a. Customize in GM Content Manager.'),
    (v_p[2], ARRAY['coffee', 'iced coffee', 'espresso'], NULL, NULL, 'trim_lower', true, '[GM Placeholder] Accepts coffee / iced coffee / espresso until personalized.'),
    (v_p[3], ARRAY['compass', 'brass compass', 'pocket compass'], NULL, NULL, 'trim_lower', true, '[GM Placeholder] Heirloom image shows an antique brass pocket compass.'),
    (v_p[4], '{}'::text[], NULL, ARRAY['step_1', 'step_2', 'step_3', 'step_4'], 'exact', true, '[GM Placeholder] Chronological order: step_1 -> step_2 -> step_3 -> step_4.'),
    (v_p[5], ARRAY['lantern', 'a lantern'], NULL, NULL, 'trim_lower', true, 'NRETNAL reversed spells LANTERN.'),
    (v_p[6], ARRAY['pasta', 'ramen', 'favorite restaurant'], NULL, NULL, 'trim_lower', true, '[GM Placeholder] Personalize with your real restaurant/dish variants.'),
    (v_p[7], '{}'::text[], 'detour_b', NULL, 'trim_lower', true, '[GM Placeholder] Default correct option: detour_b. Customize in GM Content Manager.'),
    (v_p[8], ARRAY['starlight', 'midnight'], NULL, NULL, 'trim_lower', true, '[GM Placeholder] Accepts starlight / midnight until personalized.'),
    (v_p[9], ARRAY['matcha', 'tea', 'matcha latte'], NULL, NULL, 'trim_lower', true, '[GM Placeholder] Accepts matcha / tea / matcha latte until personalized.'),
    (v_p[10], ARRAY['compass rose', 'compass'], NULL, NULL, 'trim_lower', true, '[GM Placeholder] Upper-right emblem on the treasure chart is the compass rose.'),
    (v_p[11], '{}'::text[], NULL, ARRAY['future_1', 'future_2', 'future_3', 'future_4'], 'exact', true, '[GM Placeholder] Order: future_1 -> future_2 -> future_3 -> future_4.'),
    (v_p[12], ARRAY['33', 'thirty three', 'thirty-three'], NULL, NULL, 'trim_lower', true, '(3 × 12) − 3 = 33.')
  ON CONFLICT (puzzle_id) DO NOTHING;

  -- 7. Three-Tier Progressive Hints (36 Hints: Level 1 = Topic, Level 2 = Specific Factual Clue, Level 3 = Near-Solution)
  INSERT INTO public.puzzle_hints (puzzle_id, tier, title, content, unlock_delay_seconds, requires_gm_approval, is_active) VALUES
    (v_p[1], 1, 'Level 1 • Topic Hint', 'Think about the very first setting that began Chapter I: The First Footprint.', 0, false, true),
    (v_p[1], 2, 'Level 2 • Specific Clue', '[GM Placeholder Clue] Picture rain against glass and the warmth of two cups on a small table.', 0, false, true),
    (v_p[1], 3, 'Level 3 • Near-Solution Guidance', '[GM Placeholder Guidance] Select the first plaque mentioning the rainy evening coffee shop.', 0, false, true),

    (v_p[2], 1, 'Level 1 • Topic Hint', 'It is a classic warm or iced drink shared during a first long talk.', 0, false, true),
    (v_p[2], 2, 'Level 2 • Specific Clue', '[GM Placeholder Clue] Brewed from roasted beans—six letters in its simplest form.', 0, false, true),
    (v_p[2], 3, 'Level 3 • Near-Solution Guidance', '[GM Placeholder Guidance] Try entering "coffee" (or "iced coffee" / "espresso").', 0, false, true),

    (v_p[3], 1, 'Level 1 • Topic Hint', 'Focus on the circular brass traveler''s tool centered on the dark velvet.', 0, false, true),
    (v_p[3], 2, 'Level 2 • Specific Clue', 'Its dial displays N, NE, E, SE, S, SW, and NW beneath a blued-steel needle.', 0, false, true),
    (v_p[3], 3, 'Level 3 • Near-Solution Guidance', 'A seven-letter navigation heirloom: "compass" (or "brass compass").', 0, false, true),

    (v_p[4], 1, 'Level 1 • Topic Hint', 'Trace the natural arc of any beginning: introduction, first meetup, walk home, realization.', 0, false, true),
    (v_p[4], 2, 'Level 2 • Specific Clue', 'Start with Milestone 1 (first message/introduction) at the top, followed by Milestone 2.', 0, false, true),
    (v_p[4], 3, 'Level 3 • Near-Solution Guidance', 'Order them sequentially: Milestone 1 → Milestone 2 → Milestone 3 → Milestone 4.', 0, false, true),

    (v_p[5], 1, 'Level 1 • Topic Hint', 'This is a mirror-word cipher: no letter substitution is needed, only direction.', 0, false, true),
    (v_p[5], 2, 'Level 2 • Specific Clue', 'Start with the final letter "L" of NRETNAL and read backward letter by letter.', 0, false, true),
    (v_p[5], 3, 'Level 3 • Near-Solution Guidance', 'L-A-N-T-E-R-N: the glowing lamp that lights our conservatory.', 0, false, true),

    (v_p[6], 1, 'Level 1 • Topic Hint', '[GM Placeholder] Recall a comforting shared meal from Chapter II: The Lost Memories.', 0, false, true),
    (v_p[6], 2, 'Level 2 • Specific Clue', '[GM Placeholder Clue] Think of a cozy noodle or Italian comfort dish we love.', 0, false, true),
    (v_p[6], 3, 'Level 3 • Near-Solution Guidance', '[GM Placeholder Guidance] Until GM customizes this memory, try "pasta" or "ramen".', 0, false, true),

    (v_p[7], 1, 'Level 1 • Topic Hint', 'Look for the choice where an accidental mistake turned into an unexpectedly great find.', 0, false, true),
    (v_p[7], 2, 'Level 2 • Specific Clue', '[GM Placeholder Clue] It involves navigation—taking a wrong turn that led somewhere better.', 0, false, true),
    (v_p[7], 3, 'Level 3 • Near-Solution Guidance', '[GM Placeholder Guidance] Choose Placeholder B (the wrong turn that revealed a hidden gem).', 0, false, true),

    (v_p[8], 1, 'Level 1 • Topic Hint', 'Think of the quiet sky or hour when our longest conversations happen.', 0, false, true),
    (v_p[8], 2, 'Level 2 • Specific Clue', '[GM Placeholder Clue] Either the glow of stars overhead or the 12:00 AM hour.', 0, false, true),
    (v_p[8], 3, 'Level 3 • Near-Solution Guidance', '[GM Placeholder Guidance] Enter "starlight" or "midnight".', 0, false, true),

    (v_p[9], 1, 'Level 1 • Topic Hint', '[GM Placeholder] Think of a soothing green or fragrant daily drink ritual.', 0, false, true),
    (v_p[9], 2, 'Level 2 • Specific Clue', '[GM Placeholder Clue] Whisked Japanese green tea or a warm cup of tea.', 0, false, true),
    (v_p[9], 3, 'Level 3 • Near-Solution Guidance', '[GM Placeholder Guidance] Try "matcha" or "tea" until customized by GM.', 0, false, true),

    (v_p[10], 1, 'Level 1 • Topic Hint', 'Look at the top-right corner of the vintage parchment chart.', 0, false, true),
    (v_p[10], 2, 'Level 2 • Specific Clue', 'Its points mark W, E, and S with a fleur-de-lis pointing North.', 0, false, true),
    (v_p[10], 3, 'Level 3 • Near-Solution Guidance', 'In cartography, this ornate star emblem is called a "compass rose" (or "compass").', 0, false, true),

    (v_p[11], 1, 'Level 1 • Topic Hint', 'Arrange the four wishes from the nearest horizon (tonight) to the farthest (growing old).', 0, false, true),
    (v_p[11], 2, 'Level 2 • Specific Clue', 'Wish 1 (tonight) comes first, then a slow trip (Wish 2), then a cozy home (Wish 3).', 0, false, true),
    (v_p[11], 3, 'Level 3 • Near-Solution Guidance', 'Place them in sequence: Wish 1 → Wish 2 → Wish 3 → Wish 4.', 0, false, true),

    (v_p[12], 1, 'Level 1 • Topic Hint', 'Use the three exact counts of this adventure: 3 chapters, 12 trials, 3 map fragments.', 0, false, true),
    (v_p[12], 2, 'Level 2 • Specific Clue', 'First multiply 3 × 12 to get 36, then subtract the 3 fragments.', 0, false, true),
    (v_p[12], 3, 'Level 3 • Near-Solution Guidance', '36 minus 3 gives the two-digit sovereign key: 33.', 0, false, true)
  ON CONFLICT (puzzle_id, tier) DO NOTHING;

  -- 8. Three Collectible Map Fragments (1 per Chapter)
  INSERT INTO public.map_fragments (id, session_id, chapter_id, fragment_number, title, inscription, storage_path, is_collected) VALUES
    ('55555555-5555-4555-8555-555555555501', v_session_id, v_ch1_id, 1, 'Fragment I — The First Footprint', 'Where our compass first caught true north.', 'fragment-1.jpg', false),
    ('55555555-5555-4555-8555-555555555502', v_session_id, v_ch2_id, 2, 'Fragment II — The Lost Memories', 'Charted across postcards, detours, and midnight laughter.', 'fragment-2.jpg', false),
    ('55555555-5555-4555-8555-555555555503', v_session_id, v_ch3_id, 3, 'Fragment III — The Little Things', 'The final piece before our secret chart becomes whole.', 'fragment-3.jpg', false)
  ON CONFLICT (id) DO NOTHING;

  -- 9. Easter Eggs & Personalized Memories (Hidden until discovered — Phase 3)
  INSERT INTO public.easter_eggs (id, session_id, trigger_code, title, memory_date, story_body, photo_storage_path, is_discovered) VALUES
    ('66666666-6666-4666-8666-666666666601', v_session_id, 'FIRST-FOOTPRINT', '[GM Placeholder Memory 1]', 'Early Chapter', '[GM Placeholder] Replace with a real surprise memory note for Mie.', 'memory-1.jpg', false),
    ('66666666-6666-4666-8666-666666666602', v_session_id, 'LOST-MEMORIES', '[GM Placeholder Memory 2]', 'Shared Journey', '[GM Placeholder] Replace with a real favorite trip anecdote for Mie.', 'memory-2.jpg', false),
    ('66666666-6666-4666-8666-666666666603', v_session_id, 'LITTLE-THINGS', '[GM Placeholder Memory 3]', 'Quiet Detail', '[GM Placeholder] Replace with a small habit you adore about Mie.', 'memory-3.jpg', false)
  ON CONFLICT (id) DO NOTHING;

  -- 10. Secret Final Romantic Date Invitation (STRICTLY LOCKED by PostgreSQL RLS!)
  INSERT INTO public.final_invitations (
    id, session_id, headline, date_time_label, venue_name, venue_address, dress_code, romantic_message
  ) VALUES (
    '77777777-7777-4777-8777-777777777701',
    v_session_id,
    'A Candlelit Rendezvous Awaits You, Mie',
    '[GM Placeholder Date & Time — e.g. Saturday Evening • 7:30 PM]',
    'The Conservatory Terrace — Private Table by the Lanterns',
    '[GM Placeholder Address — Customize before live play]',
    'Evening Emerald, Warm Cream, or Whatever Makes You Feel Radiant',
    E'You conquered every chapter, outsmarted every decoy trail, and recovered all three fragments of our chart.\n\nTonight''s real treasure has always been every hour I get to spend with you.'
  ) ON CONFLICT (session_id) DO NOTHING;

  -- 11. Initial Atmospheric Welcome Dispatch
  INSERT INTO public.gm_dispatches (id, session_id, dispatch_type, title, message, is_read) VALUES (
    '88888888-8888-4888-8888-888888888801',
    v_session_id,
    'system',
    'The Wax Seal Awaits',
    'Welcome, Mie. Chapter I: The First Footprint is ready whenever you choose to break the wax seal.',
    false
  ) ON CONFLICT (id) DO NOTHING;
END $$;
