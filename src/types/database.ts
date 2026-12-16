export type UserRole = 'player' | 'game_master';
export type SessionStatus = 'sealed' | 'active' | 'paused' | 'completed';
export type ChapterStatus = 'locked' | 'active' | 'completed';
export type PuzzleStatus = 'locked' | 'active' | 'solved';
export type PuzzleType =
  | 'MULTIPLE_CHOICE'
  | 'TEXT_INPUT'
  | 'IMAGE_QUESTION'
  | 'LOGIC_PUZZLE'
  | 'TIMELINE_ORDER'
  | 'PERSONAL_MEMORY';
export type DispatchType =
  | 'whisper'
  | 'hint_grant'
  | 'relocation_alert'
  | 'milestone'
  | 'system';

export interface Profile {
  id: string;
  role: UserRole;
  display_name: string;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface GameSession {
  id: string;
  title: string;
  subtitle: string;
  player_name: string;
  difficulty: string;
  target_duration_minutes: number;
  status: SessionStatus;
  current_chapter_number: number;
  total_wrong_attempts: number;
  relocation_count: number;
  fictional_treasure_spot_id: string;
  fictional_treasure_label: string;
  fictional_treasure_x: number;
  fictional_treasure_y: number;
  fictional_treasure_whisper: string;
  hints_enabled: boolean;
  final_map_assembled: boolean;
  map_assembled_at: string | null;
  invitation_unlocked: boolean;
  welcome_letter_title: string;
  welcome_letter_body: string;
  welcome_letter_signoff: string;
  started_at: string | null;
  paused_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface GameSessionSecrets {
  session_id: string;
  private_slug: string;
  player_login_email: string;
  active_treasure_location_id: string | null;
  relocation_threshold: number;
  gm_notes: string;
  updated_at: string;
}

export interface TreasureLocation {
  id: string;
  session_id: string;
  codename: string;
  public_clue: string;
  secret_location_details: string;
  coordinates_label: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

export interface Chapter {
  id: string;
  session_id: string;
  chapter_number: number;
  roman_numeral: string;
  title: string;
  subtitle: string;
  theme: string;
  description: string;
  epigraph: string;
  letter_title: string;
  letter_body: string;
  status: ChapterStatus;
  is_active: boolean;
  unlocked_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PuzzleOptionItem {
  id: string;
  label: string;
  detail?: string;
}

export interface Puzzle {
  id: string;
  session_id: string;
  chapter_id: string;
  puzzle_number: number;
  order_in_chapter: number;
  title: string;
  story_intro: string;
  prompt: string;
  instructions: string;
  puzzle_type: PuzzleType;
  difficulty: string;
  points: number;
  media_url: string | null;
  media_caption: string | null;
  clue_media_path: string | null;
  options_json: PuzzleOptionItem[];
  wrong_feedback: string;
  decoy_clue: string | null;
  success_feedback: string;
  unlock_requirement: string;
  is_active: boolean;
  status: PuzzleStatus;
  wrong_attempt_count: number;
  solved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PuzzleSecret {
  puzzle_id: string;
  accepted_answers: string[];
  correct_option_id: string | null;
  expected_order: string[] | null;
  normalization_mode: 'trim_lower' | 'exact' | 'alphanumeric';
  relocates_treasure_on_wrong: boolean;
  solution_explanation: string;
  updated_at: string;
}

export interface PuzzleHint {
  id: string;
  puzzle_id: string;
  tier: 1 | 2 | 3;
  title: string;
  content: string;
  unlock_delay_seconds: number;
  requires_gm_approval: boolean;
  is_active: boolean;
  created_by_gm: boolean;
  created_at: string;
}

export interface HintSlot {
  id: string;
  tier: 1 | 2 | 3;
  title: string;
  is_unlocked: boolean;
  requires_gm_approval: boolean;
  unlocked_at: string | null;
  content: string | null;
}

export interface PuzzleAttemptSummary {
  id: string;
  submitted_answer: string;
  is_correct: boolean;
  feedback_shown: string;
  created_at: string;
}

export type CraftingPrimitive =
  | 'COLLECT'
  | 'COMBINE'
  | 'SEQUENCE'
  | 'PLACE'
  | 'CONNECT';

export interface AssetRegistryEntry {
  asset_id: string;
  asset_type: 'item_art' | 'environment_bg' | 'photo' | 'audio' | 'icon';
  url: string | null;
  glyph_key: string;
  alt_text: string;
  is_demo: boolean;
}

export interface CraftingItem {
  item_id: string;
  display_name: string;
  description: string;
  asset_id: string | null;
  is_crafted_reward: boolean;
  is_demo: boolean;
}

export interface CraftingSceneObject {
  id: string;
  item_id: string;
  x: number;
  y: number;
}

export interface CraftingPlacementSlot {
  slot_id: string;
  label: string;
}

export interface CraftingSequenceNode {
  node_id: string;
  label: string;
  asset_id?: string;
  item_id?: string;
}

export interface CraftingConnectEndpoint {
  id: string;
  label: string;
  item_id?: string;
}

export interface CraftingConfig {
  primitives: CraftingPrimitive[];
  scene_bg_asset_id?: string;
  objective_hint?: string;
  scene_objects?: CraftingSceneObject[];
  combine_slots?: number;
  placement_slots?: CraftingPlacementSlot[];
  sequence_nodes?: CraftingSequenceNode[];
  connect_pairs?: {
    left: CraftingConnectEndpoint[];
    right: CraftingConnectEndpoint[];
  };
  reward_item_id?: string;
}

export interface CraftingActionPayload {
  summary?: string;
  combined_item_ids?: string[];
  sequence_ids?: string[];
  placements?: Record<string, string>;
  connections?: [string, string][];
}

export interface CraftedReward {
  item_id: string;
  display_name: string;
  description: string;
  asset_url: string | null;
  glyph_key: string;
}

export type TrialRewardType = 'none' | 'letter' | 'image';

export interface TrialReward {
  reward_type: TrialRewardType;
  reward_title: string;
  reward_letter_body: string | null;
  reward_image_path: string | null;
}

export interface PuzzleWorkspaceData {
  puzzle: {
    id: string;
    session_id: string;
    chapter_id: string;
    puzzle_number: number;
    order_in_chapter: number;
    title: string;
    story_intro: string;
    prompt: string;
    instructions: string;
    puzzle_type: PuzzleType;
    difficulty: string;
    points: number;
    media_url: string | null;
    media_caption: string | null;
    options_json: PuzzleOptionItem[];
    crafting_config_json: CraftingConfig | null;
    status: PuzzleStatus;
    wrong_attempt_count: number;
    solved_at: string | null;
    success_feedback: string | null;
  };
  trial_reward?: TrialReward | null;
  crafting_items: CraftingItem[];
  crafting_assets: AssetRegistryEntry[];
  hints_enabled: boolean;
  hints: HintSlot[];
  attempts: PuzzleAttemptSummary[];
}

export interface AwardedFragment {
  id: string;
  fragment_number: number;
  title: string;
  inscription: string;
  memory_note?: string;
}

export interface RelocatedTreasureSpot {
  spot_key: string;
  label: string;
  region_name: string;
  map_x: number;
  map_y: number;
  compass_whisper: string;
  relocation_count: number;
}

export interface SubmitAnswerResponse {
  is_correct: boolean;
  already_solved: boolean;
  relocated?: boolean;
  feedback: string;
  decoy_clue?: string | null;
  relocation_message?: string | null;
  treasure_spot?: RelocatedTreasureSpot | null;
  wrong_attempt_count?: number;
  puzzle_status?: PuzzleStatus;
  points_awarded?: number;
  crafted_reward?: CraftedReward | null;
  trial_reward?: TrialReward | null;
  next_puzzle_id?: string | null;
  chapter_completed?: boolean;
  unlocked_chapter_number?: number | null;
  expedition_completed?: boolean;
  awarded_fragment?: AwardedFragment | null;
}

export interface WorldLandmark {
  id: string;
  session_id: string;
  chapter_id: string;
  landmark_key: string;
  title: string;
  subtitle: string;
  lore_description: string;
  map_x: number;
  map_y: number;
  linked_puzzle_number: number | null;
  icon_type: string;
  sort_order: number;
  is_active: boolean;
}

export interface PlayerLandmarkDiscovery {
  id: string;
  session_id: string;
  player_id: string;
  landmark_id: string;
  discovered_at: string;
}

export type DiscoveryType =
  | 'OLD_LETTER'
  | 'FORGOTTEN_PHOTO'
  | 'BOTTLE_MESSAGE'
  | 'SECRET_CHEST'
  | 'GOLDEN_STAR';

export interface DiscoveryBeacon {
  id: string;
  trigger_code: string;
  discovery_type: DiscoveryType;
  environment_zone: string;
  required_chapter_number: number;
  map_x: number | null;
  map_y: number | null;
  media_type: string;
  is_discovered: boolean;
  is_unlocked: boolean;
  title: string | null;
  memory_date: string | null;
  story_body: string | null;
  discovered_at: string | null;
}

export interface PlayerProgress {
  id: string;
  session_id: string;
  player_id: string;
  current_chapter_id: string | null;
  current_puzzle_id: string | null;
  completed_puzzle_ids: string[];
  completed_chapter_ids: string[];
  total_points: number;
  total_attempts: number;
  total_hints_used: number;
  last_active_at: string;
  created_at: string;
  updated_at: string;
}

export interface GameEvent {
  id: string;
  session_id: string;
  player_id: string | null;
  chapter_id: string | null;
  puzzle_id: string | null;
  event_type: string;
  title: string;
  narrative: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface MapFragment {
  id: string;
  session_id: string;
  chapter_id: string;
  fragment_number: number;
  title: string;
  inscription: string;
  memory_note: string;
  storage_path: string | null;
  is_collected: boolean;
  collected_at: string | null;
  placed_x: number | null;
  placed_y: number | null;
  placed_rotation: number;
  created_at: string;
}

export interface GmDispatch {
  id: string;
  session_id: string;
  sender_id: string | null;
  dispatch_type: DispatchType;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface FinalInvitation {
  id: string;
  session_id: string;
  headline: string;
  date_time_label: string;
  venue_name: string;
  venue_address: string;
  dress_code: string;
  romantic_message: string;
  image_storage_path?: string | null;
  is_released?: boolean;
  invitation_mode?: 'demo' | 'real';
  rsvp_status: 'pending' | 'accepted';
  rsvp_note: string | null;
  rsvp_at: string | null;
  updated_at: string;
}

export interface InvitationContentPayload {
  headline: string;
  date_time_label: string;
  venue_name: string;
  venue_address: string;
  dress_code: string;
  romantic_message: string;
  image_storage_path: string | null;
  is_released?: boolean;
  invitation_mode?: 'demo' | 'real';
}

export interface PuzzleAdminBundle {
  puzzle: Puzzle;
  secret: PuzzleSecret | null;
  hints: PuzzleHint[];
}

export interface VerifyHuntSlugResponse {
  valid: boolean;
  hunt_title?: string;
  subtitle?: string;
  player_name?: string;
  login_email?: string;
}
