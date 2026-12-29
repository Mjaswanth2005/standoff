"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Award, BarChart3, Calendar, CheckCircle2, ExternalLink, Flame, RefreshCw, Trophy, X } from "lucide-react";
import { BADGE_META, type ProgressSummary } from "@/lib/progress";
import type { DailyChallengeInfo, LeaderboardEntry, Scenario } from "@/lib/types";
import type { RatingsSummary } from "./RatingsModal";

export function SocialHubModal({
  open,
  initialTab = "leaderboard",
  v4ProConfigured,
  scenarios,
  daily,
  progress,
  onStartDaily,
  onClose,
}: {
  open: boolean;
  initialTab?: "leaderboard" | "daily" | "ratings";
  v4ProConfigured: boolean;
  scenarios: Scenario[];
  daily: DailyChallengeInfo | null;
  progress: ProgressSummary;
  onStartDaily: () => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"leaderboard" | "daily" | "ratings">(initialTab);
  const [filterScenario, setFilterScenario] = useState<string>("");
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [ratings, setRatings] = useState<RatingsSummary | null>(null);
  const [loading, setLoading] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const qs = filterScenario ? `?scenario=${encodeURIComponent(filterScenario)}` : "";
      const [lbRes, rtRes] = await Promise.all([
        fetch(`/api/leaderboard${qs}`),
        fetch("/api/ratings/summary"),
      ]);
      if (lbRes.ok) {
        const lbJson = await lbRes.json();
        setEntries(lbJson.entries ?? []);
      }
      if (rtRes.ok) {
        setRatings(await rtRes.json());
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      void loadData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialTab, filterScenario]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="social-hub-heading"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#272A33] bg-[#12141A] p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#1C1E24] pb-3.5">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-[#E8FF47]" />
            <h2 id="social-hub-heading" className="font-display text-lg font-bold text-[#F5F5F2]">
              Leaderboard, Daily &amp; Ratings
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              aria-label="Refresh hub"
              className="rounded-lg border border-[#272A33] bg-[#090A0D] p-1.5 text-[#9BA0AA] hover:text-white"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close hub"
              className="rounded-lg p-1.5 text-[#9BA0AA] hover:bg-[#1C1E24] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2 border-b border-[#1C1E24] pb-3 text-xs">
          <button
            type="button"
            onClick={() => setTab("leaderboard")}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold ${
              tab === "leaderboard"
                ? "border-[#E8FF47] bg-[#E8FF47] text-[#090A0D]"
                : "border-[#272A33] bg-[#090A0D] text-[#D4D6DC]"
            }`}
          >
            <Trophy className="h-3.5 w-3.5" />
            Public Leaderboard
          </button>
          <button
            type="button"
            onClick={() => setTab("daily")}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold ${
              tab === "daily"
                ? "border-[#E8FF47] bg-[#E8FF47] text-[#090A0D]"
                : "border-[#272A33] bg-[#090A0D] text-[#D4D6DC]"
            }`}
          >
            <Calendar className="h-3.5 w-3.5" />
            Daily, Streaks &amp; Badges
          </button>
          <button
            type="button"
            onClick={() => setTab("ratings")}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold ${
              tab === "ratings"
                ? "border-[#E8FF47] bg-[#E8FF47] text-[#090A0D]"
                : "border-[#272A33] bg-[#090A0D] text-[#D4D6DC]"
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Voice Ratings
          </button>
        </div>

        {tab === "leaderboard" && (
          <div className="mt-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="text-[#9BA0AA]">Ranked scores (retried rounds excluded)</span>
                <Link
                  href="/leaderboard"
                  className="inline-flex items-center gap-1 rounded-md border border-[#272A33] bg-[#090A0D] px-2 py-1 text-[11px] font-semibold text-[#E8FF47] hover:border-[#E8FF47]"
                >
                  Full Page <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
              <select
                value={filterScenario}
                onChange={(e) => setFilterScenario(e.target.value)}
                className="rounded-lg border border-[#272A33] bg-[#090A0D] px-2.5 py-1.5 text-xs text-[#F5F5F2]"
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
              <div className="rounded-xl border border-dashed border-[#272A33] p-6 text-center text-[#6D727D]">
                No ranked scores saved yet. Finish a round cleanly and save your nickname!
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-[#1C1E24] bg-[#090A0D]">
                <table className="w-full text-left">
                  <thead className="border-b border-[#1C1E24] text-[11px] text-[#9BA0AA]">
                    <tr>
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">Player</th>
                      <th className="px-3 py-2">Scenario</th>
                      <th className="px-3 py-2 text-right">Final</th>
                      <th className="px-3 py-2 text-right">Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1C1E24]">
                    {entries.map((row, idx) => (
                      <tr key={`${row.nickname}-${row.game_number}-${idx}`}>
                        <td className="font-mono-num px-3 py-2 text-[#9BA0AA]">{idx + 1}</td>
                        <td className="px-3 py-2 font-semibold text-[#F5F5F2]">
                          {row.nickname}
                        </td>
                        <td className="px-3 py-2 text-[#9BA0AA]">{row.scenario}</td>
                        <td className="font-mono-num px-3 py-2 text-right text-[#D4D6DC]">
                          ₹{row.paid.toLocaleString("en-IN")}
                        </td>
                        <td className="font-mono-num px-3 py-2 text-right font-bold text-[#E8FF47]">
                          {row.score}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === "daily" && (
          <div className="mt-4 space-y-4 text-xs">
            {daily && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E8FF47]/35 bg-[#090A0D] p-4">
                <div>
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#E8FF47]">
                    <Calendar className="h-3.5 w-3.5" />
                    Today&apos;s Daily Challenge · {daily.challenge.date}
                  </div>
                  <div className="mt-1 text-base font-bold text-[#F5F5F2]">
                    {daily.scenario.title} ({daily.scenario.seller_name})
                  </div>
                  <div className="font-mono-num mt-0.5 text-[#9BA0AA]">
                    Same seller for everyone · Public target ₹
                    {daily.challenge.target_price.toLocaleString("en-IN")}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onStartDaily();
                    onClose();
                  }}
                  className="rounded-xl bg-[#E8FF47] px-4 py-2 font-bold text-[#090A0D]"
                >
                  Play Daily Round
                </button>
              </div>
            )}

            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-[#1C1E24] bg-[#090A0D] p-3">
                <div className="flex items-center gap-1.5 text-[#9BA0AA]">
                  <Flame className="h-3.5 w-3.5 text-amber-400" />
                  Daily Streak
                </div>
                <div className="font-mono-num mt-1 text-xl font-bold text-[#F5F5F2]">
                  {progress.streakDays} day{progress.streakDays === 1 ? "" : "s"}
                </div>
              </div>
              <div className="rounded-xl border border-[#1C1E24] bg-[#090A0D] p-3">
                <div className="text-[#9BA0AA]">Unlocked Level</div>
                <div className="font-mono-num mt-1 text-xl font-bold text-emerald-400">
                  Lv {progress.unlockedLevel}/3
                </div>
              </div>
              <div className="rounded-xl border border-[#1C1E24] bg-[#090A0D] p-3">
                <div className="text-[#9BA0AA]">Total XP</div>
                <div className="font-mono-num mt-1 text-xl font-bold text-[#E8FF47]">
                  {progress.xp}
                </div>
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center gap-1.5 font-semibold text-[#F5F5F2]">
                <Award className="h-3.5 w-3.5 text-[#E8FF47]" />
                Badges ({progress.badges.length}/{Object.keys(BADGE_META).length})
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {Object.entries(BADGE_META).map(([id, meta]) => {
                  const unlocked = progress.badges.includes(id);
                  return (
                    <div
                      key={id}
                      className={`rounded-xl border p-3 ${
                        unlocked
                          ? "border-emerald-400/35 bg-emerald-500/10"
                          : "border-[#1C1E24] bg-[#090A0D] opacity-55"
                      }`}
                    >
                      <div className="font-semibold text-[#F5F5F2]">{meta.label}</div>
                      <div className="mt-0.5 text-[11px] text-[#9BA0AA]">{meta.desc}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {tab === "ratings" && (
          <div className="mt-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1C1E24] bg-[#090A0D] p-4">
              <div>
                <div className="text-[#9BA0AA]">Sounded convincing rate</div>
                <div className="font-display font-mono-num mt-1 text-3xl font-bold text-[#F5F5F2]">
                  {ratings?.rate !== null && ratings?.rate !== undefined ? `${ratings.rate}%` : "—"}
                </div>
                <div className="font-mono-num mt-0.5 text-[11px] text-[#9BA0AA]">
                  {ratings ? `${ratings.yes} / ${ratings.total} rated convincing` : "Loading..."}
                </div>
              </div>
              <div
                className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${
                  v4ProConfigured
                    ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-300"
                    : "border-amber-400/35 bg-amber-500/10 text-amber-200"
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {v4ProConfigured ? "Bulbul v4 Pro active" : "Bulbul v4 Flash active"}
              </div>
            </div>

            {ratings && ratings.total > 0 && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#1C1E24] bg-[#090A0D] p-3">
                  <div className="mb-2 font-semibold text-[#F5F5F2]">By Mood</div>
                  {ratings.by_mood.map((m) => (
                    <div key={m.key} className="flex justify-between py-1 text-[#D4D6DC]">
                      <span className="capitalize">{m.key}</span>
                      <span className="font-mono-num">{m.rate}% ({m.yes}/{m.total})</span>
                    </div>
                  ))}
                </div>
                <div className="rounded-xl border border-[#1C1E24] bg-[#090A0D] p-3">
                  <div className="mb-2 font-semibold text-[#F5F5F2]">By Speaker</div>
                  {ratings.by_speaker.map((s) => (
                    <div key={s.key} className="flex justify-between py-1 text-[#D4D6DC]">
                      <span className="truncate">{s.key}</span>
                      <span className="font-mono-num">{s.rate}% ({s.yes}/{s.total})</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
