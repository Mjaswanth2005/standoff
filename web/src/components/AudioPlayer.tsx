"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, Volume2 } from "lucide-react";

export function AudioPlayer({
  src,
  accent,
  onPlayingChange,
}: {
  src: string | null;
  accent: string;
  onPlayingChange?: (playing: boolean) => void;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    setPlaying(false);
    setBlocked(false);
    const el = audioRef.current;
    if (!el || !src) return;
    const p = el.play();
    if (p) {
      p.then(() => {
        setPlaying(true);
        setBlocked(false);
      }).catch(() => {
        setPlaying(false);
        setBlocked(true);
      });
    }
  }, [src]);

  useEffect(() => {
    onPlayingChange?.(playing);
  }, [playing, onPlayingChange]);

  if (!src) return null;

  const toggle = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
    } else {
      el.play().catch(() => setBlocked(true));
    }
  };

  return (
    <div className="mt-3 flex items-center gap-3 rounded-xl border border-white/10 bg-black/40 px-3 py-2">
      <audio
        ref={audioRef}
        src={src}
        onPlay={() => {
          setPlaying(true);
          setBlocked(false);
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Pause seller voice" : "Play seller voice"}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-black transition hover:scale-105"
        style={{ backgroundColor: accent }}
      >
        {playing ? <Pause className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current pl-0.5" />}
      </button>
      <div className="flex flex-1 items-center gap-1 overflow-hidden">
        {Array.from({ length: 18 }).map((_, idx) => (
          <span
            key={idx}
            className="w-1 flex-1 rounded-full transition-all duration-200"
            style={{
              height: playing ? `${8 + ((idx * 7) % 14)}px` : "6px",
              backgroundColor: playing ? accent : "rgba(255,255,255,0.22)",
              opacity: playing ? 0.9 : 0.6,
            }}
          />
        ))}
      </div>
      <span className="font-mono-num flex items-center gap-1 text-[11px] uppercase tracking-wider text-zinc-400">
        <Volume2 className="h-3.5 w-3.5" />
        {playing ? "Speaking" : blocked ? "Tap play" : "Ready"}
      </span>
    </div>
  );
}
