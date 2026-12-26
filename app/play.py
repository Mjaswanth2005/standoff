from __future__ import annotations

import csv
import hashlib
import html
import json
import os
import sys
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import streamlit as st

from app.ui import (
    CUSTOM_CSS,
    render_report_bento,
    render_seller_bubble,
    render_stage_hud,
    render_topbar,
    render_turn_row,
)
from src.actor import extract_offer, parse_local_move, write_line
from src.client import CreditLimitError
from src.ears import transcribe
from src.engine import apply_move, apply_politely, create_state, load_scenarios, money_score
from src.referee import classify_move
from src.voice import speak


DATA_DIR = Path("data")
DATA_DIR.mkdir(parents=True, exist_ok=True)
SCORES = DATA_DIR / "scores.csv"
FEEDBACK = DATA_DIR / "feedback.csv"
DAILY_GAMES = DATA_DIR / "daily_games.json"
_DAILY_LOCK = threading.Lock()


def configure_key() -> None:
    try:
        key = st.secrets["SARVAM_API_KEY"]
        os.environ["SARVAM_API_KEY"] = key
    except Exception:
        pass
    try:
        os.environ["MAX_CREDITS"] = str(st.secrets.get("MAX_CREDITS", os.getenv("MAX_CREDITS", "1000")))
        os.environ["MAX_GAMES_PER_DAY"] = str(
            st.secrets.get("MAX_GAMES_PER_DAY", os.getenv("MAX_GAMES_PER_DAY", "100"))
        )
        if "DOWNLOAD_PASSWORD" in st.secrets:
            os.environ["DOWNLOAD_PASSWORD"] = str(st.secrets["DOWNLOAD_PASSWORD"])
        for var in ("BULBUL_PRO_MODEL", "BULBUL_PRO_SPEAKER"):
            if var in st.secrets:
                os.environ[var] = str(st.secrets[var])
    except Exception:
        pass


def sanitize_csv_cell(value: str) -> str:
    text = str(value).strip()
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{text}"
    return text


def append_csv(path: Path, fieldnames: list[str], row: dict) -> None:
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


def format_move(move: dict) -> str:
    parts = []
    if move.get("rude"):
        parts.append("rude")
    if move.get("accept"):
        parts.append("accept")
    if move.get("walk_away"):
        parts.append("walk away")
    if move.get("reason"):
        parts.append(f"reason: {move['reason']}")
    if move.get("offer") is not None:
        parts.append(f"offer: ₹{int(move['offer']):,}")
    return ", ".join(parts) if parts else "no clear tactic"


def tip_for(scenario: dict, state: dict, history: list[dict]) -> str:
    if state["status"] == "no_deal":
        return "Use a reason once, then make a specific offer instead of repeating the same tactic."
    if any(item["move"].get("reason") for item in history):
        return "You used a reason. Combine it with a clear offer on the next round."
    if any(item["move"].get("walk_away") for item in history):
        return "Walking away worked once. It can only create a call-back once in a round."
    return "Start with a reason and a specific number to create momentum."


def _safe_speak(text: str, mood: str, speaker: str, mock: bool) -> Path | None:
    if mock:
        return None
    try:
        return speak(text, mood, speaker)
    except Exception as exc:
        st.warning(f"Audio unavailable: {exc}")
        return None


def _start_new_round(scenario: dict, selected_id: str, mock: bool) -> None:
    st.session_state.game_key = selected_id
    st.session_state.state = create_state(scenario)
    st.session_state.history = []
    st.session_state.opening = scenario["opening_line"]
    st.session_state.opening_audio = _safe_speak(
        scenario["opening_line"], "friendly", scenario["speaker"], mock
    )
    st.session_state.nickname = ""
    st.session_state.score_saved = False
    st.session_state.feedback_turns = set()
    st.session_state.game_counted = False
    st.session_state.last_audio_hash = None
    st.session_state.last_audio_text = ""


