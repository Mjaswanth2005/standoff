"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, Volume2 } from "lucide-react";

export function AudioPlayer({
  src,
  accent,
  autoPlay = true,
  onPlayingChange,
  onEnded,
}: {
  src: string | null;
  accent: string;
  autoPlay?: boolean;
  onPlayingChange?: (playing: boolean) => void;
  onEnded?: () => void;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const onEndedRef = useRef(onEnded);
  const [playing, setPlaying] = useState(false);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    onEndedRef.current = onEnded;
  }, [onEnded]);

  useEffect(() => {
    setPlaying(false);
    setBlocked(false);
    const el = audioRef.current;
    if (!el || !src || !autoPlay) return;
    const p = el.play();
    if (p) {
      p.then(() => {
        setPlaying(true);
        setBlocked(false);
      }).catch(() => {
        setPlaying(false);
        setBlocked(true);
        onEndedRef.current?.();
      });
    }
  }, [src, autoPlay]);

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
    <div className="mt-4 flex items-center gap-3 rounded-xl border border-[#1C1E24] bg-[#090A0D]/80 px-3 py-2">
      <audio
        ref={audioRef}
        src={src}
        onPlay={() => {
          setPlaying(true);
          setBlocked(false);
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          onEndedRef.current?.();
        }}
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Pause seller voice" : "Play seller voice"}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#090A0D] transition hover:brightness-95"
        style={{ backgroundColor: accent }}
      >
        {playing ? (
          <Pause className="h-3.5 w-3.5 fill-current" />
        ) : (
          <Play className="h-3.5 w-3.5 fill-current pl-0.5" />
        )}
      </button>
      <div className="flex flex-1 items-center gap-1 overflow-hidden">
        {Array.from({ length: 24 }).map((_, idx) => (
          <span
            key={idx}
            className="w-1 flex-1 rounded-full transition-all duration-150"
            style={{
              height: playing ? `${6 + ((idx * 7) % 14)}px` : "4px",
              backgroundColor: playing ? accent : "#272A33",
            }}
          />
        ))}
      </div>
      <span className="font-mono-num flex items-center gap-1.5 text-xs text-[#9BA0AA]">
        <Volume2 className="h-3.5 w-3.5" />
        {playing ? "Speaking" : blocked ? "Play audio" : "Ready"}
      </span>
    </div>
  );
}
