from __future__ import annotations

import argparse
import sys

from dotenv import load_dotenv

from src.actor import parse_local_move, write_line
from src.ears import transcribe
from src.engine import apply_move, apply_politely, create_state, load_scenarios, money_score
from src.referee import classify_move
from src.voice import speak


def typed_move(text: str, current_price: int = 0, use_api: bool = True) -> dict:
    return parse_local_move(text, current_price=current_price, use_api=use_api)


def run(scenario: dict, mock: bool = False) -> dict:
    state = create_state(scenario)
    history = []
    politeness_values = []
    opening = scenario["opening_line"]
    print(f"\n{scenario['seller_name'].title()}: {opening}")
    if not mock:
        speak(opening, "friendly", scenario["speaker"])

    while state["status"] == "playing":
        raw = input("You: ").strip()
        if raw.lower().startswith("wav:"):
            if mock:
                raw = "my offer is 2000 rupees"
            else:
                raw = transcribe(raw[4:].strip())
        move = typed_move(raw, current_price=state["price"], use_api=not mock)
        if not mock:
            classified = classify_move(
                {"current_price": state["price"], "seller_last_line": opening, "player_said": raw},
                mock=False,
            )
            if classified["uncertain"]:
                print("I am not sure. Please repeat.")
                continue
            move.update(classified["move"])
            politeness_values.append(classified["politeness"])
        state = apply_move(scenario, state, move)
        history.append({"move": move, "state": dict(state)})
        line = write_line(scenario, state, mock=mock, player_said=raw, move=move)
        print(f"{scenario['seller_name'].title()}: {line}")
        opening = line
        if not mock:
            speak(line, state["mood"], scenario["speaker"])
        if state["status"] != "playing":
            break

    base_score = money_score(scenario, state)
    avg_politeness = sum(politeness_values) / len(politeness_values) if politeness_values else 3.0
    final_score = apply_politely(base_score, avg_politeness) if state["status"] == "deal" else 0
    print("\nResult:", state["status"])
    print("Price:", state["price"], "Limit:", scenario["limit"])
    print("Score:", final_score)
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
