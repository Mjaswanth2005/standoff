# Standoff

Standoff is a voice-first bargaining game for the Sarvam Year-End Hackathon. It practises asking for a better repair, fare, jacket price, rent or salary before real money is involved.

## Turn loop

Player speaks or types -> Saaras transcribes speech -> Prism classifies the move and 105B extracts the offer -> [src/engine.py](src/engine.py) decides price, patience and mood -> 105B writes the seller line -> Bulbul speaks it.

The Python engine is the only code that changes prices or ends a game. The seller's secret limit is never sent to an AI model.

## Setup

1. Install Python 3.10 or later.
2. Run `pip install -r requirements.txt`.
3. Copy `.env.example` to `.env`.
4. Put `SARVAM_API_KEY` in `.env`. Never commit `.env`.
5. Run `python -m src.play_cli --mock`.
6. Run `python -m src.play_cli --scenario scooter`.
7. Run `streamlit run app/play.py`.
8. Run `pytest -q`.

## Sarvam usage

- **Saaras v4** transcribes codemixed WAV audio in `src/ears.py`.
- **Sarvam Prism** classifies walk-away, accept, rude, reason and politeness in `src/referee.py`.
- **Sarvam 105B** extracts the spoken offer and writes short seller replies in `src/actor.py`.
- **Bulbul v4 Pro** speaks when `BULBUL_PRO_MODEL` and `BULBUL_PRO_SPEAKER` are set. Otherwise the app uses `bulbul:v4-flash`.

Speech is cached in `.cache`, with a hash of the text and all voice settings. Set `MAX_CREDITS` to cap estimated spending.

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
