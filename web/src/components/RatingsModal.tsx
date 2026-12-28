"use client";

import { useEffect, useState } from "react";
import { BarChart3, CheckCircle2, RefreshCw, X } from "lucide-react";

interface BucketStat {
  key: string;
  total: number;
  yes: number;
  rate: number;
}

export interface RatingsSummary {
  total: number;
  yes: number;
  rate: number | null;
  by_mood: BucketStat[];
  by_speaker: BucketStat[];
  by_model: BucketStat[];
}

export function RatingsModal({
  open,
  v4ProConfigured,
  onClose,
}: {
  open: boolean;
  v4ProConfigured: boolean;
  onClose: () => void;
}) {
  const [data, setData] = useState<RatingsSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setErr(null);
    try {
      const res = await fetch("/api/ratings/summary");
      if (!res.ok) throw new Error("Could not load ratings summary");
      setData(await res.json());
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load ratings");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) void load();
  }, [open]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ratings-summary-heading"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#272A33] bg-[#12141A] p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#1C1E24] pb-3.5">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#E8FF47]" />
            <h2 id="ratings-summary-heading" className="font-display text-lg font-bold text-[#F5F5F2]">
              Voice Ratings Summary
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={load}
              disabled={loading}
              aria-label="Refresh ratings"
              className="rounded-lg border border-[#272A33] bg-[#090A0D] p-1.5 text-[#9BA0AA] hover:text-white disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close ratings"
              className="rounded-lg p-1.5 text-[#9BA0AA] hover:bg-[#1C1E24] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-4 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1C1E24] bg-[#090A0D] p-4">
            <div>
              <div className="text-[#9BA0AA]">Sounded convincing rate</div>
              <div className="font-display font-mono-num mt-1 text-3xl font-bold text-[#F5F5F2]">
                {data?.rate !== null && data?.rate !== undefined ? `${data.rate}%` : "—"}
              </div>
              <div className="font-mono-num mt-0.5 text-[11px] text-[#9BA0AA]">
                {data ? `${data.yes} / ${data.total} voice clips rated convincing` : "Loading..."}
              </div>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${
                v4ProConfigured
                  ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-300"
                  : "border-[#272A33] bg-[#12141A] text-[#9BA0AA]"
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {v4ProConfigured ? "Bulbul v4 Pro Active" : "Bulbul v4 Flash Active"}
            </span>
          </div>

          {err && (
            <div className="rounded-xl border border-red-400/35 bg-red-500/10 px-3 py-2 text-red-200">
              {err}
            </div>
          )}

          {data && data.total === 0 && !loading && (
            <div className="rounded-xl border border-[#1C1E24] bg-[#090A0D] p-4 text-center text-[#9BA0AA]">
              No voice ratings recorded yet. Vote Yes/No after any spoken seller reply to build beta test evidence.
            </div>
          )}

          {data && data.total > 0 && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-[#1C1E24] bg-[#090A0D] p-3.5">
                <h3 className="font-semibold text-[#F5F5F2]">By mood</h3>
                <div className="mt-2.5 space-y-2.5">
                  {data.by_mood.map((b) => (
                    <div key={b.key}>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="capitalize text-[#D4D6DC]">{b.key}</span>
                        <span className="font-mono-num text-[#9BA0AA]">
                          {b.rate}% ({b.yes}/{b.total})
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#1C1E24]">
                        <div
                          className="h-full rounded-full bg-[#E8FF47]"
                          style={{ width: `${b.rate}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-[#1C1E24] bg-[#090A0D] p-3.5">
                <h3 className="font-semibold text-[#F5F5F2]">By voice</h3>
                <div className="mt-2.5 space-y-2.5">
                  {data.by_speaker.map((b) => (
                    <div key={b.key}>
                      <div className="flex items-center justify-between text-[11px] gap-2">
                        <span className="truncate font-mono-num text-[#D4D6DC]">{b.key}</span>
                        <span className="font-mono-num shrink-0 text-[#9BA0AA]">
                          {b.rate}% ({b.yes}/{b.total})
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#1C1E24]">
                        <div
                          className="h-full rounded-full bg-emerald-400"
                          style={{ width: `${b.rate}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
