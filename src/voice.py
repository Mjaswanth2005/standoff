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
    "en-IN": "roopa_en_conversational",
    "hi-IN": "simran_enhi_companion",
    "ta-IN": "vijay_ta_narration",
    "te-IN": "kavitha_te_conversation",
    "kn-IN": "chaitra_kn_conversation",
    "bn-IN": "roopa_bn_conversational",
    "mr-IN": "ishita_mr_conversational",
    "gu-IN": "pooja_gu_customer",
    "pa-IN": "anand_pa_conversation",
}


def coach_speaker_for(scenario: dict | None = None, language_code: str | None = None) -> str:
    override = os.getenv("COACH_SPEAKER")
    if override and (not language_code or language_code == "en-IN"):
        return override
    lang = language_code or "en-IN"
    if lang != "en-IN" and lang in _COACH_SPEAKERS:
        if lang == "hi-IN" and str((scenario or {}).get("seller_gender") or "") == "female":
            return "shubh_enhi_companion"
        return _COACH_SPEAKERS[lang]
    seller_speaker = str((scenario or {}).get("speaker") or "")
    seller_gender = str((scenario or {}).get("seller_gender") or "")
    if seller_speaker == "roopa_en_conversational" or seller_speaker == "ishita_en_customer" or seller_gender == "female":
        return "dev_en_conversational"
    return "roopa_en_conversational"


_TONE_PROSODY = {
    "friendly": (0.0, 0.03, 0.05),
    "polite": (-0.05, 0.01, 0.0),
    "firm": (-0.04, -0.06, -0.08),
    "skeptical": (-0.06, -0.03, 0.06),
    "impatient": (0.14, -0.08, 0.15),
}


def speak(
    text: str,
    mood: str,
    speaker: str,
    language_code: str = "hi-IN",
    allow_pro_speaker: bool = True,
    pace_multiplier: float = 1.0,
    speaker_override: str | None = None,
    tone: str | None = None,
) -> Path:
    all_moods = moods()
    default_profile = {"pace": 0.96, "pitch": 0.0, "temperature": 0.65} if mood == "coach" else all_moods["friendly"]
    mood_settings = all_moods.get(mood, default_profile)
    model = os.getenv("BULBUL_PRO_MODEL") or "bulbul:v4-flash"
    if speaker_override:
        speaker = speaker_override
    if allow_pro_speaker and os.getenv("BULBUL_PRO_SPEAKER"):
        speaker = os.getenv("BULBUL_PRO_SPEAKER")

    pace_delta, pitch_delta, temp_delta = _TONE_PROSODY.get((tone or "").lower(), (0.0, 0.0, 0.0))
    raw_pace = (float(mood_settings["pace"]) + pace_delta) * float(pace_multiplier or 1.0)
    pace = max(0.5, min(2.0, round(raw_pace, 2)))
    pitch = max(-0.5, min(0.5, round(float(mood_settings["pitch"]) + pitch_delta, 2)))
    temperature = max(0.01, min(1.0, round(float(mood_settings["temperature"]) + temp_delta, 2)))
    tts_lang = "hi-IN" if (language_code == "hi-IN" or "enhi" in speaker) else language_code
    path = speech_cache_path(text, mood, speaker, model, pace, pitch, temperature, tts_lang)
    if path.exists():
        return path

    ensure_credit_limit(estimate_credits(text=text))
    client = get_client()
    response = retry_api(
        client.text_to_speech.convert,
        text=text,
        language_code=tts_lang,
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
