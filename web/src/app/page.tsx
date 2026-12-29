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
  Lightbulb,
  MessageSquareQuote,
  Mic,
  PhoneCall,
  Plus,
  RotateCcw,
  Share2,
  ShieldAlert,
  Sliders,
  Square,
  Target,
  ThumbsDown,
  ThumbsUp,
  Timer,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import { ThinkingOrb } from "thinking-orbs";
import { AudioPlayer } from "@/components/AudioPlayer";
import { BackgroundAmbience, type AmbienceKind } from "@/components/BackgroundAmbience";
import { CreateScenarioModal } from "@/components/CreateScenarioModal";
import { EnergyMeshCanvas } from "@/components/EnergyMeshCanvas";
import { MOOD_THEME, MoodOrb } from "@/components/MoodOrb";
import { NegotiationFeed } from "@/components/NegotiationFeed";
import { ReportCard } from "@/components/ReportCard";
import { ScenarioSidebar } from "@/components/ScenarioSidebar";
import { SocialHubModal } from "@/components/SocialHubModal";
import { ToolkitModal } from "@/components/ToolkitModal";
import { VoiceLoader } from "@/components/VoiceLoader";
import {
  clearProgress,
  deleteCustomScenario,
  emptyProgress,
  loadProgress,
  recordMistakeProgress,
  recordRoundProgress,
  saveCustomScenario,
  summarizeProgress,
  unlockAllLevels,
  type ProgressStore,
} from "@/lib/progress";
import { decodeSharePayload, encodeSharePayload } from "@/lib/share";
import type {
  CustomScenarioConfig,
  DailyChallengeInfo,
  GameState,
  LiveCoachFeedback,
  ReportCard as ReportCardType,
  Scenario,
  SpeakingFeedback,
  TurnEntry,
  TurnHint,
} from "@/lib/types";
import { startWavRecorder, type ActiveRecorder } from "@/lib/wavRecorder";

const PAY_LESS_STARTERS = [
  { label: "Competitor quote", text: "Another shop quoted much less (competitor)" },
  { label: "Tight budget", text: "My budget is really tight right now" },
  { label: "Point out defect", text: "There is a defect here, please reduce the price" },
  { label: "Ask free warranty", text: "Include a free warranty and home delivery at a fair price" },
];

const EARN_MORE_STARTERS = [
  { label: "Competing offer", text: "I have another competitor offer paying more" },
  { label: "Loyalty & commitment", text: "With my loyalty and skills, I expect a higher offer" },
  { label: "Extra responsibilities", text: "I can take on bulk extra scope for a better salary" },
  { label: "Joining bonus", text: "Add a signing bonus to bridge the package gap" },
];

const TRICK_LABELS: Record<string, string> = {
  last_piece: "Trick: Last piece urgency",
  another_buyer: "Trick: Another buyer waiting",
  budget_freeze: "Trick: Fixed budget cap",
  other_candidate: "Trick: Competing candidate",
};

const MAX_RECORD_SECONDS = 30;

