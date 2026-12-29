"use client";

import { useEffect, useRef } from "react";

export type AmbienceKind = "off" | "market" | "traffic";

export function BackgroundAmbience({ kind }: { kind: AmbienceKind }) {
  const ctxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);

  useEffect(() => {
    const stopAudio = () => {
      try {
        if (ctxRef.current) {
          void ctxRef.current.close();
          ctxRef.current = null;
          gainRef.current = null;
        }
      } catch {
        // Ignore AudioContext teardown errors
      }
    };

    if (kind === "off") {
      stopAudio();
      return;
    }

    if (typeof window === "undefined") return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    let lfoTimer: number | null = null;
    try {
      const ctx = new AudioCtx();
      ctxRef.current = ctx;

      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        output[i] = (b0 + b1 + b2 + white * 0.1848) * 0.04;
      }

      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      if (kind === "market") {
        filter.type = "bandpass";
        filter.frequency.value = 620;
        filter.Q.value = 0.8;
      } else {
        filter.type = "lowpass";
        filter.frequency.value = 240;
      }

      const master = ctx.createGain();
      master.gain.value = kind === "market" ? 0.16 : 0.18;
      gainRef.current = master;

      source.connect(filter);
      filter.connect(master);
      master.connect(ctx.destination);
      source.start(0);

      lfoTimer = window.setInterval(() => {
        if (!ctxRef.current || !gainRef.current) return;
        const base = kind === "market" ? 0.15 : 0.16;
        const jitter = (Math.random() - 0.5) * 0.05;
        gainRef.current.gain.setTargetAtTime(
          Math.max(0.05, base + jitter),
          ctxRef.current.currentTime,
          0.35
        );
      }, 900);
    } catch {
      stopAudio();
    }

    return () => {
      if (lfoTimer !== null) window.clearInterval(lfoTimer);
      stopAudio();
    };
  }, [kind]);

  return null;
}
