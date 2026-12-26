"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Download,
  Footprints,
  Mic,
  Send,
  Square,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { MOOD_THEME, MoodOrb } from "@/components/MoodOrb";
import { ReportCard } from "@/components/ReportCard";
import type { GameState, ReportCard as ReportCardType, Scenario, TurnEntry } from "@/lib/types";
import { startWavRecorder, type ActiveRecorder } from "@/lib/wavRecorder";

export default function HomePage() {
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [selectedId, setSelectedId] = useState<string>("auto_fare");
  const [mock, setMock] = useState<boolean>(false);
  const [downloadEnabled, setDownloadEnabled] = useState<boolean>(false);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [activeScenario, setActiveScenario] = useState<Scenario | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [sellerLine, setSellerLine] = useState<string>("");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioWarning, setAudioWarning] = useState<string | null>(null);
  const [history, setHistory] = useState<TurnEntry[]>([]);
  const [reportCard, setReportCard] = useState<ReportCardType | null>(null);

  const [typedText, setTypedText] = useState("");
  const [heardText, setHeardText] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uncertainMsg, setUncertainMsg] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const [recording, setRecording] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const recorderRef = useRef<ActiveRecorder | null>(null);

  const [feedbackSentTurns, setFeedbackSentTurns] = useState<Record<number, boolean>>({});
  const [showHistory, setShowHistory] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [downloadPassword, setDownloadPassword] = useState("");
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const startRound = useCallback(async (scenarioId: string, useMock: boolean) => {
    setBusy(true);
    setErrorMsg(null);
    setUncertainMsg(null);
    setAudioWarning(null);
    setHeardText("");
    setTypedText("");
    setHistory([]);
    setReportCard(null);
    setFeedbackSentTurns({});
    try {
      const res = await fetch("/api/game/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario_id: scenarioId, mock: useMock }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Could not start game");
      setSessionId(data.session_id);
      setSessionToken(data.session_token || null);
      setActiveScenario(data.scenario);
      setGameState(data.state);
      setSellerLine(data.seller_line);
      setAudioUrl(data.audio_url);
      setAudioWarning(data.audio_warning || null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to connect to backend");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const [healthRes, scenRes] = await Promise.all([
          fetch("/api/health"),
          fetch("/api/scenarios"),
        ]);
        const health = await healthRes.json();
        const scenList: Scenario[] = await scenRes.json();
        if (cancelled) return;
        const defaultMock = !health.has_api_key;
        setMock(defaultMock);
        setDownloadEnabled(Boolean(health.download_enabled));
        setScenarios(scenList);
        const initialId = scenList.find((s) => s.id === "auto_fare")?.id ?? scenList[0]?.id;
        if (initialId) {
          setSelectedId(initialId);
          await startRound(initialId, defaultMock);
        }
      } catch {
        if (!cancelled) setErrorMsg("Backend API is unreachable. Start FastAPI on port 8000.");
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [startRound]);

  useEffect(() => {
    if (!recording) {
      setMicLevel(0);
      return;
    }
    let raf = 0;
    const tick = () => {
      setMicLevel(recorderRef.current?.getLevel() ?? 0);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [recording]);

  const toggleRecording = async () => {
    if (recording) {
      const rec = recorderRef.current;
      recorderRef.current = null;
      setRecording(false);
      if (!rec || !sessionId) return;
      setBusy(true);
      setErrorMsg(null);
      try {
        const wavBlob = await rec.stop();
        const form = new FormData();
        form.append("file", wavBlob, "reply.wav");
        form.append("mock", String(mock));
        if (sessionToken) form.append("session_token", sessionToken);
        const res = await fetch(`/api/game/${sessionId}/transcribe`, {
          method: "POST",
          body: form,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Transcription failed");
        setHeardText(data.transcript || "");
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Microphone error");
      } finally {
        setBusy(false);
      }
      return;
    }

    try {
      setErrorMsg(null);
      const rec = await startWavRecorder();
      recorderRef.current = rec;
      setRecording(true);
    } catch {
      setErrorMsg("Microphone access denied or unavailable.");
    }
  };

  const submitTurn = async (textOverride?: string) => {
    if (!sessionId) return;
    const text = (textOverride ?? (typedText.trim() || heardText.trim())).trim();
    if (!text) {
      setErrorMsg("Record your voice or type an offer first.");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setUncertainMsg(null);
    try {
      const res = await fetch(`/api/game/${sessionId}/turn`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ player_text: text, mock, session_token: sessionToken }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Turn failed");
      if (data.uncertain) {
        setUncertainMsg(data.message || "Please repeat: that was not clear.");
        return;
      }
      if (data.session_token) setSessionToken(data.session_token);
      setGameState(data.state);
      setSellerLine(data.seller_line);
      setAudioUrl(data.audio_url);
      setAudioWarning(data.audio_warning || null);
      setHistory(data.history || []);
      setReportCard(data.report_card || null);
      setTypedText("");
      setHeardText("");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "API request failed");
    } finally {
      setBusy(false);
    }
  };

  const sendFeedback = async (turnIndex: number, convincing: boolean) => {
    if (!activeScenario || !gameState) return;
    setFeedbackSentTurns((prev) => ({ ...prev, [turnIndex]: true }));
    await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mood: gameState.mood,
        speaker: activeScenario.speaker,
        convincing,
      }),
    }).catch(() => undefined);
  };

  const saveScore = async (nickname: string) => {
    if (!sessionId) return;
    const res = await fetch("/api/score", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id: sessionId, nickname, session_token: sessionToken }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Could not save score");
  };

  const downloadCsv = async (kind: "scores" | "feedback") => {
    setDownloadError(null);
    const res = await fetch(`/api/download/${kind}`, {
      headers: { "X-Download-Password": downloadPassword },
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setDownloadError(data.detail || "Download failed");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${kind}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const mood = gameState?.mood ?? "friendly";
  const moodTheme = MOOD_THEME[mood] ?? MOOD_THEME.friendly;
  const price = gameState?.price ?? activeScenario?.opening_price ?? 0;
  const opening = activeScenario?.opening_price ?? 0;
  const patience = gameState?.patience ?? 100;
  const turn = gameState?.turn ?? 0;
  const maxTurns = activeScenario?.max_turns ?? 8;
  const diff =
    activeScenario?.direction === "earn_more" ? price - opening : opening - price;
  const patienceColor =
    patience >= 60 ? "#10B981" : patience >= 30 ? "#F59E0B" : "#EF4444";

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#0A0A0D] px-4 py-6 text-zinc-100">
      {/* Ambient Aura Mesh */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-[420px] opacity-80"
        style={{
          background: `radial-gradient(700px 320px at 50% -80px, ${moodTheme.glow}, transparent 70%)`,
        }}
      />

      <div className="relative mx-auto max-w-[540px] space-y-4">
        {/* Top Control Row */}
        <div className="flex items-center justify-between gap-2.5">
          <div className="relative flex-1">
            <select
              aria-label="Choose scenario"
              value={selectedId}
              disabled={busy}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedId(nextId);
                startRound(nextId, mock);
              }}
              className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2.5 text-sm font-medium text-white focus:border-[#F2542D] focus:outline-none"
            >
              {scenarios.map((s) => (
                <option key={s.id} value={s.id} className="bg-[#13141A] text-white">
                  {s.title}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => {
              const nextMock = !mock;
              setMock(nextMock);
              startRound(selectedId, nextMock);
            }}
            className={`font-mono-num shrink-0 rounded-xl border px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider transition ${
              mock
                ? "border-white/15 bg-white/[0.05] text-zinc-300"
                : "border-emerald-400/40 bg-emerald-500/15 text-emerald-300"
            }`}
          >
            {mock ? "Mock Mode" : "Sarvam Live"}
          </button>
        </div>

        {/* Brand Header */}
        <header className="flex items-center justify-between border-b border-white/[0.08] pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="font-display flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#F2542D] to-[#FB923C] text-base font-bold text-[#0A0A0D] shadow-[0_6px_20px_rgba(242,84,45,0.35)]">
              S
            </div>
            <div>
              <h1 className="font-display text-xl font-bold leading-none tracking-tight text-white">
                Standoff
              </h1>
              <p className="mt-1 text-xs text-zinc-400">Voice bargaining arena</p>
            </div>
          </div>
          <span className="font-mono-num rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[10px] uppercase tracking-widest text-zinc-400">
            Bulbul v4 · Prism · 105B
          </span>
        </header>

        {/* Stage HUD Card */}
        {activeScenario && gameState && (
          <section className="glass-hud rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <MoodOrb mood={mood} activeLevel={micLevel} isSpeaking={isSpeaking} />
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
                    {activeScenario.title}
                  </div>
                  <div className="font-display text-lg font-bold capitalize leading-tight text-white">
                    {activeScenario.seller_name}
                  </div>
                  <div className="text-xs text-zinc-400">{activeScenario.item}</div>
                </div>
              </div>
              <span
                className="font-mono-num shrink-0 rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-wider"
                style={{
                  color: moodTheme.accent,
                  backgroundColor: moodTheme.pillBg,
                  borderColor: moodTheme.border,
                }}
              >
                {moodTheme.label}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-white/[0.08] bg-black/35 p-3.5">
                <div className="text-[10px] font-semibold uppercase tracking-widest text-zinc-400">
                  Current Price
                </div>
                <div className="font-mono-num mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  ₹{price.toLocaleString("en-IN")}
                </div>
                <span
                  className={`font-mono-num mt-1.5 inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                    diff > 0
                      ? "bg-emerald-500/15 text-emerald-300"
                      : "bg-white/[0.06] text-zinc-400"
                  }`}
                >
                  {diff > 0
                    ? activeScenario.direction === "earn_more"
                      ? `+₹${diff.toLocaleString("en-IN")} gained`
                      : `Saved ₹${diff.toLocaleString("en-IN")}`
                    : "Opening quote"}
                </span>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-black/35 p-3.5">
                <div className="text-[10px] font-semibold uppercase tracking-widest text-zinc-400">
                  Patience
                </div>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="font-mono-num text-2xl font-bold text-white">{patience}%</span>
                  <span className="font-mono-num text-xs text-zinc-400">
                    Turn {turn}/{maxTurns}
                  </span>
                </div>
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${patience}%`, backgroundColor: patienceColor }}
                  />
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Seller Speech Passage Card */}
        {activeScenario && gameState && (
          <section className="rounded-2xl border border-white/15 bg-white/[0.035] p-4 shadow-[0_12px_32px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.1)]">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-widest">
              <span className="text-zinc-400">{activeScenario.seller_name} says</span>
              <span style={{ color: moodTheme.accent }}>{moodTheme.label}</span>
            </div>
            <p className="mt-2 text-lg font-medium leading-relaxed text-zinc-50">
              {sellerLine}
            </p>
            <AudioPlayer src={audioUrl} accent={moodTheme.accent} onPlayingChange={setIsSpeaking} />
            {audioWarning && (
              <p className="mt-2 text-xs text-amber-300/90">Audio unavailable: {audioWarning}</p>
            )}
          </section>
        )}

        {/* Per-turn Convincing Feedback */}
        {history.length > 0 && !feedbackSentTurns[history.length] && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.025] px-3.5 py-2.5">
            <span className="text-xs text-zinc-400">Did that voice sound convincing?</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => sendFeedback(history.length, true)}
                className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1 text-xs text-zinc-200 hover:bg-emerald-500/15 hover:text-emerald-300"
              >
                <ThumbsUp className="h-3.5 w-3.5" /> Yes
              </button>
              <button
                type="button"
                onClick={() => sendFeedback(history.length, false)}
                className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1 text-xs text-zinc-200 hover:bg-red-500/15 hover:text-red-300"
              >
                <ThumbsDown className="h-3.5 w-3.5" /> No
              </button>
            </div>
          </div>
        )}

        {uncertainMsg && (
          <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
            {uncertainMsg}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-xl border border-red-400/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
            {errorMsg}
          </div>
        )}

        {/* Active Turn Controls OR End-Game Report Card */}
        {gameState?.status === "playing" ? (
          <section className="space-y-3 rounded-2xl border border-white/10 bg-[#13141A]/90 p-4">
            {/* Voice Recorder */}
            <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/40 p-2.5">
              <button
                type="button"
                onClick={toggleRecording}
                disabled={busy && !recording}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition ${
                  recording
                    ? "bg-red-500 text-white shadow-[0_0_20px_rgba(239,68,68,0.5)]"
                    : "bg-white/10 text-zinc-100 hover:bg-white/15"
                }`}
                aria-label={recording ? "Stop recording" : "Start voice recording"}
              >
                {recording ? <Square className="h-4 w-4 fill-current" /> : <Mic className="h-4 w-4" />}
              </button>

              <div className="flex flex-1 items-center gap-1">
                {Array.from({ length: 16 }).map((_, i) => {
                  const h = recording ? Math.max(5, Math.round(6 + micLevel * (10 + ((i * 5) % 14)))) : 5;
                  return (
                    <span
                      key={i}
                      className="flex-1 rounded-full transition-all duration-75"
                      style={{
                        height: `${h}px`,
                        backgroundColor: recording ? "#F2542D" : "rgba(255,255,255,0.18)",
                      }}
                    />
                  );
                })}
              </div>

              <span className="font-mono-num text-[11px] text-zinc-400">
                {recording ? "Listening..." : busy ? "Working..." : "Tap mic"}
              </span>
            </div>

            {heardText && (
              <div className="flex items-center justify-between rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-100">
                <span>
                  <strong className="font-mono-num mr-1.5 uppercase text-emerald-300">Heard:</strong>
                  {heardText}
                </span>
              </div>
            )}

            {/* Text Reply + Send */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitTurn();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={typedText}
                onChange={(e) => setTypedText(e.target.value)}
                disabled={busy}
                placeholder="Type your offer or reason (e.g. Another shop quoted 1800)"
                className="flex-1 rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#F2542D] focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy}
                className="flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#F2542D] to-[#EA580C] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_8px_24px_rgba(242,84,45,0.32)] transition hover:brightness-110 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                Send
              </button>
            </form>

            {/* One-tap Tactics */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => submitTurn(`I accept ${price}`)}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] py-2 text-xs font-medium text-zinc-200 transition hover:bg-emerald-500/15 hover:text-emerald-200 disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                Accept ₹{price.toLocaleString("en-IN")}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => submitTurn("I am walking away, bye")}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] py-2 text-xs font-medium text-zinc-200 transition hover:bg-red-500/15 hover:text-red-200 disabled:opacity-50"
              >
                <Footprints className="h-3.5 w-3.5" />
                Walk Away
              </button>
            </div>
          </section>
        ) : (
          reportCard &&
          activeScenario && (
            <ReportCard
              scenario={activeScenario}
              report={reportCard}
              history={history}
              onSaveScore={saveScore}
              onPlayAgain={() => startRound(selectedId, mock)}
            />
          )
        )}

        {/* Collapsible Turn History while playing */}
        {gameState?.status === "playing" && history.length > 0 && (
          <div className="rounded-2xl border border-white/10 bg-white/[0.02]">
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-medium text-zinc-300"
            >
              <span>Turn history ({history.length})</span>
              <ChevronDown className={`h-4 w-4 transition ${showHistory ? "rotate-180" : ""}`} />
            </button>
            {showHistory && (
              <div className="space-y-1.5 border-t border-white/[0.08] p-3">
                {history.map((item, idx) => {
                  const m = MOOD_THEME[item.state.mood] ?? MOOD_THEME.friendly;
                  return (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-black/35 px-3 py-2 text-xs"
                    >
                      <span className="truncate text-zinc-300">
                        <span className="font-mono-num mr-1.5 text-zinc-500">#{idx + 1}</span>
                        {item.player_text}
                      </span>
                      <span className="font-mono-num shrink-0 text-zinc-100">
                        ₹{item.state.price.toLocaleString("en-IN")} ·{" "}
                        <span style={{ color: m.accent }}>{m.label}</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Admin CSV Downloads */}
        {downloadEnabled && (
          <div className="rounded-2xl border border-white/10 bg-white/[0.02]">
            <button
              type="button"
              onClick={() => setShowAdmin((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-2.5 text-xs text-zinc-400"
            >
              <span>Admin CSV Downloads</span>
              <ChevronDown className={`h-4 w-4 transition ${showAdmin ? "rotate-180" : ""}`} />
            </button>
            {showAdmin && (
              <div className="space-y-2 border-t border-white/[0.08] p-3.5">
                <input
                  type="password"
                  value={downloadPassword}
                  onChange={(e) => setDownloadPassword(e.target.value)}
                  placeholder="Download password"
                  className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white focus:border-[#F2542D] focus:outline-none"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => downloadCsv("scores")}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] py-2 text-xs text-zinc-200 hover:bg-white/[0.08]"
                  >
                    <Download className="h-3.5 w-3.5" /> scores.csv
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadCsv("feedback")}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] py-2 text-xs text-zinc-200 hover:bg-white/[0.08]"
                  >
                    <Download className="h-3.5 w-3.5" /> feedback.csv
                  </button>
                </div>
                {downloadError && <p className="text-xs text-red-400">{downloadError}</p>}
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
