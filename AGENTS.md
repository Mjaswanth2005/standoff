PROJECT: Standoff, a voice game for practising bargaining, built for the Sarvam Year-End Hackathon (Beta Testers track, Bulbul v4 Pro).

TURN LOOP: player speaks -> Saaras transcribes -> Sarvam Prism classifies the move and Sarvam 105B extracts the price -> engine.py decides price, patience and mood -> Sarvam 105B words the seller's line -> Bulbul speaks it.

GOLDEN RULE: only src/engine.py (plain Python) changes a price or ends a game. No model output can set a price. The seller's secret limit never goes into any model prompt.

STACK: Python 3.10+, official `sarvamai` SDK (latest), FastAPI, Uvicorn, Next.js (React/TypeScript/Tailwind), PyYAML, python-dotenv, pytest. Plain YAML and CSV files, no database server.

FILES: src/{client,engine,voice,ears,referee,actor,play_cli}.py, api/server.py, web/, tools/{audition,summary}.py, scenarios/*.yaml, tests/, data/

API FACTS
- Auth: SarvamAI(api_subscription_key=os.environ["SARVAM_API_KEY"])
- TTS: client.text_to_speech.convert(text, language_code="hi-IN", model, speaker, pace, pitch, temperature, output_audio_codec="mp3"). Returns base64 audio. pace 0.5-2.0, pitch -0.5 to 0.5, temperature 0.01-1.0.
  Model "bulbul:v4-flash": speakers such as shubh_hi_customer and aparna_hi_customer.
  v4 Pro is early access: read BULBUL_PRO_MODEL and BULBUL_PRO_SPEAKER from .env. Use its mood controls only as the client guide describes them. Never guess.
- STT: client.speech_to_text.transcribe(file=open(path,"rb"), model="saaras:v4", mode="codemix"). Max 30 seconds.
- Prism: client.decisions.create(model="sarvam-prism", state=..., questions={...}). Question types: noul (yes/no, .noul is a probability), choice (.choice), score (.score).
- Chat: client.chat.completions_v2(model="sarvam-105b-conversations", messages=[...], temperature, max_tokens). Text is in response.choices[0].message.content.
- Write Hindi words in Devanagari for Bulbul; English words stay in English.

RULES
- Never print, hardcode or commit the API key.
- Cache speech by a hash of all its inputs.
- Log estimated cost to data/cost.csv and stop at MAX_CREDITS from .env.
- Provide a --mock mode that makes no API calls.
- Retry 429 and 503 with backoff. Stop on 402 (no credits).
- If an API call fails in a way these facts do not explain, show me the error and check docs.sarvam.ai. Do not invent parameters.
- Small readable functions.
