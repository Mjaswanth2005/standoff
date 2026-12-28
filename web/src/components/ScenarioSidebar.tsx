"use client";

import {
  AlertTriangle,
  Briefcase,
  Car,
  Home,
  Plus,
  ShieldCheck,
  ShoppingBag,
  TrendingUp,
  Wrench,
} from "lucide-react";
import type { ProgressSummary } from "@/lib/progress";
import type { Scenario } from "@/lib/types";

const SCENARIO_ICONS: Record<string, React.ReactNode> = {
  scooter: <Wrench className="h-4 w-4" />,
  auto_fare: <Car className="h-4 w-4" />,
  market_jacket: <ShoppingBag className="h-4 w-4" />,
  house_rent: <Home className="h-4 w-4" />,
  first_job_salary: <Briefcase className="h-4 w-4" />,
};

export function ScenarioSidebar({
  scenarios,
  selectedId,
  isCustomActive,
  busy,
  progress,
  onSelect,
  onOpenCreate,
  onClearProgress,
}: {
  scenarios: Scenario[];
  selectedId: string;
  isCustomActive: boolean;
  busy: boolean;
  progress: ProgressSummary;
  onSelect: (id: string) => void;
  onOpenCreate: () => void;
  onClearProgress: () => void;
}) {
  return (
    <aside className="flex h-full flex-col justify-between bg-[#0D0E12]">
      <div>
        <div className="flex items-center justify-between border-b border-[#1C1E24] px-5 py-3.5">
          <h2 className="text-xs font-semibold text-[#F5F5F2]">Arenas</h2>
          <span className="font-mono-num text-xs text-[#6D727D]">{scenarios.length} presets</span>
        </div>

        <nav aria-label="Bargaining arenas" className="space-y-1 p-3">
          {scenarios.map((s) => {
            const active = !isCustomActive && s.id === selectedId;
            return (
              <button
                key={s.id}
                type="button"
                disabled={busy}
                onClick={() => onSelect(s.id)}
                className={`group flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
                  active
                    ? "border-[#272A33] bg-[#16181F] text-[#F5F5F2]"
                    : "border-transparent bg-transparent text-[#9BA0AA] hover:border-[#1C1E24] hover:bg-[#12141A] hover:text-[#F5F5F2]"
                } disabled:opacity-60`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition ${
                      active
                        ? "border-[#E8FF47]/40 bg-[#E8FF47] text-[#090A0D]"
                        : "border-[#272A33] bg-[#12141A] text-[#9BA0AA] group-hover:text-[#F5F5F2]"
                    }`}
                  >
                    {SCENARIO_ICONS[s.id] ?? <Briefcase className="h-3.5 w-3.5" />}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-semibold">{s.title}</div>
                    <div className="truncate text-[11px] capitalize text-[#6D727D]">
                      {s.seller_name} · {s.direction === "earn_more" ? "Earn more" : "Pay less"}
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

        <div className="border-t border-[#1C1E24] p-3">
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
        </div>

        {/* Browser Progress History */}
        <div
          role="region"
          aria-label="Your progress"
          className="border-t border-[#1C1E24] px-4 py-3.5"
        >
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#F5F5F2]">
              <TrendingUp className="h-3.5 w-3.5 text-[#E8FF47]" />
              Your progress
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
              Recent scores and your most frequent mistake save automatically in this browser.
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
                      Best {progress.bestScore}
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
                <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-400/25 bg-amber-500/10 px-2.5 py-1.5 text-[11px]">
                  <span className="flex min-w-0 items-center gap-1.5 text-amber-200">
                    <AlertTriangle className="h-3 w-3 shrink-0 text-amber-300" />
                    <span className="truncate">{progress.topMistake.label}</span>
                  </span>
                  <span className="font-mono-num shrink-0 font-semibold text-amber-300">
                    {progress.topMistake.count}×
                  </span>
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
        <p className="mt-2.5 text-[11px] text-[#6D727D]">
          Saaras v4 · Sarvam Prism · Sarvam 105B · Bulbul v4
        </p>
      </div>
    </aside>
  );
}
