export type Mood = "friendly" | "stubborn" | "annoyed" | "worried" | "pleased";

export interface CustomScenarioConfig {
  title: string;
  seller_name: string;
  item: string;
  direction: "pay_less" | "earn_more";
  opening_price: number;
  difficulty: "easy" | "medium" | "hard";
  tone: "friendly" | "firm" | "skeptical" | "impatient" | "polite";
  language_code: string;
  seller_gender: "male" | "female";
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
  is_custom?: boolean;
}

export interface GameState {
  price: number;
  patience: number;
  turn: number;
  used_reasons: string[];
  walked_once: boolean;
  status: "playing" | "deal" | "no_deal";
  mood: Mood;
  offer: number | null;
}

export interface PlayerMove {
  offer?: number | null;
  reason?: string | null;
  walk_away?: boolean;
  accept?: boolean;
  rude?: boolean;
  politeness?: number;
}

export interface TurnEntry {
  player_text: string;
  move: PlayerMove;
  state: GameState;
  seller_line: string;
  audio_url: string | null;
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
  unranked?: boolean;
}
