from __future__ import annotations

import base64
import csv
import hashlib
import hmac
import json
import os
import re
import threading
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel

from src.actor import extract_offer, parse_local_move, write_line
from src.client import CACHE_DIR, CreditLimitError, DATA_DIR
from src.ears import transcribe
from src.engine import apply_move, apply_politely, create_state, load_scenarios, money_score
from src.referee import classify_move
from src.voice import speak

load_dotenv()

DATA_DIR.mkdir(parents=True, exist_ok=True)
SCORES = DATA_DIR / "scores.csv"
FEEDBACK = DATA_DIR / "feedback.csv"
DAILY_GAMES = DATA_DIR / "daily_games.json"

_DAILY_LOCK = threading.Lock()
_SESSIONS_LOCK = threading.Lock()
_CSV_LOCK = threading.Lock()
_SESSIONS: dict[str, dict] = {}


def _session_secret() -> bytes:
    secret = os.getenv("SESSION_SECRET") or os.getenv("SARVAM_API_KEY") or "standoff-dev-secret"
    return secret.encode("utf-8")


def _sign_session(session: dict) -> str:
    compact = {
        "scenario_id": session["scenario_id"],
        "state": session["state"],
        "opening": session["opening"],
        "game_counted": session["game_counted"],
        "score_saved": session["score_saved"],
        "report_card": session.get("report_card"),
        "history": [
            {k: v for k, v in item.items() if k != "audio_url"}
            for item in session.get("history", [])
        ],
    }
    raw = json.dumps(compact, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    b64 = base64.urlsafe_b64encode(raw).decode("ascii")
    sig = hmac.new(_session_secret(), b64.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{b64}.{sig}"


def _verify_session(token: str | None) -> dict | None:
    if not token or "." not in token:
        return None
    b64, sig = token.rsplit(".", 1)
    expected = hmac.new(_session_secret(), b64.encode("ascii"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(sig, expected):
        return None
    try:
        return json.loads(base64.urlsafe_b64decode(b64.encode("ascii")).decode("utf-8"))
    except Exception:
        return None


def _get_session(session_id: str, session_token: str | None) -> dict | None:
    with _SESSIONS_LOCK:
        session = _SESSIONS.get(session_id)
        if session is not None:
            return session
    recovered = _verify_session(session_token)
    if recovered is not None:
        with _SESSIONS_LOCK:
            _SESSIONS[session_id] = recovered
        return recovered
    return None

app = FastAPI(title="Standoff API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class StartRequest(BaseModel):
    scenario_id: str
    mock: bool = False


class TurnRequest(BaseModel):
    player_text: str
    mock: bool = False
    session_token: str | None = None


class FeedbackRequest(BaseModel):
    mood: str
    speaker: str
    convincing: bool


class ScoreRequest(BaseModel):
    session_id: str
    nickname: str = ""
    session_token: str | None = None


def _public_scenario(scenario: dict) -> dict:
    return {k: v for k, v in scenario.items() if k != "limit"}


def _sanitize_csv_cell(value: str) -> str:
    text = str(value).strip()
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{text}"
    return text


def _append_csv(path: Path, fieldnames: list[str], row: dict) -> None:
    with _CSV_LOCK:
        path.parent.mkdir(parents=True, exist_ok=True)
        exists = path.exists()
        with path.open("a", newline="", encoding="utf-8") as handle:
            writer = csv.DictWriter(handle, fieldnames=fieldnames)
            if not exists:
                writer.writeheader()
            writer.writerow(row)


def _read_daily_count() -> int:
    today = date.today().isoformat()
    with _DAILY_LOCK:
        if not DAILY_GAMES.exists():
            return 0
        try:
            data = json.loads(DAILY_GAMES.read_text(encoding="utf-8"))
        except Exception:
            return 0
        if data.get("date") != today:
            return 0
        return int(data.get("count", 0))


def _increment_daily_count() -> int:
    today = date.today().isoformat()
    with _DAILY_LOCK:
        count = 0
        if DAILY_GAMES.exists():
            try:
                data = json.loads(DAILY_GAMES.read_text(encoding="utf-8"))
                if data.get("date") == today:
                    count = int(data.get("count", 0))
            except Exception:
                count = 0
        count += 1
        DAILY_GAMES.write_text(json.dumps({"date": today, "count": count}), encoding="utf-8")
        return count


def _safe_speak(text: str, mood: str, speaker: str, mock: bool) -> tuple[str | None, str | None]:
    if mock:
        return None, None
    try:
        path = speak(text, mood, speaker)
        if os.getenv("VERCEL"):
            encoded = base64.b64encode(path.read_bytes()).decode("ascii")
            return f"data:audio/mpeg;base64,{encoded}", None
        return f"/api/audio/{path.stem}", None
    except Exception as exc:
        return None, str(exc)


def _tip_for(state: dict, history: list[dict]) -> str:
    if state["status"] == "no_deal":
        return "Use a reason once, then make a specific offer instead of repeating the same tactic."
    if any(item["move"].get("reason") for item in history):
        return "You used a reason. Combine it with a clear offer on the next round."
    if any(item["move"].get("walk_away") for item in history):
        return "Walking away worked once. It can only create a call-back once in a round."
    return "Start with a reason and a specific number to create momentum."


def _build_report(scenario: dict, state: dict, history: list[dict]) -> dict:
    base_score = money_score(scenario, state)
    politeness_values = [
        item["move"].get("politeness", 3)
        for item in history
        if "politeness" in item["move"]
    ]
    avg_politeness = sum(politeness_values) / len(politeness_values) if politeness_values else 3.0
    score = apply_politely(base_score, avg_politeness) if state["status"] == "deal" else 0
    return {
        "status": state["status"],
        "opening_price": int(scenario["opening_price"]),
        "final_price": int(state["price"]),
        "limit": int(scenario["limit"]),
        "base_score": base_score,
        "politeness_bonus": max(0, score - base_score) if state["status"] == "deal" else 0,
        "score": score,
        "tip": _tip_for(state, history),
    }


@app.get("/api/health")
def health() -> dict:
    return {
        "ok": True,
        "has_api_key": bool(os.getenv("SARVAM_API_KEY")),
        "download_enabled": bool(os.getenv("DOWNLOAD_PASSWORD")),
        "games_today": _read_daily_count(),
        "max_games_per_day": int(os.getenv("MAX_GAMES_PER_DAY", "100")),
    }


@app.get("/api/scenarios")
def list_scenarios() -> list[dict]:
    scenarios = load_scenarios()
    return [_public_scenario(s) for s in scenarios.values()]


@app.post("/api/game/start")
def start_game(req: StartRequest) -> dict:
    scenarios = load_scenarios()
    if req.scenario_id not in scenarios:
        raise HTTPException(status_code=404, detail="Scenario not found")

    max_games = int(os.getenv("MAX_GAMES_PER_DAY", "100"))
    if _read_daily_count() >= max_games:
        raise HTTPException(status_code=429, detail="Today's game limit is reached.")

    scenario = scenarios[req.scenario_id]
    state = create_state(scenario)
    opening_line = scenario["opening_line"]
    audio_url, audio_warning = _safe_speak(opening_line, "friendly", scenario["speaker"], req.mock)

    session_id = uuid.uuid4().hex
    session_data = {
        "scenario_id": req.scenario_id,
        "state": state,
        "history": [],
        "opening": opening_line,
        "game_counted": False,
        "score_saved": False,
        "report_card": None,
    }
    with _SESSIONS_LOCK:
        _SESSIONS[session_id] = session_data

    return {
        "session_id": session_id,
        "session_token": _sign_session(session_data),
        "scenario": _public_scenario(scenario),
        "state": state,
        "seller_line": opening_line,
        "audio_url": audio_url,
        "audio_warning": audio_warning,
        "mock": req.mock,
    }


@app.post("/api/game/{session_id}/transcribe")
async def transcribe_audio(
    session_id: str,
    file: UploadFile = File(...),
    mock: bool = Form(False),
    session_token: str | None = Form(None),
) -> dict:
    if _get_session(session_id, session_token) is None:
        raise HTTPException(status_code=404, detail="Game session not found")

    if mock:
        return {"transcript": "one thousand nine hundred rupees"}

    temp = DATA_DIR / f"upload_{uuid.uuid4().hex}.wav"
    try:
        content = await file.read()
        temp.write_bytes(content)
        transcript = transcribe(temp)
        return {"transcript": transcript}
    except CreditLimitError as exc:
        raise HTTPException(status_code=402, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Transcription failed: {exc}") from exc
    finally:
        temp.unlink(missing_ok=True)


@app.post("/api/game/{session_id}/turn")
def play_turn(session_id: str, req: TurnRequest) -> dict:
    player_text = req.player_text.strip()
    if not player_text:
        raise HTTPException(status_code=400, detail="Player message cannot be empty")

    session = _get_session(session_id, req.session_token)
    if not session:
        raise HTTPException(status_code=404, detail="Game session not found")

    with _SESSIONS_LOCK:
        scenario = load_scenarios()[session["scenario_id"]]
        state = dict(session["state"])
        opening = session["opening"]
        game_counted = session["game_counted"]

    if state["status"] != "playing":
        raise HTTPException(status_code=400, detail="Game is already finished")

    max_games = int(os.getenv("MAX_GAMES_PER_DAY", "100"))
    if not game_counted:
        if _read_daily_count() >= max_games:
            raise HTTPException(status_code=429, detail="Today's game limit is reached.")
        _increment_daily_count()
        with _SESSIONS_LOCK:
            if session_id in _SESSIONS:
                _SESSIONS[session_id]["game_counted"] = True

    try:
        if req.mock:
            move = parse_local_move(player_text, state["price"], use_api=False)
        else:
            referee_state = {
                "current_price": state["price"],
                "seller_last_line": opening,
                "player_said": player_text,
            }
            with ThreadPoolExecutor(max_workers=2) as pool:
                ref_future = pool.submit(classify_move, referee_state, False)
                offer_future = pool.submit(extract_offer, player_text, state["price"], True)
                result = ref_future.result()
                extracted_offer = offer_future.result()

            if result["uncertain"]:
                return {
                    "uncertain": True,
                    "message": "Please repeat: that was not clear.",
                    "state": state,
                }
            move = result["move"]
            move["offer"] = extracted_offer
            move["politeness"] = result["politeness"]

        next_state = apply_move(scenario, state, move)
        line = write_line(scenario, next_state, mock=req.mock, player_said=player_text, move=move)
        audio_url, audio_warning = _safe_speak(line, next_state["mood"], scenario["speaker"], req.mock)

        with _SESSIONS_LOCK:
            session = _SESSIONS[session_id]
            session["history"].append({
                "player_text": player_text,
                "move": move,
                "state": dict(next_state),
                "seller_line": line,
                "audio_url": audio_url,
            })
            session["state"] = next_state
            session["opening"] = line
            history_copy = list(session["history"])
            report_card = None
            if next_state["status"] != "playing":
                report_card = _build_report(scenario, next_state, history_copy)
                session["report_card"] = report_card
            next_token = _sign_session(session)

        return {
            "uncertain": False,
            "session_token": next_token,
            "state": next_state,
            "seller_line": line,
            "audio_url": audio_url,
            "audio_warning": audio_warning,
            "move": move,
            "history": history_copy,
            "report_card": report_card,
        }
    except CreditLimitError as exc:
        raise HTTPException(status_code=402, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Sarvam API error: {exc}") from exc


@app.get("/api/audio/{digest}")
def get_audio(digest: str):
    if not re.fullmatch(r"[0-9a-f]{64}", digest):
        raise HTTPException(status_code=400, detail="Invalid audio id")
    path = CACHE_DIR / f"{digest}.mp3"
    if not path.exists():
        raise HTTPException(status_code=404, detail="Audio not found")
    return FileResponse(path, media_type="audio/mpeg")


@app.post("/api/feedback")
def save_feedback(req: FeedbackRequest) -> dict:
    _append_csv(
        FEEDBACK,
        ["timestamp", "mood", "model", "speaker", "convincing"],
        {
            "timestamp": date.today().isoformat(),
            "mood": req.mood,
            "model": os.getenv("BULBUL_PRO_MODEL") or "bulbul:v4-flash",
            "speaker": req.speaker,
            "convincing": "yes" if req.convincing else "no",
        },
    )
    return {"saved": True}


@app.post("/api/score")
def save_score(req: ScoreRequest) -> dict:
    session = _get_session(req.session_id, req.session_token)
    if not session:
        raise HTTPException(status_code=404, detail="Game session not found")
    with _SESSIONS_LOCK:
        if session["score_saved"]:
            raise HTTPException(status_code=409, detail="Score already saved for this game")
        if not session.get("report_card"):
            raise HTTPException(status_code=400, detail="Game is not finished yet")
        report = session["report_card"]
        scenario_id = session["scenario_id"]
        session["score_saved"] = True

    _append_csv(
        SCORES,
        ["nickname", "scenario", "score", "paid", "opening", "limit", "game_number", "date"],
        {
            "nickname": _sanitize_csv_cell(req.nickname or "anonymous"),
            "scenario": scenario_id,
            "score": report["score"],
            "paid": report["final_price"],
            "opening": report["opening_price"],
            "limit": report["limit"],
            "game_number": _read_daily_count(),
            "date": date.today().isoformat(),
        },
    )
    return {"saved": True}


@app.get("/api/download/{kind}")
def download_csv(kind: str, x_download_password: str | None = Header(default=None)):
    expected = os.getenv("DOWNLOAD_PASSWORD")
    if not expected:
        raise HTTPException(status_code=404, detail="Downloads are disabled")
    if x_download_password != expected:
        raise HTTPException(status_code=403, detail="Invalid download password")
    target = SCORES if kind == "scores" else (FEEDBACK if kind == "feedback" else None)
    if target is None or not target.exists():
        raise HTTPException(status_code=404, detail="CSV not found")
    return Response(
        content=target.read_bytes(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{target.name}"'},
    )
