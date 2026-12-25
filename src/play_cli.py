from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

from dotenv import load_dotenv

from src.engine import apply_move, create_state, load_scenarios, money_score
from src.ears import transcribe
from src.referee import classify_move
from src.actor import extract_offer, write_line
from src.voice import speak


def typed_move(text: str, use_api: bool = True) -> dict:
    lowered = text.lower()
    match = re.search(r"\b(\d[\d,]*)\b", lowered)
    offer = int(match.group(1).replace(",", "")) if match else None
    if offer is None:
        offer = extract_offer(text, 0, use_api=use_api)
    return {
        "accept": "accept" in lowered or "deal" in lowered,
        "walk_away": "walk" in lowered or "bye" in lowered,
        "rude": any(word in lowered for word in ("stupid", "idiot", "ignore")),
        "reason": next(
            (reason for reason in ("competitor", "defect", "budget", "loyalty", "bulk")
             if reason in lowered),
            None,
        ),
        "offer": offer,
    }


def run(scenario: dict, mock: bool = False) -> dict:
    state = create_state(scenario)
    history = []
    opening = scenario["opening_line"]
    print(f"\n{scenario['seller_name'].title()}: {opening}")
    if not mock:
        speak(opening, "friendly", scenario["speaker"])

    while state["status"] == "playing":
        raw = input("You: ").strip()
        if raw.lower().startswith("wav:"):
            if mock:
                raw = "my offer is two thousand rupees"
            else:
                raw = transcribe(raw[4:].strip())
        move = typed_move(raw, use_api=not mock)
        if not mock:
            classified = classify_move(
                {"current_price": state["price"], "seller_last_line": opening, "player_said": raw},
                mock=False,
            )
            if classified["uncertain"]:
                print("I am not sure. Please repeat.")
                continue
            move.update(classified["move"])
        state = apply_move(scenario, state, move)
        history.append({"move": move, "state": dict(state)})
        if state["status"] != "playing":
            break
        line = write_line(scenario, state, mock=mock)
        print(f"{scenario['seller_name'].title()}: {line}")
        opening = line
        if not mock:
            speak(line, state["mood"], scenario["speaker"])

    print("\nResult:", state["status"])
    print("Price:", state["price"], "Limit:", scenario["limit"])
    print("Score:", money_score(scenario, state))
    state["history"] = history
    return state


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser()
    parser.add_argument("--scenario", default="scooter")
    parser.add_argument("--mock", action="store_true")
    args = parser.parse_args()
    load_dotenv()
    run(load_scenarios()[args.scenario], mock=args.mock)


if __name__ == "__main__":
    main()