def _submit_turn(scenario: dict, state: dict, player_text: str, mock: bool, max_games: int) -> None:
    if not st.session_state.game_counted:
        if _read_daily_count() >= max_games:
            st.warning("Today's game limit is reached.")
            st.stop()
        _increment_daily_count()
        st.session_state.game_counted = True

    try:
        if mock:
            move = parse_local_move(player_text, state["price"], use_api=False)
        else:
            referee_state = {
                "current_price": state["price"],
                "seller_last_line": st.session_state.opening,
                "player_said": player_text,
            }
            with ThreadPoolExecutor(max_workers=2) as pool:
                ref_future = pool.submit(classify_move, referee_state, False)
                offer_future = pool.submit(extract_offer, player_text, state["price"], True)
                result = ref_future.result()
                extracted_offer = offer_future.result()

            if result["uncertain"]:
                st.warning("Please repeat: that was not clear.")
                st.stop()
            move = result["move"]
            move["offer"] = extracted_offer
            move["politeness"] = result["politeness"]

        next_state = apply_move(scenario, state, move)
        line = write_line(scenario, next_state, mock=mock, player_said=player_text, move=move)
        audio_path = _safe_speak(line, next_state["mood"], scenario["speaker"], mock)
        st.session_state.opening = line
        st.session_state.history.append({"move": move, "state": dict(next_state), "audio": audio_path})
        st.session_state.state = next_state
        st.session_state.last_audio_text = ""
        st.rerun()
    except CreditLimitError as exc:
        st.error(f"Credit limit reached: {exc}")
    except Exception as exc:
        st.error(f"Sarvam API error: {exc}")


configure_key()
st.set_page_config(page_title="Standoff", page_icon="🤝", layout="centered")
st.markdown(CUSTOM_CSS, unsafe_allow_html=True)

scenarios = load_scenarios()
if "game_key" not in st.session_state:
    st.session_state.game_key = None
if "last_audio_hash" not in st.session_state:
    st.session_state.last_audio_hash = None
if "last_audio_text" not in st.session_state:
    st.session_state.last_audio_text = ""

ctrl1, ctrl2 = st.columns([1.8, 1])
with ctrl1:
    selected_id = st.selectbox(
        "Scenario",
        list(scenarios),
        format_func=lambda key: scenarios[key]["title"],
        label_visibility="collapsed",
    )
with ctrl2:
    mock = st.toggle("Mock mode", value=not bool(os.getenv("SARVAM_API_KEY")))

st.markdown(render_topbar(mock), unsafe_allow_html=True)

scenario = scenarios[selected_id]
max_games = int(os.getenv("MAX_GAMES_PER_DAY", "100"))
games_today = _read_daily_count()

if st.session_state.game_key != selected_id:
    if games_today >= max_games:
        st.warning("Today's game limit is reached.")
        st.stop()
    _start_new_round(scenario, selected_id, mock)

state = st.session_state.state
st.markdown(render_stage_hud(scenario, state), unsafe_allow_html=True)
st.markdown(
    render_seller_bubble(scenario["seller_name"], st.session_state.opening, state["mood"]),
    unsafe_allow_html=True,
)

latest_audio = (
    st.session_state.history[-1].get("audio")
    if st.session_state.history
    else st.session_state.get("opening_audio")
)
if latest_audio and Path(latest_audio).exists():
    st.audio(str(latest_audio), format="audio/mp3", autoplay=True)

if st.session_state.history:
    turn_idx = len(st.session_state.history)
    last_mood = st.session_state.history[-1]["state"]["mood"]
    if turn_idx not in st.session_state.feedback_turns:
        st.caption("Did that voice sound convincing?")
        fcol1, fcol2 = st.columns(2)
        if fcol1.button("👍 Yes, convincing", key=f"conv_yes_{turn_idx}", use_container_width=True):
            append_csv(
                FEEDBACK,
                ["timestamp", "mood", "model", "speaker", "convincing"],
                {
                    "timestamp": date.today().isoformat(),
                    "mood": last_mood,
                    "model": os.getenv("BULBUL_PRO_MODEL") or "bulbul:v4-flash",
                    "speaker": scenario["speaker"],
                    "convincing": "yes",
                },
            )
            st.session_state.feedback_turns.add(turn_idx)
            st.toast("Feedback saved.")
        if fcol2.button("👎 Not quite", key=f"conv_no_{turn_idx}", use_container_width=True):
            append_csv(
                FEEDBACK,
                ["timestamp", "mood", "model", "speaker", "convincing"],
                {
                    "timestamp": date.today().isoformat(),
                    "mood": last_mood,
                    "model": os.getenv("BULBUL_PRO_MODEL") or "bulbul:v4-flash",
                    "speaker": scenario["speaker"],
                    "convincing": "no",
                },
            )
            st.session_state.feedback_turns.add(turn_idx)
            st.toast("Feedback saved.")

