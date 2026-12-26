"use client";

import { Activity, MessageSquare, Sparkles } from "lucide-react";
import type { Scenario, TurnEntry } from "@/lib/types";
import { MOOD_THEME } from "./MoodOrb";

const ALL_REASONS = [
  { id: "competitor", label: "Competitor" },
  { id: "defect", label: "Defect" },
  { id: "budget", label: "Budget" },
  { id: "loyalty", label: "Loyalty" },
  { id: "bulk", label: "Bulk" },
];

export function NegotiationFeed({
  scenario,
  currentPrice,
  targetPrice,
  usedReasons,
  history,
}: {
  scenario: Scenario;
  currentPrice: number;
  targetPrice: number | null;
  usedReasons: string[];
  history: TurnEntry[];
}) {
  const prices = [scenario.opening_price, ...history.map((h) => h.state.price)];
  const allVals = targetPrice ? [...prices, targetPrice] : prices;
  const minP = Math.min(...allVals);
  const maxP = Math.max(...allVals);
  const span = Math.max(1, maxP - minP);

  const width = 320;
  const height = 76;
  const toY = (p: number) => height - 12 - ((p - minP) / span) * (height - 24);
  const points = prices
    .map((p, idx) => {
      const x = prices.length === 1 ? width / 2 : (idx / (prices.length - 1)) * (width - 20) + 10;
      return `${x.toFixed(1)},${toY(p).toFixed(1)}`;
    })
    .join(" ");

  return (
    <aside className="flex h-full flex-col">
      {/* 01 Trajectory */}
      <div className="border-b border-[#222226] p-4">
        <div className="flex items-center justify-between">
          <span className="font-mono-num flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
            <Activity className="h-3.5 w-3.5 text-zinc-300" />
            01 · Trajectory
          </span>
          <span className="font-mono-num text-xs text-zinc-200">
            ₹{scenario.opening_price.toLocaleString("en-IN")} → ₹{currentPrice.toLocaleString("en-IN")}
          </span>
        </div>

        <div className="mt-3 rounded-xl border border-[#222226] bg-[#18181B] p-3">
          <svg viewBox={`0 0 ${width} ${height}`} className="h-[76px] w-full overflow-visible">
            {targetPrice && (
              <line
                x1="6"
                y1={toY(targetPrice)}
                x2={width - 6}
                y2={toY(targetPrice)}
                stroke="rgba(251, 191, 36, 0.45)"
                strokeDasharray="4 4"
                strokeWidth="1.2"
              />
            )}
            <polyline
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={points}
            />
            {prices.map((p, idx) => {
              const x = prices.length === 1 ? width / 2 : (idx / (prices.length - 1)) * (width - 20) + 10;
              const y = toY(p);
              return (
                <circle
                  key={idx}
                  cx={x}
                  cy={y}
                  r={idx === prices.length - 1 ? 4.2 : 2.8}
                  fill={idx === prices.length - 1 ? "#10B981" : "#FFFFFF"}
                />
              );
            })}
          </svg>
        </div>
      </div>

      {/* 02 Leverage Reasons */}
      <div className="border-b border-[#222226] p-4">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="font-mono-num flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
            <Sparkles className="h-3.5 w-3.5 text-amber-400" />
            02 · Leverage
          </span>
          <span className="font-mono-num text-[10px] text-zinc-500">1x drop each</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ALL_REASONS.map((r) => {
            const used = usedReasons.includes(r.id);
            return (
              <span
                key={r.id}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                  used
                    ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-300 line-through opacity-75"
                    : "border-[#2E2E32] bg-[#18181B] text-zinc-300"
                }`}
              >
                {r.label}
              </span>
            );
          })}
        </div>
      </div>

      {/* 03 Live Transcript */}
      <div className="flex flex-1 flex-col p-4">
        <div className="mb-3 flex items-center justify-between">
          <span className="font-mono-num flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
            <MessageSquare className="h-3.5 w-3.5 text-zinc-400" />
            03 · Transcript
          </span>
          <span className="font-mono-num text-[11px] text-zinc-500">{history.length} turns</span>
        </div>

        {history.length === 0 ? (
          <div className="bg-hatched flex flex-1 items-center justify-center rounded-xl border border-dashed border-[#2E2E32] p-6 text-center text-xs text-zinc-500">
            Speak or type an opening offer with a concrete reason to start the live negotiation ledger.
          </div>
        ) : (
          <div className="feed-scroll max-h-[420px] flex-1 space-y-2.5 overflow-y-auto pr-1">
            {history.map((item, idx) => {
              const m = MOOD_THEME[item.state.mood] ?? MOOD_THEME.friendly;
              return (
                <div
                  key={idx}
                  className="space-y-1.5 rounded-xl border border-[#222226] bg-[#18181B] p-3 text-xs"
                >
                  <div className="flex items-center justify-between text-[10px] text-zinc-500">
                    <span className="font-mono-num uppercase">Turn #{idx + 1} · You</span>
                    {item.move.reason && (
                      <span className="rounded bg-[#222226] px-1.5 py-0.5 text-[10px] text-zinc-300">
                        {item.move.reason}
                      </span>
                    )}
                  </div>
                  <p className="text-zinc-200">&ldquo;{item.player_text}&rdquo;</p>
                  <div className="border-t border-[#222226] pt-1.5">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="uppercase text-zinc-500">{scenario.seller_name}</span>
                      <span className="font-mono-num font-semibold" style={{ color: m.accent }}>
                        ₹{item.state.price.toLocaleString("en-IN")} · {m.label}
                      </span>
                    </div>
                    <p className="mt-0.5 text-zinc-300">{item.seller_line}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
