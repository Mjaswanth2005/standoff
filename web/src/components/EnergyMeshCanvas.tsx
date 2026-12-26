"use client";

import { useEffect, useRef } from "react";
import type { Mood } from "@/lib/types";
import { MOOD_THEME } from "./MoodOrb";

interface Point3D {
  x: number;
  y: number;
  z: number;
  seed: number;
}

function buildFibonacciSphere(count: number): Point3D[] {
  const pts: Point3D[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = golden * i;
    pts.push({
      x: Math.cos(theta) * r,
      y,
      z: Math.sin(theta) * r,
      seed: i * 0.37,
    });
  }
  return pts;
}

const SPHERE_POINTS = buildFibonacciSphere(180);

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

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let t = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const draw = () => {
      const { mood: m, micLevel: mic, isSpeaking: speaking, isWorking: working } = stateRef.current;
      const theme = MOOD_THEME[m] ?? MOOD_THEME.friendly;
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;

      ctx.clearRect(0, 0, w, h);

      // Subtle bioluminescent contour waves across the stage
      const energy = working ? 0.85 : speaking ? 0.7 : Math.min(1, mic * 1.4);
      const speed = working ? 0.032 : speaking ? 0.025 : 0.011;
      if (!reducedMotion) t += speed;

      const cx = w * 0.78;
      const cy = h * 0.52;
      const radius = Math.min(w, h) * 0.42;

      // Ambient mesh glow
      const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius * 1.45);
      grad.addColorStop(0, theme.glow);
      grad.addColorStop(1, "rgba(11, 12, 14, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Bioluminescent horizontal contour rings (mesh3d.gallery inspiration)
      ctx.lineWidth = 1;
      for (let line = 0; line < 7; line++) {
        ctx.beginPath();
        const baseY = (h / 8) * (line + 1);
        ctx.strokeStyle = theme.accent;
        ctx.globalAlpha = 0.08 + (line === 3 ? 0.07 : 0);
        for (let x = 0; x <= w; x += 18) {
          const wave =
            Math.sin(x * 0.012 + t * 1.4 + line * 0.7) * (6 + energy * 16) +
            Math.cos(x * 0.022 - t + line) * (3 + energy * 8);
          if (x === 0) ctx.moveTo(x, baseY + wave);
          else ctx.lineTo(x, baseY + wave);
        }
        ctx.stroke();
      }

      // 3D Energy Sphere particles (threeui.com Energy Orb inspiration)
      const cosY = Math.cos(t * 0.65);
      const sinY = Math.sin(t * 0.65);
      const cosX = Math.cos(0.32);
      const sinX = Math.sin(0.32);

      for (let i = 0; i < SPHERE_POINTS.length; i++) {
        const p = SPHERE_POINTS[i];
        const pulse = 1 + Math.sin(t * 2.5 + p.seed) * (0.04 + energy * 0.14);
        const px = p.x * pulse;
        const py = p.y * pulse;
        const pz = p.z * pulse;

        const rx = px * cosY - pz * sinY;
        const rz = px * sinY + pz * cosY;
        const ry = py * cosX - rz * sinX;
        const rz2 = py * sinX + rz * cosX;

        const depth = (rz2 + 1.5) / 2.5;
        const sx = cx + rx * radius;
        const sy = cy + ry * radius;

        ctx.beginPath();
        ctx.arc(sx, sy, 1 + depth * 1.6, 0, Math.PI * 2);
        ctx.fillStyle = i % 3 === 0 ? theme.secondary : theme.accent;
        ctx.globalAlpha = Math.max(0.08, Math.min(0.65, depth * 0.55));
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      if (!reducedMotion && !document.hidden) {
        raf = requestAnimationFrame(draw);
      }
    };

    const handleVisibility = () => {
      if (!document.hidden && !reducedMotion) {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(draw);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    draw();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-90"
    />
  );
}
