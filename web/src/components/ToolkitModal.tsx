"use client";

import { useEffect, useState } from "react";
import {
  BookOpen,
  Bookmark,
  Play,
  Shield,
  Sliders,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import { unlockAmbienceAudio, type AmbienceKind } from "@/components/BackgroundAmbience";
import type { CustomScenarioConfig, SavedCustomScenario } from "@/lib/types";

const SELLER_VOICES = [
  { id: "", label: "Scenario Default" },
  { id: "shubh_hi_customer", label: "Shubh · Hindi Customer (Male)" },
  { id: "aparna_hi_customer", label: "Aparna · Hindi Customer (Female)" },
  { id: "ritu_hi_customer", label: "Ritu · Hindi Conversational (Female)" },
  { id: "tarun_hi_sales", label: "Tarun · Hindi Sales (Male)" },
  { id: "ishita_en_customer", label: "Ishita · English India (Female)" },
  { id: "dev_en_conversational", label: "Dev · English India (Male)" },
  { id: "chetan_kn_conversation", label: "Chetan · Kannada (Male)" },
  { id: "chaitra_kn_conversation", label: "Chaitra · Kannada (Female)" },
  { id: "kavitha_te_conversation", label: "Kavitha · Telugu (Female)" },
  { id: "aravind_ta_ads", label: "Aravind · Tamil (Male)" },
  { id: "roopa_bn_conversational", label: "Roopa · Bengali (Female)" },
  { id: "ishita_mr_conversational", label: "Ishita · Marathi (Female)" },
  { id: "pooja_gu_customer", label: "Pooja · Gujarati (Female)" },
  { id: "anand_pa_customer", label: "Anand · Punjabi (Male)" },
];

const COACH_LANGUAGES = [
  { code: "en-IN", label: "English (India)" },
  { code: "hi-IN", label: "Hindi (Devanagari)" },
  { code: "ta-IN", label: "Tamil" },
  { code: "te-IN", label: "Telugu" },
  { code: "kn-IN", label: "Kannada" },
  { code: "bn-IN", label: "Bengali" },
  { code: "mr-IN", label: "Marathi" },
  { code: "gu-IN", label: "Gujarati" },
  { code: "pa-IN", label: "Punjabi" },
];

const TACTIC_CARDS = [
  {
    name: "1. Reason + Anchor",
    rule: "Never throw a bare number. Pair every counter-offer with a verifiable reason (competitor quote, defect, budget, loyalty, or bulk) for maximum movement.",
    example: '"Another shop nearby quoted ₹1,800 for this same service. Can we settle there?"',
  },
  {
    name: "2. Defuse Seller Tricks",
    rule: 'When sellers say "last piece" or "another buyer is waiting", pause before reacting. Acknowledge scarcity politely without accepting their sticker price.',
    example: '"I understand it moves fast—if the condition checks out right now, ₹1,950 works for me."',
  },
  {
    name: "3. Trade Non-Price Perks",
    rule: "If the price stalls, bargain on extras: warranty, free delivery, accessories, or joining bonus.",
    example: '"If ₹24,000 is your bottom line on the phone, throw in a charger and 30-day warranty."',
  },
  {
    name: "4. Strategic Walk-Away",
    rule: "Walking away works once when patience is >= 40%. A second walk-away or walking away annoyed closes the table with zero deal.",
    example: '"Thanks anyway, I think I will check the shop across the street."',
  },
];

export function ToolkitModal({
  open,
  initialTab = "tactics",
  mock,
  backupOption,
  speakerOverride,
  paceMultiplier,
  coachLanguage,
  ambience,
  ambienceVolume,
  savedScenarios,
  onChangeBackupOption,
  onChangeSpeakerOverride,
  onChangePaceMultiplier,
  onChangeCoachLanguage,
  onChangeAmbience,
  onChangeAmbienceVolume,
  onLaunchCustom,
  onSaveCustom,
  onDeleteSaved,
  onApplyAndRestart,
  onClose,
}: {
  open: boolean;
  initialTab?: "tactics" | "builder" | "voice";
  mock: boolean;
  backupOption: string;
  speakerOverride: string;
  paceMultiplier: number;
  coachLanguage: string;
  ambience: AmbienceKind;
  ambienceVolume: number;
  savedScenarios: SavedCustomScenario[];
  onChangeBackupOption: (val: string) => void;
  onChangeSpeakerOverride: (val: string) => void;
  onChangePaceMultiplier: (val: number) => void;
  onChangeCoachLanguage: (val: string) => void;
  onChangeAmbience: (val: AmbienceKind) => void;
  onChangeAmbienceVolume: (val: number) => void;
  onLaunchCustom: (cfg: CustomScenarioConfig, targetPrice: number | null) => void;
  onSaveCustom: (cfg: CustomScenarioConfig, targetPrice: number | null) => void;
  onDeleteSaved: (id: string) => void;
  onApplyAndRestart: () => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"tactics" | "builder" | "voice">(initialTab);
  const [prompt, setPrompt] = useState("");
  const [building, setBuilding] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [preview, setPreview] = useState<(CustomScenarioConfig & { target_price?: number }) | null>(null);

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  if (!open) return null;

  const generateFromLine = async () => {
    const clean = prompt.trim();
    if (clean.length < 4) {
      setBuildError("Describe your real situation in at least a few words.");
      return;
    }
    setBuilding(true);
    setBuildError(null);
    try {
      const res = await fetch("/api/scenarios/describe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: clean, mock }),
      });
      if (!res.ok) throw new Error("Could not build scenario");
      const data = await res.json();
      setPreview(data);
    } catch (err) {
      setBuildError(err instanceof Error ? err.message : "Failed to generate scenario");
    } finally {
      setBuilding(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="toolkit-heading"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#272A33] bg-[#12141A] p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#1C1E24] pb-3.5">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-[#E8FF47]" />
            <h2 id="toolkit-heading" className="font-display text-lg font-bold text-[#F5F5F2]">
              Prep &amp; Studio Toolkit
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close toolkit"
            className="rounded-lg p-1.5 text-[#9BA0AA] hover:bg-[#1C1E24] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-4 flex flex-wrap gap-2 border-b border-[#1C1E24] pb-3 text-xs">
          <button
            type="button"
            onClick={() => setTab("tactics")}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold transition ${
              tab === "tactics"
                ? "border-[#E8FF47] bg-[#E8FF47] text-[#090A0D]"
                : "border-[#272A33] bg-[#090A0D] text-[#D4D6DC] hover:text-white"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Tactic Cards &amp; BATNA
          </button>
          <button
            type="button"
            onClick={() => setTab("builder")}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold transition ${
              tab === "builder"
                ? "border-[#E8FF47] bg-[#E8FF47] text-[#090A0D]"
                : "border-[#272A33] bg-[#090A0D] text-[#D4D6DC] hover:text-white"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            1-Line Scenario &amp; Saved ({savedScenarios.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("voice")}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold transition ${
              tab === "voice"
                ? "border-[#E8FF47] bg-[#E8FF47] text-[#090A0D]"
                : "border-[#272A33] bg-[#090A0D] text-[#D4D6DC] hover:text-white"
            }`}
          >
            <Volume2 className="h-3.5 w-3.5" />
            Voice, Speed &amp; Noise
          </button>
        </div>

        {/* Tab 1: Tactic Cards & Backup Option */}
        {tab === "tactics" && (
          <div className="mt-4 space-y-4 text-xs">
            <div className="rounded-xl border border-[#272A33] bg-[#090A0D] p-3.5">
              <label className="flex items-center gap-1.5 font-semibold text-[#E8FF47]">
                <Shield className="h-3.5 w-3.5" />
                Your Backup Option (BATNA) before starting
              </label>
              <p className="mt-1 text-[11px] text-[#9BA0AA]">
                Write your real-life Plan B so you know when walking away is safe (shown in your post-round card).
              </p>
              <input
                type="text"
                maxLength={160}
                value={backupOption}
                onChange={(e) => onChangeBackupOption(e.target.value)}
                placeholder="e.g. Order online for ₹23,500 or take Metro instead"
                className="mt-2 w-full rounded-lg border border-[#272A33] bg-[#12141A] px-3 py-2 text-xs text-[#F5F5F2] placeholder:text-[#6D727D] focus:border-[#E8FF47] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {TACTIC_CARDS.map((card) => (
                <div
                  key={card.name}
                  className="rounded-xl border border-[#1C1E24] bg-[#090A0D] p-3.5"
                >
                  <div className="font-semibold text-[#F5F5F2]">{card.name}</div>
                  <p className="mt-1.5 leading-relaxed text-[#9BA0AA]">{card.rule}</p>
                  <p className="mt-2 rounded-lg border border-[#1C1E24] bg-[#12141A] px-2.5 py-1.5 italic text-[#D4D6DC]">
                    {card.example}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab 2: 1-Line Situation Builder + Saved Library */}
        {tab === "builder" && (
          <div className="mt-4 space-y-4 text-xs">
            <div className="rounded-xl border border-[#272A33] bg-[#090A0D] p-3.5">
              <div className="font-semibold text-[#F5F5F2]">
                Describe your real situation in one line
              </div>
              <p className="mt-1 text-[11px] text-[#9BA0AA]">
                Example: &ldquo;Negotiating a ₹85,000 freelance product design sprint with a startup founder in English&rdquo;
              </p>
              <div className="mt-2.5 flex gap-2">
                <input
                  type="text"
                  maxLength={240}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void generateFromLine();
                    }
                  }}
                  placeholder="Describe item, price, person, language..."
                  className="flex-1 rounded-lg border border-[#272A33] bg-[#12141A] px-3 py-2 text-xs text-[#F5F5F2] placeholder:text-[#6D727D] focus:border-[#E8FF47] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={building}
                  onClick={generateFromLine}
                  className="rounded-lg bg-[#E8FF47] px-3.5 py-2 font-bold text-[#090A0D] transition hover:brightness-95 disabled:opacity-50"
                >
                  {building ? "Building..." : "Build"}
                </button>
              </div>
              {buildError && <p className="mt-1.5 text-red-400">{buildError}</p>}

              {preview && (
                <div className="mt-3 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[#F5F5F2]">{preview.title}</div>
                      <div className="text-[11px] text-[#D4D6DC]">
                        {preview.seller_name} · Opening ₹{preview.opening_price.toLocaleString("en-IN")} ·{" "}
                        {preview.direction === "earn_more" ? "Earn more" : "Pay less"} · {preview.language_code}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const { target_price, ...cfg } = preview;
                          onSaveCustom(cfg, target_price ?? null);
                        }}
                        className="flex items-center gap-1 rounded-lg border border-[#272A33] bg-[#12141A] px-2.5 py-1.5 font-semibold text-[#F5F5F2] hover:border-[#E8FF47]/50"
                      >
                        <Bookmark className="h-3 w-3" />
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const { target_price, ...cfg } = preview;
                          onLaunchCustom(cfg, target_price ?? null);
                          onClose();
                        }}
                        className="flex items-center gap-1 rounded-lg bg-[#E8FF47] px-3 py-1.5 font-bold text-[#090A0D]"
                      >
                        <Play className="h-3 w-3 fill-current" />
                        Play Now
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div>
              <div className="mb-2 font-semibold text-[#D4D6DC]">Saved Custom Scenarios</div>
              {savedScenarios.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#272A33] p-4 text-center text-[#6D727D]">
                  No saved scenarios yet. Build one above or save from Create Your Own.
                </div>
              ) : (
                <div className="space-y-2">
                  {savedScenarios.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#1C1E24] bg-[#090A0D] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[#F5F5F2]">
                          {item.config.title}
                        </div>
                        <div className="truncate text-[11px] text-[#9BA0AA]">
                          {item.config.seller_name} · ₹{item.config.opening_price.toLocaleString("en-IN")} · {item.config.language_code}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onLaunchCustom(item.config, item.targetPrice);
                            onClose();
                          }}
                          className="rounded-lg bg-[#E8FF47] px-2.5 py-1.5 font-bold text-[#090A0D]"
                        >
                          Play
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSaved(item.id)}
                          aria-label={`Delete ${item.config.title}`}
                          className="rounded-lg border border-[#272A33] p-1.5 text-[#9BA0AA] hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 3: Seller Voice, Speaking Speed, Coach Language, Background Sound */}
        {tab === "voice" && (
          <div className="mt-4 space-y-4 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#1C1E24] bg-[#090A0D] p-3.5">
                <div className="flex items-center justify-between">
                  <label className="block font-semibold text-[#F5F5F2]">Seller Voice</label>
                  {speakerOverride && (
                    <button
                      type="button"
                      onClick={() => onChangeSpeakerOverride("")}
                      className="text-[10px] font-semibold text-[#E8FF47] hover:underline"
                    >
                      Use scenario default
                    </button>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] text-[#9BA0AA]">
                  Override the preset voice (ignored if Bulbul Pro locks one team speaker).
                </p>
                <select
                  value={speakerOverride}
                  onChange={(e) => onChangeSpeakerOverride(e.target.value)}
                  className="mt-2 w-full rounded-lg border border-[#272A33] bg-[#12141A] px-2.5 py-2 text-xs text-[#F5F5F2]"
                >
                  {SELLER_VOICES.map((v) => (
                    <option key={v.id || "default"} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-xl border border-[#1C1E24] bg-[#090A0D] p-3.5">
                <label className="flex items-center justify-between font-semibold text-[#F5F5F2]">
                  <span>Seller Speaking Speed</span>
                  <span className="font-mono-num text-[#E8FF47]">
                    {paceMultiplier.toFixed(2)}×
                  </span>
                </label>
                <p className="mt-0.5 text-[11px] text-[#9BA0AA]">
                  Adjusts Bulbul TTS pace cleanly within safe API limits.
                </p>
                <input
                  type="range"
                  min="0.80"
                  max="1.25"
                  step="0.05"
                  value={paceMultiplier}
                  onChange={(e) => onChangePaceMultiplier(Number(e.target.value))}
                  className="mt-3 w-full accent-[#E8FF47]"
                />
              </div>

              <div className="rounded-xl border border-[#1C1E24] bg-[#090A0D] p-3.5">
                <label className="block font-semibold text-[#F5F5F2]">Coach Spoken Language</label>
                <p className="mt-0.5 text-[11px] text-[#9BA0AA]">
                  Pick the language the voice coach uses for feedback &amp; advice.
                </p>
                <select
                  value={coachLanguage}
                  onChange={(e) => onChangeCoachLanguage(e.target.value)}
                  className="mt-2 w-full rounded-lg border border-[#272A33] bg-[#12141A] px-2.5 py-2 text-xs text-[#F5F5F2]"
                >
                  {COACH_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-xl border border-[#1C1E24] bg-[#090A0D] p-3.5">
                <label className="block font-semibold text-[#F5F5F2]">Background Ambience</label>
                <p className="mt-0.5 text-[11px] text-[#9BA0AA]">
                  Simulate a bustling street market or city traffic while bargaining.
                </p>
                <div className="mt-2 grid grid-cols-3 gap-1.5">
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
                      className={`rounded-lg border py-1.5 font-semibold transition ${
                        ambience === opt.id
                          ? "border-[#E8FF47] bg-[#E8FF47] text-[#090A0D]"
                          : "border-[#272A33] bg-[#12141A] text-[#D4D6DC] hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {ambience !== "off" && (
                  <div className="mt-2.5">
                    <div className="flex items-center justify-between text-[10px] text-[#9BA0AA]">
                      <span>Environment Volume</span>
                      <span className="font-mono-num text-[#E8FF47]">
                        {Math.round(ambienceVolume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0.15"
                      max="1.0"
                      step="0.05"
                      value={ambienceVolume}
                      onChange={(e) => {
                        unlockAmbienceAudio();
                        onChangeAmbienceVolume(Number(e.target.value));
                      }}
                      className="mt-1 w-full accent-[#E8FF47]"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-[#272A33] px-4 py-2 font-semibold text-[#D4D6DC] hover:text-white"
              >
                Keep Current Round
              </button>
              <button
                type="button"
                onClick={() => {
                  onApplyAndRestart();
                  onClose();
                }}
                className="rounded-xl bg-[#E8FF47] px-4 py-2 font-bold text-[#090A0D]"
              >
                Start Round with Settings
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
