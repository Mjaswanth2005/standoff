"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Download,
  Footprints,
  Mic,
  RotateCcw,
  Send,
  Square,
  ThumbsDown,
  ThumbsUp,
  X,
} from "lucide-react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { MOOD_THEME, MoodOrb } from "@/components/MoodOrb";
import { NegotiationFeed } from "@/components/NegotiationFeed";
import { ReportCard } from "@/components/ReportCard";
import { ScenarioSidebar } from "@/components/ScenarioSidebar";
import type { GameState, ReportCard as ReportCardType, Scenario, TurnEntry } from "@/lib/types";
import { startWavRecorder, type ActiveRecorder } from "@/lib/wavRecorder";

const PAY_LESS_STARTERS = [
  { label: "Competitor quote", text: "Another shop quoted much less (competitor)" },
  { label: "Tight budget", text: "My budget is really tight right now" },
  { label: "Point out defect", text: "There is a defect here, please reduce the price" },
];

const EARN_MORE_STARTERS = [
  { label: "Competing offer", text: "I have another competitor offer paying more" },
  { label: "Loyalty & commitment", text: "With my loyalty and skills, I expect a higher offer" },
  { label: "Extra responsibilities", text: "I can take on bulk extra scope for a better salary" },
];

const MAX_RECORD_SECONDS = 30;

