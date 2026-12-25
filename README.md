# Standoff

Standoff is a voice-first bargaining game for the Sarvam Year-End Hackathon. It practises asking for a better repair, fare, jacket price, rent or salary before real money is involved.

## Turn loop

Player speaks or types -> **Saaras** transcribes codemixed speech -> **Sarvam Prism** classifies the move and **Sarvam 105B** extracts the offer -> [src/engine.py](src/engine.py) decides price, patience and mood -> **Sarvam 105B** writes the seller line -> **Bulbul** speaks it.

The Python engine is the only code that changes prices or ends a game. The seller's secret limit is never sent to an AI model.

## Setup

1. Install Python 3.10 or later.
2. Run `pip install -r requirements.txt`.
3. Copy `.env.example` to `.env` and set `SARVAM_API_KEY` (never commit `.env`).

### Environment variables

- `SARVAM_API_KEY`: Your Sarvam API key from Indus.
- `MAX_CREDITS`: Credit cap logged in `data/cost.csv` (default `1000`).
- `MAX_GAMES_PER_DAY`: Daily game limit in the Streamlit app (default `100`).
- `DOWNLOAD_PASSWORD`: Password to download `scores.csv` and `feedback.csv` in the app (disabled if unset).
- `BULBUL_PRO_MODEL` / `BULBUL_PRO_SPEAKER`: Optional early-access Bulbul v4 Pro overrides; otherwise `bulbul:v4-flash` is used.

## Running & Testing

- **Mock CLI game (no API calls):** `python -m src.play_cli --mock --scenario scooter`
- **Live CLI game (spends credits):** `python -m src.play_cli --scenario scooter`
- **Streamlit web app:** `streamlit run app/play.py`
- **Run tests:** `python -m pytest -v`

## Sarvam usage

- **Saaras v4** transcribes codemixed WAV audio in [src/ears.py](src/ears.py).
- **Sarvam Prism** classifies walk-away, accept, rude, reason and politeness in [src/referee.py](src/referee.py).
- **Sarvam 105B** extracts the spoken offer and writes short seller replies in [src/actor.py](src/actor.py).
- **Bulbul v4** speaks in [src/voice.py](src/voice.py) using mood settings from [scenarios/moods.yaml](scenarios/moods.yaml).

Speech is cached in `.cache` by a hash of the text and all voice settings.

## Mock game

```powershell
python -m src.play_cli --mock --scenario scooter
```

Type `1800`, `competitor`, `walk away`, or `accept` at the prompt.

## Deployment

1. Push this repository to GitHub.
2. Open Streamlit Community Cloud and choose **Deploy from GitHub**.
3. Select this repository and set the main file to `app/play.py`.
4. In **Advanced settings / Secrets**, add `SARVAM_API_KEY = "..."` and optionally `MAX_CREDITS`, `MAX_GAMES_PER_DAY` and `DOWNLOAD_PASSWORD`.
5. Deploy and test on a phone.

Live app: _add deployment link here_  
Demo video: _add demo link here_
