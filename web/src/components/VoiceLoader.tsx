"use client";

import { useEffect, useState } from "react";

const MATRIX_FRAMES: number[][][] = [
  [
    [0, 0, 1, 0, 0],
    [0, 1, 1, 1, 0],
    [1, 1, 1, 1, 1],
    [0, 1, 1, 1, 0],
    [0, 0, 1, 0, 0],
  ],
  [
    [0, 1, 0, 1, 0],
    [1, 1, 1, 1, 1],
    [0, 1, 1, 1, 0],
    [1, 1, 1, 1, 1],
    [0, 1, 0, 1, 0],
  ],
  [
    [1, 0, 1, 0, 1],
    [0, 1, 1, 1, 0],
    [1, 0, 1, 0, 1],
    [0, 1, 1, 1, 0],
    [1, 0, 1, 0, 1],
  ],
  [
    [0, 0, 1, 0, 0],
    [1, 1, 0, 1, 1],
    [0, 1, 1, 1, 0],
    [1, 1, 0, 1, 1],
    [0, 0, 1, 0, 0],
  ],
];

/**
 * Compact 21st.dev-inspired (@paceui Dot Loader + @molecule-lab-rushil Wave Loader)
 * voice activity equalizer bar for live mic recording and audio playback.
 */
export function VoiceLoader({
  active = true,
  level,
  accent = "#F5F5F2",
  bars = 28,
  showMatrix = true,
  label,
}: {
  active?: boolean;
  level?: number;
  accent?: string;
  bars?: number;
  showMatrix?: boolean;
  label?: string;
}) {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!active) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) return;
    const id = window.setInterval(() => {
      setTick((prev) => (prev + 1) % 64);
    }, 110);
    return () => window.clearInterval(id);
  }, [active]);

  const frame = MATRIX_FRAMES[tick % MATRIX_FRAMES.length];
  const isMicMode = typeof level === "number";

  return (
    <div className="flex min-w-0 flex-1 items-center gap-2.5">
      {showMatrix && (
        <div
          aria-hidden="true"
          className="grid shrink-0 grid-cols-5 gap-[2px] rounded-md border border-[#272A33] bg-[#090A0D] p-1.5"
        >
          {frame.flatMap((row, rIdx) =>
            row.map((lit, cIdx) => (
              <span
                key={`${rIdx}-${cIdx}`}
                className="h-[3px] w-[3px] rounded-[1px] transition-colors duration-100"
                style={{
                  backgroundColor: active && lit ? accent : "#272A33",
                }}
              />
            ))
          )}
        </div>
      )}

      {label && (
        <span className="shrink-0 text-xs font-medium text-[#D4D6DC]">{label}</span>
      )}

      <div
        aria-hidden="true"
        className="flex h-6 flex-1 items-center justify-between gap-[3px] overflow-hidden px-1"
      >
        {Array.from({ length: bars }).map((_, idx) => {
          const wave = 0.5 + 0.5 * Math.sin(tick * 0.55 + idx * 0.52);
          const harmonic = 0.5 + 0.5 * Math.cos(tick * 0.35 - idx * 0.78);
          const envelope = Math.sin(((idx + 1) / (bars + 1)) * Math.PI);
          const dynamicEnergy = isMicMode
            ? Math.min(1, 0.22 + (level ?? 0) * 1.45)
            : active
              ? 0.85
              : 0;
          const heightPx = active
            ? Math.round(4 + (wave * 0.65 + harmonic * 0.35) * (0.45 + envelope * 0.55) * 18 * dynamicEnergy)
            : 3;

          const activeBar =
            active && (!isMicMode || heightPx > 5 || idx % 3 === tick % 3);

          return (
            <span
              key={idx}
              className="w-[2.5px] shrink-0 rounded-full transition-all duration-100"
              style={{
                height: `${Math.max(3, Math.min(22, heightPx))}px`,
                backgroundColor: activeBar ? accent : "#272A33",
                opacity: active ? 0.45 + envelope * 0.55 : 0.7,
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
