"use client";

import { useState } from "react";
import { RotateCcw, Sparkles, Trophy, XCircle } from "lucide-react";
import type { ReportCard as ReportCardType, Scenario, TurnEntry } from "@/lib/types";
import { MOOD_THEME } from "./MoodOrb";

function formatMove(move: TurnEntry["move"]): string {
  const parts: string[] = [];
  if (move.rude) parts.push("rude");
  if (move.accept) parts.push("accept");
  if (move.walk_away) parts.push("walk away");
  if (move.reason) parts.push(`reason: ${move.reason}`);
  if (move.offer !== null && move.offer !== undefined) {
    parts.push(`offer: ₹${Number(move.offer).toLocaleString("en-IN")}`);
  }
  return parts.length ? parts.join(", ") : "counter";
}

export function ReportCard({
  scenario,
  report,
  history,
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
            ? "border-emerald-400/40 bg-[radial-gradient(circle_at_85%_15%,rgba(16,185,129,0.20),rgba(19,20,26,0.94)_70%)]"
            : "border-red-400/40 bg-[radial-gradient(circle_at_85%_15%,rgba(239,68,68,0.20),rgba(19,20,26,0.94)_70%)]"
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="font-mono-num flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-zinc-300">
            {isDeal ? <Trophy className="h-3.5 w-3.5 text-emerald-400" /> : <XCircle className="h-3.5 w-3.5 text-red-400" />}
            {isDeal ? "Deal Sealed" : "Walked Away — No Deal"}
          </span>
          <span className="text-xs text-zinc-400">{scenario.title}</span>
        </div>

        <div className="mt-3 flex items-end justify-between">
          <div>
            <p className="text-xs text-zinc-400">Secret seller limit unlocked</p>
            <p className="font-mono-num mt-1 text-xs text-zinc-300">
              Price {report.base_score}/70 · Politeness +{report.politeness_bonus}/30
            </p>
          </div>
          <div className="font-mono-num text-4xl font-bold tracking-tight text-white">
            {report.score}
            <span className="text-base font-medium text-zinc-400">/100</span>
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
        <div className="rounded-xl border border-amber-400/25 bg-amber-500/[0.07] p-3">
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

      {history.length > 0 && (
        <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-3.5">
          <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Turn-by-turn breakdown
          </div>
          <div className="space-y-2">
            {history.map((item, i) => {
              const moodMeta = MOOD_THEME[item.state.mood] ?? MOOD_THEME.friendly;
              return (
                <div
                  key={i}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-black/35 px-3 py-2 text-xs"
                >
                  <div className="min-w-0 truncate text-zinc-200">
                    <span className="font-mono-num mr-1.5 text-zinc-500">#{i + 1}</span>
                    {formatMove(item.move)}
                  </div>
                  <div className="font-mono-num shrink-0 text-zinc-100">
                    ₹{item.state.price.toLocaleString("en-IN")} ·{" "}
                    <span style={{ color: moodMeta.accent }}>{moodMeta.label}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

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
