"use client";

import { useEffect, useRef } from "react";
import type { Mood } from "@/lib/types";

const MOOD_WAVE_RGB: Record<Mood, string> = {
  friendly: "16, 185, 129",
  stubborn: "245, 158, 11",
  annoyed: "239, 68, 68",
  worried: "56, 189, 248",
  pleased: "232, 255, 71",
};

/**
 * Architectural bioluminescent acoustic wave lines synchronized to live voice and thinking states.
 * Zero particle clutter; respects prefers-reduced-motion and pauses cleanly off-tab.
 */
export function EnergyMeshCanvas({
  mood,
  micLevel = 0,
  isSpeaking = false,
  isWorking = false,
}: {
  mood: Mood;
  micLevel?: number;
  isSpeaking?: boolean;
  isWorking?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({ mood, micLevel, isSpeaking, isWorking });

  useEffect(() => {
    stateRef.current = { mood, micLevel, isSpeaking, isWorking };
  }, [mood, micLevel, isSpeaking, isWorking]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let rafId = 0;
    let phase = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = () => {
      if (!width || !height) return;
      ctx.clearRect(0, 0, width, height);

      const { mood: m, micLevel: ml, isSpeaking: speaking, isWorking: working } = stateRef.current;
      const rgb = MOOD_WAVE_RGB[m] ?? MOOD_WAVE_RGB.friendly;
      const energy = speaking ? 1.45 : working ? 1.1 : Math.max(0.25, ml * 2.1);

      const lines = 6;
      for (let w = 0; w < lines; w++) {
        ctx.beginPath();
        const baseY = height * (0.42 + w * 0.055);
        const amp = (10 + w * 4.5) * energy;
        const alpha = 0.075 - w * 0.009;
        for (let x = 0; x <= width; x += 12) {
          const y =
            baseY +
            Math.sin(x * 0.0065 + phase * (1 + w * 0.14) + w * 0.7) * amp +
            Math.cos(x * 0.013 - phase * 0.85) * (amp * 0.35);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(${rgb}, ${Math.max(0.02, alpha)})`;
        ctx.lineWidth = w === 0 ? 1.25 : 0.9;
        ctx.stroke();
      }
    };

    const loop = () => {
      if (!document.hidden) {
        const speed = stateRef.current.isWorking
          ? 0.032
          : stateRef.current.isSpeaking
          ? 0.042
          : 0.012;
        phase += speed;
        drawFrame();
      }
      if (!reduceMotion) {
        rafId = requestAnimationFrame(loop);
      }
    };

    resize();
    drawFrame();
    if (!reduceMotion) {
      rafId = requestAnimationFrame(loop);
    }

    const observer = new ResizeObserver(() => {
      resize();
      if (reduceMotion) drawFrame();
    });
    if (canvas.parentElement) observer.observe(canvas.parentElement);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
