"use client";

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
  const height = 74;
  const toY = (p: number) => height - 12 - ((p - minP) / span) * (height - 24);
  const points = prices
    .map((p, idx) => {
      const x = prices.length === 1 ? width / 2 : (idx / (prices.length - 1)) * (width - 20) + 10;
      return `${x.toFixed(1)},${toY(p).toFixed(1)}`;
    })
    .join(" ");

  return (
    <aside className="flex h-full flex-col bg-[#0D0E12]">
      {/* Price Trajectory */}
      <div className="border-b border-[#1C1E24] p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-[#F5F5F2]">Price path</h2>
          <span className="font-mono-num text-xs text-[#D4D6DC]">
            ₹{scenario.opening_price.toLocaleString("en-IN")} to ₹{currentPrice.toLocaleString("en-IN")}
          </span>
        </div>

        <div className="mt-3 pt-1">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-[74px] w-full overflow-visible"
            role="img"
            aria-label="Negotiation price path chart"
          >
            <line
              x1="0"
              y1={height - 12}
              x2={width}
              y2={height - 12}
              stroke="#1C1E24"
              strokeWidth="1"
            />
            {targetPrice && (
              <line
                x1="4"
                y1={toY(targetPrice)}
                x2={width - 4}
                y2={toY(targetPrice)}
                stroke="rgba(232, 255, 71, 0.45)"
                strokeDasharray="4 4"
                strokeWidth="1.2"
              />
            )}
            <polyline
              fill="none"
              stroke="#F5F5F2"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={points}
            />
            {prices.map((p, idx) => {
              const x = prices.length === 1 ? width / 2 : (idx / (prices.length - 1)) * (width - 20) + 10;
              const y = toY(p);
              const isLast = idx === prices.length - 1;
              return (
                <circle
                  key={idx}
                  cx={x}
                  cy={y}
                  r={isLast ? 4 : 2.5}
                  fill={isLast ? "#E8FF47" : "#9BA0AA"}
                />
              );
            })}
          </svg>
        </div>
      </div>

      {/* Leverage Tactics */}
      <div className="border-b border-[#1C1E24] p-4">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="text-xs font-semibold text-[#F5F5F2]">Tactics played</h2>
          <span className="text-[11px] text-[#6D727D]">One concession each</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ALL_REASONS.map((r) => {
            const used = usedReasons.includes(r.id);
            return (
              <span
                key={r.id}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                  used
                    ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-300"
                    : "border-[#272A33] bg-[#12141A] text-[#9BA0AA]"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${used ? "bg-emerald-400" : "bg-[#3A3F4C]"}`}
                />
                {r.label}
              </span>
            );
          })}
        </div>
      </div>

      {/* Live Transcript */}
      <div className="flex flex-1 flex-col p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xs font-semibold text-[#F5F5F2]">Transcript</h2>
          <span className="font-mono-num text-xs text-[#6D727D]">
            {history.length} {history.length === 1 ? "turn" : "turns"}
          </span>
        </div>

        {history.length === 0 ? (
          <div className="flex flex-1 items-center justify-center rounded-xl border border-[#1C1E24] bg-[#090A0D] p-6 text-center text-xs leading-relaxed text-[#9BA0AA]">
            Speak or type an opening offer with a concrete reason to start the negotiation log.
          </div>
        ) : (
          <div className="feed-scroll max-h-[460px] flex-1 divide-y divide-[#1C1E24] overflow-y-auto pr-1">
            {history.map((item, idx) => {
              const m = MOOD_THEME[item.state.mood] ?? MOOD_THEME.friendly;
              return (
                <div key={idx} className="space-y-1.5 py-3 first:pt-0 text-xs">
                  <div className="flex items-center justify-between text-[11px] text-[#9BA0AA]">
                    <span className="font-mono-num font-medium text-[#D4D6DC]">
                      Turn {idx + 1} · You
                    </span>
                    {item.move.reason && (
                      <span className="rounded-full border border-[#272A33] bg-[#12141A] px-2 py-0.5 text-[10px] capitalize text-[#D4D6DC]">
                        {item.move.reason}
                      </span>
                    )}
                  </div>
                  <p className="leading-relaxed text-[#F5F5F2]">&ldquo;{item.player_text}&rdquo;</p>
                  <div className="pt-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="capitalize text-[#9BA0AA]">{scenario.seller_name}</span>
                      <span className="font-mono-num font-semibold" style={{ color: m.accent }}>
                        ₹{item.state.price.toLocaleString("en-IN")} · {m.label}
                      </span>
                    </div>
                    <p className="mt-0.5 leading-relaxed text-[#9BA0AA]">{item.seller_line}</p>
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
