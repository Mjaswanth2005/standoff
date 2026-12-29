import type { CustomScenarioConfig } from "./types";

export interface SharedChallenge {
  scenarioId?: string;
  custom?: CustomScenarioConfig;
  targetPrice?: number | null;
  friendScore?: number | null;
  friendPrice?: number | null;
  friendName?: string | null;
}

export function encodeSharePayload(payload: SharedChallenge): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeSharePayload(raw: string): SharedChallenge | null {
  try {
    const padded = raw.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((raw.length + 3) % 4);
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === "object" ? (parsed as SharedChallenge) : null;
  } catch {
    return null;
  }
}
