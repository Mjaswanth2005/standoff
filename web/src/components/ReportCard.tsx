"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  MessageSquareQuote,
  RotateCcw,
  Share2,
  Smartphone,
  Sparkles,
  Target,
  Trophy,
  XCircle,
} from "lucide-react";
import type { ReportCard as ReportCardType, Scenario, TurnEntry } from "@/lib/types";

export function ReportCard({
  scenario,
  report,
  onSaveScore,
  onPlayAgain,
  onShareChallenge,
}: {
  scenario: Scenario;
  report: ReportCardType;
  history: TurnEntry[];
  onSaveScore: (nickname: string) => Promise<void>;
  onPlayAgain: () => void;
  onShareChallenge: (nickname: string, score: number) => Promise<void>;
}) {
  const [nickname, setNickname] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [copiedCard, setCopiedCard] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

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

  const copyTakeaway = async () => {
    if (!report.takeaway) return;
    const t = report.takeaway;
    const text = [
      `Standoff Take-Away: ${t.title} (${t.seller_name})`,
      `• Opening offer: ₹${t.opening_offer.toLocaleString("en-IN")}`,
      `• Reason 1: ${t.reasons[0]}`,
      `• Reason 2: ${t.reasons[1]}`,
      `• Walk-away price: ₹${t.walk_away_price.toLocaleString("en-IN")}`,
    ].join("\n");
    await navigator.clipboard.writeText(text).catch(() => undefined);
    setCopiedCard(true);
    setTimeout(() => setCopiedCard(false), 2000);
  };

  const shareChallenge = async () => {
    await onShareChallenge(nickname.trim() || "Friend", report.score);
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2000);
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

          <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
            <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64">
              <circle cx="32" cy="32" r={radius} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="5" />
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
            <span className="font-mono-num absolute text-base font-bold text-white">{report.score}</span>
          </div>
        </div>
      </div>

      {/* Custom Target Score Banner */}
      {report.target_eval && (
        <div
          className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs ${
            report.target_eval.hit
              ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-200"
              : "border-amber-400/35 bg-amber-500/10 text-amber-200"
          }`}
        >
          <span className="flex items-center gap-2 font-medium">
            <Target className="h-4 w-4 shrink-0" />
            Your target ₹{report.target_eval.target_price.toLocaleString("en-IN")}:{" "}
            <strong>{report.target_eval.hit ? "Target Hit!" : "Missed target"}</strong>
          </span>
          <span className="font-mono-num font-bold">{report.target_eval.score}/100</span>
        </div>
      )}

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

      {/* Post-Round Coach Card */}
      {report.coach && report.coach.weakest_quote && (
        <div className="rounded-2xl border border-violet-400/30 bg-violet-500/[0.07] p-4 text-xs">
          <div className="flex items-center gap-1.5 font-mono-num text-[11px] font-semibold uppercase tracking-wider text-violet-300">
            <MessageSquareQuote className="h-3.5 w-3.5" />
            Coach · Turn #{report.coach.turn} Weakest Line
          </div>
          <p className="mt-2 rounded-lg border border-white/10 bg-black/35 px-3 py-2 text-zinc-300 italic">
            &ldquo;{report.coach.weakest_quote}&rdquo;
          </p>
          <p className="mt-2 text-zinc-300">{report.coach.why_weak}</p>
          <div className="mt-2.5 rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-emerald-100">
            <span className="font-mono-num mr-1.5 text-[10px] font-bold uppercase text-emerald-300">
              Say instead:
            </span>
            {report.coach.say_instead}
          </div>
        </div>
      )}

      {/* Take-Away Cheat Sheet for Phone */}
      {report.takeaway && (
        <div className="rounded-2xl border border-white/12 bg-white/[0.03] p-4 text-xs">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-mono-num text-[11px] font-semibold uppercase tracking-wider text-zinc-300">
              <Smartphone className="h-3.5 w-3.5 text-[#FB923C]" />
              Phone Take-Away Card
            </span>
            <button
              type="button"
              onClick={copyTakeaway}
              className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-white/[0.1]"
            >
              {copiedCard ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              {copiedCard ? "Copied" : "Copy"}
            </button>
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-white/[0.07] bg-black/35 p-2.5">
              <div className="text-[10px] uppercase text-zinc-400">Open With</div>
              <div className="font-mono-num mt-0.5 text-sm font-bold text-white">
                ₹{report.takeaway.opening_offer.toLocaleString("en-IN")}
              </div>
            </div>
            <div className="rounded-lg border border-white/[0.07] bg-black/35 p-2.5">
              <div className="text-[10px] uppercase text-zinc-400">Walk Away At</div>
              <div className="font-mono-num mt-0.5 text-sm font-bold text-amber-300">
                ₹{report.takeaway.walk_away_price.toLocaleString("en-IN")}
              </div>
            </div>
          </div>
          <ul className="mt-2.5 space-y-1 text-zinc-300">
            {report.takeaway.reasons.map((r, i) => (
              <li key={i} className="flex items-start gap-1.5">
                <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-sky-300" />
                <span>{r}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex gap-2">
        <input
          type="text"
          maxLength={40}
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

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={shareChallenge}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-sky-400/30 bg-sky-500/10 py-2.5 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/20"
        >
          {copiedShare ? <Check className="h-3.5 w-3.5" /> : <Share2 className="h-3.5 w-3.5" />}
          {copiedShare ? "Link Copied!" : "Challenge Friend"}
        </button>
        <button
          type="button"
          onClick={onPlayAgain}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] py-2.5 text-xs font-medium text-zinc-100 transition hover:bg-white/[0.08]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Play Again
        </button>
      </div>
    </div>
  );
}
