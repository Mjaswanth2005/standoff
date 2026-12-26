"use client";

import { Briefcase, Car, Home, Plus, ShieldCheck, ShoppingBag, Wrench } from "lucide-react";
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
  isCustomActive,
  busy,
  onSelect,
  onOpenCreate,
}: {
  scenarios: Scenario[];
  selectedId: string;
  isCustomActive: boolean;
  busy: boolean;
  onSelect: (id: string) => void;
  onOpenCreate: () => void;
}) {
  return (
    <aside className="flex h-full flex-col justify-between bg-[radial-gradient(320px_240px_at_0%_0%,rgba(139,92,246,0.09),transparent_70%),radial-gradient(280px_240px_at_0%_100%,rgba(242,84,45,0.07),transparent_70%)]">
      <div>
        <div className="flex items-center justify-between border-b border-[#222226] px-5 py-3.5">
          <span className="font-mono-num text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
            01 · Arenas
          </span>
          <span className="font-mono-num text-[11px] text-zinc-500">{scenarios.length} presets</span>
        </div>

        <div className="space-y-1.5 p-3">
          {scenarios.map((s) => {
            const active = !isCustomActive && s.id === selectedId;
            return (
              <button
                key={s.id}
                type="button"
                disabled={busy}
                onClick={() => onSelect(s.id)}
                className={`group flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
                  active
                    ? "border-[#2E2E32] bg-[#222226] text-white"
                    : "border-transparent bg-transparent text-zinc-400 hover:border-[#222226] hover:bg-[#18181B] hover:text-zinc-100"
                } disabled:opacity-60`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                      active
                        ? "border-white/20 bg-white text-[#111113]"
                        : "border-[#2E2E32] bg-[#18181B] text-zinc-400 group-hover:text-zinc-200"
                    }`}
                  >
                    {SCENARIO_ICONS[s.id] ?? <Briefcase className="h-3.5 w-3.5" />}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-semibold">{s.title}</div>
                    <div className="truncate text-[11px] capitalize text-zinc-500">
                      {s.seller_name} · {s.direction === "earn_more" ? "Earn More" : "Pay Less"}
                    </div>
                  </div>
                </div>
                <span className="font-mono-num shrink-0 text-xs font-semibold text-zinc-300">
                  ₹{s.opening_price.toLocaleString("en-IN")}
                </span>
              </button>
            );
          })}
        </div>

        <div className="border-t border-[#222328] p-3">
          <button
            type="button"
            disabled={busy}
            onClick={onOpenCreate}
            className={`flex w-full items-center justify-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-bold transition ${
              isCustomActive
                ? "border-[#E8FF47] bg-[#E8FF47] text-[#0B0C0E]"
                : "border-[#2E3038] bg-[#16171C] text-zinc-100 hover:border-[#E8FF47]/60 hover:text-[#E8FF47]"
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            Create Your Own Scenario
          </button>
        </div>
      </div>

      {/* Pinned Guardrail Footer (cta.gallery style) */}
      <div className="border-t border-[#222226] p-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          Engine-Locked Pricing
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500">
          Python controls every counter-price and game rule. Secret limits never enter any AI prompt.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-1.5 font-mono-num text-[10px] text-zinc-400">
          <div className="rounded-lg border border-[#222226] bg-[#18181B] px-2.5 py-1.5">Saaras v4</div>
          <div className="rounded-lg border border-[#222226] bg-[#18181B] px-2.5 py-1.5">Sarvam Prism</div>
          <div className="rounded-lg border border-[#222226] bg-[#18181B] px-2.5 py-1.5">Sarvam 105B</div>
          <div className="rounded-lg border border-[#222226] bg-[#18181B] px-2.5 py-1.5">Bulbul v4</div>
        </div>
      </div>
    </aside>
  );
}
