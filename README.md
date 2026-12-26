# Standoff

Standoff is a voice-first bargaining game for the Sarvam Year-End Hackathon. It practises asking for a better repair, fare, jacket price, rent or salary before real money is involved.

## Architecture

- **Frontend (`web/`):** Next.js (App Router, TypeScript, Tailwind CSS) with a Sonic Mood Orb, live 16kHz WAV mic recorder, audio player, and Bento end-game report card.
- **Backend (`api/server.py` + `src/`):** Python FastAPI server wrapping the deterministic Python pricing engine ([src/engine.py](src/engine.py)) and Sarvam AI SDK clients.

The Python engine is the only code that changes prices or ends a game. The seller's secret limit is never sent to an AI model or exposed to the frontend until the round finishes.

## Setup

1. Install Python 3.10+ and Node.js 20+.
2. Install Python packages: `pip install -r requirements.txt`
3. Install Next.js packages: `cd web && npm install && cd ..`
4. Copy `.env.example` to `.env` and set `SARVAM_API_KEY` (never commit `.env`).

### Environment variables

- `SARVAM_API_KEY`: Your Sarvam API key from Indus.
- `MAX_CREDITS`: Credit cap logged in `data/cost.csv` (default `1000`).
- `MAX_GAMES_PER_DAY`: Daily game limit (default `100`).
- `DOWNLOAD_PASSWORD`: Password to download `scores.csv` and `feedback.csv` via `/api/download/*` (disabled if unset).
- `BULBUL_PRO_MODEL` / `BULBUL_PRO_SPEAKER`: Optional early-access Bulbul v4 Pro overrides; otherwise `bulbul:v4-flash` is used.

## Running & Testing

- **Backend API:** `uvicorn api.server:app --port 8000`
- **Next.js Frontend:** `cd web && npm run dev` (opens at http://localhost:3000)
- **Mock CLI game (no API calls):** `python -m src.play_cli --mock --scenario scooter`
- **Live CLI game (spends credits):** `python -m src.play_cli --scenario scooter`
- **Run tests:** `python -m pytest -v`

## Sarvam usage

- **Saaras v4** transcribes codemixed WAV audio in [src/ears.py](src/ears.py).
- **Sarvam Prism** classifies walk-away, accept, rude, reason and politeness in [src/referee.py](src/referee.py).
- **Sarvam 105B** extracts the spoken offer and writes short seller replies in [src/actor.py](src/actor.py).
- **Bulbul v4** speaks in [src/voice.py](src/voice.py) using mood settings from [scenarios/moods.yaml](scenarios/moods.yaml).

Speech is cached in `.cache` by a hash of the text and all voice settings.

Live app: https://standoff-five.vercel.app  
Demo video: _add demo link here_
