"use client";

import { useState } from "react";
import { Sparkles, X } from "lucide-react";
import type { CustomScenarioConfig } from "@/lib/types";

const LANGUAGES = [
  { code: "hi-IN", label: "Hindi + English (Codemix)" },
  { code: "en-IN", label: "English (India)" },
  { code: "ta-IN", label: "Tamil" },
  { code: "te-IN", label: "Telugu" },
  { code: "kn-IN", label: "Kannada" },
  { code: "ml-IN", label: "Malayalam" },
  { code: "mr-IN", label: "Marathi" },
  { code: "bn-IN", label: "Bengali" },
  { code: "gu-IN", label: "Gujarati" },
  { code: "pa-IN", label: "Punjabi" },
  { code: "od-IN", label: "Odia" },
];

export function CreateScenarioModal({
  open,
  onClose,
  onStartCustom,
}: {
  open: boolean;
  onClose: () => void;
  onStartCustom: (config: CustomScenarioConfig, targetPrice: number | null) => void;
}) {
  const [title, setTitle] = useState("Used Laptop Deal");
  const [sellerName, setSellerName] = useState("laptop seller");
  const [item, setItem] = useState("MacBook Air M2");
  const [direction, setDirection] = useState<"pay_less" | "earn_more">("pay_less");
  const [openingPrice, setOpeningPrice] = useState("65000");
  const [targetPrice, setTargetPrice] = useState("52000");
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">("medium");
  const [tone, setTone] = useState<"friendly" | "firm" | "skeptical" | "impatient" | "polite">("firm");
  const [languageCode, setLanguageCode] = useState("hi-IN");
  const [sellerGender, setSellerGender] = useState<"male" | "female">("male");

  if (!open) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const openNum = Math.max(50, Number(openingPrice) || 2000);
    const targetNum = Number(targetPrice);
    onStartCustom(
      {
        title: title.trim() || "Custom Bargain",
        seller_name: sellerName.trim() || "seller",
        item: item.trim() || "item",
        direction,
        opening_price: openNum,
        difficulty,
        tone,
        language_code: languageCode,
        seller_gender: sellerGender,
      },
      targetNum > 0 ? targetNum : null
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="glass-hud max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-[#111218] p-5">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#F2542D]" />
            <h2 className="font-display text-lg font-bold text-white">Create Your Own Scenario</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={submit} className="mt-4 space-y-3.5 text-sm">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Scenario Title
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-white focus:border-[#F2542D] focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Person / Counterparty
              </label>
              <input
                type="text"
                required
                maxLength={40}
                value={sellerName}
                onChange={(e) => setSellerName(e.target.value)}
                placeholder="e.g. photographer, HR, landlord"
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-white focus:border-[#F2542D] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Item / Service / Role
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={item}
              onChange={(e) => setItem(e.target.value)}
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-white focus:border-[#F2542D] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Goal
              </label>
              <select
                value={direction}
                onChange={(e) => setDirection(e.target.value as "pay_less" | "earn_more")}
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#0A0A0D] px-2.5 py-2 text-xs text-white focus:border-[#F2542D] focus:outline-none"
              >
                <option value="pay_less">Pay Less</option>
                <option value="earn_more">Earn More</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Opening ₹
              </label>
              <input
                type="number"
                min={50}
                required
                value={openingPrice}
                onChange={(e) => setOpeningPrice(e.target.value)}
                className="font-mono-num mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-white focus:border-[#F2542D] focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Your Target ₹
              </label>
              <input
                type="number"
                min={1}
                value={targetPrice}
                onChange={(e) => setTargetPrice(e.target.value)}
                placeholder="Optional"
                className="font-mono-num mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-white focus:border-[#F2542D] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Difficulty
              </label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as "easy" | "medium" | "hard")}
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#0A0A0D] px-3 py-2 text-xs text-white focus:border-[#F2542D] focus:outline-none"
              >
                <option value="easy">Easy (35% room, 9 turns)</option>
                <option value="medium">Medium (25% room, 8 turns)</option>
                <option value="hard">Hard (15% room, 7 turns)</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Seller Tone
              </label>
              <select
                value={tone}
                onChange={(e) =>
                  setTone(e.target.value as "friendly" | "firm" | "skeptical" | "impatient" | "polite")
                }
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#0A0A0D] px-3 py-2 text-xs text-white focus:border-[#F2542D] focus:outline-none"
              >
                <option value="friendly">Friendly</option>
                <option value="polite">Polite</option>
                <option value="firm">Firm</option>
                <option value="skeptical">Skeptical</option>
                <option value="impatient">Impatient</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Language
              </label>
              <select
                value={languageCode}
                onChange={(e) => setLanguageCode(e.target.value)}
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#0A0A0D] px-3 py-2 text-xs text-white focus:border-[#F2542D] focus:outline-none"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Voice Gender
              </label>
              <select
                value={sellerGender}
                onChange={(e) => setSellerGender(e.target.value as "male" | "female")}
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#0A0A0D] px-3 py-2 text-xs text-white focus:border-[#F2542D] focus:outline-none"
              >
                <option value="male">Male Voice</option>
                <option value="female">Female Voice</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-white/[0.08]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-gradient-to-r from-[#F2542D] to-[#EA580C] px-5 py-2 text-xs font-semibold text-white shadow-[0_8px_20px_rgba(242,84,45,0.3)] hover:brightness-110"
            >
              Start Practice Round
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