export default function HomePage() {
  const [initialized, setInitialized] = useState<boolean>(false);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [selectedId, setSelectedId] = useState<string>("scooter");
  const [customConfig, setCustomConfig] = useState<CustomScenarioConfig | null>(null);
  const [targetPrice, setTargetPrice] = useState<number | null>(null);
  const [targetInput, setTargetInput] = useState<string>("");
  const [friendChallenge, setFriendChallenge] = useState<{
    name: string;
    score: number;
    price?: number | null;
  } | null>(null);

  const [mock, setMock] = useState<boolean>(false);
  const [showMockToggle, setShowMockToggle] = useState<boolean>(false);
  const [downloadEnabled, setDownloadEnabled] = useState<boolean>(false);
  const [v4ProConfigured, setV4ProConfigured] = useState<boolean>(false);
  const [hubOpen, setHubOpen] = useState<boolean>(false);
  const [hubTab, setHubTab] = useState<"leaderboard" | "daily" | "ratings">("leaderboard");
  const [toolkitOpen, setToolkitOpen] = useState<boolean>(false);
  const [toolkitTab, setToolkitTab] = useState<"tactics" | "builder" | "voice">("tactics");
  const [createOpen, setCreateOpen] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [dailyChallenge, setDailyChallenge] = useState<DailyChallengeInfo | null>(null);
  const [isDailyRound, setIsDailyRound] = useState<boolean>(false);
  const [activeDrill, setActiveDrill] = useState<string | null>(null);

  const [backupOption, setBackupOption] = useState<string>("");
  const [speakerOverride, setSpeakerOverride] = useState<string>("");
  const [paceMultiplier, setPaceMultiplier] = useState<number>(1.0);
  const [coachLanguage, setCoachLanguage] = useState<string>("en-IN");
  const [ambience, setAmbience] = useState<AmbienceKind>("off");
  const [ambienceVolume, setAmbienceVolume] = useState<number>(0.65);
  const [strictLocks, setStrictLocks] = useState<boolean>(false);
  const [handsFreeMode, setHandsFreeMode] = useState<boolean>(false);
  const [pressureEnabled, setPressureEnabled] = useState<boolean>(false);
  const [pressureLeft, setPressureLeft] = useState<number>(20);
  const [turnHint, setTurnHint] = useState<TurnHint | null>(null);
  const [loadingHint, setLoadingHint] = useState<boolean>(false);
  const [speakingFeedback, setSpeakingFeedback] = useState<SpeakingFeedback | null>(null);
  const lastDurationRef = useRef<number | null>(null);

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
  const [coachVoiceEnabled, setCoachVoiceEnabled] = useState(true);
  const [coachInterveneEnabled, setCoachInterveneEnabled] = useState(true);
  const [liveCoach, setLiveCoach] = useState<LiveCoachFeedback | null>(null);
  const [liveCoachAudioUrl, setLiveCoachAudioUrl] = useState<string | null>(null);
  const [sellerAudioDone, setSellerAudioDone] = useState(true);
  const [sellerPlayKey, setSellerPlayKey] = useState(0);
  const [coachPlayKey, setCoachPlayKey] = useState(0);
  const [coachSynthSpeaking, setCoachSynthSpeaking] = useState(false);
  const [pendingDraftText, setPendingDraftText] = useState<string | null>(null);
  const [pendingDirectAction, setPendingDirectAction] = useState<"accept" | "walk_away" | null>(
    null
  );
  const [unranked, setUnranked] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [progressStore, setProgressStore] = useState<ProgressStore>(() => emptyProgress());

  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const recorderRef = useRef<ActiveRecorder | null>(null);
  const startSeqRef = useRef(0);
  const sessionRef = useRef<{ id: string | null; token: string | null; mock: boolean }>({
    id: null,
    token: null,
    mock: false,
  });
  const submitTurnRef = useRef<
    ((options?: {
      textOverride?: string;
      directAction?: "accept" | "walk_away";
      bypassCoach?: boolean;
      timeout?: boolean;
    }) => Promise<void>) | null
  >(null);

  const [feedbackSentTurns, setFeedbackSentTurns] = useState<Record<number, boolean>>({});
  const [showAdmin, setShowAdmin] = useState(false);
  const [downloadPassword, setDownloadPassword] = useState("");
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    sessionRef.current = { id: sessionId, token: sessionToken, mock };
  }, [sessionId, sessionToken, mock]);

  const stopCoachSpeech = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setCoachSynthSpeaking(false);
  }, []);

  const speakWithSynth = useCallback((text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.02;
    utter.onend = () => setCoachSynthSpeaking(false);
    utter.onerror = () => setCoachSynthSpeaking(false);
    setCoachSynthSpeaking(true);
    window.speechSynthesis.speak(utter);
  }, []);

  useEffect(() => () => stopCoachSpeech(), [stopCoachSpeech]);

  useEffect(() => {
    setProgressStore(loadProgress());
  }, []);

  const startRound = useCallback(
    async (opts: {
      scenarioId?: string;
      custom?: CustomScenarioConfig | null;
      target?: number | null;
      useMock: boolean;
      maxTurnsOverride?: number | null;
      speakerOverride?: string | null;
      paceMultiplier?: number;
      coachLanguage?: string;
      backupOption?: string;
    }) => {
      stopCoachSpeech();
      setBusy(true);
      setErrorMsg(null);
      setUncertainMsg(null);
      setAudioWarning(null);
      setHeardText("");
      setTypedText("");
      setHistory([]);
      setReportCard(null);
      setLiveCoach(null);
      setLiveCoachAudioUrl(null);
      setPendingDraftText(null);
      setPendingDirectAction(null);
      setUnranked(false);
      setSellerAudioDone(true);
      setFeedbackSentTurns({});
      setTurnHint(null);
      setSpeakingFeedback(null);
      setPressureLeft(20);
      lastDurationRef.current = null;
      const effectiveSpeakerOverride =
        opts.speakerOverride !== undefined ? opts.speakerOverride : speakerOverride;
      const reqSeq = ++startSeqRef.current;
      try {
        const res = await fetch("/api/game/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scenario_id: opts.scenarioId ?? "scooter",
            custom_scenario: opts.custom ?? null,
            target_price: opts.target ?? null,
            mock: opts.useMock,
            speaker_override: effectiveSpeakerOverride || null,
            pace_multiplier: opts.paceMultiplier ?? paceMultiplier,
            coach_language: opts.coachLanguage ?? coachLanguage,
            backup_option: opts.backupOption ?? backupOption,
            max_turns_override: opts.maxTurnsOverride ?? null,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Could not start game");
        if (reqSeq !== startSeqRef.current) return;
        setSessionId(data.session_id);
        setSessionToken(data.session_token || null);
        setActiveScenario(data.scenario);
        setGameState(data.state);
        setSellerLine(data.seller_line);
        setAudioUrl(data.audio_url);
        setAudioWarning(data.audio_warning || null);
        setSellerPlayKey((k) => k + 1);
        setUnranked(Boolean(data.unranked));
      } catch (err) {
        if (reqSeq === startSeqRef.current) {
          setErrorMsg(err instanceof Error ? err.message : "Failed to connect to backend");
        }
      } finally {
        if (reqSeq === startSeqRef.current) {
          setBusy(false);
        }
      }
    },
    [stopCoachSpeech, speakerOverride, paceMultiplier, coachLanguage, backupOption]
  );

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const params = new URLSearchParams(window.location.search);
        const devMode = params.get("dev") === "1" || params.get("mock") === "1";
        const sharedRaw = params.get("s");
        const shared = sharedRaw ? decodeSharePayload(sharedRaw) : null;

        const [healthRes, scenRes, dailyRes] = await Promise.all([
          fetch("/api/health"),
          fetch("/api/scenarios"),
          fetch("/api/daily"),
        ]);
        const health = await healthRes.json();
        const scenList: Scenario[] = await scenRes.json();
        const dailyJson: DailyChallengeInfo | null = dailyRes.ok ? await dailyRes.json() : null;
        if (cancelled) return;

        const defaultMock = !health.has_api_key || params.get("mock") === "1";
        setMock(defaultMock);
        setShowMockToggle(!health.has_api_key || devMode);
        setDownloadEnabled(Boolean(health.download_enabled));
        setV4ProConfigured(Boolean(health.v4_pro_configured));
        setScenarios(scenList);
        if (dailyJson) setDailyChallenge(dailyJson);
        setInitialized(true);

        if (shared?.friendScore !== null && shared?.friendScore !== undefined) {
          setFriendChallenge({
            name: shared.friendName || "A friend",
            score: shared.friendScore,
            price: shared.friendPrice ?? null,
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
        if (!cancelled) {
          setInitialized(true);
          setErrorMsg("Backend API is unreachable. Start FastAPI on port 8000.");
        }
      }
    }
    init();
    return () => {
      cancelled = true;
    };
    // Run initial session boot only once on mount; changing Toolkit settings must not restart the round.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopAndTranscribe = useCallback(async (autoSubmit = false) => {
    const rec = recorderRef.current;
    recorderRef.current = null;
    setRecording(false);
    setRecordSeconds(0);
    const { id: sid, token: stoken, mock: useMock } = sessionRef.current;
    if (!rec || !sid) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const { blob, durationSeconds } = await rec.stop();
      lastDurationRef.current = durationSeconds;
      const form = new FormData();
      form.append("file", blob, "reply.wav");
      form.append("mock", String(useMock));
      if (stoken) form.append("session_token", stoken);
      const res = await fetch(`/api/game/${sid}/transcribe`, {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Transcription failed");
      const spokenText = String(data.transcript || "").trim();
      setTypedText("");
      setHeardText(spokenText);
      if (autoSubmit && spokenText && submitTurnRef.current) {
        setBusy(false);
        await submitTurnRef.current({ textOverride: spokenText });
        return;
      }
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
      stopCoachSpeech();
      // Interrupting seller speech immediately when tapping mic
      setSellerAudioDone(true);
      const rec = await startWavRecorder(
        handsFreeMode
          ? {
              onSilenceDetected: () => {
                void stopAndTranscribe(true);
              },
            }
          : undefined
      );
      recorderRef.current = rec;
      setRecordSeconds(0);
      setRecording(true);
    } catch {
      setErrorMsg("Microphone access denied or unavailable.");
    }
  };

  const fetchTurnHint = async () => {
    if (!sessionId || busy) return;
    setLoadingHint(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/game/${sessionId}/hint`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_token: sessionToken, mock }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Hint unavailable");
      if (data.session_token) setSessionToken(data.session_token);
      setTurnHint(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Hint unavailable");
    } finally {
      setLoadingHint(false);
    }
  };

  const submitTurn = async (options?: {
    textOverride?: string;
    directAction?: "accept" | "walk_away";
    bypassCoach?: boolean;
    timeout?: boolean;
  }) => {
    if (!sessionId) return;
    const directAction = options?.directAction;
    const isTimeout = Boolean(options?.timeout);
    const text = (options?.textOverride ?? (heardText.trim() || typedText.trim())).trim();
    if (!text && !directAction && !isTimeout) {
      setErrorMsg("Record your voice or type an offer first.");
      return;
    }
    const currentTurn = gameState?.turn ?? 0;
    const pendingTarget = Number(targetInput);
    const effectiveTarget =
      currentTurn === 0 && !targetPrice && pendingTarget > 0 ? pendingTarget : targetPrice;
    if (currentTurn === 0 && !targetPrice && pendingTarget > 0) {
      setTargetPrice(pendingTarget);
    }
    setBusy(true);
    setErrorMsg(null);
    setUncertainMsg(null);
    stopCoachSpeech();
    setLiveCoach(null);
    setLiveCoachAudioUrl(null);
    try {
      const res = await fetch(`/api/game/${sessionId}/turn`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          player_text: text,
          mock,
          session_token: sessionToken,
          direct_action: directAction ?? null,
          target_price: currentTurn === 0 ? effectiveTarget : null,
          intervene_on_mistake: coachInterveneEnabled && !options?.bypassCoach && !isTimeout,
          timeout: isTimeout,
          duration_seconds: lastDurationRef.current,
          coach_language: coachLanguage,
        }),
      });
      lastDurationRef.current = null;
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Turn failed");
      if (data.uncertain) {
        setUncertainMsg(data.message || "Please repeat: that was not clear.");
        return;
      }
      if (data.session_token) setSessionToken(data.session_token);
      if (data.speaking_feedback) setSpeakingFeedback(data.speaking_feedback);
      setTurnHint(null);
      setPressureLeft(20);
      if (data.coach?.mistake_type && !options?.bypassCoach) {
        setProgressStore(recordMistakeProgress(data.coach.mistake_type));
      }
      if (data.intervened) {
        setSellerAudioDone(true);
        setLiveCoach(data.coach || null);
        setLiveCoachAudioUrl(data.coach_audio_url || null);
        setCoachPlayKey((k) => k + 1);
        setPendingDraftText(text);
        setPendingDirectAction(directAction ?? null);
        if (!directAction) setTypedText(text);
        setHeardText("");
        return;
      }
      setPendingDraftText(null);
      setPendingDirectAction(null);
      setUnranked(Boolean(data.unranked));
      setGameState(data.state);
      setSellerLine(data.seller_line);
      setAudioUrl(data.audio_url);
      setAudioWarning(data.audio_warning || null);
      setSellerPlayKey((k) => k + 1);
      setSellerAudioDone(!data.audio_url);
      setLiveCoach(data.coach || null);
      setLiveCoachAudioUrl(data.coach_audio_url || null);
      setCoachPlayKey((k) => k + 1);
      setHistory(data.history || []);
      setReportCard(data.report_card || null);
      if (data.report_card && activeScenario) {
        setProgressStore(
          recordRoundProgress({
            id: sessionId,
            scenarioId: activeScenario.id,
            scenarioTitle: activeScenario.title,
            score: data.report_card.score,
            status: data.report_card.status,
            unranked: Boolean(data.report_card.unranked || data.unranked),
            concessionsCount: (data.report_card.concessions ?? []).length,
            isDaily: isDailyRound,
          })
        );
      }
      setTypedText("");
      setHeardText("");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "API request failed");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    submitTurnRef.current = submitTurn;
  });

  const retryLastTurn = async (suggestedLine?: string) => {
    if (!sessionId || history.length === 0) return;
    stopCoachSpeech();
    setRetrying(true);
    setErrorMsg(null);
    setUncertainMsg(null);
    try {
      const res = await fetch(`/api/game/${sessionId}/retry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_token: sessionToken }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Could not rewind turn");
      if (data.session_token) setSessionToken(data.session_token);
      setGameState(data.state);
      setSellerLine(data.seller_line);
      setAudioUrl(data.audio_url ?? null);
      setHistory(data.history || []);
      setReportCard(null);
      setUnranked(true);
      setLiveCoach(null);
      setLiveCoachAudioUrl(null);
      setPendingDraftText(null);
      setPendingDirectAction(null);
      setHeardText("");
      setTypedText(suggestedLine ?? "");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not retry turn");
    } finally {
      setRetrying(false);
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

  const shareScenarioLink = async (
    friendName?: string,
    friendScore?: number,
    friendPrice?: number
  ) => {
    const token = encodeSharePayload({
      scenarioId: customConfig ? undefined : selectedId,
      custom: customConfig ?? undefined,
      targetPrice,
      friendName: friendName ?? null,
      friendScore: friendScore ?? null,
      friendPrice: friendPrice ?? null,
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
  const progressSummary = summarizeProgress(progressStore);

  useEffect(() => {
    if (
      !pressureEnabled ||
      gameState?.status !== "playing" ||
      busy ||
      recording ||
      Boolean(liveCoach?.intervened)
    ) {
      return;
    }
    const t = window.setInterval(() => {
      setPressureLeft((prev) => {
        if (prev <= 1) {
          void submitTurn({ timeout: true });
          return 20;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pressureEnabled, gameState?.status, busy, recording, liveCoach?.intervened, sessionId]);

  const startDailyChallengeRound = () => {
    if (!dailyChallenge) return;
    setCustomConfig(null);
    setFriendChallenge(null);
    setActiveDrill(null);
    setIsDailyRound(true);
    setSelectedId(dailyChallenge.challenge.scenario_id);
    setTargetPrice(dailyChallenge.challenge.target_price);
    setTargetInput(String(dailyChallenge.challenge.target_price));
    void startRound({
      scenarioId: dailyChallenge.challenge.scenario_id,
      target: dailyChallenge.challenge.target_price,
      useMock: mock,
    });
  };

  const startMistakeDrill = (mistakeType: string) => {
    const drillScenarioMap: Record<string, string> = {
      accepted_opening: "scooter",
      no_reason: "vegetable_market",
      repeated_reason: "tailor",
      rude: "auto_fare",
      extreme_offer: "used_phone",
      fatal_walk_away: "market_jacket",
      stalled_turn: "scooter",
    };
    const scenarioId = drillScenarioMap[mistakeType] ?? "scooter";
    setCustomConfig(null);
    setFriendChallenge(null);
    setIsDailyRound(false);
    setActiveDrill(mistakeType);
    setSelectedId(scenarioId);
    setTargetPrice(null);
    setTargetInput("");
    void startRound({ scenarioId, target: null, useMock: mock, maxTurnsOverride: 3 });
  };

  // Enforce one dominant active BorderBeam per viewport
  const passageBeamActive = busy || isSpeaking;
  const micBeamActive = recording && !passageBeamActive;

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#090A0D] text-[#F5F5F2]">
      <BackgroundAmbience kind={ambience} volume={ambienceVolume} />
      <CreateScenarioModal
        open={createOpen}
        ambience={ambience}
        onChangeAmbience={setAmbience}
        onClose={() => setCreateOpen(false)}
        onStartCustom={(config, target, saveLib) => {
          if (saveLib) {
            setProgressStore(saveCustomScenario(config, target));
          }
          // Always respect the custom scenario's chosen voice gender (clear any prior Toolkit override).
          setSpeakerOverride("");
          setCustomConfig(config);
          setFriendChallenge(null);
          setIsDailyRound(false);
          setActiveDrill(null);
          setTargetPrice(target);
          setTargetInput(target ? String(target) : "");
          startRound({ custom: config, target, useMock: mock, speakerOverride: "" });
        }}
      />
      <ToolkitModal
        open={toolkitOpen}
        initialTab={toolkitTab}
        mock={mock}
        backupOption={backupOption}
        speakerOverride={speakerOverride}
        paceMultiplier={paceMultiplier}
        coachLanguage={coachLanguage}
        ambience={ambience}
        ambienceVolume={ambienceVolume}
        savedScenarios={progressSummary.savedScenarios}
        onChangeBackupOption={setBackupOption}
        onChangeSpeakerOverride={setSpeakerOverride}
        onChangePaceMultiplier={setPaceMultiplier}
        onChangeCoachLanguage={setCoachLanguage}
        onChangeAmbience={setAmbience}
        onChangeAmbienceVolume={setAmbienceVolume}
        onLaunchCustom={(cfg, target) => {
          setSpeakerOverride("");
          setCustomConfig(cfg);
          setFriendChallenge(null);
          setIsDailyRound(false);
          setActiveDrill(null);
          setTargetPrice(target);
          setTargetInput(target ? String(target) : "");
          void startRound({ custom: cfg, target, useMock: mock, speakerOverride: "" });
        }}
        onSaveCustom={(cfg, target) => setProgressStore(saveCustomScenario(cfg, target))}
        onDeleteSaved={(id) => setProgressStore(deleteCustomScenario(id))}
        onApplyAndRestart={() =>
          startRound({
            scenarioId: selectedId,
            custom: customConfig,
            target: targetPrice,
            useMock: mock,
            speakerOverride,
            paceMultiplier,
            coachLanguage,
            backupOption,
          })
        }
        onClose={() => setToolkitOpen(false)}
      />
      <SocialHubModal
        open={hubOpen}
        initialTab={hubTab}
        v4ProConfigured={v4ProConfigured}
        scenarios={scenarios}
        daily={dailyChallenge}
        progress={progressSummary}
        onStartDaily={startDailyChallengeRound}
        onClose={() => setHubOpen(false)}
      />

      {/* Full-Bleed Top Studio Header */}
      <header className="sticky top-0 z-30 w-full border-b border-[#1C1E24] bg-[#0D0E12]/92 backdrop-blur-xl">
        <div className="flex w-full flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6 sm:py-2.5">
          <div className="flex items-center gap-2">
            <div className="font-display flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#E8FF47] text-xs font-bold text-[#090A0D]">
              S
            </div>
            <h1 className="font-display text-sm font-bold tracking-tight text-[#F5F5F2] sm:text-lg">
              Standoff
            </h1>
          </div>

          <div
            role="status"
            aria-live="polite"
            className="hidden items-center gap-2.5 rounded-full border border-[#272A33] bg-[#090A0D] px-3.5 py-1 text-xs text-[#D4D6DC] md:flex"
          >
            {!initialized ? (
              <>
                <span className="h-2 w-2 rounded-full bg-[#6D727D]" />
                <span>Connecting studio...</span>
              </>
            ) : recording ? (
              <>
                <ThinkingOrb state="listening" size={20} theme="dark" aria-hidden="true" />
                <span>Listening...</span>
              </>
            ) : busy ? (
              <>
                <ThinkingOrb state="solving" size={20} theme="dark" aria-hidden="true" />
                <span>Evaluating...</span>
              </>
            ) : isSpeaking ? (
              <>
                <ThinkingOrb state="composing" size={20} theme="dark" aria-hidden="true" />
                <span>Speaking...</span>
              </>
            ) : (
              <>
                <span
                  className={`h-2 w-2 rounded-full ${
                    mock ? "bg-sky-400" : "bg-emerald-400"
                  }`}
                />
                <span>{mock ? "Practice mode" : "Sarvam live"}</span>
              </>
            )}

            {initialized && activeScenario && (
              <>
                <span className="text-[#3A3F4C]">·</span>
                <span className="font-medium text-[#F5F5F2]">{activeScenario.title}</span>
                <span className="text-[#3A3F4C]">·</span>
                <span className="font-mono-num text-[#9BA0AA]">
                  Turn {turn}/{maxTurns}
                </span>
                {unranked && (
                  <>
                    <span className="text-[#3A3F4C]">·</span>
                    <span className="font-medium text-amber-300">Unranked</span>
                  </>
                )}
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setCoachInterveneEnabled((v) => !v)}
              aria-pressed={coachInterveneEnabled}
              title="Pause and warn before risky mistakes reach the seller"
              className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition sm:gap-1.5 sm:px-2.5 sm:py-1.5 sm:text-xs ${
                coachInterveneEnabled
                  ? "border-amber-400/40 bg-amber-500/15 text-amber-200"
                  : "border-[#272A33] bg-[#12141A] text-[#9BA0AA] hover:text-white"
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Coach Intervene</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !coachVoiceEnabled;
                if (!next) stopCoachSpeech();
                setCoachVoiceEnabled(next);
              }}
              aria-pressed={coachVoiceEnabled}
              title="Toggle voice coach"
              className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition sm:gap-1.5 sm:px-2.5 sm:py-1.5 sm:text-xs ${
                coachVoiceEnabled
                  ? "border-sky-400/40 bg-sky-500/15 text-sky-200"
                  : "border-[#272A33] bg-[#12141A] text-[#9BA0AA] hover:text-white"
              }`}
            >
              {coachVoiceEnabled ? (
                <Volume2 className="h-3.5 w-3.5" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">Coach Voice</span>
            </button>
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
                className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition sm:px-2.5 sm:py-1.5 sm:text-xs ${
                  mock
                    ? "border-[#272A33] bg-[#12141A] text-[#D4D6DC] hover:border-[#3A3F4C]"
                    : "border-emerald-400/40 bg-emerald-500/15 text-emerald-300"
                }`}
              >
                {mock ? "Mock" : "Live"}
              </button>
            )}
            <button
              type="button"
              onClick={() => shareScenarioLink()}
              aria-label="Share scenario link"
              className="flex items-center gap-1 rounded-lg border border-[#272A33] bg-[#12141A] px-2 py-1 text-[11px] font-medium text-[#D4D6DC] transition hover:border-[#3A3F4C] hover:text-white sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-xs"
            >
              {copiedLink ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Share2 className="h-3.5 w-3.5" />
              )}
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
              aria-label="Restart round"
              className="flex items-center gap-1 rounded-lg border border-[#272A33] bg-[#12141A] px-2 py-1 text-[11px] font-medium text-[#D4D6DC] transition hover:border-[#3A3F4C] hover:text-white disabled:opacity-50 sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setToolkitTab("tactics");
                setToolkitOpen(true);
              }}
              aria-label="Open negotiation toolkit and voice customization"
              className="flex items-center gap-1 rounded-lg border border-[#272A33] bg-[#12141A] px-2 py-1 text-[11px] font-medium text-[#D4D6DC] transition hover:border-[#E8FF47]/50 hover:text-white sm:gap-1.5 sm:px-2.5 sm:py-1.5 sm:text-xs"
            >
              <Sliders className="h-3.5 w-3.5 text-[#E8FF47]" />
              <span>Toolkit</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setHubTab("leaderboard");
                setHubOpen(true);
              }}
              aria-label="Open leaderboard, daily challenge, and ratings"
              className="flex items-center gap-1 rounded-lg border border-[#272A33] bg-[#12141A] px-2 py-1 text-[11px] font-medium text-[#D4D6DC] transition hover:border-[#E8FF47]/50 hover:text-white sm:gap-1.5 sm:px-2.5 sm:py-1.5 sm:text-xs"
            >
              <Trophy className="h-3.5 w-3.5 text-[#E8FF47]" />
              <span className="sm:hidden">Hub</span>
              <span className="hidden sm:inline">Arena Hub</span>
            </button>
            {downloadEnabled && (
              <button
                type="button"
                onClick={() => setShowAdmin((v) => !v)}
                className="rounded-lg border border-[#272A33] bg-[#12141A] px-3 py-1.5 text-xs text-[#D4D6DC] transition hover:border-[#3A3F4C]"
              >
                Exports
              </button>
            )}
          </div>
        </div>
      </header>

      {downloadEnabled && showAdmin && (
        <div className="w-full border-b border-[#1C1E24] bg-[#0D0E12] px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <input
                type="password"
                value={downloadPassword}
                onChange={(e) => setDownloadPassword(e.target.value)}
                placeholder="Admin download password"
                className="min-w-[200px] flex-1 rounded-lg border border-[#272A33] bg-[#090A0D] px-3 py-1.5 text-xs text-[#F5F5F2] focus:border-[#E8FF47] focus:outline-none sm:max-w-xs"
              />
              <button
                type="button"
                onClick={() => downloadCsv("scores")}
                className="flex items-center gap-1.5 rounded-lg border border-[#272A33] bg-[#12141A] px-3 py-1.5 text-xs text-[#D4D6DC] hover:text-white"
              >
                <Download className="h-3.5 w-3.5" /> scores.csv
              </button>
              <button
                type="button"
                onClick={() => downloadCsv("feedback")}
                className="flex items-center gap-1.5 rounded-lg border border-[#272A33] bg-[#12141A] px-3 py-1.5 text-xs text-[#D4D6DC] hover:text-white"
              >
                <Download className="h-3.5 w-3.5" /> feedback.csv
              </button>
              {downloadError && <span className="text-xs text-red-400">{downloadError}</span>}
            </div>
            <button
              type="button"
              onClick={() => setShowAdmin(false)}
              className="rounded-lg p-1 text-[#9BA0AA] hover:text-white"
              aria-label="Close admin panel"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Full-Viewport 100vw Edge-to-Edge Studio Split */}
      <main className="flex min-h-[calc(100vh-50px)] w-full flex-col lg:flex-row">
        {/* Mobile Scenario Switcher */}
        <div className="flex gap-2 border-b border-[#1C1E24] bg-[#0D0E12] p-3 lg:hidden">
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
                setTargetPrice(null);
                setTargetInput("");
                startRound({ scenarioId: nextId, target: null, useMock: mock });
              }}
              className="select-clean w-full appearance-none rounded-lg border border-[#272A33] bg-[#12141A] px-3 py-2 pr-8 text-sm font-medium text-[#F5F5F2] focus:outline-none"
            >
              {customConfig && (
                <option value="__custom__" className="bg-[#12141A] text-[#F5F5F2]">
                  {customConfig.title} · ₹{customConfig.opening_price.toLocaleString("en-IN")}
                </option>
              )}
              {scenarios.map((s) => {
                const locked = strictLocks && (s.level ?? 1) > progressSummary.unlockedLevel;
                return (
                  <option
                    key={s.id}
                    value={s.id}
                    disabled={locked}
                    className="bg-[#12141A] text-[#F5F5F2]"
                  >
                    {locked ? "🔒 " : ""}L{s.level ?? 1} · {s.title} · ₹{s.opening_price.toLocaleString("en-IN")}
                  </option>
                );
              })}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9BA0AA]" />
          </div>
          <button
            type="button"
            disabled={busy || !dailyChallenge}
            onClick={startDailyChallengeRound}
            className="flex shrink-0 items-center gap-1 rounded-lg border border-[#E8FF47]/45 bg-[#12141A] px-2.5 py-2 text-xs font-semibold text-[#E8FF47]"
          >
            Daily
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setCreateOpen(true)}
            className="flex shrink-0 items-center gap-1 rounded-lg bg-[#E8FF47] px-3 py-2 text-xs font-bold text-[#090A0D]"
          >
            <Plus className="h-3.5 w-3.5" /> Custom
          </button>
        </div>

        {/* Left Scenario Rail */}
        <div className="hidden shrink-0 border-r border-[#1C1E24] bg-[#0D0E12] lg:block lg:w-[280px] xl:w-[300px]">
          <ScenarioSidebar
            scenarios={scenarios}
            selectedId={selectedId}
            isCustomActive={Boolean(customConfig)}
            busy={busy}
            progress={progressSummary}
            strictLocks={strictLocks}
            daily={dailyChallenge}
            onSelect={(id) => {
              setCustomConfig(null);
              setFriendChallenge(null);
              setIsDailyRound(false);
              setActiveDrill(null);
              setSelectedId(id);
              setTargetPrice(null);
              setTargetInput("");
              startRound({ scenarioId: id, target: null, useMock: mock });
            }}
            onStartDaily={startDailyChallengeRound}
            onOpenCreate={() => setCreateOpen(true)}
            onLaunchSaved={(saved) => {
              setSpeakerOverride("");
              setCustomConfig(saved.config);
              setFriendChallenge(null);
              setIsDailyRound(false);
              setActiveDrill(null);
              setTargetPrice(saved.targetPrice);
              setTargetInput(saved.targetPrice ? String(saved.targetPrice) : "");
              void startRound({
                custom: saved.config,
                target: saved.targetPrice,
                useMock: mock,
                speakerOverride: "",
              });
            }}
            onStartDrill={startMistakeDrill}
            onToggleStrictLocks={() => setStrictLocks((v) => !v)}
            onUnlockAll={() => setProgressStore(unlockAllLevels())}
            onClearProgress={() => setProgressStore(clearProgress())}
          />
        </div>

        {/* Center Voice & Negotiation Stage */}
        <section className="order-1 relative flex min-w-0 flex-1 flex-col justify-between overflow-hidden bg-[#090A0D] lg:order-2">
          {/* Bespoke MengTo 3D Sphere Studio Visual integrated seamlessly into dark obsidian */}
          <div className="pointer-events-none absolute -right-24 -top-20 hidden h-[360px] w-[360px] opacity-35 transition-transform duration-500 sm:block lg:h-[420px] lg:w-[420px]"
            style={{
              transform: isSpeaking ? "scale(1.05)" : recording ? "scale(1.03)" : "scale(1)",
            }}
          >
            <img
              src="/images/standoff-sphere-stage.jpg"
              alt=""
              width={1024}
              height={1024}
              aria-hidden="true"
              className="h-full w-full object-contain mix-blend-screen [mask-image:radial-gradient(circle,black_38%,transparent_72%)]"
            />
          </div>

          <EnergyMeshCanvas
            mood={mood}
            micLevel={micLevel}
            isSpeaking={isSpeaking}
            isWorking={busy}
          />

          <div className="relative z-10 space-y-3 p-4 sm:p-5">
            {friendChallenge && (
              <div className="flex items-center justify-between rounded-xl border border-[#E8FF47]/35 bg-[#E8FF47]/10 px-4 py-2 text-xs text-[#E8FF47]">
                <span className="flex items-center gap-2 font-medium">
                  <Trophy className="h-4 w-4" />
                  Challenge from <strong>{friendChallenge.name}</strong>: Beat {friendChallenge.score}/100
                </span>
              </div>
            )}

            {activeDrill && gameState?.status === "playing" && (
              <div className="flex items-center justify-between rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-2 text-xs text-amber-200">
                <span className="flex items-center gap-2 font-medium">
                  <Zap className="h-4 w-4" />
                  Focused Drill: Practise fixing &ldquo;{activeDrill.replace(/_/g, " ")}&rdquo; on every turn
                </span>
                <button
                  type="button"
                  onClick={() => setActiveDrill(null)}
                  className="text-[11px] underline"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Flat, Clean Counterparty Stage */}
            {activeScenario && gameState && (
              <div className="rounded-2xl border border-[#1C1E24] bg-[#12141A]/85 p-5 backdrop-blur-md">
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
                      <div className="text-xs font-medium text-[#9BA0AA]">
                        {activeScenario.title}
                        {activeScenario.language_code ? ` · ${activeScenario.language_code}` : ""}
                      </div>
                      <h2 className="font-display text-2xl font-bold capitalize text-[#F5F5F2] sm:text-3xl">
                        {activeScenario.seller_name}
                      </h2>
                      <p className="text-xs text-[#9BA0AA]">{activeScenario.item}</p>
                    </div>
                  </div>
                  <span
                    className="shrink-0 rounded-full border px-3 py-1 text-xs font-semibold"
                    style={{
                      color: moodTheme.accent,
                      backgroundColor: moodTheme.pillBg,
                      borderColor: moodTheme.border,
                    }}
                  >
                    {recording ? "Listening..." : busy ? "Evaluating..." : moodTheme.label}
                  </span>
                </div>

                {/* Open Price & Patience Strip separated by hairline */}
                <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[#1C1E24] pt-4 sm:grid-cols-2 sm:items-end">
                  <div>
                    <div className="text-xs text-[#9BA0AA]">Their current price</div>
                    <div className="mt-1 flex items-baseline gap-3">
                      <span className="font-display font-mono-num text-3xl font-bold text-[#F5F5F2] sm:text-4xl">
                        ₹{price.toLocaleString("en-IN")}
                      </span>
                      <span
                        className={`font-mono-num text-xs font-semibold ${
                          diff > 0 ? "text-emerald-400" : "text-[#9BA0AA]"
                        }`}
                      >
                        {diff > 0
                          ? activeScenario.direction === "earn_more"
                            ? `+₹${diff.toLocaleString("en-IN")} gained`
                            : `Saved ₹${diff.toLocaleString("en-IN")}`
                          : "Opening quote"}
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#9BA0AA]">Seller patience</span>
                      <span className="font-mono-num font-semibold text-[#F5F5F2]">
                        {patience}% · Turn {turn}/{maxTurns}
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#1C1E24]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(0, Math.min(100, patience))}%`,
                          backgroundColor: patienceColor,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Inline Target Price & Plan B (BATNA) Bar */}
                {turn === 0 && gameState.status === "playing" && (
                  <div className="mt-4 space-y-2 border-t border-[#1C1E24] pt-3 text-xs">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const parsed = Number(targetInput);
                        setTargetPrice(parsed > 0 ? parsed : null);
                      }}
                      className="flex items-center gap-2"
                    >
                      <Target className="h-3.5 w-3.5 shrink-0 text-[#E8FF47]" />
                      <input
                        type="number"
                        min={1}
                        value={targetInput}
                        onChange={(e) => setTargetInput(e.target.value)}
                        onBlur={() => {
                          const parsed = Number(targetInput);
                          setTargetPrice(parsed > 0 ? parsed : null);
                        }}
                        placeholder="Target ₹ (optional)"
                        className="font-mono-num w-full bg-transparent text-xs text-[#F5F5F2] placeholder:text-[#6D727D] outline-none focus:outline-none focus-visible:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="shrink-0 rounded-lg border border-[#272A33] bg-[#090A0D] px-2.5 py-1 text-xs font-medium text-[#D4D6DC] hover:text-white"
                      >
                        {targetPrice ? "Update" : "Set"}
                      </button>
                    </form>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={160}
                        value={backupOption}
                        onChange={(e) => setBackupOption(e.target.value)}
                        placeholder="Backup option / Plan B before starting (e.g. walk to nearby shop)"
                        className="w-full rounded-lg border border-[#1C1E24] bg-[#090A0D]/70 px-2.5 py-1 text-[11px] text-[#F5F5F2] placeholder:text-[#6D727D] focus:border-[#E8FF47] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setToolkitTab("tactics");
                          setToolkitOpen(true);
                        }}
                        className="shrink-0 rounded-lg border border-[#272A33] bg-[#090A0D] px-2.5 py-1 text-[11px] font-semibold text-[#E8FF47] hover:border-[#E8FF47]"
                      >
                        Tactic Cards
                      </button>
                    </div>
                  </div>
                )}
                {turn > 0 && targetPrice && (
                  <div className="mt-3 flex items-center gap-1.5 border-t border-[#1C1E24] pt-3 font-mono-num text-xs text-[#E8FF47]">
                    <Target className="h-3.5 w-3.5" /> Walk-away target: ₹{targetPrice.toLocaleString("en-IN")}
                  </div>
                )}
              </div>
            )}

            {/* Seller Passage with MengTo BorderBeam */}
            {activeScenario && gameState && (
              <BorderBeam
                size="pulse-inner"
                colorVariant={moodTheme.beamVariant}
                theme="dark"
                strength={0.55}
                duration={2.6}
                borderRadius={16}
                active={passageBeamActive}
                className="block w-full"
              >
                <div
                  aria-busy={busy}
                  className="w-full rounded-2xl border border-[#1C1E24] bg-[#12141A]/90 p-5 backdrop-blur-md"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold capitalize text-[#9BA0AA]">
                      {activeScenario.seller_name} says
                    </span>
                    <div className="flex items-center gap-2">
                      {gameState.active_trick && (
                        <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-amber-200">
                          {TRICK_LABELS[gameState.active_trick] ?? gameState.active_trick}
                        </span>
                      )}
                      {gameState.concessions?.map((c) => (
                        <span
                          key={c}
                          className="rounded-full border border-emerald-400/35 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold capitalize text-emerald-300"
                        >
                          +{c}
                        </span>
                      ))}
                      {isSpeaking && (
                        <button
                          type="button"
                          onClick={toggleRecording}
                          className="flex items-center gap-1 rounded-full border border-[#E8FF47]/45 bg-[#E8FF47]/15 px-2.5 py-0.5 text-[10px] font-semibold text-[#E8FF47]"
                        >
                          <Mic className="h-2.5 w-2.5" />
                          Interrupt
                        </button>
                      )}
                      <span className="font-medium" style={{ color: moodTheme.accent }}>
                        {moodTheme.label}
                      </span>
                    </div>
                  </div>

                  {busy ? (
                    <div className="mt-3 flex items-center gap-2.5 py-2 text-xs text-[#9BA0AA]">
                      <ThinkingOrb state="solving" size={20} theme="dark" aria-hidden="true" />
                      <span>Evaluating counter-offer...</span>
                    </div>
                  ) : (
                    <p className="mt-2.5 max-w-[65ch] text-[17px] font-medium leading-relaxed text-[#F5F5F2]">
                      {sellerLine}
                    </p>
                  )}

                  <AudioPlayer
                    src={audioUrl}
                    accent={moodTheme.accent}
                    playKey={sellerPlayKey}
                    forcePause={recording}
                    onPlayingChange={setIsSpeaking}
                    onEnded={() => setSellerAudioDone(true)}
                  />
                  {audioWarning && (
                    <p className="mt-2 text-xs text-amber-300/90">Audio unavailable: {audioWarning}</p>
                  )}
                </div>
              </BorderBeam>
            )}

            {liveCoach && gameState?.status === "playing" && (
              <div
                role="region"
                aria-label={
                  liveCoach.intervened ? "Coach intervention" : "Live voice coach feedback"
                }
                className={`rounded-2xl border p-4 text-xs backdrop-blur-md ${
                  liveCoach.intervened
                    ? "border-amber-400/45 bg-[#181611]/95"
                    : "border-sky-400/35 bg-[#12141A]/95"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div
                    className={`flex items-center gap-2 font-semibold ${
                      liveCoach.intervened ? "text-amber-300" : "text-sky-300"
                    }`}
                  >
                    {liveCoach.intervened ? (
                      <ShieldAlert className="h-4 w-4 shrink-0" />
                    ) : (
                      <MessageSquareQuote className="h-4 w-4 shrink-0" />
                    )}
                    <span>
                      {liveCoach.intervened
                        ? `Coach stepped in · ${liveCoach.title}`
                        : `Coach · Turn ${liveCoach.turn}: ${liveCoach.title}`}
                    </span>
                    {liveCoach.intervened &&
                      ((liveCoach.patience_at_risk ?? 0) > 0 || liveCoach.would_end_game) && (
                        <span className="rounded-full border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                          {liveCoach.would_end_game
                            ? "Deal exit prevented"
                            : `-${liveCoach.patience_at_risk} patience avoided`}
                        </span>
                      )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {!liveCoachAudioUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          coachSynthSpeaking
                            ? stopCoachSpeech()
                            : speakWithSynth(liveCoach.spoken_text)
                        }
                        className="flex items-center gap-1 rounded-lg border border-[#272A33] bg-[#090A0D] px-2.5 py-1 text-[11px] font-medium text-sky-200 hover:border-sky-400/40"
                      >
                        {coachSynthSpeaking ? (
                          <VolumeX className="h-3 w-3" />
                        ) : (
                          <Volume2 className="h-3 w-3" />
                        )}
                        {coachSynthSpeaking ? "Stop" : "Hear Coach"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        stopCoachSpeech();
                        setHeardText("");
                        setTypedText(liveCoach.say_instead);
                        if (liveCoach.intervened) {
                          setLiveCoach(null);
                          setLiveCoachAudioUrl(null);
                          setPendingDraftText(null);
                          setPendingDirectAction(null);
                        }
                      }}
                      className="rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                    >
                      {liveCoach.intervened ? "Use Suggestion" : "Use phrasing"}
                    </button>
                    {!liveCoach.intervened && history.length > 0 && (
                      <button
                        type="button"
                        disabled={busy || retrying}
                        onClick={() => retryLastTurn(liveCoach.say_instead)}
                        className="flex items-center gap-1 rounded-lg bg-[#E8FF47] px-2.5 py-1 text-[11px] font-bold text-[#090A0D] transition hover:brightness-95 disabled:opacity-50"
                      >
                        <RotateCcw className="h-3 w-3" />
                        {retrying ? "Rewinding..." : "Retry this turn"}
                      </button>
                    )}
                    {liveCoach.intervened && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          submitTurn({
                            textOverride: pendingDraftText ?? undefined,
                            directAction: pendingDirectAction ?? undefined,
                            bypassCoach: true,
                          })
                        }
                        className="rounded-lg border border-amber-400/40 bg-[#090A0D] px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/15 disabled:opacity-50"
                      >
                        Send Anyway
                      </button>
                    )}
                  </div>
                </div>
                {liveCoach.intervened && pendingDraftText && (
                  <p className="mt-2 text-[#9BA0AA]">
                    Paused before seller heard:{" "}
                    <span className="italic text-[#D4D6DC]">&ldquo;{pendingDraftText}&rdquo;</span>
                  </p>
                )}
                <p className="mt-1.5 leading-relaxed text-[#D4D6DC]">{liveCoach.why_weak}</p>
                <p className="mt-2 rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-emerald-100">
                  <strong className="mr-1.5 text-emerald-300">Try saying:</strong>
                  {liveCoach.say_instead}
                </p>
                {liveCoachAudioUrl && (
                  <AudioPlayer
                    src={liveCoachAudioUrl}
                    accent={liveCoach.intervened ? "#F59E0B" : "#38BDF8"}
                    autoPlay={coachVoiceEnabled && sellerAudioDone && !recording}
                    playKey={coachPlayKey}
                    forcePause={!coachVoiceEnabled || recording}
                  />
                )}
              </div>
            )}

            {history.length > 0 && audioUrl && !feedbackSentTurns[history.length] && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#1C1E24] bg-[#12141A]/90 px-4 py-2.5">
                <span className="text-xs text-[#9BA0AA]">Did that voice sound convincing?</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => sendFeedback(history.length, true)}
                    className="flex items-center gap-1 rounded-lg border border-[#272A33] bg-[#090A0D] px-2.5 py-1 text-xs text-[#D4D6DC] hover:border-emerald-400/40 hover:text-emerald-300"
                  >
                    <ThumbsUp className="h-3.5 w-3.5" /> Yes
                  </button>
                  <button
                    type="button"
                    onClick={() => sendFeedback(history.length, false)}
                    className="flex items-center gap-1 rounded-lg border border-[#272A33] bg-[#090A0D] px-2.5 py-1 text-xs text-[#D4D6DC] hover:border-red-400/40 hover:text-red-300"
                  >
                    <ThumbsDown className="h-3.5 w-3.5" /> No
                  </button>
                </div>
              </div>
            )}

            {speakingFeedback && gameState?.status === "playing" && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1C1E24] bg-[#12141A]/90 px-4 py-2 text-[11px] text-[#9BA0AA]">
                <span>
                  <strong className="mr-1.5 text-[#D4D6DC]">Delivery:</strong>
                  {speakingFeedback.summary}
                </span>
                <span className="font-mono-num shrink-0 text-[#D4D6DC]">
                  {speakingFeedback.wpm ? `${speakingFeedback.wpm} WPM · ` : ""}
                  {speakingFeedback.pace_label}
                </span>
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
                coachVoiceEnabled={coachVoiceEnabled}
                canRetryLastTurn={history.length > 0}
                retrying={retrying}
                friendChallenge={friendChallenge}
                onRetryLastTurn={retryLastTurn}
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

          {/* Pinned Voice & Counter-Offer Dock */}
          {gameState?.status === "playing" && (
            <div className="relative z-10 border-t border-[#1C1E24] bg-[#0D0E12]/95 p-4 backdrop-blur-xl sm:px-6">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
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
                        className="rounded-full border border-[#272A33] bg-[#12141A] px-3 py-1 text-xs font-medium text-[#D4D6DC] transition hover:border-[#3A3F4C] hover:text-white"
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs">
                    <button
                      type="button"
                      disabled={busy || loadingHint}
                      onClick={fetchTurnHint}
                      className="flex items-center gap-1 rounded-full border border-[#E8FF47]/35 bg-[#E8FF47]/10 px-2.5 py-1 text-[11px] font-semibold text-[#E8FF47] hover:bg-[#E8FF47]/20"
                    >
                      <Lightbulb className="h-3 w-3" />
                      {loadingHint ? "..." : "Hint"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setHandsFreeMode((v) => !v)}
                      aria-pressed={handsFreeMode}
                      title="Auto-stop mic when you pause speaking"
                      className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                        handsFreeMode
                          ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-300"
                          : "border-[#272A33] bg-[#12141A] text-[#9BA0AA]"
                      }`}
                    >
                      <PhoneCall className="h-3 w-3" />
                      Call
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPressureEnabled((v) => !v);
                        setPressureLeft(20);
                      }}
                      aria-pressed={pressureEnabled}
                      title="20s turn pressure countdown"
                      className={`flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono-num text-[11px] font-semibold ${
                        pressureEnabled
                          ? "border-red-400/45 bg-red-500/15 text-red-200"
                          : "border-[#272A33] bg-[#12141A] text-[#9BA0AA]"
                      }`}
                    >
                      <Timer className="h-3 w-3" />
                      {pressureEnabled ? `${pressureLeft}s` : "Timer"}
                    </button>
                  </div>
                </div>

                {turnHint && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8FF47]/35 bg-[#12141A] px-3.5 py-2 text-xs">
                    <div className="min-w-0 flex-1">
                      <span className="font-semibold text-[#E8FF47]">Hint: </span>
                      <span className="text-[#D4D6DC]">{turnHint.tip}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setHeardText("");
                          setTypedText(turnHint.sample_line);
                          setTurnHint(null);
                        }}
                        className="rounded-lg bg-[#E8FF47] px-2.5 py-1 text-[11px] font-bold text-[#090A0D]"
                      >
                        Fill ₹{turnHint.suggested_offer.toLocaleString("en-IN")} Line
                      </button>
                      <button
                        type="button"
                        onClick={() => setTurnHint(null)}
                        aria-label="Close hint"
                        className="text-[#9BA0AA] hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {heardText && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-100">
                    <span>
                      <strong className="mr-1.5 text-emerald-300">Heard:</strong>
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
                    className="flex w-full items-center gap-2.5 rounded-2xl border border-[#272A33] bg-[#12141A] p-2 transition focus-within:border-[#3A3F4C]"
                  >
                    <button
                      type="button"
                      onClick={toggleRecording}
                      disabled={busy && !recording}
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition ${
                        recording
                          ? "bg-red-500 text-white"
                          : "border border-[#272A33] bg-[#181A22] text-[#F5F5F2] hover:border-[#3A3F4C]"
                      }`}
                      aria-label={recording ? "Stop recording" : "Start voice recording"}
                    >
                      {recording ? (
                        <Square className="h-4 w-4 fill-current" />
                      ) : (
                        <Mic className="h-4 w-4" />
                      )}
                    </button>

                    {recording ? (
                      <div className="flex flex-1 items-center gap-3 px-1">
                        <VoiceLoader
                          active
                          level={micLevel}
                          accent="#F5F5F2"
                          bars={28}
                          showMatrix
                          label="Listening"
                        />
                        <span className="font-mono-num flex shrink-0 items-center gap-1.5 text-xs text-[#D4D6DC]">
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-400" />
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
                        placeholder="Speak or type counter-offer..."
                        className="flex-1 bg-transparent px-1 text-sm text-[#F5F5F2] placeholder:text-[#6D727D] outline-none focus:outline-none focus-visible:outline-none"
                      />
                    )}

                    <button
                      type="submit"
                      disabled={busy || recording}
                      aria-label="Send reply"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F5F5F2] text-[#090A0D] transition hover:bg-white disabled:opacity-40"
                    >
                      <ArrowUp className="h-4 w-4 stroke-[2.5]" />
                    </button>
                  </form>
                </BorderBeam>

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
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-[#272A33] bg-[#12141A] py-2.5 text-xs font-semibold text-[#D4D6DC] transition hover:border-red-400/40 hover:text-red-200 disabled:opacity-50"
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
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-[#E8FF47] py-2.5 text-xs font-bold text-[#090A0D] transition hover:brightness-95 disabled:opacity-50"
                  >
                    Accept ₹{price.toLocaleString("en-IN")}
                    <CornerDownLeft className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Right Trajectory & Transcript Inspector */}
        <div className="order-3 shrink-0 border-t border-[#1C1E24] bg-[#0D0E12] lg:w-[340px] lg:border-l lg:border-t-0 xl:w-[380px]">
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
