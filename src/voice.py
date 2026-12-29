from __future__ import annotations

import base64
import os
from datetime import datetime
from functools import lru_cache
from pathlib import Path

import yaml

from src.client import ensure_credit_limit, estimate_credits, get_client, log_cost, retry_api, speech_cache_path


_MOODS_PATH = Path(__file__).resolve().parents[1] / "scenarios" / "moods.yaml"


@lru_cache(maxsize=1)
def moods() -> dict:
    with open(_MOODS_PATH, "r", encoding="utf-8") as handle:
        return yaml.safe_load(handle)


_COACH_SPEAKERS = {
    "en-IN": "ishita_en_customer",
    "hi-IN": "aparna_hi_customer",
    "ta-IN": "aravind_ta_ads",
    "te-IN": "kavitha_te_conversation",
    "kn-IN": "chaitra_kn_conversation",
    "bn-IN": "roopa_bn_conversational",
    "mr-IN": "ishita_mr_conversational",
    "gu-IN": "pooja_gu_customer",
    "pa-IN": "anand_pa_customer",
}


def coach_speaker_for(scenario: dict | None = None, language_code: str | None = None) -> str:
    override = os.getenv("COACH_SPEAKER")
    if override and (not language_code or language_code == "en-IN"):
        return override
    lang = language_code or "en-IN"
    if lang != "en-IN" and lang in _COACH_SPEAKERS:
        if lang == "hi-IN" and str((scenario or {}).get("seller_gender") or "") == "female":
            return "shubh_hi_customer"
        return _COACH_SPEAKERS[lang]
    seller_speaker = str((scenario or {}).get("speaker") or "")
    seller_gender = str((scenario or {}).get("seller_gender") or "")
    if seller_speaker == "ishita_en_customer" or seller_gender == "female":
        return "dev_en_conversational"
    return "ishita_en_customer"


def speak(
    text: str,
    mood: str,
    speaker: str,
    language_code: str = "hi-IN",
    allow_pro_speaker: bool = True,
    pace_multiplier: float = 1.0,
    speaker_override: str | None = None,
) -> Path:
    all_moods = moods()
    mood_settings = all_moods.get(mood, all_moods["friendly"])
    model = os.getenv("BULBUL_PRO_MODEL") or "bulbul:v4-flash"
    if speaker_override:
        speaker = speaker_override
    if allow_pro_speaker and os.getenv("BULBUL_PRO_SPEAKER"):
        speaker = os.getenv("BULBUL_PRO_SPEAKER")

    raw_pace = float(mood_settings["pace"]) * float(pace_multiplier or 1.0)
    pace = max(0.5, min(2.0, round(raw_pace, 2)))
    pitch = float(mood_settings["pitch"])
    temperature = float(mood_settings["temperature"])
    path = speech_cache_path(text, mood, speaker, model, pace, pitch, temperature, language_code)
    if path.exists():
        return path

    ensure_credit_limit(estimate_credits(text=text))
    client = get_client()
    response = retry_api(
        client.text_to_speech.convert,
        text=text,
        language_code=language_code,
        model=model,
        speaker=speaker,
        pace=pace,
        pitch=pitch,
        temperature=temperature,
        output_audio_codec="mp3",
    )
    audio = getattr(response, "audios", None)
    if isinstance(audio, list):
        audio_bytes = b"".join(base64.b64decode(str(part)) for part in audio)
    elif isinstance(audio, str):
        audio_bytes = base64.b64decode(audio)
    else:
        raise RuntimeError("Sarvam TTS returned no audio")
    path.write_bytes(audio_bytes)
    log_cost({
        "timestamp": datetime.now().isoformat(timespec="seconds"),
        "use": f"tts:{mood}:{model}",
        "estimated_credits": estimate_credits(text=text),
    })
    return path
