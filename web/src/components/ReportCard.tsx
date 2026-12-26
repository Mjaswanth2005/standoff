"use client";

import { useState } from "react";
import { RotateCcw, Sparkles, Trophy, XCircle } from "lucide-react";
import type { ReportCard as ReportCardType, Scenario, TurnEntry } from "@/lib/types";

export function ReportCard({
  scenario,
  report,
  onSaveScore,
  onPlayAgain,
}: {
  scenario: Scenario;
  report: ReportCardType;
  history: TurnEntry[];
  onSaveScore: (nickname: string) => Promise<void>;
  onPlayAgain: () => void;
}) {
  const [nickname, setNickname] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const isDeal = report.status === "deal";
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - Math.min(100, Math.max(0, report.score)) / 100);

  const handleSave = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      await onSaveScore(nickname);
      setSaved(true);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to save score");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div
        className={`rounded-2xl border p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] ${
          isDeal
            ? "border-emerald-400/40 bg-[radial-gradient(circle_at_85%_15%,rgba(16,185,129,0.22),rgba(17,18,24,0.94)_70%)]"
            : "border-red-400/40 bg-[radial-gradient(circle_at_85%_15%,rgba(239,68,68,0.22),rgba(17,18,24,0.94)_70%)]"
        }`}
      >
        <div className="flex items-center justify-between">
          <div>
            <span className="font-mono-num flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-zinc-200">
              {isDeal ? (
                <Trophy className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <XCircle className="h-3.5 w-3.5 text-red-400" />
              )}
              {isDeal ? "Deal Sealed" : "Walked Away — No Deal"}
            </span>
            <p className="mt-1 text-xs text-zinc-400">{scenario.title} · Secret limit unlocked</p>
            <p className="font-mono-num mt-2 text-xs text-zinc-300">
              Price {report.base_score}/70 · Politeness +{report.politeness_bonus}/30
            </p>
          </div>

          {/* Radial Score Gauge */}
          <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
            <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64">
              <circle
                cx="32"
                cy="32"
                r={radius}
                fill="none"
                stroke="rgba(255,255,255,0.1)"
                strokeWidth="5"
              />
              <circle
                cx="32"
                cy="32"
                r={radius}
                fill="none"
                stroke={isDeal ? "#10B981" : "#EF4444"}
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={offset}
              />
            </svg>
            <span className="font-mono-num absolute text-base font-bold text-white">
              {report.score}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">Opening</div>
          <div className="font-mono-num mt-1 text-base font-bold text-white">
            ₹{report.opening_price.toLocaleString("en-IN")}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">Final</div>
          <div className="font-mono-num mt-1 text-base font-bold text-white">
            ₹{report.final_price.toLocaleString("en-IN")}
          </div>
        </div>
        <div className="rounded-xl border border-amber-400/30 bg-amber-500/[0.08] p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">Secret Limit</div>
          <div className="font-mono-num mt-1 text-base font-bold text-amber-300">
            ₹{report.limit.toLocaleString("en-IN")}
          </div>
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-sky-400/25 bg-sky-500/10 p-3.5 text-sm text-sky-100">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
        <span>{report.tip}</span>
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          placeholder="Your nickname"
          disabled={saved}
          className="flex-1 rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#F2542D] focus:outline-none"
        />
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || saved}
          className="rounded-xl bg-gradient-to-r from-[#F2542D] to-[#EA580C] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(242,84,45,0.3)] transition hover:brightness-110 disabled:opacity-50"
        >
          {saved ? "Saved" : saving ? "Saving..." : "Save score"}
        </button>
      </div>
      {saveError && <p className="text-xs text-red-400">{saveError}</p>}

      <button
        type="button"
        onClick={onPlayAgain}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] py-2.5 text-sm font-medium text-zinc-100 transition hover:bg-white/[0.08]"
      >
        <RotateCcw className="h-4 w-4" />
        Play Another Round
      </button>
    </div>
  );
}
