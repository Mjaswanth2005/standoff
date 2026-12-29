"use client";

import type { CustomScenarioConfig, SavedCustomScenario } from "./types";

export const MISTAKE_LABELS: Record<string, string> = {
  accepted_opening: "Accepted opening quote",
  no_reason: "Offer without a reason",
  repeated_reason: "Repeating the same tactic",
  rude: "Sharp or rude tone",
  extreme_offer: "Extreme price jump",
  fatal_walk_away: "Fatal walk-away",
  stalled_turn: "Stalled reply (no offer)",
};

export const BADGE_META: Record<string, { label: string; desc: string }> = {
  first_deal: { label: "Closer", desc: "Sealed your first deal" },
  high_roller: { label: "Sharp 85+", desc: "Scored 85 or more" },
  cool_head: { label: "Zero Mistakes", desc: "Finished a round cleanly" },
  term_master: { label: "Perks Won", desc: "Unlocked a non-price concession" },
  streak_3: { label: "3-Day Streak", desc: "Practised 3 days in a row" },
  daily_champ: { label: "Daily Winner", desc: "Beat a Daily Challenge" },
};

export interface ProgressRound {
  id: string;
  date: string;
  scenarioId: string;
  scenarioTitle: string;
  score: number;
  status: "deal" | "no_deal";
  unranked: boolean;
  concessionsCount?: number;
  isDaily?: boolean;
}

export interface ProgressStore {
  rounds: ProgressRound[];
  mistakeCounts: Record<string, number>;
  savedScenarios: SavedCustomScenario[];
  xp: number;
  unlockedAll?: boolean;
  streakDays: number;
  lastPlayDay: string | null;
  badges: string[];
}

export interface ProgressSummary {
  totalRounds: number;
  latestScore: number | null;
  bestScore: number | null;
  scoreDelta: number | null;
  recentRounds: ProgressRound[];
  topMistake: { type: string; label: string; count: number } | null;
  xp: number;
  unlockedLevel: number;
  unlockedAll: boolean;
  streakDays: number;
  badges: string[];
  savedScenarios: SavedCustomScenario[];
}

const STORAGE_KEY = "standoff.progress.v1";
const MAX_ROUNDS = 24;

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function yesterdayKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}

export function emptyProgress(): ProgressStore {
  return {
    rounds: [],
    mistakeCounts: {},
    savedScenarios: [],
    xp: 0,
    unlockedAll: false,
    streakDays: 0,
    lastPlayDay: null,
    badges: [],
  };
}

export function loadProgress(): ProgressStore {
  if (typeof window === "undefined") return emptyProgress();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyProgress();
    const parsed = JSON.parse(raw) as Partial<ProgressStore>;
    return {
      rounds: Array.isArray(parsed.rounds) ? parsed.rounds.slice(0, MAX_ROUNDS) : [],
      mistakeCounts:
        parsed.mistakeCounts && typeof parsed.mistakeCounts === "object"
          ? parsed.mistakeCounts
          : {},
      savedScenarios: Array.isArray(parsed.savedScenarios) ? parsed.savedScenarios : [],
      xp: typeof parsed.xp === "number" ? parsed.xp : 0,
      unlockedAll: Boolean(parsed.unlockedAll),
      streakDays: typeof parsed.streakDays === "number" ? parsed.streakDays : 0,
      lastPlayDay: typeof parsed.lastPlayDay === "string" ? parsed.lastPlayDay : null,
      badges: Array.isArray(parsed.badges) ? parsed.badges : [],
    };
  } catch {
    return emptyProgress();
  }
}

function saveProgress(store: ProgressStore): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota or private-browsing errors cleanly
  }
}

export function recordMistakeProgress(mistakeType: string): ProgressStore {
  const store = loadProgress();
  if (!mistakeType) return store;
  const next: ProgressStore = {
    ...store,
    mistakeCounts: {
      ...store.mistakeCounts,
      [mistakeType]: (store.mistakeCounts[mistakeType] ?? 0) + 1,
    },
  };
  saveProgress(next);
  return next;
}

