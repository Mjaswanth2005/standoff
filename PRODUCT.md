# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Individuals preparing for real-world price, rent, service, or salary negotiations across Indian languages (inferred from scenario catalog and Sarvam AI codemix voice pipeline), practicing live spoken or typed counter-offers before real conversations.

## Product Purpose

Standoff is a voice bargaining arena powered by Sarvam AI (Saaras v4 STT, Sarvam Prism decision classifier, Sarvam 105B dialogue generation, Bulbul v4 TTS) paired with deterministic Python pricing and patience rules so players can safely rehearse bargaining, track leverage, and leave with an actionable post-round take-away sheet.

## Positioning

Only deterministic Python code (`src/engine.py`) changes prices or ends a round; AI models classify intent, extract offers, and voice dialogue, while the counterparty's secret price limit never enters any model prompt or pre-game client response.

## Operating Context

Used on desktop studios and mobile browsers as an interactive Operate/Experience workbench: choose a preset or custom scenario, optionally set a walk-away target price, speak via microphone (up to 30 seconds) or type offers turn by turn, inspect live patience, price trajectory, and played tactics, and review end-of-round coaching, target evaluation, and phone take-away cards.

## Capabilities and Constraints

- Confirmed stack: FastAPI backend (`api/server.py`), deterministic Python engine (`src/engine.py`), Next.js 15 App Router frontend (`web/`), deployed on Vercel.
- Confirmed constraints: Zero real Sarvam API spend during automated UI checks (`?mock=1` practice mode); never hardcode or expose `SARVAM_API_KEY`; preserve secret limit isolation; keep all game actions (`Start`, `Record`, `Send`, `Walk Away`, `Accept`, `Custom Scenario`, `Share`, `Coach`, `Take-Away Card`, `Save Score`, `Admin CSV` when enabled).
- Inferred preferences from user direction: Obsidian `#090A0D` / `#0B0C0E` aesthetic anchored by MengTo `thinking-orbs`, `beam-glow-states` (`border-beam`), `threeui`/`kage`/`sylva` 3D sphere and contour wave studio visuals, and decisive `#E8FF47` action highlights.

## Evidence on Hand

- `scenarios/*.yaml` and `src/` modules
- Live Next.js + FastAPI codebase under `web/` and `api/`
- Live deployment at `https://standoff-five.vercel.app`

## Product Principles

- Engine truth over model improvisation: price, patience, and win/loss state are always deterministic and visible.
- Immediate task clarity: opening price, patience, counterparty line, and voice/text input remain reachable within the first viewport.
- Transferable real-life skill: every round ends with concrete line-by-line coaching and a portable phone take-away card.
