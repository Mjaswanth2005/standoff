"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Award, Flame, RefreshCw, Trophy } from "lucide-react";
import { BADGE_META, emptyProgress, loadProgress, summarizeProgress } from "@/lib/progress";
import type { LeaderboardEntry, Scenario } from "@/lib/types";

export default function LeaderboardPage() {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [upstashConfigured, setUpstashConfigured] = useState<boolean>(true);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [filterScenario, setFilterScenario] = useState("");
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState(() => summarizeProgress(emptyProgress()));

  const refresh = async (scenarioId = filterScenario) => {
    setLoading(true);
    try {
      const qs = scenarioId ? `?scenario=${encodeURIComponent(scenarioId)}` : "";
      const [lbRes, scRes] = await Promise.all([
        fetch(`/api/leaderboard${qs}`),
        fetch("/api/scenarios"),
      ]);
      if (lbRes.ok) {
        const data = await lbRes.json();
        setEntries(data.entries ?? []);
        if (typeof data.upstash_configured === "boolean") {
          setUpstashConfigured(data.upstash_configured);
        }
      }
      if (scRes.ok) {
        setScenarios(await scRes.json());
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setProgress(summarizeProgress(loadProgress()));
    void refresh("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void refresh(filterScenario);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterScenario]);

  return (
    <div className="min-h-screen bg-[#090A0D] text-[#F5F5F2]">
      <header className="border-b border-[#1C1E24] bg-[#0D0E12] px-6 py-4">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex items-center gap-1.5 rounded-lg border border-[#272A33] bg-[#12141A] px-3 py-1.5 text-xs font-semibold text-[#D4D6DC] hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Arena
            </Link>
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-[#E8FF47]" />
              <h1 className="font-display text-lg font-bold">Standoff Public Leaderboard</h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void refresh(filterScenario)}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-lg border border-[#272A33] bg-[#12141A] px-3 py-1.5 text-xs font-semibold text-[#D4D6DC] hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-6 py-6">
        {!upstashConfigured && (
          <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
            Temporary storage active: configure <code className="font-mono">UPSTASH_REDIS_REST_URL</code> and{" "}
            <code className="font-mono">UPSTASH_REDIS_REST_TOKEN</code> in Vercel to persist public leaderboard entries across deployments.
          </div>
        )}
        {/* Local Streak & Badges Summary */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[#1C1E24] bg-[#12141A] p-4">
            <div className="flex items-center gap-1.5 text-xs text-[#9BA0AA]">
              <Flame className="h-3.5 w-3.5 text-amber-400" />
              Your Streak
            </div>
            <div className="font-mono-num mt-1 text-2xl font-bold">{progress.streakDays}d</div>
          </div>
          <div className="rounded-xl border border-[#1C1E24] bg-[#12141A] p-4">
            <div className="text-xs text-[#9BA0AA]">Unlocked Level</div>
            <div className="font-mono-num mt-1 text-2xl font-bold text-emerald-400">
              Lv {progress.unlockedLevel}/3
            </div>
          </div>
          <div className="rounded-xl border border-[#1C1E24] bg-[#12141A] p-4">
            <div className="text-xs text-[#9BA0AA]">Your Best Score</div>
            <div className="font-mono-num mt-1 text-2xl font-bold text-[#E8FF47]">
              {progress.bestScore !== null ? `${progress.bestScore}/100` : "—"}
            </div>
          </div>
          <div className="rounded-xl border border-[#1C1E24] bg-[#12141A] p-4">
            <div className="flex items-center gap-1.5 text-xs text-[#9BA0AA]">
              <Award className="h-3.5 w-3.5 text-[#E8FF47]" />
              Badges
            </div>
            <div className="font-mono-num mt-1 text-2xl font-bold">
              {progress.badges.length}/{Object.keys(BADGE_META).length}
            </div>
          </div>
        </section>

        {/* Leaderboard Table */}
        <section className="rounded-2xl border border-[#1C1E24] bg-[#12141A] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
            <div>
              <h2 className="text-sm font-bold text-[#F5F5F2]">Ranked Negotiators</h2>
              <p className="text-xs text-[#9BA0AA]">
                Clean rounds scored out of 100 (price savings + politeness). Retried rounds excluded.
              </p>
            </div>
            <select
              aria-label="Filter leaderboard by scenario"
              value={filterScenario}
              onChange={(e) => setFilterScenario(e.target.value)}
              className="rounded-lg border border-[#272A33] bg-[#090A0D] px-3 py-2 text-xs text-[#F5F5F2]"
            >
              <option value="">All scenarios</option>
              {scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          </div>

          {entries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#272A33] p-8 text-center text-xs text-[#6D727D]">
              {loading
                ? "Loading leaderboard..."
                : "No ranked scores recorded yet. Finish a round cleanly and save your nickname!"}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#1C1E24] bg-[#090A0D]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#1C1E24] text-[11px] text-[#9BA0AA]">
                  <tr>
                    <th className="px-4 py-2.5">Rank</th>
                    <th className="px-4 py-2.5">Player</th>
                    <th className="px-4 py-2.5">Scenario</th>
                    <th className="px-4 py-2.5 text-right">Opening</th>
                    <th className="px-4 py-2.5 text-right">Final</th>
                    <th className="px-4 py-2.5 text-right">Date</th>
                    <th className="px-4 py-2.5 text-right">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1C1E24]">
                  {entries.map((row, idx) => (
                    <tr key={`${row.nickname}-${row.game_number}-${idx}`}>
                      <td className="font-mono-num px-4 py-2.5 text-[#9BA0AA]">#{idx + 1}</td>
                      <td className="px-4 py-2.5 font-semibold text-[#F5F5F2]">{row.nickname}</td>
                      <td className="px-4 py-2.5 text-[#9BA0AA]">{row.scenario}</td>
                      <td className="font-mono-num px-4 py-2.5 text-right text-[#9BA0AA]">
                        ₹{row.opening.toLocaleString("en-IN")}
                      </td>
                      <td className="font-mono-num px-4 py-2.5 text-right text-[#D4D6DC]">
                        ₹{row.paid.toLocaleString("en-IN")}
                      </td>
                      <td className="font-mono-num px-4 py-2.5 text-right text-[#6D727D]">
                        {row.date}
                      </td>
                      <td className="font-mono-num px-4 py-2.5 text-right font-bold text-[#E8FF47]">
                        {row.score}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
