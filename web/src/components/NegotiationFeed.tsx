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
  usedReasons,
  history,
}: {
  scenario: Scenario;
  currentPrice: number;
  usedReasons: string[];
  history: TurnEntry[];
}) {
  const prices = [scenario.opening_price, ...history.map((h) => h.state.price)];
  const minP = Math.min(...prices);
  const maxP = Math.max(...prices);
  const span = Math.max(1, maxP - minP);

  const width = 280;
  const height = 64;
  const points = prices
    .map((p, idx) => {
      const x = prices.length === 1 ? width / 2 : (idx / (prices.length - 1)) * (width - 16) + 8;
      const y = height - 10 - ((p - minP) / span) * (height - 20);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <aside className="space-y-4">
      {/* Price Trajectory & Leverage Card */}
      <div className="glass-panel rounded-2xl p-4">
        <div className="flex items-center justify-between">
          <span className="font-mono-num flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
            <Activity className="h-3.5 w-3.5 text-[#F2542D]" />
            Price Trajectory
          </span>
          <span className="font-mono-num text-xs text-zinc-300">
            ₹{scenario.opening_price.toLocaleString("en-IN")} → ₹{currentPrice.toLocaleString("en-IN")}
          </span>
        </div>

        <div className="mt-3 rounded-xl border border-white/[0.07] bg-black/40 p-2.5">
          <svg viewBox={`0 0 ${width} ${height}`} className="h-16 w-full overflow-visible">
            <polyline
              fill="none"
              stroke="rgba(242, 84, 45, 0.85)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={points}
            />
            {prices.map((p, idx) => {
              const x = prices.length === 1 ? width / 2 : (idx / (prices.length - 1)) * (width - 16) + 8;
              const y = height - 10 - ((p - minP) / span) * (height - 20);
              return (
                <circle
                  key={idx}
                  cx={x}
                  cy={y}
                  r={idx === prices.length - 1 ? 4 : 2.8}
                  fill={idx === prices.length - 1 ? "#10B981" : "#F2542D"}
                />
              );
            })}
          </svg>
        </div>

        <div className="mt-3">
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-zinc-400">
            <span className="flex items-center gap-1">
              <Sparkles className="h-3 w-3 text-amber-400" /> Leverage Reasons
            </span>
            <span className="font-mono-num text-[10px] text-zinc-500">1x drop each</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ALL_REASONS.map((r) => {
              const used = usedReasons.includes(r.id);
              return (
                <span
                  key={r.id}
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                    used
                      ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-300 line-through opacity-75"
                      : "border-white/10 bg-white/[0.03] text-zinc-300"
                  }`}
                >
                  {r.label}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live Dialogue Transcript */}
      <div className="glass-panel rounded-2xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <span className="font-mono-num flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
            <MessageSquare className="h-3.5 w-3.5 text-zinc-400" />
            Live Transcript
          </span>
          <span className="font-mono-num text-[11px] text-zinc-500">{history.length} turns</span>
        </div>

        {history.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 bg-black/25 p-5 text-center text-xs text-zinc-500">
            Make your opening offer or state a reason (e.g. competitor quote, defect, budget) to start the negotiation feed.
          </div>
        ) : (
          <div className="feed-scroll max-h-[380px] space-y-2.5 overflow-y-auto pr-1">
            {history.map((item, idx) => {
              const m = MOOD_THEME[item.state.mood] ?? MOOD_THEME.friendly;
              return (
                <div
                  key={idx}
                  className="space-y-1.5 rounded-xl border border-white/[0.07] bg-black/35 p-3 text-xs"
                >
                  <div className="flex items-center justify-between text-[10px] text-zinc-500">
                    <span className="font-mono-num uppercase">Turn #{idx + 1} · You</span>
                    {item.move.reason && (
                      <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-zinc-300">
                        {item.move.reason}
                      </span>
                    )}
                  </div>
                  <p className="text-zinc-200">&ldquo;{item.player_text}&rdquo;</p>
                  <div className="border-t border-white/[0.06] pt-1.5">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="uppercase text-zinc-400">{scenario.seller_name}</span>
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
