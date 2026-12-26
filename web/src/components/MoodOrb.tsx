"use client";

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
  },
  stubborn: {
    label: "Stubborn",
    accent: "#F59E0B",
    secondary: "#F2542D",
    glow: "rgba(245, 158, 11, 0.38)",
    pillBg: "rgba(245, 158, 11, 0.14)",
    border: "rgba(251, 191, 36, 0.42)",
    pulse: "2.2s",
  },
  annoyed: {
    label: "Annoyed",
    accent: "#EF4444",
    secondary: "#FB7185",
    glow: "rgba(239, 68, 68, 0.44)",
    pillBg: "rgba(239, 68, 68, 0.15)",
    border: "rgba(248, 113, 113, 0.45)",
    pulse: "1.4s",
  },
  worried: {
    label: "Worried",
    accent: "#8B5CF6",
    secondary: "#38BDF8",
    glow: "rgba(139, 92, 246, 0.42)",
    pillBg: "rgba(139, 92, 246, 0.15)",
    border: "rgba(167, 139, 250, 0.42)",
    pulse: "1.8s",
  },
  pleased: {
    label: "Pleased",
    accent: "#22C55E",
    secondary: "#34D399",
    glow: "rgba(34, 197, 94, 0.42)",
    pillBg: "rgba(34, 197, 94, 0.15)",
    border: "rgba(74, 222, 128, 0.42)",
    pulse: "2.6s",
  },
};

export function MoodOrb({
  mood,
  activeLevel = 0,
  isSpeaking = false,
  isWorking = false,
}: {
  mood: Mood;
  activeLevel?: number;
  isSpeaking?: boolean;
  isWorking?: boolean;
}) {
  const theme = MOOD_THEME[mood] ?? MOOD_THEME.friendly;
  const scale = isSpeaking ? 1.07 : 1 + activeLevel * 0.16;

  return (
    <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
      {/* Ambient spotlight */}
      <div
        className="absolute inset-0 rounded-full opacity-45 blur-xl transition-colors duration-300"
        style={{ backgroundColor: theme.accent }}
      />
      {/* Luminous translucent glass marble (beautifului.dev #25 Agent Avatar) */}
      <div
        className="relative h-16 w-16 overflow-hidden rounded-full border border-white/25 bg-[#18181B]/90 shadow-[inset_0_2px_6px_rgba(255,255,255,0.35),inset_0_-8px_16px_rgba(0,0,0,0.65)] transition-transform duration-150"
        style={{ transform: `scale(${scale})`, boxShadow: `0 0 28px ${theme.glow}` }}
      >
        <div
          className="marble-blob absolute -left-2 -top-2 h-11 w-11 rounded-full opacity-85 blur-[6px]"
          style={{ "--orb-pulse": theme.pulse, backgroundColor: theme.accent } as React.CSSProperties}
        />
        <div
          className="marble-blob absolute -bottom-2 -right-2 h-10 w-10 rounded-full opacity-75 blur-[6px]"
          style={{ "--orb-pulse": "2.4s", backgroundColor: theme.secondary } as React.CSSProperties}
        />
        <div className="absolute left-2.5 top-2 h-3.5 w-6 rotate-[-25deg] rounded-full bg-white/45 blur-[1px]" />
      </div>
      {/* Corner live status dot */}
      <span
        className={`absolute bottom-1 right-1 h-3.5 w-3.5 rounded-full border-2 border-[#111113] ${
          isWorking ? "animate-ping" : ""
        }`}
        style={{ backgroundColor: isWorking ? "#F59E0B" : theme.accent }}
      />
      <span
        className="absolute bottom-1 right-1 h-3.5 w-3.5 rounded-full border-2 border-[#111113]"
        style={{ backgroundColor: isWorking ? "#F59E0B" : theme.accent }}
      />
    </div>
  );
}
