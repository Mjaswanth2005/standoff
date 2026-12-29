from __future__ import annotations

import csv
import hashlib
import json
import os
import random
import threading
import time
import urllib.request
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

_COST_LOCK = threading.Lock()
DATA_DIR = Path("/tmp/standoff_data") if os.getenv("VERCEL") else Path("data")
CACHE_DIR = Path("/tmp/standoff_cache") if os.getenv("VERCEL") else Path(".cache")


class CreditLimitError(RuntimeError):
    pass


def get_client():
    try:
        from sarvamai import SarvamAI
    except ImportError as exc:
        raise RuntimeError("Install dependencies with pip install -r requirements.txt") from exc
    key = os.getenv("SARVAM_API_KEY")
    if not key:
        raise RuntimeError("SARVAM_API_KEY is not set")
    return SarvamAI(api_subscription_key=key)


def retry_api(call, *args, **kwargs):
    for attempt in range(4):
        try:
            return call(*args, **kwargs)
        except Exception as exc:
            status_code = getattr(exc, "status_code", None)
            message = str(exc).lower()
            if status_code == 402 or "402" in message or "insufficient" in message:
                raise CreditLimitError("No Sarvam credits remain") from exc
            if status_code in (429, 503) or "429" in message or "503" in message:
                time.sleep((2 ** attempt) + random.uniform(0, 0.5))
                continue
            raise
    raise RuntimeError("Sarvam API remained unavailable after retries")


def estimate_credits(text: str | None = None, audio_seconds: float = 0, llm_calls: int = 0) -> float:
    if text is not None:
        return len(text) * 3 / 1000
    if audio_seconds > 0:
        return audio_seconds * 0.49 / 60
    return llm_calls * 0.01


def _upstash_cmd(args: list[str | int | float]):
    url = os.getenv("UPSTASH_REDIS_REST_URL") or os.getenv("KV_REST_API_URL")
    token = os.getenv("UPSTASH_REDIS_REST_TOKEN") or os.getenv("KV_REST_API_TOKEN")
    if not url or not token:
        return None
    try:
        req = urllib.request.Request(
            url.rstrip("/"),
            data=json.dumps(args).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=3) as resp:
            return json.loads(resp.read().decode("utf-8")).get("result")
    except Exception:
        return None


def log_cost(entry: dict, csv_path: str | Path | None = None) -> None:
    path = Path(csv_path) if csv_path is not None else DATA_DIR / "cost.csv"
    with _COST_LOCK:
        path.parent.mkdir(parents=True, exist_ok=True)
        exists = path.exists()
        with path.open("a", newline="", encoding="utf-8") as handle:
            writer = csv.DictWriter(handle, fieldnames=["timestamp", "use", "estimated_credits"])
            if not exists:
                writer.writeheader()
            writer.writerow(entry)
    if csv_path is None:
        _upstash_cmd(["INCRBYFLOAT", "standoff:credits_total", float(entry["estimated_credits"])])


def credit_total(csv_path: str | Path | None = None) -> float:
    if csv_path is None:
        remote = _upstash_cmd(["GET", "standoff:credits_total"])
        if remote is not None:
            try:
                return float(remote)
            except (TypeError, ValueError):
                pass
    path = Path(csv_path) if csv_path is not None else DATA_DIR / "cost.csv"
    with _COST_LOCK:
        if not path.exists():
            return 0.0
        with path.open("r", newline="", encoding="utf-8") as handle:
            return sum(float(row["estimated_credits"]) for row in csv.DictReader(handle))


def ensure_credit_limit(extra: float = 0.0) -> None:
    limit = float(os.getenv("MAX_CREDITS", "1000"))
    if credit_total() + extra > limit:
        raise CreditLimitError("MAX_CREDITS would be exceeded")


def speech_cache_path(
    text: str,
    mood: str,
    speaker: str,
    model: str,
    pace: float,
    pitch: float,
    temperature: float,
    language_code: str = "hi-IN",
) -> Path:
    payload = "|".join(map(str, (text, mood, speaker, model, pace, pitch, temperature, language_code)))
    digest = hashlib.sha256(payload.encode("utf-8")).hexdigest()
    path = CACHE_DIR / f"{digest}.mp3"
    path.parent.mkdir(parents=True, exist_ok=True)
    return path
