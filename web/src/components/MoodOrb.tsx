"use client";

import type { Mood } from "@/lib/types";

export const MOOD_THEME: Record<
  Mood,
  { label: string; accent: string; glow: string; pillBg: string; border: string; pulse: string }
> = {
  friendly: {
    label: "Friendly",
    accent: "#10B981",
    glow: "rgba(16, 185, 129, 0.42)",
    pillBg: "rgba(16, 185, 129, 0.14)",
    border: "rgba(52, 211, 153, 0.4)",
    pulse: "3.2s",
  },
  stubborn: {
    label: "Stubborn",
    accent: "#F59E0B",
    glow: "rgba(245, 158, 11, 0.42)",
    pillBg: "rgba(245, 158, 11, 0.14)",
    border: "rgba(251, 191, 36, 0.4)",
    pulse: "2.2s",
  },
  annoyed: {
    label: "Annoyed",
    accent: "#EF4444",
    glow: "rgba(239, 68, 68, 0.48)",
    pillBg: "rgba(239, 68, 68, 0.15)",
    border: "rgba(248, 113, 113, 0.45)",
    pulse: "1.35s",
  },
  worried: {
    label: "Worried",
    accent: "#8B5CF6",
    glow: "rgba(139, 92, 246, 0.45)",
    pillBg: "rgba(139, 92, 246, 0.15)",
    border: "rgba(167, 139, 250, 0.42)",
    pulse: "1.7s",
  },
  pleased: {
    label: "Pleased",
    accent: "#22C55E",
    glow: "rgba(34, 197, 94, 0.45)",
    pillBg: "rgba(34, 197, 94, 0.15)",
    border: "rgba(74, 222, 128, 0.42)",
    pulse: "2.6s",
  },
};

export function MoodOrb({
  mood,
  activeLevel = 0,
  isSpeaking = false,
}: {
  mood: Mood;
  activeLevel?: number;
  isSpeaking?: boolean;
}) {
  const theme = MOOD_THEME[mood] ?? MOOD_THEME.friendly;
  const boost = isSpeaking ? 1.08 : 1 + activeLevel * 0.18;

  return (
    <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
      <div
        className="ring-spin absolute inset-[-5px] rounded-full border border-dashed opacity-55"
        style={{ borderColor: theme.border }}
      />
      <div
        className="orb-breathe h-12 w-12 rounded-full transition-transform duration-150"
        style={
          {
            "--orb-pulse": theme.pulse,
            transform: `scale(${boost})`,
            background: `radial-gradient(circle at 30% 28%, #ffffff 0%, ${theme.accent} 46%, rgba(10,10,13,0.92) 100%)`,
            boxShadow: `0 0 ${isSpeaking ? 34 : 24}px ${theme.glow}, inset 0 0 10px rgba(255,255,255,0.45)`,
          } as React.CSSProperties
        }
      />
    </div>
  );
}
