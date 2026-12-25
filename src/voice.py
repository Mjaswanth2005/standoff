from __future__ import annotations

import base64
import os
from pathlib import Path

import yaml

from src.client import ensure_credit_limit, estimate_credits, get_client, log_cost, retry_api, speech_cache_path


def moods() -> dict:
    with open("scenarios/moods.yaml", "r", encoding="utf-8") as handle:
        return yaml.safe_load(handle)


def speak(text: str, mood: str, speaker: str) -> Path:
    mood_settings = moods().get(mood, moods()["friendly"])
    model = os.getenv("BULBUL_PRO_MODEL") or "bulbul:v4-flash"
    if os.getenv("BULBUL_PRO_SPEAKER"):
        speaker = os.getenv("BULBUL_PRO_SPEAKER")

    pace = float(mood_settings["pace"])
    pitch = float(mood_settings["pitch"])
    temperature = float(mood_settings["temperature"])
    path = speech_cache_path(text, mood, speaker, model, pace, pitch, temperature)
    if path.exists():
        return path

    ensure_credit_limit(estimate_credits(text=text))
    client = get_client()
    response = retry_api(
        client.text_to_speech.convert,
        text=text,
        language_code="hi-IN",
        model=model,
        speaker=speaker,
        pace=pace,
        pitch=pitch,
        temperature=temperature,
        output_audio_codec="mp3",
    )
    audio = getattr(response, "audios", None)
    if isinstance(audio, list):
        audio = "".join(str(part) for part in audio)
    elif isinstance(audio, str):
        pass
    else:
        raise RuntimeError("Sarvam TTS returned no audio")
    path.write_bytes(base64.b64decode(audio))
    log_cost({
        "timestamp": __import__("datetime").datetime.now().isoformat(timespec="seconds"),
        "use": f"tts:{mood}:{model}",
        "estimated_credits": estimate_credits(text=text),
    })
    return path