export default function HomePage() {
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [selectedId, setSelectedId] = useState<string>("scooter");
  const [mock, setMock] = useState<boolean>(false);
  const [showMockToggle, setShowMockToggle] = useState<boolean>(false);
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
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const recorderRef = useRef<ActiveRecorder | null>(null);
  const sessionRef = useRef<{ id: string | null; token: string | null; mock: boolean }>({
    id: null,
    token: null,
    mock: false,
  });

  const [feedbackSentTurns, setFeedbackSentTurns] = useState<Record<number, boolean>>({});
  const [showAdmin, setShowAdmin] = useState(false);
  const [downloadPassword, setDownloadPassword] = useState("");
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    sessionRef.current = { id: sessionId, token: sessionToken, mock };
  }, [sessionId, sessionToken, mock]);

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
        const params = new URLSearchParams(window.location.search);
        const devMode = params.get("dev") === "1" || params.get("mock") === "1";

        const [healthRes, scenRes] = await Promise.all([
          fetch("/api/health"),
          fetch("/api/scenarios"),
        ]);
        const health = await healthRes.json();
        const scenList: Scenario[] = await scenRes.json();
        if (cancelled) return;
        const defaultMock = !health.has_api_key || params.get("mock") === "1";
        setMock(defaultMock);
        setShowMockToggle(!health.has_api_key || devMode);
        setDownloadEnabled(Boolean(health.download_enabled));
        setScenarios(scenList);
        const initialId = scenList.find((s) => s.id === "scooter")?.id ?? scenList[0]?.id;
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

  const stopAndTranscribe = useCallback(async () => {
    const rec = recorderRef.current;
    recorderRef.current = null;
    setRecording(false);
    setRecordSeconds(0);
    const { id: sid, token: stoken, mock: useMock } = sessionRef.current;
    if (!rec || !sid) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const wavBlob = await rec.stop();
      const form = new FormData();
      form.append("file", wavBlob, "reply.wav");
      form.append("mock", String(useMock));
      if (stoken) form.append("session_token", stoken);
      const res = await fetch(`/api/game/${sid}/transcribe`, {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Transcription failed");
      // Clear stale typed text so spoken transcript is never overwritten
      setTypedText("");
      setHeardText(data.transcript || "");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Microphone error");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (!recording) {
      setMicLevel(0);
      setRecordSeconds(0);
      return;
    }
    let raf = 0;
    const tick = () => {
      setMicLevel(recorderRef.current?.getLevel() ?? 0);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    const timer = setInterval(() => {
      setRecordSeconds((prev) => {
        if (prev + 1 >= MAX_RECORD_SECONDS) {
          void stopAndTranscribe();
          return MAX_RECORD_SECONDS;
        }
        return prev + 1;
      });
    }, 1000);

    return () => {
      cancelAnimationFrame(raf);
      clearInterval(timer);
    };
  }, [recording, stopAndTranscribe]);

  const toggleRecording = async () => {
    if (recording) {
      await stopAndTranscribe();
      return;
    }
    try {
      setErrorMsg(null);
      const rec = await startWavRecorder();
      recorderRef.current = rec;
      setRecordSeconds(0);
      setRecording(true);
    } catch {
      setErrorMsg("Microphone access denied or unavailable.");
    }
  };

  const submitTurn = async (options?: {
    textOverride?: string;
    directAction?: "accept" | "walk_away";
  }) => {
    if (!sessionId) return;
    const directAction = options?.directAction;
    const text = (options?.textOverride ?? (heardText.trim() || typedText.trim())).trim();
    if (!text && !directAction) {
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
        body: JSON.stringify({
          player_text: text,
          mock,
          session_token: sessionToken,
          direct_action: directAction ?? null,
        }),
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
  const starters =
    activeScenario?.direction === "earn_more" ? EARN_MORE_STARTERS : PAY_LESS_STARTERS;

  return (
    <div className="bg-studio-grid relative min-h-screen overflow-x-hidden bg-[#07070A] text-zinc-100">
      {/* Ambient Mood Glow */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-[440px] opacity-75 transition-all duration-500"
        style={{
          background: `radial-gradient(960px 360px at 50% -110px, ${moodTheme.glow}, transparent 70%)`,
        }}
      />

      {/* Full-Width Top Studio Bar */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#07070A]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="font-display flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#F2542D] to-[#FB923C] text-base font-bold text-[#07070A] shadow-[0_6px_20px_rgba(242,84,45,0.35)]">
              S
            </div>
            <div>
              <h1 className="font-display text-lg font-bold leading-none tracking-tight text-white">
                Standoff
              </h1>
              <p className="mt-0.5 text-[11px] text-zinc-400">Voice Bargaining Studio</p>
            </div>
          </div>

          {/* Center Telemetry Pill */}
          <div className="hidden items-center gap-3 rounded-full border border-white/10 bg-white/[0.03] px-4 py-1.5 font-mono-num text-[11px] text-zinc-300 md:flex">
            <span className="text-zinc-400">{activeScenario?.title ?? "Loading..."}</span>
            <span className="text-zinc-600">|</span>
            <span>Turn {turn}/{maxTurns}</span>
            <span className="text-zinc-600">|</span>
            <span style={{ color: patienceColor }}>Patience {patience}%</span>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            {showMockToggle && (
              <button
                type="button"
                onClick={() => {
                  const nextMock = !mock;
                  setMock(nextMock);
                  startRound(selectedId, nextMock);
                }}
                className={`font-mono-num rounded-xl border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider transition ${
                  mock
                    ? "border-white/15 bg-white/[0.05] text-zinc-300 hover:bg-white/[0.1]"
                    : "border-emerald-400/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/20"
                }`}
              >
                {mock ? "Mock Mode" : "Sarvam Live"}
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => startRound(selectedId, mock)}
              title="Restart round"
              className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.08] disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>
            {downloadEnabled && (
              <button
                type="button"
                onClick={() => setShowAdmin((v) => !v)}
                className="rounded-xl border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs text-zinc-300 transition hover:bg-white/[0.08]"
              >
                CSV
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Admin Modal Drawer */}
      {downloadEnabled && showAdmin && (
        <div className="mx-auto max-w-[1440px] px-4 pt-3 sm:px-6 lg:px-8">
          <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <input
                type="password"
                value={downloadPassword}
                onChange={(e) => setDownloadPassword(e.target.value)}
                placeholder="Admin download password"
                className="min-w-[200px] flex-1 rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white focus:border-[#F2542D] focus:outline-none sm:max-w-xs"
              />
              <button
                type="button"
                onClick={() => downloadCsv("scores")}
                className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-zinc-200 hover:bg-white/[0.08]"
              >
                <Download className="h-3.5 w-3.5" /> scores.csv
              </button>
              <button
                type="button"
                onClick={() => downloadCsv("feedback")}
                className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-zinc-200 hover:bg-white/[0.08]"
              >
                <Download className="h-3.5 w-3.5" /> feedback.csv
              </button>
              {downloadError && <span className="text-xs text-red-400">{downloadError}</span>}
            </div>
            <button
              type="button"
              onClick={() => setShowAdmin(false)}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
              aria-label="Close admin panel"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Full-Bleed 12-Column Bento Studio Workspace */}
      <main className="relative mx-auto grid max-w-[1440px] grid-cols-1 gap-5 px-4 py-4 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-6">
        {/* Compact Mobile Scenario Selector (above stage on phones only) */}
        <div className="lg:hidden">
          <div className="relative">
            <select
              aria-label="Choose scenario"
              value={selectedId}
              disabled={busy}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedId(nextId);
                startRound(nextId, mock);
              }}
              className="w-full appearance-none rounded-xl border border-white/15 bg-[#111218] px-3.5 py-2.5 pr-9 text-sm font-medium text-white focus:border-[#F2542D] focus:outline-none"
            >
              {scenarios.map((s) => (
                <option key={s.id} value={s.id} className="bg-[#111218] text-white">
                  {s.title} · ₹{s.opening_price.toLocaleString("en-IN")}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          </div>
        </div>

        {/* LEFT RAIL (3 cols desktop, order-2 on phone so stage & mic stay at top) */}
        <div className="order-2 hidden lg:order-1 lg:col-span-3 lg:block">
          <ScenarioSidebar
            scenarios={scenarios}
            selectedId={selectedId}
            busy={busy}
            onSelect={(id) => {
              setSelectedId(id);
              startRound(id, mock);
            }}
          />
        </div>

        {/* CENTER STAGE (5 cols desktop, order-1 on phone) */}
        <div className="order-1 space-y-4 lg:order-2 lg:col-span-5">
          {activeScenario && gameState && (
            <section className="glass-hud rounded-2xl p-5">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <MoodOrb mood={mood} activeLevel={micLevel} isSpeaking={isSpeaking} size="lg" />
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
                      {activeScenario.title}
                    </div>
                    <h2 className="font-display text-2xl font-bold capitalize leading-tight text-white">
                      {activeScenario.seller_name}
                    </h2>
                    <p className="text-xs text-zinc-400">{activeScenario.item}</p>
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

              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/[0.08] bg-black/40 p-4">
                  <div className="text-[10px] font-semibold uppercase tracking-widest text-zinc-400">
                    Current Price
                  </div>
                  <div className="font-mono-num mt-1 text-3xl font-bold tracking-tight text-white sm:text-4xl">
                    ₹{price.toLocaleString("en-IN")}
                  </div>
                  <span
                    className={`font-mono-num mt-2 inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${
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

                <div className="rounded-xl border border-white/[0.08] bg-black/40 p-4">
                  <div className="text-[10px] font-semibold uppercase tracking-widest text-zinc-400">
                    Seller Patience
                  </div>
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="font-mono-num text-3xl font-bold text-white">{patience}%</span>
                    <span className="font-mono-num text-xs text-zinc-400">
                      Turn {turn}/{maxTurns}
                    </span>
                  </div>
                  <div className="mt-3.5 h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${patience}%`, backgroundColor: patienceColor }}
                    />
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Seller Passage Card */}
          {activeScenario && gameState && (
            <section className="glass-panel rounded-2xl p-5">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-widest">
                <span className="text-zinc-400">{activeScenario.seller_name} says</span>
                <span style={{ color: moodTheme.accent }}>{moodTheme.label}</span>
              </div>
              <p className="mt-2.5 text-lg font-medium leading-relaxed text-zinc-50">
                {sellerLine}
              </p>
              <AudioPlayer src={audioUrl} accent={moodTheme.accent} onPlayingChange={setIsSpeaking} />
              {audioWarning && (
                <p className="mt-2 text-xs text-amber-300/90">Audio unavailable: {audioWarning}</p>
              )}
            </section>
          )}

          {/* Per-turn Voice Feedback */}
          {history.length > 0 && audioUrl && !feedbackSentTurns[history.length] && (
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

          {/* Command Dock OR Report Card */}
          {gameState?.status === "playing" ? (
            <section className="glass-panel space-y-3 rounded-2xl p-4">
              {/* Mic Recorder Bar with 30s Cap */}
              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/45 p-2.5">
                <button
                  type="button"
                  onClick={toggleRecording}
                  disabled={busy && !recording}
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition ${
                    recording
                      ? "bg-red-500 text-white shadow-[0_0_24px_rgba(239,68,68,0.55)]"
                      : "bg-white/10 text-zinc-100 hover:bg-white/15"
                  }`}
                  aria-label={recording ? "Stop recording" : "Start voice recording"}
                >
                  {recording ? <Square className="h-4 w-4 fill-current" /> : <Mic className="h-4 w-4" />}
                </button>

                <div className="flex flex-1 items-center gap-1">
                  {Array.from({ length: 22 }).map((_, i) => {
                    const h = recording
                      ? Math.max(5, Math.round(6 + micLevel * (12 + ((i * 5) % 16))))
                      : 5;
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
                  {recording
                    ? `00:${String(recordSeconds).padStart(2, "0")} / 00:30`
                    : busy
                    ? "Working..."
                    : "Tap mic"}
                </span>
              </div>

              {heardText && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-100">
                  <span>
                    <strong className="font-mono-num mr-1.5 uppercase text-emerald-300">Heard:</strong>
                    {heardText}
                  </span>
                  <button
                    type="button"
                    onClick={() => setHeardText("")}
                    className="rounded p-0.5 text-emerald-300 hover:bg-emerald-500/20"
                    aria-label="Clear voice transcript"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Direction-aware Quick Tactic Chips */}
              <div className="flex flex-wrap gap-1.5">
                {starters.map((t) => (
                  <button
                    key={t.label}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setHeardText("");
                      setTypedText(t.text);
                    }}
                    className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-zinc-300 transition hover:border-white/25 hover:bg-white/[0.07]"
                  >
                    + {t.label}
                  </button>
                ))}
              </div>

              {/* Input + Send */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submitTurn();
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  maxLength={500}
                  value={typedText}
                  onChange={(e) => {
                    if (heardText) setHeardText("");
                    setTypedText(e.target.value);
                  }}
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

              {/* Direct Accept / Walk Away (no AI NLU needed) */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    submitTurn({
                      textOverride: `Accept ₹${price.toLocaleString("en-IN")}`,
                      directAction: "accept",
                    })
                  }
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/25 bg-emerald-500/[0.08] py-2.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/20 disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  Accept ₹{price.toLocaleString("en-IN")}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    submitTurn({
                      textOverride: "Walk away",
                      directAction: "walk_away",
                    })
                  }
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-red-400/25 bg-red-500/[0.08] py-2.5 text-xs font-semibold text-red-200 transition hover:bg-red-500/20 disabled:opacity-50"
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
        </div>

        {/* RIGHT RAIL (4 cols desktop, order-3 on phone) */}
        <div className="order-3 lg:col-span-4">
          {activeScenario && (
            <NegotiationFeed
              scenario={activeScenario}
              currentPrice={price}
              usedReasons={gameState?.used_reasons ?? []}
              history={history}
            />
          )}
        </div>
      </main>
    </div>
  );
}
