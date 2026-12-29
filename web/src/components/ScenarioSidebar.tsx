"use client";

import {
  AlertTriangle,
  Bookmark,
  Briefcase,
  Calendar,
  Car,
  Flame,
  Home,
  Laptop,
  Lock,
  Plus,
  Scissors,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sprout,
  TrendingUp,
  Unlock,
  Wrench,
  Zap,
} from "lucide-react";
import type { ProgressSummary } from "@/lib/progress";
import type { DailyChallengeInfo, SavedCustomScenario, Scenario } from "@/lib/types";

const SCENARIO_ICONS: Record<string, React.ReactNode> = {
  scooter: <Wrench className="h-4 w-4" />,
  auto_fare: <Car className="h-4 w-4" />,
  market_jacket: <ShoppingBag className="h-4 w-4" />,
  house_rent: <Home className="h-4 w-4" />,
  first_job_salary: <Briefcase className="h-4 w-4" />,
  vegetable_market: <Sprout className="h-4 w-4" />,
  tailor: <Scissors className="h-4 w-4" />,
  used_phone: <Smartphone className="h-4 w-4" />,
  freelance_rate: <Laptop className="h-4 w-4" />,
};

export function ScenarioSidebar({
  scenarios,
  selectedId,
  isCustomActive,
  busy,
  progress,
  strictLocks,
  daily,
  onSelect,
  onStartDaily,
  onOpenCreate,
  onLaunchSaved,
  onStartDrill,
  onToggleStrictLocks,
  onUnlockAll,
  onClearProgress,
}: {
  scenarios: Scenario[];
  selectedId: string;
  isCustomActive: boolean;
  busy: boolean;
  progress: ProgressSummary;
  strictLocks: boolean;
  daily: DailyChallengeInfo | null;
  onSelect: (id: string) => void;
  onStartDaily: () => void;
  onOpenCreate: () => void;
  onLaunchSaved: (saved: SavedCustomScenario) => void;
  onStartDrill: (mistakeType: string) => void;
  onToggleStrictLocks: () => void;
  onUnlockAll: () => void;
  onClearProgress: () => void;
}) {
  const hasLocked = strictLocks && scenarios.some((s) => (s.level ?? 1) > progress.unlockedLevel);

  return (
    <aside className="flex h-full flex-col justify-between bg-[#0D0E12]">
      <div className="overflow-y-auto">
        {daily && (
          <div className="border-b border-[#1C1E24] p-3">
            <button
              type="button"
              disabled={busy}
              onClick={onStartDaily}
              className="w-full rounded-xl border border-[#E8FF47]/35 bg-[#12141A] p-3 text-left transition hover:border-[#E8FF47] disabled:opacity-60"
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#E8FF47]">
                  <Calendar className="h-3.5 w-3.5" />
                  Daily Challenge
                </span>
                <span className="font-mono-num text-[10px] text-[#9BA0AA]">
                  {daily.challenge.date}
                </span>
              </div>
              <div className="mt-1 truncate text-xs font-bold text-[#F5F5F2]">
                {daily.scenario.title} · Target ₹{daily.challenge.target_price.toLocaleString("en-IN")}
              </div>
            </button>
          </div>
        )}

        <div className="flex items-center justify-between border-b border-[#1C1E24] px-5 py-3">
          <h2 className="text-xs font-semibold text-[#F5F5F2]">Arenas · Lv {progress.unlockedLevel}/3</h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleStrictLocks}
              title="Toggle progressive level locks across desktop & phone"
              className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                strictLocks
                  ? "border-amber-400/40 bg-amber-500/15 text-amber-200"
                  : "border-[#272A33] text-[#9BA0AA] hover:text-white"
              }`}
            >
              {strictLocks ? "Locked" : "All open"}
            </button>
            {hasLocked && (
              <button
                type="button"
                onClick={onUnlockAll}
                className="flex items-center gap-1 text-[10px] font-semibold text-[#E8FF47] hover:underline"
                title="Unlock all levels immediately"
              >
                <Unlock className="h-3 w-3" />
                Unlock
              </button>
            )}
            <span className="font-mono-num text-xs text-[#6D727D]">{scenarios.length}</span>
          </div>
        </div>

        <nav aria-label="Bargaining arenas" className="space-y-1 p-3">
          {scenarios.map((s) => {
            const lvl = s.level ?? 1;
            const locked = strictLocks && lvl > progress.unlockedLevel;
            const active = !isCustomActive && s.id === selectedId;
            return (
              <button
                key={s.id}
                type="button"
                disabled={busy || locked}
                onClick={() => onSelect(s.id)}
                title={locked ? `Unlocks at Level ${lvl} (play more rounds or click Unlock all)` : undefined}
                className={`group flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                  active
                    ? "border-[#272A33] bg-[#16181F] text-[#F5F5F2]"
                    : locked
                      ? "border-transparent bg-transparent text-[#6D727D] opacity-55"
                      : "border-transparent bg-transparent text-[#9BA0AA] hover:border-[#1C1E24] hover:bg-[#12141A] hover:text-[#F5F5F2]"
                } disabled:cursor-not-allowed`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition ${
                      active
                        ? "border-[#E8FF47]/40 bg-[#E8FF47] text-[#090A0D]"
                        : "border-[#272A33] bg-[#12141A] text-[#9BA0AA] group-hover:text-[#F5F5F2]"
                    }`}
                  >
                    {locked ? <Lock className="h-3.5 w-3.5" /> : (SCENARIO_ICONS[s.id] ?? <Briefcase className="h-3.5 w-3.5" />)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[13px] font-semibold">{s.title}</span>
                      <span className="rounded border border-[#272A33] px-1 text-[9px] text-[#9BA0AA]">
                        L{lvl}
                      </span>
                    </div>
                    <div className="truncate text-[11px] capitalize text-[#6D727D]">
                      {s.seller_name} · {s.direction === "earn_more" ? "Earn" : "Pay less"}
                    </div>
                  </div>
                </div>
                <span className="font-mono-num shrink-0 text-xs font-semibold text-[#D4D6DC]">
                  ₹{s.opening_price.toLocaleString("en-IN")}
                </span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-[#1C1E24] p-3">
          <button
            type="button"
            disabled={busy}
            onClick={onOpenCreate}
            className={`flex w-full items-center justify-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition ${
              isCustomActive
                ? "border-[#E8FF47] bg-[#E8FF47] text-[#090A0D]"
                : "border-[#272A33] bg-[#12141A] text-[#F5F5F2] hover:border-[#E8FF47]/60 hover:text-[#E8FF47]"
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            Create Your Own Scenario
          </button>

          {progress.savedScenarios.length > 0 && (
            <div className="space-y-1 pt-1">
              <div className="flex items-center gap-1 px-1 text-[10px] font-semibold uppercase tracking-wider text-[#6D727D]">
                <Bookmark className="h-3 w-3" />
                Saved Custom ({progress.savedScenarios.length})
              </div>
              {progress.savedScenarios.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={busy}
                  onClick={() => onLaunchSaved(item)}
                  className="flex w-full items-center justify-between rounded-lg border border-[#1C1E24] bg-[#090A0D] px-2.5 py-1.5 text-left text-[11px] text-[#D4D6DC] hover:border-[#E8FF47]/50"
                >
                  <span className="truncate font-medium">{item.config.title}</span>
                  <span className="font-mono-num shrink-0 text-[#9BA0AA]">
                    ₹{item.config.opening_price.toLocaleString("en-IN")}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Browser Progress, Streak & Mistake Drill */}
        <div
          role="region"
          aria-label="Your progress"
          className="border-t border-[#1C1E24] px-4 py-3.5"
        >
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#F5F5F2]">
              <TrendingUp className="h-3.5 w-3.5 text-[#E8FF47]" />
              Progress
              {progress.streakDays > 0 && (
                <span className="flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 font-mono-num text-[10px] text-amber-300">
                  <Flame className="h-2.5 w-2.5" />
                  {progress.streakDays}d
                </span>
              )}
            </span>
            {(progress.totalRounds > 0 || progress.topMistake) && (
              <button
                type="button"
                onClick={onClearProgress}
                className="text-[11px] text-[#6D727D] hover:text-[#D4D6DC]"
              >
                Clear
              </button>
            )}
          </div>

          {progress.totalRounds === 0 && !progress.topMistake ? (
            <p className="mt-2 text-[11px] leading-relaxed text-[#6D727D]">
              Recent scores, streaks, badges, and your top mistake save automatically in this browser.
            </p>
          ) : (
            <div className="mt-2.5 space-y-2.5">
              {progress.totalRounds > 0 && (
                <>
                  <div className="flex items-baseline justify-between text-xs">
                    <div>
                      <span className="text-[#9BA0AA]">Latest </span>
                      <strong className="font-mono-num text-[#F5F5F2]">
                        {progress.latestScore}/100
                      </strong>
                      {progress.scoreDelta !== null && (
                        <span
                          className={`font-mono-num ml-1.5 text-[11px] font-semibold ${
                            progress.scoreDelta > 0
                              ? "text-emerald-400"
                              : progress.scoreDelta < 0
                                ? "text-amber-300"
                                : "text-[#9BA0AA]"
                          }`}
                        >
                          {progress.scoreDelta > 0
                            ? `+${progress.scoreDelta}`
                            : progress.scoreDelta}
                        </span>
                      )}
                    </div>
                    <span className="font-mono-num text-[11px] text-[#9BA0AA]">
                      Best {progress.bestScore} · {progress.xp} XP
                    </span>
                  </div>

                  <div
                    aria-label="Recent round scores"
                    className="flex h-7 items-end gap-1 rounded-lg border border-[#1C1E24] bg-[#090A0D] px-2 py-1.5"
                  >
                    {progress.recentRounds.map((r) => (
                      <div
                        key={r.id}
                        title={`${r.scenarioTitle}: ${r.score}/100${r.unranked ? " (Unranked)" : ""}`}
                        className="flex-1 rounded-sm transition-all"
                        style={{
                          height: `${Math.max(18, r.score)}%`,
                          backgroundColor: r.unranked
                            ? "#F59E0B"
                            : r.status === "deal"
                              ? "#E8FF47"
                              : "#4B5563",
                        }}
                      />
                    ))}
                  </div>
                </>
              )}

              {progress.topMistake && (
                <div className="space-y-1.5 rounded-lg border border-amber-400/25 bg-amber-500/10 p-2.5 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1.5 text-amber-200">
                      <AlertTriangle className="h-3 w-3 shrink-0 text-amber-300" />
                      <span className="truncate">{progress.topMistake.label}</span>
                    </span>
                    <span className="font-mono-num shrink-0 font-semibold text-amber-300">
                      {progress.topMistake.count}×
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onStartDrill(progress.topMistake!.type)}
                    className="flex w-full items-center justify-center gap-1 rounded-md border border-amber-400/35 bg-[#090A0D] py-1 text-[10px] font-semibold text-amber-200 hover:border-[#E8FF47] hover:text-[#E8FF47]"
                  >
                    <Zap className="h-3 w-3" />
                    Drill this mistake
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="border-t border-[#1C1E24] p-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          Engine-locked pricing
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-[#9BA0AA]">
          Python controls every counter-price and game rule. Secret limits stay hidden from AI prompts.
        </p>
      </div>
    </aside>
  );
}
