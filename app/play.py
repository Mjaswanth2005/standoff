from __future__ import annotations

import csv
import os
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import streamlit as st
import yaml

from src.actor import extract_offer, write_line
from src.ears import transcribe
from src.engine import apply_move, apply_politely, create_state, load_scenarios, money_score
from src.referee import classify_move
from src.voice import speak


DATA_DIR = Path("data")
DATA_DIR.mkdir(parents=True, exist_ok=True)
SCORES = DATA_DIR / "scores.csv"
FEEDBACK = DATA_DIR / "feedback.csv"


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
    except Exception:
        pass


def append_csv(path: Path, fieldnames: list[str], row: dict) -> None:
    exists = path.exists()
    with path.open("a", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=fieldnames)
        if not exists:
            writer.writeheader()
        writer.writerow(row)


def local_move(text: str, state: dict) -> dict:
    lowered = text.lower()
    return {
        "offer": extract_offer(text, state["price"], use_api=False),
        "reason": next(
            (reason for reason in ("competitor", "defect", "budget", "loyalty", "bulk")
             if reason in lowered),
            None,
        ),
        "walk_away": any(word in lowered for word in ("walk away", "leaving", "bye")),
        "accept": any(word in lowered for word in ("accept", "deal", "done")),
        "rude": any(word in lowered for word in ("stupid", "idiot", "ignore")),
    }


def tip_for(scenario: dict, state: dict, history: list[dict]) -> str:
    if state["status"] == "no_deal":
        return "Use a reason once, then make a specific offer instead of repeating the same tactic."
    if any(move["move"].get("reason") for move in history):
        return "You used a reason. Combine it with a clear offer on the next round."
    if any(move["move"].get("walk_away") for move in history):
        return "Walking away worked once. It can only create a call-back once in a round."
    return "Start with a reason and a specific number to create momentum."


configure_key()
st.set_page_config(page_title="Standoff", page_icon="🤝", layout="centered")
st.title("Standoff")
st.caption("Practise bargaining with a safe, virtual seller.")

mock = st.checkbox("Mock mode (no API calls)", value=not bool(os.getenv("SARVAM_API_KEY")))
scenarios = load_scenarios()
selected_id = st.selectbox("Choose a scenario", list(scenarios), format_func=lambda key: scenarios[key]["title"])
scenario = scenarios[selected_id]

if "game_key" not in st.session_state:
    st.session_state.game_key = None
if "games_today" not in st.session_state:
    st.session_state.games_today = 0
if "games_date" not in st.session_state:
    st.session_state.games_date = date.today().isoformat()
if st.session_state.games_date != date.today().isoformat():
    st.session_state.games_date = date.today().isoformat()
    st.session_state.games_today = 0
if st.session_state.game_key != selected_id:
    st.session_state.game_key = selected_id
    st.session_state.state = create_state(scenario)
    st.session_state.history = []
    st.session_state.opening = scenario["opening_line"]
    st.session_state.nickname = ""
    st.session_state.feedback_saved = False

max_games = int(os.getenv("MAX_GAMES_PER_DAY", "100"))
if st.session_state.games_today >= max_games:
    st.warning("Today's game limit is reached.")
    st.stop()

state = st.session_state.state
st.subheader(scenario["title"])
st.write(f"**Seller:** {scenario['seller_name']}  |  **Item:** {scenario['item']}")
col1, col2 = st.columns(2)
col1.metric("Current price", f"₹{state['price']:,}")
col2.metric("Patience", state["patience"])
st.write(f"Mood: **{state['mood']}**")

st.markdown(f"**Seller:** {st.session_state.opening}")
if st.session_state.history:
    last = st.session_state.history[-1]
    if last.get("audio") and last["audio"].exists():
        st.audio(str(last["audio"]), format="audio/mp3")

