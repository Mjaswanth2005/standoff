export type Mood = "friendly" | "stubborn" | "annoyed" | "worried" | "pleased";

export interface CustomScenarioConfig {
  title: string;
  seller_name: string;
  item: string;
  direction: "pay_less" | "earn_more";
  opening_price: number;
  difficulty: "easy" | "medium" | "hard";
  tone: "friendly" | "firm" | "skeptical" | "impatient" | "polite" | "conversational";
  language_code: string;
  seller_gender: "male" | "female";
}

export interface SavedCustomScenario {
  id: string;
  config: CustomScenarioConfig;
  targetPrice: number | null;
  savedAt: string;
}

export interface Scenario {
  id: string;
  title: string;
  seller_name: string;
  item: string;
  direction: "pay_less" | "earn_more";
  opening_price: number;
  step: number;
  max_turns: number;
  opening_line: string;
  speaker: string;
  seller_gender?: "male" | "female";
  language_code?: string;
  tone?: string;
  difficulty?: string;
  level?: number;
  is_custom?: boolean;
}

export interface GameState {
  price: number;
  patience: number;
  turn: number;
  used_reasons: string[];
  concessions?: string[];
  active_trick?: string | null;
  used_tricks?: string[];
  granted_term?: string | null;
  walked_once: boolean;
  status: "playing" | "deal" | "no_deal";
  mood: Mood;
  offer: number | null;
}

export interface PlayerMove {
  offer?: number | null;
  reason?: string | null;
  term?: string | null;
  walk_away?: boolean;
  accept?: boolean;
  rude?: boolean;
  timeout?: boolean;
  politeness?: number;
}

export interface TurnEntry {
  player_text: string;
  move: PlayerMove;
  state: GameState;
  seller_line: string;
  audio_url: string | null;
  audio_digest?: string;
}

export interface TargetEval {
  target_price: number;
  hit: boolean;
  score: number;
  delta: number;
}

export interface CoachFeedback {
  turn: number;
  weakest_quote: string;
  why_weak: string;
  say_instead: string;
  audio_url?: string | null;
  language_code?: string;
}

export interface LiveCoachFeedback {
  turn: number;
  mistake_type: string;
  title: string;
  why_weak: string;
  say_instead: string;
  spoken_text: string;
  player_text?: string;
  intervened?: boolean;
  patience_at_risk?: number;
  would_end_game?: boolean;
  language_code?: string;
}

export interface SpeakingFeedback {
  word_count: number;
  duration_seconds: number | null;
  wpm: number | null;
  pace_label: string;
  filler_words: string[];
  hesitation_count: number;
  summary: string;
}

export interface TurnHint {
  tip: string;
  suggested_reason: string;
  suggested_term: string | null;
  suggested_offer: number;
  sample_line: string;
}

export interface SkillScores {
  opening: number;
  reasons: number;
  tone: number;
  walking_away: number;
}

export interface TurnReviewItem {
  turn: number;
  player_text: string;
  seller_text: string;
  audio_digest: string;
  price: number;
  patience: number;
  mood: string;
  verdict: "Strong" | "Fair" | "Weak";
  note: string;
  could_have_said: string;
}

export interface TakeawayCard {
  title: string;
  seller_name: string;
  opening_offer: number;
  reasons: string[];
  walk_away_price: number;
}

export interface ReportCard {
  status: "deal" | "no_deal";
  opening_price: number;
  final_price: number;
  limit: number;
  base_score: number;
  politeness_bonus: number;
  score: number;
  tip: string;
  target_eval?: TargetEval | null;
  coach?: CoachFeedback | null;
  takeaway?: TakeawayCard | null;
  skills?: SkillScores;
  turn_review?: TurnReviewItem[];
  speaking_summary?: {
    spoken_turns: number;
    avg_wpm: number | null;
    filler_count: number;
    hesitation_count: number;
  };
  opening_line?: string;
  opening_audio_digest?: string;
  backup_option?: string;
  concessions?: string[];
  unranked?: boolean;
}

export interface DailyChallengeInfo {
  challenge: {
    date: string;
    scenario_id: string;
    target_price: number;
  };
  scenario: Scenario;
}

export interface LeaderboardEntry {
  nickname: string;
  scenario: string;
  score: number;
  paid: number;
  opening: number;
  game_number: number;
  date: string;
}