export function recordRoundProgress(round: Omit<ProgressRound, "date">): ProgressStore {
  const store = loadProgress();
  const deduped = store.rounds.filter((r) => r.id !== round.id);
  const entry: ProgressRound = { ...round, date: new Date().toISOString() };
  const rounds = [entry, ...deduped].slice(0, MAX_ROUNDS);

  const today = todayKey();
  let streakDays = store.streakDays || 0;
  if (store.lastPlayDay !== today) {
    streakDays = store.lastPlayDay === yesterdayKey() ? streakDays + 1 : 1;
  }

  const earnedXp = Math.max(15, round.score);
  const badges = new Set(store.badges);
  if (round.status === "deal") badges.add("first_deal");
  if (round.score >= 85) badges.add("high_roller");
  if ((round.concessionsCount ?? 0) > 0) badges.add("term_master");
  if (streakDays >= 3) badges.add("streak_3");
  if (round.isDaily && round.status === "deal") badges.add("daily_champ");
  if (round.status === "deal" && !round.unranked && round.score >= 70) badges.add("cool_head");

  const next: ProgressStore = {
    ...store,
    rounds,
    xp: store.xp + earnedXp,
    streakDays,
    lastPlayDay: today,
    badges: Array.from(badges),
  };
  saveProgress(next);
  return next;
}

export function saveCustomScenario(
  config: CustomScenarioConfig,
  targetPrice: number | null
): ProgressStore {
  const store = loadProgress();
  const item: SavedCustomScenario = {
    id: `custom_${Date.now()}`,
    config,
    targetPrice,
    savedAt: new Date().toISOString(),
  };
  const next: ProgressStore = {
    ...store,
    savedScenarios: [item, ...store.savedScenarios].slice(0, 12),
  };
  saveProgress(next);
  return next;
}

export function deleteCustomScenario(id: string): ProgressStore {
  const store = loadProgress();
  const next: ProgressStore = {
    ...store,
    savedScenarios: store.savedScenarios.filter((s) => s.id !== id),
  };
  saveProgress(next);
  return next;
}

export function unlockAllLevels(): ProgressStore {
  const store = loadProgress();
  const next: ProgressStore = { ...store, unlockedAll: true };
  saveProgress(next);
  return next;
}

export function clearProgress(): ProgressStore {
  const empty = emptyProgress();
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
  return empty;
}

export function summarizeProgress(store: ProgressStore): ProgressSummary {
  const rounds = store.rounds;
  const totalRounds = rounds.length;
  const latestScore = totalRounds > 0 ? rounds[0].score : null;
  const bestScore = totalRounds > 0 ? Math.max(...rounds.map((r) => r.score)) : null;
  const scoreDelta = totalRounds >= 2 ? rounds[0].score - rounds[1].score : null;
  const recentRounds = rounds.slice(0, 8).reverse();

  let topMistake: ProgressSummary["topMistake"] = null;
  for (const [type, count] of Object.entries(store.mistakeCounts)) {
    if (count > 0 && (!topMistake || count > topMistake.count)) {
      topMistake = {
        type,
        label: MISTAKE_LABELS[type] ?? type.replace(/_/g, " "),
        count,
      };
    }
  }

  let unlockedLevel = 1;
  if (store.unlockedAll || totalRounds >= 2 || store.xp >= 140) unlockedLevel = 3;
  else if (totalRounds >= 1 || store.xp >= 45) unlockedLevel = 2;

  return {
    totalRounds,
    latestScore,
    bestScore,
    scoreDelta,
    recentRounds,
    topMistake,
    xp: store.xp,
    unlockedLevel,
    unlockedAll: Boolean(store.unlockedAll),
    streakDays: store.streakDays,
    badges: store.badges,
    savedScenarios: store.savedScenarios,
  };
}
