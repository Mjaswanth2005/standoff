"use client";

import { Briefcase, Car, Home, ShieldCheck, ShoppingBag, Wrench } from "lucide-react";
import type { Scenario } from "@/lib/types";

const SCENARIO_ICONS: Record<string, React.ReactNode> = {
  scooter: <Wrench className="h-4 w-4" />,
  auto_fare: <Car className="h-4 w-4" />,
  market_jacket: <ShoppingBag className="h-4 w-4" />,
  house_rent: <Home className="h-4 w-4" />,
  first_job_salary: <Briefcase className="h-4 w-4" />,
};

export function ScenarioSidebar({
  scenarios,
  selectedId,
  busy,
  onSelect,
}: {
  scenarios: Scenario[];
  selectedId: string;
  busy: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <aside className="space-y-4">
      <div className="glass-panel rounded-2xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <span className="font-mono-num text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
            Arenas ({scenarios.length})
          </span>
          <span className="text-[11px] text-zinc-500">Pick opponent</span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
          {scenarios.map((s) => {
            const active = s.id === selectedId;
            return (
              <button
                key={s.id}
                type="button"
                disabled={busy}
                onClick={() => onSelect(s.id)}
                className={`group flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition ${
                  active
                    ? "border-[#F2542D]/60 bg-[#F2542D]/[0.10] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                    : "border-white/[0.07] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.05]"
                } disabled:opacity-60`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                      active
                        ? "border-[#F2542D]/50 bg-[#F2542D]/20 text-[#FB923C]"
                        : "border-white/10 bg-black/40 text-zinc-400 group-hover:text-zinc-200"
                    }`}
                  >
                    {SCENARIO_ICONS[s.id] ?? <Briefcase className="h-4 w-4" />}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-zinc-100">{s.title}</div>
                    <div className="truncate text-[11px] capitalize text-zinc-400">
                      {s.seller_name} · {s.direction === "earn_more" ? "Earn More" : "Pay Less"}
                    </div>
                  </div>
                </div>
                <span className="font-mono-num shrink-0 rounded-md border border-white/10 bg-black/45 px-2 py-0.5 text-xs font-semibold text-zinc-200">
                  ₹{s.opening_price.toLocaleString("en-IN")}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Engine Guardrail Telemetry */}
      <div className="glass-panel hidden rounded-2xl p-4 lg:block">
        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          Deterministic Engine Lock
        </div>
        <p className="mt-2 text-xs leading-relaxed text-zinc-400">
          Prices and termination rules run exclusively in Python. The seller&apos;s secret limit
          never enters any AI prompt.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-1.5 font-mono-num text-[10px] text-zinc-400">
          <div className="rounded-lg border border-white/[0.07] bg-black/35 px-2 py-1.5">
            STT · Saaras v4
          </div>
          <div className="rounded-lg border border-white/[0.07] bg-black/35 px-2 py-1.5">
            NLU · Sarvam Prism
          </div>
          <div className="rounded-lg border border-white/[0.07] bg-black/35 px-2 py-1.5">
            Copy · Sarvam 105B
          </div>
          <div className="rounded-lg border border-white/[0.07] bg-black/35 px-2 py-1.5">
            TTS · Bulbul v4
          </div>
        </div>
      </div>
    </aside>
  );
}
