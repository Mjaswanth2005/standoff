from __future__ import annotations

import contextlib
import wave
from datetime import datetime
from pathlib import Path

from src.client import ensure_credit_limit, estimate_credits, get_client, log_cost, retry_api


def _wav_duration_seconds(wav_path: str | Path) -> float:
    try:
        with contextlib.closing(wave.open(str(wav_path), "rb")) as wav:
            frames = wav.getnframes()
            rate = wav.getframerate()
            return min(30.0, max(1.0, frames / float(rate))) if rate > 0 else 30.0
    except Exception:
        return 30.0


def transcribe(wav_path: str | Path, language_code: str | None = None) -> str:
    seconds = _wav_duration_seconds(wav_path)
    credits = estimate_credits(audio_seconds=seconds)
    ensure_credit_limit(credits)
    client = get_client()

    def _call():
        with open(wav_path, "rb") as handle:
            kwargs = {"file": handle, "model": "saaras:v4", "mode": "codemix"}
            if language_code:
                kwargs["language_code"] = language_code
            return client.speech_to_text.transcribe(**kwargs)

    response = retry_api(_call)
    text = getattr(response, "transcript", "")
    log_cost({
        "timestamp": datetime.now().isoformat(timespec="seconds"),
        "use": "stt:saaras:v4",
        "estimated_credits": credits,
    })
    return text
