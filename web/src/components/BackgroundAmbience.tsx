"use client";

import { useEffect, useRef } from "react";

export type AmbienceKind = "off" | "market" | "traffic";

let sharedCtx: AudioContext | null = null;

function getSharedContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx || sharedCtx.state === "closed") {
    sharedCtx = new AudioCtx();
  }
  return sharedCtx;
}

/** Call synchronously inside a click/change event so browsers allow audio immediately. */
export function unlockAmbienceAudio(): void {
  try {
    const ctx = getSharedContext();
    if (ctx && ctx.state === "suspended") {
      void ctx.resume();
    }
  } catch {
    // Ignore audio context errors on restricted devices
  }
}

export function BackgroundAmbience({
  kind,
  volume = 0.65,
}: {
  kind: AmbienceKind;
  volume?: number;
}) {
  const masterRef = useRef<GainNode | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (cleanupRef.current) {
      cleanupRef.current();
      cleanupRef.current = null;
    }

    if (kind === "off") return;

    const ctx = getSharedContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }

    const master = ctx.createGain();
    const safeVol = Math.max(0, Math.min(1, volume));
    master.gain.setValueAtTime(0.001, ctx.currentTime);
    master.gain.linearRampToValueAtTime(safeVol * (kind === "market" ? 0.34 : 0.38), ctx.currentTime + 0.3);
    master.connect(ctx.destination);
    masterRef.current = master;

    // Build a normalized pink-ish noise buffer so it is clearly audible on laptop/phone speakers.
    const bufferSize = ctx.sampleRate * 3;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const out = noiseBuffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.099;
      b1 = 0.963 * b1 + white * 0.296;
      b2 = 0.57 * b2 + white * 1.052;
      out[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 0.28));
    }

    const nodesToStop: AudioScheduledSourceNode[] = [];
    const timers: number[] = [];

    if (kind === "market") {
      // Layer 1: Warm crowd murmur in vocal mid-band (450–900 Hz)
      const murmur = ctx.createBufferSource();
      murmur.buffer = noiseBuffer;
      murmur.loop = true;
      const murmurFilter = ctx.createBiquadFilter();
      murmurFilter.type = "bandpass";
      murmurFilter.frequency.value = 620;
      murmurFilter.Q.value = 0.9;
      const murmurGain = ctx.createGain();
      murmurGain.gain.value = 0.72;
      murmur.connect(murmurFilter);
      murmurFilter.connect(murmurGain);
      murmurGain.connect(master);
      murmur.start();
      nodesToStop.push(murmur);

      // Layer 2: Lively higher chatter formant layer (1050–1500 Hz)
      const chatter = ctx.createBufferSource();
      chatter.buffer = noiseBuffer;
      chatter.loop = true;
      const chatterFilter = ctx.createBiquadFilter();
      chatterFilter.type = "bandpass";
      chatterFilter.frequency.value = 1280;
      chatterFilter.Q.value = 1.6;
      const chatterGain = ctx.createGain();
      chatterGain.gain.value = 0.35;
      chatter.connect(chatterFilter);
      chatterFilter.connect(chatterGain);
      chatterGain.connect(master);
      chatter.start();
      nodesToStop.push(chatter);

      // Modulate chatter & murmur naturally like shifting market crowd swells
      timers.push(
        window.setInterval(() => {
          if (ctx.state !== "running") return;
          const now = ctx.currentTime;
          murmurGain.gain.setTargetAtTime(0.55 + Math.random() * 0.35, now, 0.25);
          chatterFilter.frequency.setTargetAtTime(950 + Math.random() * 650, now, 0.28);
          chatterGain.gain.setTargetAtTime(0.18 + Math.random() * 0.32, now, 0.22);
        }, 650)
      );

      // Occasional soft stall bell / chime cue
      timers.push(
        window.setInterval(() => {
          if (ctx.state !== "running" || Math.random() > 0.45) return;
          const now = ctx.currentTime;
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(1480 + Math.random() * 240, now);
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(0.045, now + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
          osc.connect(g);
          g.connect(master);
          osc.start(now);
          osc.stop(now + 0.58);
        }, 4200)
      );
    } else {
      // Traffic Layer 1: Continuous urban road rumble (audible on laptop speakers ~340 Hz)
      const rumble = ctx.createBufferSource();
      rumble.buffer = noiseBuffer;
      rumble.loop = true;
      const rumbleFilter = ctx.createBiquadFilter();
      rumbleFilter.type = "lowpass";
      rumbleFilter.frequency.value = 380;
      const rumbleGain = ctx.createGain();
      rumbleGain.gain.value = 0.65;
      rumble.connect(rumbleFilter);
      rumbleFilter.connect(rumbleGain);
      rumbleGain.connect(master);
      rumble.start();
      nodesToStop.push(rumble);

      // Traffic Layer 2: Periodic passing-vehicle whoosh (bandpass sweep)
      const triggerPassBy = () => {
        if (ctx.state !== "running") return;
        const now = ctx.currentTime;
        const pass = ctx.createBufferSource();
        pass.buffer = noiseBuffer;
        pass.loop = true;
        const f = ctx.createBiquadFilter();
        f.type = "bandpass";
        f.Q.value = 1.1;
        f.frequency.setValueAtTime(240, now);
        f.frequency.exponentialRampToValueAtTime(880, now + 1.1);
        f.frequency.exponentialRampToValueAtTime(220, now + 2.5);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.65, now + 1.05);
        g.gain.exponentialRampToValueAtTime(0.001, now + 2.55);
        pass.connect(f);
        f.connect(g);
        g.connect(master);
        pass.start(now);
        pass.stop(now + 2.6);
      };

      triggerPassBy();
      timers.push(window.setInterval(triggerPassBy, 3800));

      // Occasional soft distant car horn (gentle dual-tone filtered)
      timers.push(
        window.setInterval(() => {
          if (ctx.state !== "running" || Math.random() > 0.5) return;
          const now = ctx.currentTime;
          const g = ctx.createGain();
          const lp = ctx.createBiquadFilter();
          lp.type = "lowpass";
          lp.frequency.value = 950;
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(0.045, now + 0.02);
          g.gain.setValueAtTime(0.04, now + 0.22);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
          lp.connect(g);
          g.connect(master);
          for (const freq of [392, 494]) {
            const osc = ctx.createOscillator();
            osc.type = "sawtooth";
            osc.frequency.setValueAtTime(freq, now);
            osc.connect(lp);
            osc.start(now);
            osc.stop(now + 0.36);
          }
        }, 5500)
      );
    }

    const onGesture = () => {
      if (ctx.state === "suspended") void ctx.resume();
    };
    window.addEventListener("pointerdown", onGesture, { passive: true });

    const cleanup = () => {
      window.removeEventListener("pointerdown", onGesture);
      timers.forEach((t) => window.clearInterval(t));
      nodesToStop.forEach((n) => {
        try {
          n.stop();
        } catch {
          // Already stopped
        }
      });
      try {
        master.disconnect();
      } catch {
        // Already disconnected
      }
      if (masterRef.current === master) {
        masterRef.current = null;
      }
    };
    cleanupRef.current = cleanup;
    return cleanup;
  }, [kind, volume]);

  return null;
}
