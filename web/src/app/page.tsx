"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BorderBeam } from "border-beam";
import {
  ArrowUp,
  Check,
  ChevronDown,
  CornerDownLeft,
  Download,
  Footprints,
  Mic,
  Plus,
  RotateCcw,
  Share2,
  Square,
  Target,
  ThumbsDown,
  ThumbsUp,
  Trophy,
  X,
} from "lucide-react";
import { ThinkingOrb } from "thinking-orbs";
import { AudioPlayer } from "@/components/AudioPlayer";
import { CreateScenarioModal } from "@/components/CreateScenarioModal";
import { EnergyMeshCanvas } from "@/components/EnergyMeshCanvas";
import { MOOD_THEME, MoodOrb } from "@/components/MoodOrb";
import { NegotiationFeed } from "@/components/NegotiationFeed";
import { ReportCard } from "@/components/ReportCard";
import { ScenarioSidebar } from "@/components/ScenarioSidebar";
import { decodeSharePayload, encodeSharePayload } from "@/lib/share";
import type {
  CustomScenarioConfig,
  GameState,
  ReportCard as ReportCardType,
  Scenario,
  TurnEntry,
} from "@/lib/types";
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
  const [customConfig, setCustomConfig] = useState<CustomScenarioConfig | null>(null);
  const [targetPrice, setTargetPrice] = useState<number | null>(null);
  const [targetInput, setTargetInput] = useState<string>("");
  const [friendChallenge, setFriendChallenge] = useState<{ name: string; score: number } | null>(null);

  const [mock, setMock] = useState<boolean>(false);
  const [showMockToggle, setShowMockToggle] = useState<boolean>(false);
  const [downloadEnabled, setDownloadEnabled] = useState<boolean>(false);
  const [createOpen, setCreateOpen] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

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

  const startRound = useCallback(
    async (opts: {
      scenarioId?: string;
      custom?: CustomScenarioConfig | null;
      target?: number | null;
      useMock: boolean;
    }) => {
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
          body: JSON.stringify({
            scenario_id: opts.scenarioId ?? "scooter",
            custom_scenario: opts.custom ?? null,
            target_price: opts.target ?? null,
            mock: opts.useMock,
          }),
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
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const params = new URLSearchParams(window.location.search);
        const devMode = params.get("dev") === "1" || params.get("mock") === "1";
        const sharedRaw = params.get("s");
        const shared = sharedRaw ? decodeSharePayload(sharedRaw) : null;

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

        if (shared?.friendScore !== null && shared?.friendScore !== undefined) {
          setFriendChallenge({
            name: shared.friendName || "A friend",
            score: shared.friendScore,
          });
        }
        if (shared?.targetPrice) {
          setTargetPrice(shared.targetPrice);
          setTargetInput(String(shared.targetPrice));
        }

        if (shared?.custom) {
          setCustomConfig(shared.custom);
          await startRound({
            custom: shared.custom,
            target: shared.targetPrice ?? null,
            useMock: defaultMock,
          });
          return;
        }

        const initialId =
          (shared?.scenarioId && scenList.find((s) => s.id === shared.scenarioId)?.id) ||
          scenList.find((s) => s.id === "scooter")?.id ||
          scenList[0]?.id;
        if (initialId) {
          setSelectedId(initialId);
          await startRound({
            scenarioId: initialId,
            target: shared?.targetPrice ?? null,
            useMock: defaultMock,
          });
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

  const shareScenarioLink = async (friendName?: string, friendScore?: number) => {
    const token = encodeSharePayload({
      scenarioId: customConfig ? undefined : selectedId,
      custom: customConfig ?? undefined,
      targetPrice,
      friendName: friendName ?? null,
      friendScore: friendScore ?? null,
    });
    const shareUrl = `${window.location.origin}/?s=${token}`;
    if (navigator.share && friendScore !== undefined) {
      await navigator
        .share({
          title: `Standoff Challenge: ${activeScenario?.title ?? "Bargain"}`,
          text: `Can you beat ${friendScore}/100 on ${activeScenario?.title}?`,
          url: shareUrl,
        })
        .catch(() => navigator.clipboard.writeText(shareUrl));
    } else {
      await navigator.clipboard.writeText(shareUrl).catch(() => undefined);
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2200);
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

  // Radial Complication Ring math (recent.design inspiration)
  const ringR = 20;
  const ringCirc = 2 * Math.PI * ringR;
  const ringOffset = ringCirc * (1 - Math.max(0, Math.min(100, patience)) / 100);

  // One dominant BorderBeam per viewport (beam-glow-states guardrail)
  const passageBeamActive = busy || isSpeaking;
  const micBeamActive = recording && !passageBeamActive;

  return (
    <div className="bg-dot-matrix min-h-screen w-full overflow-x-hidden text-zinc-100">
      <CreateScenarioModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onStartCustom={(config, target) => {
          setCustomConfig(config);
          setFriendChallenge(null);
          setTargetPrice(target);
          setTargetInput(target ? String(target) : "");
          startRound({ custom: config, target, useMock: mock });
        }}
      />

      {/* Full-Bleed Top Studio Header */}
      <header className="sticky top-0 z-30 w-full border-b border-[#222328] bg-[#0B0C0E]/92 backdrop-blur-xl">
        <div className="flex w-full items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="font-display flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E8FF47] text-sm font-bold text-[#0B0C0E]">
              S
            </div>
            <div className="flex items-baseline gap-2.5">
              <h1 className="font-display text-lg font-bold tracking-tight text-white">Standoff</h1>
              <span className="hidden font-mono-num text-[11px] uppercase tracking-widest text-zinc-500 sm:inline">
                Voice Bargaining Studio
              </span>
            </div>
          </div>

          {/* Center Live Link Pill (collectui.com green-dot presence + thinking-orbs inline activity) */}
          <div
            role="status"
            aria-live="polite"
            className="hidden items-center gap-2.5 rounded-full border border-[#2E3038] bg-[#131418] px-3.5 py-1 font-mono-num text-[11px] text-zinc-300 md:flex"
          >
            {recording ? (
              <ThinkingOrb state="listening" size={20} theme="dark" aria-hidden="true" />
            ) : busy ? (
              <ThinkingOrb state="solving" size={20} theme="dark" aria-hidden="true" />
            ) : isSpeaking ? (
              <ThinkingOrb state="composing" size={20} theme="dark" aria-hidden="true" />
            ) : (
              <span
                className={`h-2 w-2 rounded-full ${mock ? "bg-zinc-400" : "bg-emerald-400 animate-pulse"}`}
              />
            )}
            <span>
              {recording
                ? "Listening…"
                : busy
                ? "Evaluating…"
                : isSpeaking
                ? "Speaking…"
                : mock
                ? "Practice · Local"
                : "Live · Sarvam AI"}
            </span>
            <span className="text-zinc-600">|</span>
            <span className="text-zinc-200">{activeScenario?.title ?? "Loading"}</span>
            <span className="text-zinc-600">|</span>
            <span>
              T{turn}/{maxTurns}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {showMockToggle && (
              <button
                type="button"
                onClick={() => {
                  const nextMock = !mock;
                  setMock(nextMock);
                  startRound({
                    scenarioId: selectedId,
                    custom: customConfig,
                    target: targetPrice,
                    useMock: nextMock,
                  });
                }}
                className={`font-mono-num rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider transition ${
                  mock
                    ? "border-[#2E3038] bg-[#16171C] text-zinc-300 hover:bg-[#1E2027]"
                    : "border-emerald-400/40 bg-emerald-500/15 text-emerald-300"
                }`}
              >
                {mock ? "Mock" : "Live"}
              </button>
            )}
            <button
              type="button"
              onClick={() => shareScenarioLink()}
              className="flex items-center gap-1.5 rounded-lg border border-[#2E3038] bg-[#16171C] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/30 hover:bg-[#1E2027]"
            >
              {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Share2 className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{copiedLink ? "Copied" : "Share"}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                startRound({
                  scenarioId: selectedId,
                  custom: customConfig,
                  target: targetPrice,
                  useMock: mock,
                })
              }
              title="Restart round"
              className="flex items-center gap-1.5 rounded-lg border border-[#2E3038] bg-[#16171C] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/30 hover:bg-[#1E2027] disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>
            {downloadEnabled && (
              <button
                type="button"
                onClick={() => setShowAdmin((v) => !v)}
                className="rounded-lg border border-[#2E3038] bg-[#16171C] px-3 py-1.5 text-xs text-zinc-300 transition hover:bg-[#1E2027]"
              >
                CSV
              </button>
            )}
          </div>
        </div>
      </header>

      {downloadEnabled && showAdmin && (
        <div className="w-full border-b border-[#222328] bg-[#131418] px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <input
                type="password"
                value={downloadPassword}
                onChange={(e) => setDownloadPassword(e.target.value)}
                placeholder="Admin download password"
                className="min-w-[200px] flex-1 rounded-lg border border-[#2E3038] bg-[#0B0C0E] px-3 py-1.5 text-xs text-white focus:border-white/40 focus:outline-none sm:max-w-xs"
              />
              <button
                type="button"
                onClick={() => downloadCsv("scores")}
                className="flex items-center gap-1.5 rounded-lg border border-[#2E3038] bg-[#16171C] px-3 py-1.5 text-xs text-zinc-200 hover:bg-[#1E2027]"
              >
                <Download className="h-3.5 w-3.5" /> scores.csv
              </button>
              <button
                type="button"
                onClick={() => downloadCsv("feedback")}
                className="flex items-center gap-1.5 rounded-lg border border-[#2E3038] bg-[#16171C] px-3 py-1.5 text-xs text-zinc-200 hover:bg-[#1E2027]"
              >
                <Download className="h-3.5 w-3.5" /> feedback.csv
              </button>
              {downloadError && <span className="text-xs text-red-400">{downloadError}</span>}
            </div>
            <button
              type="button"
              onClick={() => setShowAdmin(false)}
              className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
              aria-label="Close admin panel"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Full-Viewport 100vw Edge-to-Edge 3-Pane Split */}
      <main className="flex min-h-[calc(100vh-57px)] w-full flex-col lg:flex-row">
        {/* Mobile Scenario Switcher + Create Custom */}
        <div className="flex gap-2 border-b border-[#222328] bg-[#0B0C0E] p-3 lg:hidden">
          <div className="relative flex-1">
            <select
              aria-label="Choose scenario"
              value={customConfig ? "__custom__" : selectedId}
              disabled={busy}
              onChange={(e) => {
                const nextId = e.target.value;
                if (nextId === "__custom__") return;
                setCustomConfig(null);
                setFriendChallenge(null);
                setSelectedId(nextId);
                startRound({ scenarioId: nextId, target: targetPrice, useMock: mock });
              }}
              className="w-full appearance-none rounded-lg border border-[#2E3038] bg-[#131418] px-3 py-2 pr-8 text-sm font-medium text-white focus:outline-none"
            >
              {customConfig && (
                <option value="__custom__" className="bg-[#131418] text-white">
                  {customConfig.title} · ₹{customConfig.opening_price.toLocaleString("en-IN")}
                </option>
              )}
              {scenarios.map((s) => (
                <option key={s.id} value={s.id} className="bg-[#131418] text-white">
                  {s.title} · ₹{s.opening_price.toLocaleString("en-IN")}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => setCreateOpen(true)}
            className="flex shrink-0 items-center gap-1 rounded-lg bg-[#E8FF47] px-3 py-2 text-xs font-bold text-[#0B0C0E]"
          >
            <Plus className="h-3.5 w-3.5" /> Custom
          </button>
        </div>

        {/* LEFT RAIL */}
        <div className="hidden shrink-0 border-r border-[#222328] bg-[#0B0C0E]/90 lg:block lg:w-[290px] xl:w-[320px]">
          <ScenarioSidebar
            scenarios={scenarios}
            selectedId={selectedId}
            isCustomActive={Boolean(customConfig)}
            busy={busy}
            onSelect={(id) => {
              setCustomConfig(null);
              setFriendChallenge(null);
              setSelectedId(id);
              startRound({ scenarioId: id, target: targetPrice, useMock: mock });
            }}
            onOpenCreate={() => setCreateOpen(true)}
          />
        </div>

        {/* CENTER FLUID ARENA (with 3D Energy Mesh backdrop) */}
        <section className="order-1 relative flex min-w-0 flex-1 flex-col justify-between overflow-hidden lg:order-2">
          <EnergyMeshCanvas
            mood={mood}
            micLevel={micLevel}
            isSpeaking={isSpeaking}
            isWorking={busy}
          />

          <div className="relative z-10 space-y-4 p-4 sm:p-6">
            {friendChallenge && (
              <div className="flex items-center justify-between rounded-xl border border-[#E8FF47]/35 bg-[#E8FF47]/10 px-4 py-2.5 text-xs text-[#E8FF47]">
                <span className="flex items-center gap-2 font-medium">
                  <Trophy className="h-4 w-4" />
                  Challenge from <strong>{friendChallenge.name}</strong>: Beat {friendChallenge.score}/100!
                </span>
              </div>
            )}

            {/* 01 Live Stage Panel */}
            {activeScenario && gameState && (
              <div className="rounded-2xl border border-[#222328] bg-[#131418]/82 p-5 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.07)]">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <MoodOrb
                      mood={mood}
                      activeLevel={micLevel}
                      isSpeaking={isSpeaking}
                      isWorking={busy}
                      isRecording={recording}
                    />
                    <div>
                      <div className="font-mono-num text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
                        {activeScenario.title}
                        {activeScenario.language_code ? ` · ${activeScenario.language_code}` : ""}
                      </div>
                      <h2 className="font-display text-2xl font-bold capitalize text-white sm:text-3xl">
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
                    {recording ? "Listening…" : busy ? "Solving…" : moodTheme.label}
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-[#222328] bg-[#0B0C0E]/85 p-4">
                    <div className="font-mono-num text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                      Counter-Offer
                    </div>
                    <div className="font-mono-num mt-1 text-3xl font-bold text-white sm:text-4xl">
                      ₹{price.toLocaleString("en-IN")}
                    </div>
                    <span
                      className={`font-mono-num mt-2 inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                        diff > 0
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-[#16171C] text-zinc-400"
                      }`}
                    >
                      {diff > 0
                        ? activeScenario.direction === "earn_more"
                          ? `+₹${diff.toLocaleString("en-IN")} gained`
                          : `Saved ₹${diff.toLocaleString("en-IN")}`
                        : "Opening quote"}
                    </span>
                  </div>

                  {/* Radial Complication Ring (recent.design inspiration) */}
                  <div className="flex items-center justify-between rounded-xl border border-[#222328] bg-[#0B0C0E]/85 p-4">
                    <div>
                      <div className="font-mono-num text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                        Patience
                      </div>
                      <div className="font-mono-num mt-1 text-3xl font-bold text-white">
                        {patience}%
                      </div>
                      <div className="font-mono-num mt-1 text-xs text-zinc-400">
                        Turn {turn}/{maxTurns}
                      </div>
                    </div>
                    <svg className="h-14 w-14 shrink-0 -rotate-90" viewBox="0 0 52 52">
                      <circle
                        cx="26"
                        cy="26"
                        r={ringR}
                        fill="none"
                        stroke="#222328"
                        strokeWidth="4.5"
                      />
                      <circle
                        cx="26"
                        cy="26"
                        r={ringR}
                        fill="none"
                        stroke={patienceColor}
                        strokeWidth="4.5"
                        strokeLinecap="round"
                        strokeDasharray={ringCirc}
                        strokeDashoffset={ringOffset}
                      />
                    </svg>
                  </div>
                </div>

                {/* Target Price Bar */}
                {turn === 0 && gameState.status === "playing" && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const parsed = Number(targetInput);
                      const nextTarget = parsed > 0 ? parsed : null;
                      setTargetPrice(nextTarget);
                      startRound({
                        scenarioId: selectedId,
                        custom: customConfig,
                        target: nextTarget,
                        useMock: mock,
                      });
                    }}
                    className="mt-3 flex items-center gap-2 rounded-xl border border-[#222328] bg-[#0B0C0E]/85 px-3 py-2 text-xs"
                  >
                    <Target className="h-3.5 w-3.5 shrink-0 text-[#E8FF47]" />
                    <input
                      type="number"
                      min={1}
                      value={targetInput}
                      onChange={(e) => setTargetInput(e.target.value)}
                      placeholder="Set your walk-away target ₹ (optional)"
                      className="font-mono-num w-full bg-transparent text-xs text-white placeholder:text-zinc-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="shrink-0 rounded-lg border border-[#2E3038] bg-[#16171C] px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-[#1E2027]"
                    >
                      {targetPrice ? "Update" : "Set"}
                    </button>
                  </form>
                )}
                {turn > 0 && targetPrice && (
                  <div className="mt-3 flex items-center gap-1.5 font-mono-num text-[11px] text-[#E8FF47]">
                    <Target className="h-3.5 w-3.5" /> Your Target: ₹{targetPrice.toLocaleString("en-IN")}
                  </div>
                )}
              </div>
            )}

            {/* 02 Seller Passage Card with MengTo BorderBeam */}
            {activeScenario && gameState && (
              <BorderBeam
                size="pulse-inner"
                colorVariant={moodTheme.beamVariant}
                theme="dark"
                strength={0.6}
                duration={2.6}
                borderRadius={16}
                active={passageBeamActive}
                className="block w-full"
              >
                <div
                  aria-busy={busy}
                  className="w-full rounded-2xl border border-[#222328] bg-[#131418]/90 p-5 backdrop-blur-md"
                >
                  <div className="flex items-center justify-between font-mono-num text-[11px] font-semibold uppercase tracking-widest">
                    <span className="text-zinc-400">{activeScenario.seller_name} says</span>
                    <span style={{ color: moodTheme.accent }}>{moodTheme.label}</span>
                  </div>

                  {busy ? (
                    <div className="mt-3 flex items-center gap-2.5 py-2 text-xs text-zinc-400">
                      <ThinkingOrb state="solving" size={20} theme="dark" aria-hidden="true" />
                      <span>Evaluating counter-offer…</span>
                    </div>
                  ) : (
                    <p className="mt-2.5 text-lg font-medium leading-relaxed text-zinc-50">
                      {sellerLine}
                    </p>
                  )}

                  <AudioPlayer src={audioUrl} accent={moodTheme.accent} onPlayingChange={setIsSpeaking} />
                  {audioWarning && (
                    <p className="mt-2 text-xs text-amber-300/90">Audio unavailable: {audioWarning}</p>
                  )}
                </div>
              </BorderBeam>
            )}

            {history.length > 0 && audioUrl && !feedbackSentTurns[history.length] && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#222328] bg-[#131418]/90 px-3.5 py-2.5">
                <span className="text-xs text-zinc-400">Did that voice sound convincing?</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => sendFeedback(history.length, true)}
                    className="flex items-center gap-1 rounded-lg border border-[#2E3038] bg-[#16171C] px-2.5 py-1 text-xs text-zinc-200 hover:border-emerald-400/40 hover:text-emerald-300"
                  >
                    <ThumbsUp className="h-3.5 w-3.5" /> Yes
                  </button>
                  <button
                    type="button"
                    onClick={() => sendFeedback(history.length, false)}
                    className="flex items-center gap-1 rounded-lg border border-[#2E3038] bg-[#16171C] px-2.5 py-1 text-xs text-zinc-200 hover:border-red-400/40 hover:text-red-300"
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

            {gameState?.status !== "playing" && reportCard && activeScenario && (
              <ReportCard
                scenario={activeScenario}
                report={reportCard}
                history={history}
                onSaveScore={saveScore}
                onPlayAgain={() =>
                  startRound({
                    scenarioId: selectedId,
                    custom: customConfig,
                    target: targetPrice,
                    useMock: mock,
                  })
                }
                onShareChallenge={shareScenarioLink}
              />
            )}
          </div>

          {/* 03 Pinned Bottom Capsule Voice & Prompt Bar */}
          {gameState?.status === "playing" && (
            <div className="relative z-10 border-t border-[#222328] bg-[#0B0C0E]/92 p-4 backdrop-blur-xl sm:px-6">
              <div className="space-y-3">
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
                      className="rounded-lg border border-[#2E3038] bg-[#131418] px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-white/30 hover:text-white"
                    >
                      + {t.label}
                    </button>
                  ))}
                </div>

                {heardText && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-100">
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

                <BorderBeam
                  size="line"
                  colorVariant="sunset"
                  theme="dark"
                  strength={0.6}
                  borderRadius={16}
                  active={micBeamActive}
                  className="block w-full"
                >
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      submitTurn();
                    }}
                    className="flex w-full flex-col gap-2.5 rounded-2xl border border-[#2E3038] bg-[#131418] p-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={toggleRecording}
                        disabled={busy && !recording}
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition ${
                          recording
                            ? "bg-red-500 text-white shadow-[0_0_20px_rgba(239,68,68,0.55)]"
                            : "border border-[#2E3038] bg-[#1B1C22] text-zinc-100 hover:bg-[#24262E]"
                        }`}
                        aria-label={recording ? "Stop recording" : "Start voice recording"}
                      >
                        {recording ? <Square className="h-4 w-4 fill-current" /> : <Mic className="h-4 w-4" />}
                      </button>

                      {recording ? (
                        <div className="flex flex-1 items-center gap-2.5 px-1">
                          <ThinkingOrb state="listening" size={20} theme="dark" aria-hidden="true" />
                          {/* Dot-matrix acoustic waveform (recent.design inspiration) */}
                          <div className="flex flex-1 items-center gap-1.5">
                            {Array.from({ length: 20 }).map((_, i) => {
                              const activeDot = micLevel * 20 > i * 0.6;
                              return (
                                <span
                                  key={i}
                                  className="h-2 w-2 flex-1 rounded-full transition-all duration-75"
                                  style={{
                                    backgroundColor: activeDot ? "#E8FF47" : "#2E3038",
                                    transform: activeDot
                                      ? `scaleY(${1 + Math.min(2.2, micLevel * 2.4)})`
                                      : "scaleY(1)",
                                  }}
                                />
                              );
                            })}
                          </div>
                          <span className="font-mono-num shrink-0 text-[11px] text-red-300">
                            00:{String(recordSeconds).padStart(2, "0")} / 00:30
                          </span>
                        </div>
                      ) : (
                        <input
                          type="text"
                          maxLength={500}
                          value={typedText}
                          onChange={(e) => {
                            if (heardText) setHeardText("");
                            setTypedText(e.target.value);
                          }}
                          disabled={busy}
                          placeholder="Speak with mic or type counter-offer (e.g. Another shop quoted 1800)"
                          className="flex-1 bg-transparent px-1 text-sm text-white placeholder:text-zinc-500 focus:outline-none"
                        />
                      )}

                      <button
                        type="submit"
                        disabled={busy || recording}
                        aria-label="Send reply"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#0B0C0E] transition hover:bg-zinc-200 disabled:opacity-40"
                      >
                        <ArrowUp className="h-4 w-4 stroke-[2.5]" />
                      </button>
                    </div>
                  </form>
                </BorderBeam>

                {/* Walk Away vs Decisive Neon-Lime Accept CTA (mesh3d.gallery + beautifului.dev #04) */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      submitTurn({
                        textOverride: "Walk away",
                        directAction: "walk_away",
                      })
                    }
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-[#2E3038] bg-[#16171C] py-2.5 text-xs font-semibold text-zinc-200 transition hover:border-red-400/40 hover:text-red-200 disabled:opacity-50"
                  >
                    <Footprints className="h-3.5 w-3.5" />
                    Walk Away
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      submitTurn({
                        textOverride: `Accept ₹${price.toLocaleString("en-IN")}`,
                        directAction: "accept",
                      })
                    }
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-[#E8FF47] py-2.5 text-xs font-bold text-[#0B0C0E] shadow-[0_6px_22px_rgba(232,255,71,0.22)] transition hover:brightness-95 disabled:opacity-50"
                  >
                    Accept ₹{price.toLocaleString("en-IN")}
                    <CornerDownLeft className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* RIGHT RAIL */}
        <div className="order-3 shrink-0 border-t border-[#222328] bg-[#0B0C0E]/90 lg:w-[340px] lg:border-l lg:border-t-0 xl:w-[400px]">
          {activeScenario && (
            <NegotiationFeed
              scenario={activeScenario}
              currentPrice={price}
              targetPrice={targetPrice}
              usedReasons={gameState?.used_reasons ?? []}
              history={history}
            />
          )}
        </div>
      </main>
    </div>
  );
}