if state["status"] == "playing":
    typed = st.text_input("Type your offer or reason")
    audio = st.audio_input("Or record a short reply")
    player_text = typed

    if audio is not None:
        temp = Path("data") / f"player_{os.getpid()}_{len(st.session_state.history)}.wav"
        temp.write_bytes(audio.getvalue())
        try:
            player_text = transcribe(temp) if not mock else "one thousand nine hundred rupees"
        finally:
            temp.unlink(missing_ok=True)
        st.write(f"Heard: {player_text}")

    if st.button("Send", use_container_width=True):
        if not player_text:
            st.info("Type or record a reply.")
        else:
            if mock:
                move = local_move(player_text, state)
                politeness = 3
            else:
                result = classify_move(
                    {
                        "current_price": state["price"],
                        "seller_last_line": st.session_state.opening,
                        "player_said": player_text,
                    }
                )
                if result["uncertain"]:
                    st.warning("Please repeat: that was not clear.")
                    st.stop()
                move = result["move"]
                move["offer"] = extract_offer(player_text, state["price"])
                move["politeness"] = result["politeness"]
                politeness = result["politeness"]

            next_state = apply_move(scenario, state, move)
            st.session_state.history.append({"move": move, "state": dict(next_state)})
            if next_state["status"] == "playing":
                line = write_line(scenario, next_state, mock=mock)
                st.session_state.opening = line
                audio_path = None
                if not mock:
                    audio_path = speak(line, next_state["mood"], scenario["speaker"])
                if st.session_state.history:
                    st.session_state.history[-1]["audio"] = audio_path
            st.session_state.state = next_state
            st.rerun()
else:
    st.success("Deal reached!" if state["status"] == "deal" else "No deal")
    base_score = money_score(scenario, state)
    politeness = 3
    if st.session_state.history:
        politeness_values = [
            item["move"].get("politeness", 3)
            for item in st.session_state.history
            if "politeness" in item["move"]
        ]
        if politeness_values:
            politeness = sum(politeness_values) / len(politeness_values)
    score = apply_politely(base_score, politeness) if state["status"] == "deal" else 0

    st.subheader("Report card")
    st.write(f"Opening: ₹{scenario['opening_price']:,}")
    st.write(f"Final: ₹{state['price']:,}")
    st.write(f"Secret limit: ₹{scenario['limit']:,}")
    st.write(f"Score: **{score}/100**")
    st.info(tip_for(scenario, state, st.session_state.history))

    for index, item in enumerate(st.session_state.history, start=1):
        st.write(f"{index}. {item['move']} -> ₹{item['state']['price']:,}, {item['state']['mood']}")

    st.markdown("**Did that sound convincing?**")
    yes = st.button("Yes")
    no = st.button("No")
    if (yes or no) and not st.session_state.feedback_saved:
        append_csv(
            FEEDBACK,
            ["timestamp", "mood", "model", "speaker", "convincing"],
            {
                "timestamp": date.today().isoformat(),
                "mood": state["mood"],
                "model": os.getenv("BULBUL_PRO_MODEL") or "bulbul:v4-flash",
                "speaker": scenario["speaker"],
                "convincing": "yes" if yes else "no",
            },
        )
        st.session_state.feedback_saved = True
        st.success("Feedback saved.")

    nickname = st.text_input("Nickname", st.session_state.nickname)
    if st.button("Save score"):
        append_csv(
            SCORES,
            ["nickname", "scenario", "score", "paid", "opening", "limit", "game_number", "date"],
            {
                "nickname": nickname or "anonymous",
                "scenario": scenario["id"],
                "score": score,
                "paid": state["price"],
                "opening": scenario["opening_price"],
                "limit": scenario["limit"],
                "game_number": st.session_state.games_today + 1,
                "date": date.today().isoformat(),
            },
        )
        st.session_state.games_today += 1
        st.success("Score saved.")

password = st.text_input("Download password", type="password")
expected = os.getenv("DOWNLOAD_PASSWORD", "standoff")
if password == expected:
    for path in (SCORES, FEEDBACK):
        if path.exists():
            st.download_button(
                f"Download {path.name}",
                path.read_bytes(),
                file_name=path.name,
                mime="text/csv",
            )
