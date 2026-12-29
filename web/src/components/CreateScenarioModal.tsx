"use client";

import { useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { unlockAmbienceAudio, type AmbienceKind } from "@/components/BackgroundAmbience";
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
  ambience = "off",
  onChangeAmbience,
  onClose,
  onStartCustom,
}: {
  open: boolean;
  ambience?: AmbienceKind;
  onChangeAmbience?: (val: AmbienceKind) => void;
  onClose: () => void;
  onStartCustom: (
    config: CustomScenarioConfig,
    targetPrice: number | null,
    saveToLibrary?: boolean
  ) => void;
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
  const [saveToLibrary, setSaveToLibrary] = useState(true);

  if (!open) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (ambience !== "off") unlockAmbienceAudio();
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
      targetNum > 0 ? targetNum : null,
      saveToLibrary
    );
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-scenario-heading"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#272A33] bg-[#12141A] p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#1C1E24] pb-3.5">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-[#E8FF47]" />
            <h2 id="custom-scenario-heading" className="font-display text-lg font-bold text-[#F5F5F2]">
              Create Your Own Scenario
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#9BA0AA] hover:bg-[#1C1E24] hover:text-[#F5F5F2]"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={submit} className="mt-4 space-y-3.5 text-sm">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#9BA0AA]">Scenario title</label>
              <input
                type="text"
                required
                maxLength={60}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#272A33] bg-[#090A0D] px-3 py-2 text-[#F5F5F2] focus:border-[#E8FF47] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9BA0AA]">Person / counterparty</label>
              <input
                type="text"
                required
                maxLength={40}
                value={sellerName}
                onChange={(e) => setSellerName(e.target.value)}
                placeholder="e.g. photographer, HR, landlord"
                className="mt-1 w-full rounded-xl border border-[#272A33] bg-[#090A0D] px-3 py-2 text-[#F5F5F2] placeholder:text-[#6D727D] focus:border-[#E8FF47] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#9BA0AA]">Item / service / role</label>
            <input
              type="text"
              required
              maxLength={80}
              value={item}
              onChange={(e) => setItem(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#272A33] bg-[#090A0D] px-3 py-2 text-[#F5F5F2] focus:border-[#E8FF47] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-[#9BA0AA]">Goal</label>
              <select
                value={direction}
                onChange={(e) => setDirection(e.target.value as "pay_less" | "earn_more")}
                className="mt-1 w-full rounded-xl border border-[#272A33] bg-[#090A0D] px-2.5 py-2 text-xs text-[#F5F5F2] focus:border-[#E8FF47] focus:outline-none"
              >
                <option value="pay_less">Pay Less</option>
                <option value="earn_more">Earn More</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9BA0AA]">Opening ₹</label>
              <input
                type="number"
                min={50}
                required
                value={openingPrice}
                onChange={(e) => setOpeningPrice(e.target.value)}
                className="font-mono-num mt-1 w-full rounded-xl border border-[#272A33] bg-[#090A0D] px-3 py-2 text-[#F5F5F2] focus:border-[#E8FF47] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9BA0AA]">Your Target ₹</label>
              <input
                type="number"
                min={1}
                value={targetPrice}
                onChange={(e) => setTargetPrice(e.target.value)}
                placeholder="Optional"
                className="font-mono-num mt-1 w-full rounded-xl border border-[#272A33] bg-[#090A0D] px-3 py-2 text-[#F5F5F2] placeholder:text-[#6D727D] focus:border-[#E8FF47] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#9BA0AA]">Difficulty</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as "easy" | "medium" | "hard")}
                className="mt-1 w-full rounded-xl border border-[#272A33] bg-[#090A0D] px-3 py-2 text-xs text-[#F5F5F2] focus:border-[#E8FF47] focus:outline-none"
              >
                <option value="easy">Easy (35% room, 9 turns)</option>
                <option value="medium">Medium (25% room, 8 turns)</option>
                <option value="hard">Hard (15% room, 7 turns)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9BA0AA]">Seller Tone</label>
              <select
                value={tone}
                onChange={(e) =>
                  setTone(e.target.value as "friendly" | "firm" | "skeptical" | "impatient" | "polite")
                }
                className="mt-1 w-full rounded-xl border border-[#272A33] bg-[#090A0D] px-3 py-2 text-xs text-[#F5F5F2] focus:border-[#E8FF47] focus:outline-none"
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
              <label className="block text-xs font-medium text-[#9BA0AA]">Language</label>
              <select
                value={languageCode}
                onChange={(e) => setLanguageCode(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#272A33] bg-[#090A0D] px-3 py-2 text-xs text-[#F5F5F2] focus:border-[#E8FF47] focus:outline-none"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9BA0AA]">Voice Gender</label>
              <select
                value={sellerGender}
                onChange={(e) => setSellerGender(e.target.value as "male" | "female")}
                className="mt-1 w-full rounded-xl border border-[#272A33] bg-[#090A0D] px-3 py-2 text-xs text-[#F5F5F2] focus:border-[#E8FF47] focus:outline-none"
              >
                <option value="male">Male Voice</option>
                <option value="female">Female Voice</option>
              </select>
            </div>
          </div>

          {onChangeAmbience && (
            <div>
              <label className="block text-xs font-medium text-[#9BA0AA]">Environment Sound</label>
              <div className="mt-1 grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "off", label: "Quiet" },
                    { id: "market", label: "Market" },
                    { id: "traffic", label: "Traffic" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      unlockAmbienceAudio();
                      onChangeAmbience(opt.id);
                    }}
                    className={`rounded-xl border py-1.5 text-xs font-semibold transition ${
                      ambience === opt.id
                        ? "border-[#E8FF47] bg-[#E8FF47] text-[#090A0D]"
                        : "border-[#272A33] bg-[#090A0D] text-[#D4D6DC] hover:text-white"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-[#D4D6DC]">
            <input
              type="checkbox"
              checked={saveToLibrary}
              onChange={(e) => setSaveToLibrary(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#E8FF47]"
            />
            Save scenario to my local library
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#272A33] bg-[#090A0D] px-4 py-2 text-xs font-medium text-[#9BA0AA] hover:text-[#F5F5F2]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#E8FF47] px-5 py-2 text-xs font-bold text-[#090A0D] transition hover:brightness-95"
            >
              Start Practice Round
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
