"use client";

import { useEffect, useState } from "react";
import {
  Award,
  Check,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  MessageSquareQuote,
  Play,
  RotateCcw,
  Share2,
  Shield,
  Smartphone,
  Target,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import { AudioPlayer } from "@/components/AudioPlayer";
import type { ReportCard as ReportCardType, Scenario, TurnEntry } from "@/lib/types";

export function ReportCard({
  scenario,
  report,
  history,
  coachVoiceEnabled = true,
  canRetryLastTurn = false,
  retrying = false,
  friendChallenge = null,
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
  friendChallenge?: { name: string; score: number; price?: number | null } | null;
  onSaveScore: (nickname: string) => Promise<void>;
  onPlayAgain: () => void;
  onRetryLastTurn?: (suggestedLine?: string) => void;
  onShareChallenge: (nickname: string, score: number, finalPrice: number) => Promise<void>;
}) {
  const [nickname, setNickname] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [copiedCard, setCopiedCard] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [copiedPng, setCopiedPng] = useState(false);
  const [speakingCoach, setSpeakingCoach] = useState(false);
  const [replaySrc, setReplaySrc] = useState<string | null>(null);
  const [replayFallbackText, setReplayFallbackText] = useState<string>("");
  const [replayKey, setReplayKey] = useState(0);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const speakText = (text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.02;
    utter.onend = () => setSpeakingCoach(false);
    utter.onerror = () => setSpeakingCoach(false);
    setSpeakingCoach(true);
    window.speechSynthesis.speak(utter);
  };

  const speakReportCoach = () => {
    if (!report.coach || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (speakingCoach) {
      window.speechSynthesis.cancel();
      setSpeakingCoach(false);
      return;
    }
    speakText(`${report.coach.why_weak} Next time try: ${report.coach.say_instead}`);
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
    await onShareChallenge(nickname.trim() || "Friend", report.score, report.final_price);
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2000);
  };

  const buildScoreCardCanvas = (): HTMLCanvasElement => {
    const canvas = document.createElement("canvas");
    canvas.width = 960;
    canvas.height = 540;
    const ctx = canvas.getContext("2d");
    if (!ctx) return canvas;

    ctx.fillStyle = "#090A0D";
    ctx.fillRect(0, 0, 960, 540);
    ctx.strokeStyle = "#272A33";
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 24, 912, 492);

    ctx.fillStyle = "#E8FF47";
    ctx.font = "bold 20px sans-serif";
    ctx.fillText("STANDOFF · BARGAINING SCORE CARD", 60, 82);

    ctx.fillStyle = "#F5F5F2";
    ctx.font = "bold 40px sans-serif";
    ctx.fillText(`${scenario.title} (${isDeal ? "DEAL SEALED" : "NO DEAL"})`, 60, 140);

    ctx.fillStyle = "#9BA0AA";
    ctx.font = "22px sans-serif";
    ctx.fillText(
      `Opening ₹${report.opening_price.toLocaleString("en-IN")}  →  Final ₹${report.final_price.toLocaleString("en-IN")}  ·  Limit ₹${report.limit.toLocaleString("en-IN")}`,
      60,
      188
    );

    ctx.fillStyle = isDeal ? "#34D399" : "#F87171";
    ctx.font = "bold 96px sans-serif";
    ctx.fillText(`${report.score}/100`, 60, 315);

    if (report.skills) {
      ctx.fillStyle = "#D4D6DC";
      ctx.font = "20px sans-serif";
      const s = report.skills;
      ctx.fillText(
        `Skills — Opening ${s.opening}% · Reasons ${s.reasons}% · Tone ${s.tone}% · Walk-Away ${s.walking_away}%`,
        60,
        380
      );
    }

    ctx.fillStyle = "#9BA0AA";
    ctx.font = "18px sans-serif";
    ctx.fillText(`Player: ${nickname.trim() || "Challenger"}  ·  Built on Sarvam AI`, 60, 468);
    return canvas;
  };

  const downloadScoreCardPng = () => {
    const canvas = buildScoreCardCanvas();
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `standoff-${scenario.id}-score-${report.score}.png`;
    a.click();
  };

  const copyScoreCardPng = async () => {
    const canvas = buildScoreCardCanvas();
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      try {
        if ("ClipboardItem" in window && navigator.clipboard?.write) {
          await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
          setCopiedPng(true);
          setTimeout(() => setCopiedPng(false), 2000);
          return;
        }
      } catch {
        // Fallback to download when browser clipboard rejects PNG
      }
      downloadScoreCardPng();
    }, "image/png");
  };

  const downloadConversation = (format: "txt" | "json") => {
    const payload = {
      scenario: scenario.title,
      seller: scenario.seller_name,
      opening_price: report.opening_price,
      final_price: report.final_price,
      score: report.score,
      status: report.status,
      concessions: report.concessions ?? [],
      backup_option: report.backup_option ?? "",
      turns: history.map((h, i) => ({
        turn: i + 1,
        player: h.player_text,
        seller: h.seller_line,
        price: h.state.price,
        mood: h.state.mood,
      })),
    };
    const content =
      format === "json"
        ? JSON.stringify(payload, null, 2)
        : [
            `Standoff Conversation — ${scenario.title} (${scenario.seller_name})`,
            `Opening: ₹${report.opening_price} | Final: ₹${report.final_price} | Score: ${report.score}/100`,
            "",
            ...history.flatMap((h, i) => [
              `Turn ${i + 1}:`,
              `  You: ${h.player_text}`,
              `  ${scenario.seller_name}: ${h.seller_line} [₹${h.state.price} · ${h.state.mood}]`,
            ]),
          ].join("\n");

    const blob = new Blob([content], {
      type: format === "json" ? "application/json" : "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `standoff-${scenario.id}-transcript.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3">
      {/* Outcome Header Plate */}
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

      {/* Two-Player Comparison */}
      {friendChallenge && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-400/35 bg-sky-500/10 px-4 py-2.5 text-xs">
          <span className="flex items-center gap-2 font-semibold text-sky-200">
            <Users className="h-4 w-4" />
            Head-to-Head vs {friendChallenge.name}
          </span>
          <div className="font-mono-num flex items-center gap-4 text-[#F5F5F2]">
            <span>
              You: <strong>{report.score}/100</strong> (₹{report.final_price.toLocaleString("en-IN")})
            </span>
            <span>
              {friendChallenge.name}: <strong>{friendChallenge.score}/100</strong>
              {friendChallenge.price ? ` (₹${friendChallenge.price.toLocaleString("en-IN")})` : ""}
            </span>
            <span className="font-bold text-[#E8FF47]">
              {report.score >= friendChallenge.score ? "You Won!" : "Close Try!"}
            </span>
          </div>
        </div>
      )}

      {/* 2-Column Outcome Breakdown */}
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

          {/* 3-Column Price Strip */}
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

          {/* 4-Skill Score Matrix */}
          {report.skills && (
            <div className="rounded-xl border border-[#1C1E24] bg-[#12141A] p-3 text-xs">
              <div className="mb-2 flex items-center gap-1.5 font-semibold text-[#F5F5F2]">
                <Award className="h-3.5 w-3.5 text-[#E8FF47]" />
                Skill Scores
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                {(
                  [
                    ["Opening", report.skills.opening],
                    ["Reasons", report.skills.reasons],
                    ["Tone", report.skills.tone],
                    ["Walk-Away", report.skills.walking_away],
                  ] as const
                ).map(([label, val]) => (
                  <div key={label}>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[#9BA0AA]">{label}</span>
                      <span className="font-mono-num font-bold text-[#F5F5F2]">{val}%</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#1C1E24]">
                      <div
                        className="h-full rounded-full bg-[#E8FF47]"
                        style={{ width: `${val}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Non-price perks, speaking summary + BATNA reminder */}
          {(report.concessions?.length ||
            report.backup_option ||
            (report.speaking_summary && report.speaking_summary.spoken_turns > 0)) && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#1C1E24] bg-[#12141A] px-3 py-2 text-[11px]">
              {report.concessions?.map((c) => (
                <span
                  key={c}
                  className="rounded-full border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-0.5 font-semibold capitalize text-emerald-300"
                >
                  +{c}
                </span>
              ))}
              {report.speaking_summary && report.speaking_summary.spoken_turns > 0 && (
                <span className="font-mono-num text-[#D4D6DC]">
                  Delivery: {report.speaking_summary.avg_wpm ? `${report.speaking_summary.avg_wpm} WPM · ` : ""}
                  {report.speaking_summary.filler_count} fillers
                </span>
              )}
              {report.backup_option && (
                <span className="flex items-center gap-1 text-[#9BA0AA]">
                  <Shield className="h-3 w-3 text-[#E8FF47]" />
                  Plan B: {report.backup_option}
                </span>
              )}
            </div>
          )}

          {report.unranked ? (
            <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
              Retried practice round — marked <strong>unranked</strong> (excluded from ranked leaderboard).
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

          {/* Export Score Card PNG & Download Transcript */}
          <div className="grid grid-cols-4 gap-2 text-[11px]">
            <button
              type="button"
              onClick={downloadScoreCardPng}
              className="flex items-center justify-center gap-1 rounded-xl border border-[#272A33] bg-[#090A0D] py-2 font-semibold text-[#D4D6DC] hover:text-white"
            >
              <ImageIcon className="h-3.5 w-3.5 text-[#E8FF47]" />
              PNG
            </button>
            <button
              type="button"
              onClick={copyScoreCardPng}
              className="flex items-center justify-center gap-1 rounded-xl border border-[#272A33] bg-[#090A0D] py-2 font-semibold text-[#D4D6DC] hover:text-white"
            >
              <Copy className="h-3.5 w-3.5 text-[#E8FF47]" />
              {copiedPng ? "Copied" : "Copy IMG"}
            </button>
            <button
              type="button"
              onClick={() => downloadConversation("txt")}
              className="flex items-center justify-center gap-1 rounded-xl border border-[#272A33] bg-[#090A0D] py-2 font-semibold text-[#D4D6DC] hover:text-white"
            >
              <FileText className="h-3.5 w-3.5" />
              .TXT
            </button>
            <button
              type="button"
              onClick={() => downloadConversation("json")}
              className="flex items-center justify-center gap-1 rounded-xl border border-[#272A33] bg-[#090A0D] py-2 font-semibold text-[#D4D6DC] hover:text-white"
            >
              <Download className="h-3.5 w-3.5" />
              .JSON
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

          {/* Turn-by-Turn "What you could have said" & Audio Replay */}
          {report.turn_review && report.turn_review.length > 0 && (
            <div className="rounded-xl border border-[#272A33] bg-[#12141A] p-3.5 text-xs">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-semibold text-[#F5F5F2]">
                  Round Replay &amp; What You Could Have Said
                </span>
                <span className="font-mono-num text-[11px] text-[#9BA0AA]">
                  {report.turn_review.length} turns
                </span>
              </div>
              {replaySrc && (
                <AudioPlayer
                  src={replaySrc}
                  accent="#E8FF47"
                  autoPlay
                  playKey={replayKey}
                  onError={() => {
                    setReplaySrc(null);
                    if (replayFallbackText) speakText(replayFallbackText);
                  }}
                />
              )}
              <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                {report.opening_line && (
                  <div className="rounded-lg border border-[#1C1E24] bg-[#090A0D] p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-num font-semibold text-[#9BA0AA]">
                        Turn 0 · Opening ₹{report.opening_price.toLocaleString("en-IN")}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (report.opening_audio_digest) {
                            setReplayFallbackText(report.opening_line ?? "");
                            setReplaySrc(`/api/audio/${report.opening_audio_digest}`);
                            setReplayKey((k) => k + 1);
                          } else if (report.opening_line) {
                            speakText(report.opening_line);
                          }
                        }}
                        title="Replay opening line audio"
                        className="flex items-center gap-1 rounded border border-[#272A33] px-1.5 py-0.5 text-[10px] text-[#D4D6DC] hover:border-[#E8FF47] hover:text-[#E8FF47]"
                      >
                        <Play className="h-2.5 w-2.5" />
                        Replay
                      </button>
                    </div>
                    <p className="mt-1 truncate text-[#9BA0AA]">{report.opening_line}</p>
                  </div>
                )}
                {report.turn_review.map((tr) => {
                  const audioDigestSrc =
                    history[tr.turn - 1]?.audio_url ||
                    (tr.audio_digest ? `/api/audio/${tr.audio_digest}` : null);
                  const fallbackLine =
                    tr.seller_text || history[tr.turn - 1]?.seller_line || "";
                  return (
                    <div
                      key={tr.turn}
                      className="rounded-lg border border-[#1C1E24] bg-[#090A0D] p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-num font-semibold text-[#D4D6DC]">
                          Turn {tr.turn} · ₹{tr.price.toLocaleString("en-IN")}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              tr.verdict === "Strong"
                                ? "bg-emerald-500/15 text-emerald-300"
                                : tr.verdict === "Weak"
                                  ? "bg-red-500/15 text-red-300"
                                  : "bg-amber-500/15 text-amber-200"
                            }`}
                          >
                            {tr.verdict}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              if (audioDigestSrc) {
                                setReplayFallbackText(fallbackLine);
                                setReplaySrc(audioDigestSrc);
                                setReplayKey((k) => k + 1);
                              } else if (fallbackLine) {
                                speakText(fallbackLine);
                              }
                            }}
                            title="Replay turn audio"
                            className="flex items-center gap-1 rounded border border-[#272A33] px-1.5 py-0.5 text-[10px] text-[#D4D6DC] hover:border-[#E8FF47] hover:text-[#E8FF47]"
                          >
                            <Play className="h-2.5 w-2.5" />
                            Replay
                          </button>
                        </div>
                      </div>
                      <p className="mt-1 truncate text-[#9BA0AA]">You: &ldquo;{tr.player_text}&rdquo;</p>
                      <p className="mt-1 text-emerald-200/90">
                        Better: {tr.could_have_said}
                      </p>
                    </div>
                  );
                })}
              </div>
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
