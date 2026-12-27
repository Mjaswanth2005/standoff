"use client";

import { ThinkingOrb, type OrbState } from "thinking-orbs";
import type { Mood } from "@/lib/types";

export const MOOD_THEME: Record<
  Mood,
  {
    label: string;
    accent: string;
    pillBg: string;
    border: string;
    beamVariant: "forest" | "gold" | "sunset" | "ocean";
  }
> = {
  friendly: {
    label: "Friendly",
    accent: "#10B981",
    pillBg: "rgba(16, 185, 129, 0.12)",
    border: "rgba(16, 185, 129, 0.35)",
    beamVariant: "forest",
  },
  stubborn: {
    label: "Stubborn",
    accent: "#F59E0B",
    pillBg: "rgba(245, 158, 11, 0.12)",
    border: "rgba(245, 158, 11, 0.38)",
    beamVariant: "gold",
  },
  annoyed: {
    label: "Annoyed",
    accent: "#EF4444",
    pillBg: "rgba(239, 68, 68, 0.14)",
    border: "rgba(239, 68, 68, 0.42)",
    beamVariant: "sunset",
  },
  worried: {
    label: "Worried",
    accent: "#38BDF8",
    pillBg: "rgba(56, 189, 248, 0.12)",
    border: "rgba(56, 189, 248, 0.38)",
    beamVariant: "ocean",
  },
  pleased: {
    label: "Pleased",
    accent: "#E8FF47",
    pillBg: "rgba(232, 255, 71, 0.12)",
    border: "rgba(232, 255, 71, 0.4)",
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
  const scale = isSpeaking ? 1.04 : 1 + activeLevel * 0.1;

  let orbState: OrbState | null = null;
  if (isRecording) orbState = "listening";
  else if (isWorking) orbState = "solving";
  else if (isSpeaking) orbState = "composing";

  return (
    <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
      <div
        className="relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-[#272A33] bg-[#090A0D] transition-transform duration-150"
        style={{
          transform: `scale(${scale})`,
          borderColor: orbState ? theme.border : "#272A33",
        }}
      >
        {orbState ? (
          <ThinkingOrb state={orbState} size={64} theme="dark" aria-hidden="true" />
        ) : (
          <>
            <img
              src="/images/standoff-sphere-stage.jpg"
              alt=""
              width={1024}
              height={1024}
              aria-hidden="true"
              className="h-full w-full scale-125 object-cover"
            />
            <span
              className="pointer-events-none absolute inset-0 rounded-full opacity-25 mix-blend-color"
              style={{ backgroundColor: theme.accent }}
            />
          </>
        )}
      </div>

      <span
        className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-[#090A0D]"
        style={{ backgroundColor: isRecording ? "#EF4444" : isWorking ? "#F59E0B" : theme.accent }}
      />
    </div>
  );
}