if state["status"] == "playing":
    audio = st.audio_input("Record your voice reply")
    if audio is not None:
        raw_bytes = audio.getvalue()
        digest = hashlib.sha256(raw_bytes).hexdigest()
        if digest != st.session_state.last_audio_hash:
            temp = Path("data") / f"player_{os.getpid()}_{len(st.session_state.history)}.wav"
            temp.write_bytes(raw_bytes)
            try:
                st.session_state.last_audio_text = (
                    "one thousand nine hundred rupees" if mock else transcribe(temp)
                )
                st.session_state.last_audio_hash = digest
            except (CreditLimitError, RuntimeError) as exc:
                st.error(f"Transcription failed: {exc}")
                st.session_state.last_audio_text = ""
            finally:
                temp.unlink(missing_ok=True)
        if st.session_state.last_audio_text:
            st.markdown(
                f'<div class="so-feed-item"><span class="so-eyebrow">Heard</span>'
                f'<span class="so-feed-move">{html.escape(st.session_state.last_audio_text)}</span></div>',
                unsafe_allow_html=True,
            )

    typed = st.text_input(
        "Or type your offer / reason",
        key=f"typed_reply_{len(st.session_state.history)}",
        placeholder="e.g. Another shop quoted 1800",
    )
    player_text = typed.strip() or st.session_state.last_audio_text

    if st.button("Send Reply", type="primary", use_container_width=True):
        if not player_text:
            st.info("Record or type a reply first.")
        else:
            _submit_turn(scenario, state, player_text, mock, max_games)

    qcol1, qcol2 = st.columns(2)
    if qcol1.button(f"Accept ₹{int(state['price']):,}", use_container_width=True):
        _submit_turn(scenario, state, f"I accept {int(state['price'])}", mock, max_games)
    if qcol2.button("Walk Away", use_container_width=True):
        _submit_turn(scenario, state, "I am walking away, bye", mock, max_games)

    if st.session_state.history:
        with st.expander(f"Turn history ({len(st.session_state.history)})"):
            for index, item in enumerate(st.session_state.history, start=1):
                st.markdown(
                    render_turn_row(
                        index,
                        format_move(item["move"]),
                        item["state"]["price"],
                        item["state"]["mood"],
                    ),
                    unsafe_allow_html=True,
                )
else:
    base_score = money_score(scenario, state)
    politeness = 3.0
    if st.session_state.history:
        politeness_values = [
            item["move"].get("politeness", 3)
            for item in st.session_state.history
            if "politeness" in item["move"]
        ]
        if politeness_values:
            politeness = sum(politeness_values) / len(politeness_values)
    score = apply_politely(base_score, politeness) if state["status"] == "deal" else 0

    st.markdown(render_report_bento(scenario, state, score, base_score), unsafe_allow_html=True)
    st.info(tip_for(scenario, state, st.session_state.history))

    if st.session_state.history:
        with st.expander("Turn-by-turn breakdown", expanded=True):
            for index, item in enumerate(st.session_state.history, start=1):
                st.markdown(
                    render_turn_row(
                        index,
                        format_move(item["move"]),
                        item["state"]["price"],
                        item["state"]["mood"],
                    ),
                    unsafe_allow_html=True,
                )

    scol1, scol2 = st.columns([1.6, 1])
    with scol1:
        nickname = st.text_input("Nickname", st.session_state.nickname, placeholder="Your name")
    with scol2:
        st.write("")
        st.write("")
        if st.button("Save score", type="primary", disabled=st.session_state.score_saved, use_container_width=True):
            append_csv(
                SCORES,
                ["nickname", "scenario", "score", "paid", "opening", "limit", "game_number", "date"],
                {
                    "nickname": sanitize_csv_cell(nickname or "anonymous"),
                    "scenario": scenario["id"],
                    "score": score,
                    "paid": state["price"],
                    "opening": scenario["opening_price"],
                    "limit": scenario["limit"],
                    "game_number": _read_daily_count(),
                    "date": date.today().isoformat(),
                },
            )
            st.session_state.score_saved = True
            st.success("Score saved.")

    if st.button("Play Another Round", use_container_width=True):
        _start_new_round(scenario, selected_id, mock)
        st.rerun()

expected = os.getenv("DOWNLOAD_PASSWORD")
if expected:
    with st.expander("Admin CSV Downloads"):
        password = st.text_input("Download password", type="password")
        if password == expected:
            for path in (SCORES, FEEDBACK):
                if path.exists():
                    st.download_button(
                        f"Download {path.name}",
                        path.read_bytes(),
                        file_name=path.name,
                        mime="text/csv",
                    )
