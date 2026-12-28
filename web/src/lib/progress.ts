"use client";

export const MISTAKE_LABELS: Record<string, string> = {
  accepted_opening: "Accepted opening quote",
  no_reason: "Offer without a reason",
  repeated_reason: "Repeating the same tactic",
  rude: "Sharp or rude tone",
  extreme_offer: "Extreme price jump",
  fatal_walk_away: "Fatal walk-away",
  stalled_turn: "Stalled reply (no offer)",
};

export interface ProgressRound {
  id: string;
  date: string;
  scenarioId: string;
  scenarioTitle: string;
  score: number;
  status: "deal" | "no_deal";
  unranked: boolean;
}

export interface ProgressStore {
  rounds: ProgressRound[];
  mistakeCounts: Record<string, number>;
}

export interface ProgressSummary {
  totalRounds: number;
  latestScore: number | null;
  bestScore: number | null;
  scoreDelta: number | null;
  recentRounds: ProgressRound[];
  topMistake: { type: string; label: string; count: number } | null;
}

const STORAGE_KEY = "standoff.progress.v1";
const MAX_ROUNDS = 20;

export function emptyProgress(): ProgressStore {
  return { rounds: [], mistakeCounts: {} };
}

export function loadProgress(): ProgressStore {
  if (typeof window === "undefined") return emptyProgress();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyProgress();
    const parsed = JSON.parse(raw) as Partial<ProgressStore>;
    const rounds = Array.isArray(parsed.rounds) ? parsed.rounds.slice(0, MAX_ROUNDS) : [];
    const mistakeCounts =
      parsed.mistakeCounts && typeof parsed.mistakeCounts === "object"
        ? parsed.mistakeCounts
        : {};
    return { rounds, mistakeCounts };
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
    rounds: store.rounds,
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
  const next: ProgressStore = {
    rounds: [entry, ...deduped].slice(0, MAX_ROUNDS),
    mistakeCounts: store.mistakeCounts,
  };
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

  return {
    totalRounds,
    latestScore,
    bestScore,
    scoreDelta,
    recentRounds,
    topMistake,
  };
}
