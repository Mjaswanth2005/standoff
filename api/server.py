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
from io import StringIO
from pathlib import Path
from typing import Literal

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, Header, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel

from src.actor import (
    _COACH_PREFIXES,
    analyze_speech_delivery,
    annotate_history_turns,
    build_takeaway_card,
    coach_mistake,
    coach_round,
    describe_to_scenario,
    extract_offer,
    extract_safe_term,
    get_turn_hint,
    parse_local_move,
    write_line,
)
from src.client import CACHE_DIR, CreditLimitError, DATA_DIR, _upstash_cmd
from src.ears import transcribe
from src.engine import (
    apply_move,
    apply_politely,
    create_custom_scenario,
    create_state,
    daily_challenge,
    load_scenarios,
    money_score,
    scenario_level,
    skill_scores,
    target_score,
)
from src.referee import classify_move
from src.voice import coach_speaker_for, speak

load_dotenv()

DATA_DIR.mkdir(parents=True, exist_ok=True)
SCORES = DATA_DIR / "scores.csv"
FEEDBACK = DATA_DIR / "feedback.csv"
DAILY_GAMES = DATA_DIR / "daily_games.json"

_DAILY_LOCK = threading.Lock()
_SESSIONS_LOCK = threading.Lock()
_CSV_LOCK = threading.Lock()
_AUX_LOCK = threading.Lock()
_AUX_COUNTS: dict[str, int] = {}
_SESSIONS: dict[str, dict] = {}


def _client_key(request: Request | None) -> str:
    if request is None:
        return "local"
    fwd = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    ip = fwd or (request.client.host if request.client else "unknown")
    return hashlib.sha256(ip.encode("utf-8")).hexdigest()[:16]


def _check_aux_quota(request: Request | None, bucket: str, limit: int) -> None:
    today = date.today().isoformat()
    key = f"{today}:{bucket}:{_client_key(request)}"
    remote = _upstash_cmd(["INCR", f"standoff:aux:{key}"])
    if remote is not None:
        _upstash_cmd(["EXPIRE", f"standoff:aux:{key}", 172800])
        try:
            if int(remote) > limit:
                raise HTTPException(
                    status_code=429,
                    detail=f"Daily {bucket} limit reached ({limit}/day). Try again tomorrow.",
                )
            return
        except HTTPException:
            raise
        except (TypeError, ValueError):
            pass
    with _AUX_LOCK:
        count = _AUX_COUNTS.get(key, 0) + 1
        _AUX_COUNTS[key] = count
        if count > limit:
            raise HTTPException(
                status_code=429,
                detail=f"Daily {bucket} limit reached ({limit}/day). Try again tomorrow.",
            )


def _session_secret() -> bytes:
    secret = os.getenv("SESSION_SECRET") or os.getenv("SARVAM_API_KEY") or "standoff-dev-secret"
    return secret.encode("utf-8")


