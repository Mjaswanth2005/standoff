"use client";

import { ThinkingOrb, type OrbState } from "thinking-orbs";
import type { Mood } from "@/lib/types";

export const MOOD_THEME: Record<
  Mood,
  {
    label: string;
    accent: string;
    secondary: string;
    glow: string;
    pillBg: string;
    border: string;
    pulse: string;
    beamVariant: "forest" | "gold" | "sunset" | "ocean";
  }
> = {
  friendly: {
    label: "Friendly",
    accent: "#10B981",
    secondary: "#38BDF8",
    glow: "rgba(16, 185, 129, 0.36)",
    pillBg: "rgba(16, 185, 129, 0.14)",
    border: "rgba(52, 211, 153, 0.42)",
    pulse: "3.2s",
    beamVariant: "forest",
  },
  stubborn: {
    label: "Stubborn",
    accent: "#F59E0B",
    secondary: "#F2542D",
    glow: "rgba(245, 158, 11, 0.38)",
    pillBg: "rgba(245, 158, 11, 0.14)",
    border: "rgba(251, 191, 36, 0.42)",
    pulse: "2.2s",
    beamVariant: "gold",
  },
  annoyed: {
    label: "Annoyed",
    accent: "#EF4444",
    secondary: "#FB7185",
    glow: "rgba(239, 68, 68, 0.44)",
    pillBg: "rgba(239, 68, 68, 0.15)",
    border: "rgba(248, 113, 113, 0.45)",
    pulse: "1.4s",
    beamVariant: "sunset",
  },
  worried: {
    label: "Worried",
    accent: "#8B5CF6",
    secondary: "#38BDF8",
    glow: "rgba(139, 92, 246, 0.42)",
    pillBg: "rgba(139, 92, 246, 0.15)",
    border: "rgba(167, 139, 250, 0.42)",
    pulse: "1.8s",
    beamVariant: "ocean",
  },
  pleased: {
    label: "Pleased",
    accent: "#E8FF47",
    secondary: "#22C55E",
    glow: "rgba(232, 255, 71, 0.36)",
    pillBg: "rgba(232, 255, 71, 0.14)",
    border: "rgba(232, 255, 71, 0.45)",
    pulse: "2.6s",
    beamVariant: "forest",
  },
};

export function MoodOrb({
  mood,
  activeLevel = 0,
  isSpeaking = false,
  isWorking = false,
  isRecording = false,
}: {
  mood: Mood;
  activeLevel?: number;
  isSpeaking?: boolean;
  isWorking?: boolean;
  isRecording?: boolean;
}) {
  const theme = MOOD_THEME[mood] ?? MOOD_THEME.friendly;
  const scale = isSpeaking ? 1.06 : 1 + activeLevel * 0.15;

  // Map real product lifecycle truthfully to MengTo's thinking-orbs states
  let orbState: OrbState | null = null;
  if (isRecording) orbState = "listening";
  else if (isWorking) orbState = "solving";
  else if (isSpeaking) orbState = "composing";

  return (
    <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
      <div
        className="absolute inset-0 rounded-full opacity-40 blur-xl transition-colors duration-300"
        style={{ backgroundColor: theme.accent }}
      />
      <div
        className="relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-white/25 bg-[#131418]/90 shadow-[inset_0_2px_6px_rgba(255,255,255,0.32),inset_0_-8px_16px_rgba(0,0,0,0.7)] transition-transform duration-150"
        style={{ transform: `scale(${scale})`, boxShadow: `0 0 28px ${theme.glow}` }}
      >
        {orbState ? (
          <ThinkingOrb
            state={orbState}
            size={64}
            theme="dark"
            aria-hidden="true"
          />
        ) : (
          <>
            <div
              className="marble-blob absolute -left-2 -top-2 h-11 w-11 rounded-full opacity-85 blur-[6px]"
              style={{ "--orb-pulse": theme.pulse, backgroundColor: theme.accent } as React.CSSProperties}
            />
            <div
              className="marble-blob absolute -bottom-2 -right-2 h-10 w-10 rounded-full opacity-75 blur-[6px]"
              style={{ "--orb-pulse": "2.4s", backgroundColor: theme.secondary } as React.CSSProperties}
            />
            <div className="absolute left-2.5 top-2 h-3.5 w-6 rotate-[-25deg] rounded-full bg-white/45 blur-[1px]" />
          </>
        )}
      </div>

      {/* Live Status Dot */}
      <span
        className="absolute bottom-1 right-1 h-3.5 w-3.5 rounded-full border-2 border-[#0B0C0E]"
        style={{ backgroundColor: isRecording ? "#EF4444" : isWorking ? "#F59E0B" : theme.accent }}
      />
    </div>
  );
}
