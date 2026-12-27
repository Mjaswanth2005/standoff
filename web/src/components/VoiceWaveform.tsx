"use client";

import { useEffect, useRef } from "react";

/**
 * Clean scrolling voice equalizer canvas replacing chunky pill dots during recording.
 */
export function VoiceWaveform({
  level = 0,
  getSpectrum,
}: {
  level?: number;
  getSpectrum?: (bars?: number) => number[];
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const inputRef = useRef({ level, getSpectrum });

  useEffect(() => {
    inputRef.current = { level, getSpectrum };
  }, [level, getSpectrum]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const history = new Array(140).fill(0.08);
    const smoothed = new Array(140).fill(0.08);
    let width = 0;
    let height = 0;
    let raf = 0;
    let lastSample = 0;
    let resizeRaf = 0;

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

    const draw = (now: number) => {
      if (!width || !height) return;

      if (!reduceMotion && now - lastSample >= 42) {
        lastSample = now;
        const { level: lv, getSpectrum: specFn } = inputRef.current;
        const bands = specFn ? specFn(16) : null;
        const peak = bands
          ? Math.max(lv, bands.reduce((a, b) => a + b, 0) / bands.length)
          : lv;
        const amp = Math.min(1, Math.max(0.06, peak * 1.35));
        history.shift();
        history.push(amp);
      }

      ctx.clearRect(0, 0, width, height);

      const barW = 2.5;
      const gap = 3.5;
      const step = barW + gap;
      const count = Math.max(12, Math.floor(width / step));
      const startX = (width - count * step + gap) / 2;
      const midY = height / 2;
      const maxH = Math.max(8, height - 6);

      for (let i = 0; i < count; i++) {
        const histIdx = Math.max(0, history.length - count + i);
        const target = history[histIdx] ?? 0.08;
        smoothed[i] = (smoothed[i] ?? 0.08) * 0.68 + target * 0.32;
        const val = smoothed[i];
        const barH = Math.max(3, val * maxH);
        const x = startX + i * step;
        const y = midY - barH / 2;

        ctx.fillStyle =
          val > 0.48
            ? "#34D399"
            : val > 0.16
              ? "#E4E6EB"
              : "#323642";
        ctx.beginPath();
        ctx.roundRect(x, y, barW, barH, 999);
        ctx.fill();
      }
    };

    const loop = (now: number) => {
      if (!document.hidden) {
        draw(now);
      }
      if (!reduceMotion) {
        raf = requestAnimationFrame(loop);
      }
    };

    resize();
    draw(performance.now());
    if (!reduceMotion) {
      raf = requestAnimationFrame(loop);
    }

    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        resize();
        if (reduceMotion) draw(performance.now());
      });
    });
    if (canvas.parentElement) observer.observe(canvas.parentElement);

    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(resizeRaf);
      observer.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="h-7 w-full"
    />
  );
}