def _sign_session(session: dict) -> str:
    report_card = session.get("report_card")
    if isinstance(report_card, dict) and isinstance(report_card.get("coach"), dict):
        coach_copy = {k: v for k, v in report_card["coach"].items() if k != "audio_url"}
        report_card = {**report_card, "coach": coach_copy}
    compact = {
        "scenario_id": session["scenario_id"],
        "custom_config": session.get("custom_config"),
        "target_price": session.get("target_price"),
        "speaker_override": session.get("speaker_override"),
        "pace_multiplier": session.get("pace_multiplier", 1.0),
        "coach_language": session.get("coach_language", "en-IN"),
        "backup_option": session.get("backup_option", ""),
        "max_turns_override": session.get("max_turns_override"),
        "opening_audio_digest": session.get("opening_audio_digest", ""),
        "hints_used": int(session.get("hints_used", 0)),
        "state": session["state"],
        "opening": session["opening"],
        "game_counted": session["game_counted"],
        "score_saved": session["score_saved"],
        "unranked": bool(session.get("unranked", False)),
        "revision": int(session.get("revision", 0)),
        "report_card": report_card,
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
    recovered = _verify_session(session_token)
    with _SESSIONS_LOCK:
        mem = _SESSIONS.get(session_id)
        if mem is not None and recovered is not None:
            mem_rev = int(mem.get("revision", mem.get("state", {}).get("turn", 0)))
            rec_rev = int(recovered.get("revision", recovered.get("state", {}).get("turn", 0)))
            chosen = dict(recovered) if rec_rev >= mem_rev else dict(mem)
            chosen["score_saved"] = bool(mem.get("score_saved") or recovered.get("score_saved"))
            chosen["game_counted"] = bool(mem.get("game_counted") or recovered.get("game_counted"))
            chosen["unranked"] = bool(mem.get("unranked") or recovered.get("unranked"))
            _SESSIONS[session_id] = chosen
            return chosen
        if recovered is not None:
            _SESSIONS[session_id] = recovered
            return recovered
        return mem

app = FastAPI(title="Standoff API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class CustomScenarioInput(BaseModel):
    title: str
    seller_name: str
    item: str
    direction: Literal["pay_less", "earn_more"] = "pay_less"
    opening_price: int
    difficulty: Literal["easy", "medium", "hard"] = "medium"
    tone: Literal["friendly", "firm", "skeptical", "impatient", "polite", "conversational"] = "friendly"
    language_code: str = "hi-IN"
    seller_gender: Literal["male", "female"] = "male"


class StartRequest(BaseModel):
    scenario_id: str = "scooter"
    mock: bool = False
    target_price: int | None = None
    custom_scenario: CustomScenarioInput | None = None
    speaker_override: str | None = None
    pace_multiplier: float = 1.0
    coach_language: str = "en-IN"
    backup_option: str = ""
    max_turns_override: int | None = None


class TurnRequest(BaseModel):
    player_text: str = ""
    mock: bool = False
    session_token: str | None = None
    direct_action: Literal["accept", "walk_away"] | None = None
    target_price: int | None = None
    intervene_on_mistake: bool = False
    timeout: bool = False
    duration_seconds: float | None = None
    coach_language: str | None = None


class HintRequest(BaseModel):
    session_token: str | None = None
    mock: bool = False


class DescribeScenarioRequest(BaseModel):
    description: str
    mock: bool = False


class RetryRequest(BaseModel):
    session_token: str | None = None


class FeedbackRequest(BaseModel):
    mood: str
    speaker: str
    convincing: bool


class ScoreRequest(BaseModel):
    session_id: str
    nickname: str = ""
    session_token: str | None = None


_MAX_TEXT_LEN = 500
_MAX_NICKNAME_LEN = 40
_MAX_AUDIO_BYTES = 5 * 1024 * 1024


def _public_scenario(scenario: dict) -> dict:
    pub = {k: v for k, v in scenario.items() if k != "limit"}
    if "id" in pub:
        pub["level"] = scenario_level(str(pub["id"]))
    return pub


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
    remote = _upstash_cmd(["GET", f"standoff:daily:{today}"])
    if remote is not None:
        try:
            return int(remote)
        except (TypeError, ValueError):
            pass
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
    remote = _upstash_cmd(["INCR", f"standoff:daily:{today}"])
    if remote is not None:
        _upstash_cmd(["EXPIRE", f"standoff:daily:{today}", 172800])
        try:
            return int(remote)
        except (TypeError, ValueError):
            pass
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


def _next_player_game_number(nickname: str) -> int:
    norm = nickname.strip().lower() or "anonymous"
    remote = _upstash_cmd(["HINCRBY", "standoff:player_games", norm, 1])
    if remote is not None:
        try:
            return int(remote)
        except (TypeError, ValueError):
            pass
    with _CSV_LOCK:
        if not SCORES.exists():
            return 1
        with SCORES.open("r", newline="", encoding="utf-8") as handle:
            existing = sum(
                1 for row in csv.DictReader(handle)
                if (row.get("nickname") or "").strip().lower() == norm
            )
        return existing + 1


def _tts_friendly(text: str, language_code: str = "en-IN") -> str:
    cleaned = re.sub(
        r"₹\s*([0-9][0-9,]*)",
        lambda m: f"{m.group(1).replace(',', '')} {'रुपये' if language_code == 'hi-IN' else 'rupees'}",
        text,
    )
    return cleaned.replace("—", ", ").replace("  ", " ").strip()


def _safe_speak(
    text: str,
    mood: str,
    speaker: str,
    mock: bool,
    language_code: str = "hi-IN",
    allow_pro_speaker: bool = True,
    pace_multiplier: float = 1.0,
    speaker_override: str | None = None,
    tone: str | None = None,
) -> tuple[str | None, str | None]:
    if mock:
        return None, None
    try:
        path = speak(
            text,
            mood,
            speaker,
            language_code=language_code,
            allow_pro_speaker=allow_pro_speaker,
            pace_multiplier=pace_multiplier,
            speaker_override=speaker_override,
            tone=tone,
        )
        if os.getenv("VERCEL"):
            encoded = base64.b64encode(path.read_bytes()).decode("ascii")
            return f"data:audio/mpeg;base64,{encoded}", None
        return f"/api/audio/{path.stem}", None
    except Exception as exc:
        return None, str(exc)


def _resolve_session_scenario(session: dict) -> dict:
    if session.get("custom_config"):
        scenario = dict(create_custom_scenario(session["custom_config"]))
    else:
        scenario = dict(load_scenarios()[session["scenario_id"]])
    override = session.get("max_turns_override")
    if override and 2 <= int(override) <= 12:
        scenario["max_turns"] = int(override)
    return scenario


def _tip_for(state: dict, history: list[dict]) -> str:
    if state["status"] == "no_deal":
        return "Use a reason once, then make a specific offer instead of repeating the same tactic."
    if any(item["move"].get("reason") for item in history):
        return "You used a reason. Combine it with a clear offer on the next round."
    if any(item["move"].get("walk_away") for item in history):
        return "Walking away worked once. It can only create a call-back once in a round."
    return "Start with a reason and a specific number to create momentum."


def _build_report(
    scenario: dict,
    state: dict,
    history: list[dict],
    mock: bool = False,
    target_price: int | None = None,
    unranked: bool = False,
    coach_language: str = "en-IN",
    backup_option: str = "",
    opening_audio_digest: str = "",
) -> dict:
    base_score = money_score(scenario, state)
    politeness_values = [
        item["move"].get("politeness", 3)
        for item in history
        if "politeness" in item["move"]
    ]
    avg_politeness = sum(politeness_values) / len(politeness_values) if politeness_values else 3.0
    score = apply_politely(base_score, avg_politeness) if state["status"] == "deal" else 0
    target_eval = target_score(scenario, state, target_price) if target_price else None
    coach = coach_round(scenario, state, history, mock=mock, language_code=coach_language)
    if coach and coach.get("why_weak"):
        c_lang = coach.get("language_code") or coach_language or "en-IN"
        prefixes = _COACH_PREFIXES.get(c_lang)
        next_try = prefixes[2] if prefixes else "Next time try:"
        coach_spoken = _tts_friendly(
            f"{coach['why_weak']} {next_try} {coach['say_instead']}",
            c_lang,
        )
        coach_audio_url, _ = _safe_speak(
            coach_spoken,
            "coach",
            coach_speaker_for(scenario, c_lang),
            mock,
            language_code=c_lang,
            allow_pro_speaker=False,
        )
        coach["audio_url"] = coach_audio_url
    takeaway = build_takeaway_card(scenario, state, target_price=target_price)
    skills = skill_scores(scenario, state, history)
    turn_review = annotate_history_turns(scenario, history)
    deliveries = [h.get("delivery") for h in history if isinstance(h.get("delivery"), dict)]
    wpm_values = [d["wpm"] for d in deliveries if d.get("wpm")]
    speaking_summary = {
        "spoken_turns": len(deliveries),
        "avg_wpm": int(round(sum(wpm_values) / len(wpm_values))) if wpm_values else None,
        "filler_count": sum(len(d.get("filler_words") or []) for d in deliveries),
        "hesitation_count": sum(int(d.get("hesitation_count") or 0) for d in deliveries),
    }
    return {
        "status": state["status"],
        "opening_price": int(scenario["opening_price"]),
        "final_price": int(state["price"]),
        "limit": int(scenario["limit"]),
        "base_score": base_score,
        "politeness_bonus": max(0, score - base_score) if state["status"] == "deal" else 0,
        "score": score,
        "tip": _tip_for(state, history),
        "target_eval": target_eval,
        "coach": coach,
        "takeaway": takeaway,
        "skills": skills,
        "turn_review": turn_review,
        "speaking_summary": speaking_summary,
        "opening_line": scenario.get("opening_line", ""),
        "opening_audio_digest": opening_audio_digest,
        "backup_option": backup_option.strip(),
        "concessions": list(state.get("concessions") or []),
        "unranked": bool(unranked),
    }


@app.get("/api/health")
def health() -> dict:
    return {
        "ok": True,
        "has_api_key": bool(os.getenv("SARVAM_API_KEY")),
        "v4_pro_configured": bool(os.getenv("BULBUL_PRO_MODEL")),
        "upstash_configured": bool(
            (os.getenv("UPSTASH_REDIS_REST_URL") or os.getenv("KV_REST_API_URL"))
            and (os.getenv("UPSTASH_REDIS_REST_TOKEN") or os.getenv("KV_REST_API_TOKEN"))
        ),
        "download_enabled": bool(os.getenv("DOWNLOAD_PASSWORD")),
        "games_today": _read_daily_count(),
        "max_games_per_day": int(os.getenv("MAX_GAMES_PER_DAY", "100")),
    }


@app.get("/api/scenarios")
def list_scenarios() -> list[dict]:
    scenarios = load_scenarios()
    return [_public_scenario(s) for s in scenarios.values()]


@app.get("/api/daily")
def get_daily_challenge() -> dict:
    scenarios = load_scenarios()
    ch = daily_challenge(scenarios)
    return {
        "challenge": ch,
        "scenario": _public_scenario(scenarios[ch["scenario_id"]]),
    }


@app.post("/api/scenarios/describe")
def describe_custom_scenario(req: DescribeScenarioRequest, request: Request) -> dict:
    text = req.description.strip()
    if len(text) < 4 or len(text) > 300:
        raise HTTPException(status_code=400, detail="Please enter 4 to 300 characters.")
    if not req.mock:
        max_games = int(os.getenv("MAX_GAMES_PER_DAY", "100"))
        if _read_daily_count() >= max_games:
            raise HTTPException(status_code=429, detail="Today's game limit is reached.")
        _check_aux_quota(
            request,
            "describe",
            int(os.getenv("MAX_DESCRIBE_PER_DAY", "15")),
        )
    return describe_to_scenario(text, mock=req.mock)


@app.post("/api/game/start")
def start_game(req: StartRequest) -> dict:
    max_games = int(os.getenv("MAX_GAMES_PER_DAY", "100"))
    if _read_daily_count() >= max_games:
        raise HTTPException(status_code=429, detail="Today's game limit is reached.")

    custom_config = None
    if req.custom_scenario is not None:
        custom_config = req.custom_scenario.model_dump()
        scenario = create_custom_scenario(custom_config)
        scenario_id = scenario["id"]
    else:
        scenarios = load_scenarios()
        if req.scenario_id not in scenarios:
            raise HTTPException(status_code=404, detail="Scenario not found")
        scenario = scenarios[req.scenario_id]
        scenario_id = req.scenario_id

    target_price = req.target_price if req.target_price and req.target_price > 0 else None
    pace_mult = max(0.75, min(1.35, float(req.pace_multiplier or 1.0)))
    speaker_override = req.speaker_override.strip() if req.speaker_override else None
    coach_lang = req.coach_language or "en-IN"
    backup_option = (req.backup_option or "").strip()[:160]
    max_turns_override = (
        max(2, min(12, int(req.max_turns_override))) if req.max_turns_override else None
    )
    if max_turns_override:
        scenario = dict(scenario)
        scenario["max_turns"] = max_turns_override
    state = create_state(scenario)
    opening_line = scenario["opening_line"]
    audio_url, audio_warning = _safe_speak(
        opening_line,
        state["mood"],
        scenario["speaker"],
        req.mock,
        language_code=scenario.get("language_code", "hi-IN"),
        pace_multiplier=pace_mult,
        speaker_override=speaker_override,
        tone=scenario.get("tone"),
    )
    opening_audio_digest = (
        audio_url.rsplit("/", 1)[-1] if audio_url and audio_url.startswith("/api/audio/") else ""
    )

    session_id = uuid.uuid4().hex
    session_data = {
        "scenario_id": scenario_id,
        "custom_config": custom_config,
        "target_price": target_price,
        "speaker_override": speaker_override,
        "pace_multiplier": pace_mult,
        "coach_language": coach_lang,
        "backup_option": backup_option,
        "max_turns_override": max_turns_override,
        "opening_audio_digest": opening_audio_digest,
        "state": state,
        "history": [],
        "opening": opening_line,
        "game_counted": False,
        "score_saved": False,
        "unranked": False,
        "revision": 0,
        "report_card": None,
    }
    with _SESSIONS_LOCK:
        _SESSIONS[session_id] = session_data

    return {
        "session_id": session_id,
        "session_token": _sign_session(session_data),
        "scenario": _public_scenario(scenario),
        "target_price": target_price,
        "backup_option": backup_option,
        "coach_language": coach_lang,
        "state": state,
        "seller_line": opening_line,
        "audio_url": audio_url,
        "audio_warning": audio_warning,
        "unranked": False,
        "mock": req.mock,
    }


@app.post("/api/game/{session_id}/transcribe")
async def transcribe_audio(
    session_id: str,
    file: UploadFile = File(...),
    mock: bool = Form(False),
    session_token: str | None = Form(None),
) -> dict:
    session = _get_session(session_id, session_token)
    if session is None:
        raise HTTPException(status_code=404, detail="Game session not found")

    if mock:
        return {"transcript": "one thousand nine hundred rupees"}

    scenario = _resolve_session_scenario(session)
    temp = DATA_DIR / f"upload_{uuid.uuid4().hex}.wav"
    try:
        content = await file.read()
        if len(content) > _MAX_AUDIO_BYTES:
            raise HTTPException(status_code=413, detail="Audio file is too large (max 5 MB).")
        temp.write_bytes(content)
        transcript = transcribe(temp, language_code=scenario.get("language_code"))
        return {"transcript": transcript}
    except HTTPException:
        raise
    except CreditLimitError as exc:
        raise HTTPException(status_code=402, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Transcription failed: {exc}") from exc
    finally:
        temp.unlink(missing_ok=True)


@app.post("/api/game/{session_id}/turn")
def play_turn(session_id: str, req: TurnRequest) -> dict:
    player_text = req.player_text.strip()
    if len(player_text) > _MAX_TEXT_LEN:
        raise HTTPException(status_code=400, detail="Message is too long (max 500 characters).")
    if not player_text and not req.direct_action and not req.timeout:
        raise HTTPException(status_code=400, detail="Player message cannot be empty")
    if req.direct_action == "accept" and not player_text:
        player_text = "Accepted current offer"
    elif req.direct_action == "walk_away" and not player_text:
        player_text = "Walked away"
    elif req.timeout and not player_text:
        player_text = "(timed out before answering)"

    session = _get_session(session_id, req.session_token)
    if not session:
        raise HTTPException(status_code=404, detail="Game session not found")

    with _SESSIONS_LOCK:
        scenario = _resolve_session_scenario(session)
        state = dict(session["state"])
        opening = session["opening"]
        game_counted = session["game_counted"]
        if state["turn"] == 0 and req.target_price is not None and req.target_price > 0:
            session["target_price"] = int(req.target_price)
        target_price = session.get("target_price")
        speaker_override = session.get("speaker_override")
        pace_mult = float(session.get("pace_multiplier") or 1.0)
        coach_lang = req.coach_language or session.get("coach_language") or "en-IN"
        backup_option = str(session.get("backup_option") or "")

    if state["status"] != "playing":
        raise HTTPException(status_code=400, detail="Game is already finished")

    max_games = int(os.getenv("MAX_GAMES_PER_DAY", "100"))
    if not game_counted and _read_daily_count() >= max_games:
        raise HTTPException(status_code=429, detail="Today's game limit is reached.")

    try:
        if req.timeout:
            move = {"timeout": True}
        elif req.direct_action == "accept":
            move = {"accept": True}
        elif req.direct_action == "walk_away":
            move = {"walk_away": True}
        elif req.mock:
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
                    "intervened": False,
                    "message": "Please repeat: that was not clear.",
                    "state": state,
                }
            move = result["move"]
            move["offer"] = extracted_offer
            move["politeness"] = result["politeness"]
            local_term = extract_safe_term(player_text)
            if local_term and not move.get("term"):
                move["term"] = local_term

        speaking_feedback = (
            None
            if (req.direct_action or req.timeout)
            else analyze_speech_delivery(player_text, req.duration_seconds)
        )

        next_state = apply_move(scenario, state, move)
        live_coach = (
            None
            if req.timeout
            else coach_mistake(
                scenario,
                state,
                next_state,
                move,
                player_text=player_text,
                intervening=req.intervene_on_mistake,
                language_code=coach_lang,
                mock=req.mock,
            )
        )

        # Mid-conversation Coach intervention pauses before the seller hears the mistake
        # or spends LLM/TTS turn credits; state, patience, turn, and history stay intact.
        if req.intervene_on_mistake and live_coach is not None:
            coach_audio_url, coach_warning = _safe_speak(
                _tts_friendly(live_coach["spoken_text"], coach_lang),
                "coach",
                coach_speaker_for(scenario, coach_lang),
                req.mock,
                language_code=coach_lang,
                allow_pro_speaker=False,
            )
            with _SESSIONS_LOCK:
                session = _SESSIONS[session_id]
                history_copy = list(session["history"])
                current_token = _sign_session(session)
            return {
                "uncertain": False,
                "intervened": True,
                "session_token": current_token,
                "state": state,
                "seller_line": opening,
                "audio_url": None,
                "audio_warning": None,
                "speaking_feedback": speaking_feedback,
                "coach": {
                    **live_coach,
                    "intervened": True,
                    "patience_at_risk": max(0, int(state["patience"]) - int(next_state["patience"])),
                    "would_end_game": next_state["status"] in ("no_deal", "deal")
                    and live_coach["mistake_type"] in ("fatal_walk_away", "accepted_opening"),
                },
                "coach_audio_url": coach_audio_url,
                "coach_audio_warning": coach_warning,
                "move": move,
                "history": history_copy,
                "report_card": None,
            }

        if not game_counted:
            _increment_daily_count()
            with _SESSIONS_LOCK:
                if session_id in _SESSIONS:
                    _SESSIONS[session_id]["game_counted"] = True

        actor_scenario = {**scenario, "speaker": speaker_override} if speaker_override else scenario
        line = write_line(actor_scenario, next_state, mock=req.mock, player_said=player_text, move=move)
        audio_url, audio_warning = _safe_speak(
            line,
            next_state["mood"],
            scenario["speaker"],
            req.mock,
            language_code=scenario.get("language_code", "hi-IN"),
            pace_multiplier=pace_mult,
            speaker_override=speaker_override,
            tone=scenario.get("tone"),
        )
        coach_audio_url = None
        coach_audio_warning = None
        if live_coach is not None and next_state["status"] == "playing":
            coach_audio_url, coach_audio_warning = _safe_speak(
                _tts_friendly(live_coach["spoken_text"], coach_lang),
                "coach",
                coach_speaker_for(scenario, coach_lang),
                req.mock,
                language_code=coach_lang,
                allow_pro_speaker=False,
            )

        audio_digest = (
            audio_url.rsplit("/", 1)[-1]
            if audio_url and audio_url.startswith("/api/audio/")
            else ""
        )

        with _SESSIONS_LOCK:
            session = _SESSIONS[session_id]
            session["history"].append({
                "player_text": player_text,
                "move": move,
                "state": dict(next_state),
                "seller_line": line,
                "audio_url": audio_url,
                "audio_digest": audio_digest,
                "delivery": speaking_feedback,
            })
            session["state"] = next_state
            session["opening"] = line
            session["revision"] = int(session.get("revision", 0)) + 1
            unranked = bool(session.get("unranked", False))
            opening_audio_digest = str(session.get("opening_audio_digest") or "")
            history_copy = list(session["history"])

        # The coach calls 105B, so build the report without holding the shared lock.
        report_card = None
        if next_state["status"] != "playing":
            try:
                report_card = _build_report(
                    scenario,
                    next_state,
                    history_copy,
                    mock=req.mock,
                    target_price=target_price,
                    unranked=unranked,
                    coach_language=coach_lang,
                    backup_option=backup_option,
                    opening_audio_digest=opening_audio_digest,
                )
            except CreditLimitError:
                # The turn is already played; fall back to the built-in coach text.
                report_card = _build_report(
                    scenario,
                    next_state,
                    history_copy,
                    mock=True,
                    target_price=target_price,
                    unranked=unranked,
                    coach_language=coach_lang,
                    backup_option=backup_option,
                    opening_audio_digest=opening_audio_digest,
                )

        with _SESSIONS_LOCK:
            if report_card is not None:
                session["report_card"] = report_card
            next_token = _sign_session(session)

        return {
            "uncertain": False,
            "intervened": False,
            "unranked": unranked,
            "session_token": next_token,
            "state": next_state,
            "seller_line": line,
            "audio_url": audio_url,
            "audio_warning": audio_warning,
            "speaking_feedback": speaking_feedback,
            "coach": live_coach,
            "coach_audio_url": coach_audio_url,
            "coach_audio_warning": coach_audio_warning,
            "move": move,
            "history": history_copy,
            "report_card": report_card,
        }
    except CreditLimitError as exc:
        raise HTTPException(status_code=402, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Sarvam API error: {exc}") from exc


@app.post("/api/game/{session_id}/hint")
def game_hint(session_id: str, req: HintRequest, request: Request) -> dict:
    session = _get_session(session_id, req.session_token)
    if not session:
        raise HTTPException(status_code=404, detail="Game session not found")
    max_hints_per_game = int(os.getenv("MAX_HINTS_PER_GAME", "5"))
    with _SESSIONS_LOCK:
        session = _SESSIONS[session_id]
        used = int(session.get("hints_used", 0))
        if used >= max_hints_per_game:
            raise HTTPException(
                status_code=429,
                detail=f"Hint limit reached ({max_hints_per_game} hints per round).",
            )
        if not req.mock:
            _check_aux_quota(request, "hint", int(os.getenv("MAX_HINTS_PER_DAY", "25")))
        scenario = _resolve_session_scenario(session)
        state_copy = dict(session["state"])
        history_copy = list(session.get("history") or [])

    hint = get_turn_hint(scenario, state_copy, history_copy, mock=req.mock)
    with _SESSIONS_LOCK:
        session = _SESSIONS[session_id]
        session["hints_used"] = used + 1
        session["revision"] = int(session.get("revision", 0)) + 1
        token = _sign_session(session)
    return {
        **hint,
        "hints_used": used + 1,
        "hints_limit": max_hints_per_game,
        "session_token": token,
    }


@app.post("/api/game/{session_id}/retry")
def retry_last_turn(session_id: str, req: RetryRequest) -> dict:
    session = _get_session(session_id, req.session_token)
    if not session:
        raise HTTPException(status_code=404, detail="Game session not found")

    with _SESSIONS_LOCK:
        if session.get("score_saved"):
            raise HTTPException(status_code=409, detail="Cannot retry after score has been saved")
        history = session.get("history") or []
        if not history:
            raise HTTPException(status_code=400, detail="No completed turn to retry")

        scenario = _resolve_session_scenario(session)
        removed = history.pop()
        prev_state = dict(history[-1]["state"]) if history else create_state(scenario)
        prev_opening = history[-1]["seller_line"] if history else scenario["opening_line"]
        prev_audio_url = history[-1].get("audio_url") if history else None

        session["state"] = prev_state
        session["opening"] = prev_opening
        session["report_card"] = None
        session["unranked"] = True
        session["revision"] = int(session.get("revision", 0)) + 1
        history_copy = list(history)
        next_token = _sign_session(session)

    return {
        "session_token": next_token,
        "state": prev_state,
        "seller_line": prev_opening,
        "audio_url": prev_audio_url,
        "history": history_copy,
        "unranked": True,
        "rewound_from_turn": int(removed.get("state", {}).get("turn", len(history_copy) + 1)),
    }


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
    used_speaker = os.getenv("BULBUL_PRO_SPEAKER") or req.speaker
    row = {
        "timestamp": date.today().isoformat(),
        "mood": _sanitize_csv_cell(req.mood),
        "model": _sanitize_csv_cell(os.getenv("BULBUL_PRO_MODEL") or "bulbul:v4-flash"),
        "speaker": _sanitize_csv_cell(used_speaker),
        "convincing": "yes" if req.convincing else "no",
    }
    _append_csv(FEEDBACK, ["timestamp", "mood", "model", "speaker", "convincing"], row)
    _upstash_cmd(["RPUSH", "standoff:feedback", json.dumps(row)])
    return {"saved": True}


def _aggregate_feedback(rows: list[dict], field: str) -> list[dict]:
    buckets: dict[str, dict[str, int]] = {}
    for row in rows:
        key = str(row.get(field) or "unknown").lstrip("'") or "unknown"
        entry = buckets.setdefault(key, {"total": 0, "yes": 0})
        entry["total"] += 1
        if str(row.get("convincing") or "").strip().lower() == "yes":
            entry["yes"] += 1
    result = [
        {
            "key": k,
            "total": v["total"],
            "yes": v["yes"],
            "rate": round(100 * v["yes"] / v["total"]),
        }
        for k, v in buckets.items()
    ]
    result.sort(key=lambda item: (-item["total"], item["key"]))
    return result


@app.get("/api/ratings/summary")
def ratings_summary() -> dict:
    rows: list[dict] = []
    remote_rows = _upstash_cmd(["LRANGE", "standoff:feedback", 0, -1])
    if isinstance(remote_rows, list) and remote_rows:
        for raw in remote_rows:
            try:
                rows.append(json.loads(raw))
            except Exception:
                continue
    elif FEEDBACK.exists():
        with _CSV_LOCK:
            with FEEDBACK.open("r", newline="", encoding="utf-8") as handle:
                rows = list(csv.DictReader(handle))

    total = len(rows)
    yes = sum(1 for r in rows if str(r.get("convincing") or "").strip().lower() == "yes")
    return {
        "total": total,
        "yes": yes,
        "rate": round(100 * yes / total) if total else None,
        "by_mood": _aggregate_feedback(rows, "mood"),
        "by_speaker": _aggregate_feedback(rows, "speaker"),
        "by_model": _aggregate_feedback(rows, "model"),
    }


@app.get("/api/leaderboard")
def public_leaderboard(scenario: str = "", limit: int = 30) -> dict:
    rows: list[dict] = []
    remote_rows = _upstash_cmd(["LRANGE", "standoff:scores", 0, -1])
    if isinstance(remote_rows, list) and remote_rows:
        for raw in remote_rows:
            try:
                rows.append(json.loads(raw))
            except Exception:
                continue
    elif SCORES.exists():
        with _CSV_LOCK:
            with SCORES.open("r", newline="", encoding="utf-8") as handle:
                rows = list(csv.DictReader(handle))

    entries: list[dict] = []
    scenario_filter = scenario.strip()
    for r in rows:
        sc_id = str(r.get("scenario") or "").strip()
        if scenario_filter and sc_id != scenario_filter:
            continue
        try:
            score_val = int(float(r.get("score") or 0))
            paid_val = int(float(r.get("paid") or 0))
            opening_val = int(float(r.get("opening") or 0))
            game_num = int(float(r.get("game_number") or 1))
        except (TypeError, ValueError):
            continue
        entries.append({
            "nickname": str(r.get("nickname") or "anonymous").lstrip("'") or "anonymous",
            "scenario": sc_id,
            "score": score_val,
            "paid": paid_val,
            "opening": opening_val,
            "game_number": game_num,
            "date": str(r.get("date") or ""),
        })

    entries.sort(key=lambda e: (-e["score"], e["game_number"]))
    cap = max(1, min(100, int(limit or 30)))
    return {
        "total": len(entries),
        "upstash_configured": bool(
            (os.getenv("UPSTASH_REDIS_REST_URL") or os.getenv("KV_REST_API_URL"))
            and (os.getenv("UPSTASH_REDIS_REST_TOKEN") or os.getenv("KV_REST_API_TOKEN"))
        ),
        "entries": entries[:cap],
    }


@app.post("/api/score")
def save_score(req: ScoreRequest) -> dict:
    if len(req.nickname.strip()) > _MAX_NICKNAME_LEN:
        raise HTTPException(status_code=400, detail="Nickname is too long (max 40 characters).")
    session = _get_session(req.session_id, req.session_token)
    if not session:
        raise HTTPException(status_code=404, detail="Game session not found")
    with _SESSIONS_LOCK:
        if session["score_saved"]:
            raise HTTPException(status_code=409, detail="Score already saved for this game")
        if session.get("unranked"):
            raise HTTPException(
                status_code=400,
                detail="Retried rounds are unranked and cannot be saved to the leaderboard.",
            )
        if not session.get("report_card"):
            raise HTTPException(status_code=400, detail="Game is not finished yet")
        report = session["report_card"]
        scenario_id = session["scenario_id"]
        session["score_saved"] = True

    clean_nick = _sanitize_csv_cell(req.nickname or "anonymous")
    row = {
        "nickname": clean_nick,
        "scenario": scenario_id,
        "score": report["score"],
        "paid": report["final_price"],
        "opening": report["opening_price"],
        "limit": report["limit"],
        "game_number": _next_player_game_number(clean_nick),
        "date": date.today().isoformat(),
    }
    _append_csv(
        SCORES,
        ["nickname", "scenario", "score", "paid", "opening", "limit", "game_number", "date"],
        row,
    )
    _upstash_cmd(["RPUSH", "standoff:scores", json.dumps(row)])
    return {"saved": True}


@app.get("/api/download/{kind}")
def download_csv(kind: str, x_download_password: str | None = Header(default=None)):
    expected = os.getenv("DOWNLOAD_PASSWORD")
    if not expected:
        raise HTTPException(status_code=404, detail="Downloads are disabled")
    if x_download_password != expected:
        raise HTTPException(status_code=403, detail="Invalid download password")
    if kind not in ("scores", "feedback"):
        raise HTTPException(status_code=404, detail="CSV not found")

    remote_rows = _upstash_cmd(["LRANGE", f"standoff:{kind}", 0, -1])
    if isinstance(remote_rows, list) and remote_rows:
        fieldnames = (
            ["nickname", "scenario", "score", "paid", "opening", "limit", "game_number", "date"]
            if kind == "scores"
            else ["timestamp", "mood", "model", "speaker", "convincing"]
        )
        buf = StringIO()
        writer = csv.DictWriter(buf, fieldnames=fieldnames)
        writer.writeheader()
        for raw in remote_rows:
            writer.writerow(json.loads(raw))
        return Response(
            content=buf.getvalue().encode("utf-8"),
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="{kind}.csv"'},
        )

    target = SCORES if kind == "scores" else FEEDBACK
    if not target.exists():
        raise HTTPException(status_code=404, detail="CSV not found")
    return Response(
        content=target.read_bytes(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{target.name}"'},
    )
