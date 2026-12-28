"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Copy,
  MessageSquareQuote,
  RotateCcw,
  Share2,
  Smartphone,
  Target,
  Trophy,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import { AudioPlayer } from "@/components/AudioPlayer";
import type { ReportCard as ReportCardType, Scenario, TurnEntry } from "@/lib/types";

export function ReportCard({
  scenario,
  report,
  coachVoiceEnabled = true,
  canRetryLastTurn = false,
  retrying = false,
  onSaveScore,
  onPlayAgain,
  onRetryLastTurn,
  onShareChallenge,
}: {
  scenario: Scenario;
  report: ReportCardType;
  history: TurnEntry[];
  coachVoiceEnabled?: boolean;
  canRetryLastTurn?: boolean;
  retrying?: boolean;
  onSaveScore: (nickname: string) => Promise<void>;
  onPlayAgain: () => void;
  onRetryLastTurn?: (suggestedLine?: string) => void;
  onShareChallenge: (nickname: string, score: number) => Promise<void>;
}) {
  const [nickname, setNickname] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [copiedCard, setCopiedCard] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [speakingCoach, setSpeakingCoach] = useState(false);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const speakReportCoach = () => {
    if (!report.coach || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (speakingCoach) {
      window.speechSynthesis.cancel();
      setSpeakingCoach(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(
      `${report.coach.why_weak} Next time try: ${report.coach.say_instead}`
    );
    utter.rate = 1.02;
    utter.onend = () => setSpeakingCoach(false);
    utter.onerror = () => setSpeakingCoach(false);
    setSpeakingCoach(true);
    window.speechSynthesis.speak(utter);
  };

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

  const copyTakeaway = async () => {
    if (!report.takeaway) return;
    const t = report.takeaway;
    const text = [
      `Standoff Take-Away: ${t.title} (${t.seller_name})`,
      `- Opening offer: ₹${t.opening_offer.toLocaleString("en-IN")}`,
      `- Reason 1: ${t.reasons[0]}`,
      `- Reason 2: ${t.reasons[1]}`,
      `- Walk-away price: ₹${t.walk_away_price.toLocaleString("en-IN")}`,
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
    <div className="space-y-3">
      {/* Outcome Header Plate anchored by MengTo 3D contour sculpture */}
      <div
        className={`relative overflow-hidden rounded-2xl border p-4 ${
          isDeal ? "border-emerald-400/35 bg-[#12141A]" : "border-red-400/35 bg-[#12141A]"
        }`}
      >
        <img
          src="/images/standoff-contour-plate.jpg"
          alt=""
          width={1344}
          height={756}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-30 mix-blend-screen"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#090A0D]/90 via-[#090A0D]/65 to-[#090A0D]/40" />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#F5F5F2]">
              {isDeal ? (
                <Trophy className="h-4 w-4 text-emerald-400" />
              ) : (
                <XCircle className="h-4 w-4 text-red-400" />
              )}
              <span>{isDeal ? "Deal Sealed" : "Walked Away: No Deal"}</span>
              {report.unranked && (
                <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
                  Unranked · Retried
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-[#9BA0AA]">
              {scenario.title} · Secret limit unlocked
            </p>
            <p className="font-mono-num mt-2 text-xs text-[#D4D6DC]">
              Price {report.base_score}/70 · Politeness +{report.politeness_bonus}/30
            </p>
          </div>

          <div className="text-right">
            <div className="text-xs text-[#9BA0AA]">Overall score</div>
            <div className="font-display font-mono-num text-3xl font-bold text-[#F5F5F2]">
              {report.score}
              <span className="text-base font-normal text-[#9BA0AA]">/100</span>
            </div>
          </div>
        </div>
      </div>

      {/* Balanced 2-Column Outcome Breakdown (keeps Take-Away & Play Again visible cleanly) */}
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <div className="space-y-2.5">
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
                Target ₹{report.target_eval.target_price.toLocaleString("en-IN")}:{" "}
                <strong>{report.target_eval.hit ? "Target Hit" : "Missed target"}</strong>
              </span>
              <span className="font-mono-num font-bold">{report.target_eval.score}/100</span>
            </div>
          )}

          {/* Un-nested 3-column hairline financial summary */}
          <div className="grid grid-cols-3 divide-x divide-[#1C1E24] rounded-xl border border-[#1C1E24] bg-[#12141A]">
            <div className="p-3">
              <div className="text-[11px] text-[#9BA0AA]">Opening</div>
              <div className="font-mono-num mt-0.5 text-sm font-bold text-[#F5F5F2]">
                ₹{report.opening_price.toLocaleString("en-IN")}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11px] text-[#9BA0AA]">Final</div>
              <div className="font-mono-num mt-0.5 text-sm font-bold text-[#F5F5F2]">
                ₹{report.final_price.toLocaleString("en-IN")}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11px] text-amber-300">Secret limit</div>
              <div className="font-mono-num mt-0.5 text-sm font-bold text-amber-300">
                ₹{report.limit.toLocaleString("en-IN")}
              </div>
            </div>
          </div>

          {report.unranked ? (
            <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
              Retried practice round — marked <strong>unranked</strong> (excluded from ranked leaderboard, saved to local progress).
            </div>
          ) : (
            <>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={40}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="Your nickname"
                  disabled={saved}
                  className="flex-1 rounded-xl border border-[#272A33] bg-[#090A0D] px-3.5 py-2 text-sm text-[#F5F5F2] placeholder:text-[#6D727D] focus:border-[#E8FF47] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving || saved}
                  className="rounded-xl border border-[#272A33] bg-[#16181F] px-4 py-2 text-xs font-semibold text-[#F5F5F2] transition hover:border-[#F5F5F2]/30 disabled:opacity-50"
                >
                  {saved ? "Saved" : saving ? "Saving..." : "Save score"}
                </button>
              </div>
              {saveError && <p className="text-xs text-red-400">{saveError}</p>}
            </>
          )}

          <div className="grid grid-cols-2 gap-2">
            {canRetryLastTurn && onRetryLastTurn && (
              <button
                type="button"
                disabled={retrying}
                onClick={() => onRetryLastTurn(report.coach?.say_instead)}
                className="col-span-2 flex items-center justify-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 py-2.5 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25 disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {retrying ? "Rewinding..." : "Retry last turn (Unranked)"}
              </button>
            )}
            <button
              type="button"
              onClick={shareChallenge}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-[#272A33] bg-[#12141A] py-2.5 text-xs font-semibold text-[#F5F5F2] transition hover:border-[#F5F5F2]/30"
            >
              {copiedShare ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Share2 className="h-3.5 w-3.5" />
              )}
              {copiedShare ? "Link Copied" : "Challenge Friend"}
            </button>
            <button
              type="button"
              onClick={onPlayAgain}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-[#E8FF47] py-2.5 text-xs font-bold text-[#090A0D] transition hover:brightness-95"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Play Again
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          {report.coach && report.coach.weakest_quote && (
            <div className="rounded-xl border border-[#272A33] bg-[#12141A] p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-sky-300">
                  <MessageSquareQuote className="h-3.5 w-3.5" />
                  Coaching feedback (Turn {report.coach.turn})
                </div>
                {!report.coach.audio_url && (
                  <button
                    type="button"
                    onClick={speakReportCoach}
                    className="flex items-center gap-1 rounded-lg border border-[#272A33] bg-[#090A0D] px-2 py-1 text-[11px] text-sky-200 hover:border-sky-400/40"
                  >
                    {speakingCoach ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                    {speakingCoach ? "Stop" : "Hear Coach"}
                  </button>
                )}
              </div>
              <p className="mt-1.5 text-[#D4D6DC] italic">
                &ldquo;{report.coach.weakest_quote}&rdquo;
              </p>
              <p className="mt-1 leading-relaxed text-[#9BA0AA]">{report.coach.why_weak}</p>
              <p className="mt-2 rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1.5 text-emerald-100">
                <strong className="mr-1.5 text-emerald-300">Say instead:</strong>
                {report.coach.say_instead}
              </p>
              {report.coach.audio_url && (
                <AudioPlayer
                  src={report.coach.audio_url}
                  accent="#38BDF8"
                  autoPlay={coachVoiceEnabled}
                  forcePause={!coachVoiceEnabled}
                />
              )}
            </div>
          )}

          {report.takeaway && (
            <div className="rounded-xl border border-[#272A33] bg-[#12141A] p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-semibold text-[#F5F5F2]">
                  <Smartphone className="h-3.5 w-3.5 text-[#E8FF47]" />
                  Phone Take-Away Card
                </span>
                <button
                  type="button"
                  onClick={copyTakeaway}
                  className="flex items-center gap-1 rounded-lg border border-[#272A33] bg-[#090A0D] px-2.5 py-1 text-[11px] text-[#D4D6DC] hover:text-white"
                >
                  {copiedCard ? (
                    <Check className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  {copiedCard ? "Copied" : "Copy"}
                </button>
              </div>
              <div className="mt-2.5 flex items-center justify-between border-y border-[#1C1E24] py-2">
                <div>
                  <span className="text-[#9BA0AA]">Open with </span>
                  <strong className="font-mono-num text-[#F5F5F2]">
                    ₹{report.takeaway.opening_offer.toLocaleString("en-IN")}
                  </strong>
                </div>
                <div>
                  <span className="text-[#9BA0AA]">Walk away </span>
                  <strong className="font-mono-num text-amber-300">
                    ₹{report.takeaway.walk_away_price.toLocaleString("en-IN")}
                  </strong>
                </div>
              </div>
              <ul className="mt-2 space-y-1 text-[#9BA0AA]">
                {report.takeaway.reasons.map((r, i) => (
                  <li key={i}>• {r}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
