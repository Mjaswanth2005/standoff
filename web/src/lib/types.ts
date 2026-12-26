export type Mood = "friendly" | "stubborn" | "annoyed" | "worried" | "pleased";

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

export interface ReportCard {
  status: "deal" | "no_deal";
  opening_price: number;
  final_price: number;
  limit: number;
  base_score: number;
  politeness_bonus: number;
  score: number;
  tip: string;
}
