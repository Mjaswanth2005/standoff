from __future__ import annotations

from copy import deepcopy
from pathlib import Path
from typing import Mapping

import yaml


_DEFAULT_SCENARIOS_DIR = Path(__file__).resolve().parents[1] / "scenarios"


def load_scenario(path: str | Path) -> dict:
    with open(path, "r", encoding="utf-8") as handle:
        return yaml.safe_load(handle)


def load_scenarios(folder: str | Path | None = None) -> dict[str, dict]:
    target = Path(folder) if folder is not None else _DEFAULT_SCENARIOS_DIR
    result = {}
    for path in target.glob("*.yaml"):
        if path.name == "moods.yaml":
            continue
        scenario = load_scenario(path)
        result[scenario["id"]] = scenario
    return result


def create_state(scenario: Mapping) -> dict:
    return {
        "price": int(scenario["opening_price"]),
        "patience": 100,
        "turn": 0,
        "used_reasons": [],
        "walked_once": False,
        "status": "playing",
        "mood": "friendly",
        "offer": None,
    }


def round_to_step(value: float, step: int) -> int:
    return int(round(value / step) * step)


def bounded_price(scenario: Mapping, value: float) -> int:
    opening = int(scenario["opening_price"])
    limit = int(scenario["limit"])
    step = int(scenario["step"])
    direction = scenario["direction"]
    rounded = round_to_step(value, step)
    if direction == "pay_less":
        return max(limit, min(opening, rounded))
    return min(limit, max(opening, rounded))


def move_toward_limit(scenario: Mapping, price: int, share: float) -> int:
    limit = int(scenario["limit"])
    return bounded_price(scenario, price + (limit - price) * share)


def apply_move(scenario: Mapping, state: Mapping, move: Mapping) -> dict:
    next_state = deepcopy(dict(state))
    if next_state["status"] != "playing":
        return next_state

    direction = scenario["direction"]
    limit = int(scenario["limit"])
    price = int(next_state["price"])
    offer = move.get("offer")
    reason = move.get("reason")
    is_pay_less = direction == "pay_less"

    next_state["turn"] = int(next_state["turn"]) + 1
    next_state["offer"] = offer

    is_counter_accept = bool(
        move.get("accept")
        and offer is not None
        and (int(offer) < price if is_pay_less else int(offer) > price)
    )

    if move.get("rude"):
        next_state["patience"] = max(0, int(next_state["patience"]) - 30)
        next_state["mood"] = "annoyed"
    elif move.get("accept") and not is_counter_accept:
        next_state["status"] = "deal"
        next_state["mood"] = "pleased"
        next_state["offer"] = price
        return next_state
    elif move.get("walk_away"):
        if not next_state["walked_once"] and int(next_state["patience"]) >= 40:
            next_state["walked_once"] = True
            next_state["price"] = move_toward_limit(scenario, price, 0.50)
            next_state["mood"] = "worried"
        else:
            next_state["status"] = "no_deal"
            return next_state
    else:
        accepted_offer = offer is not None and (
            int(offer) >= price if is_pay_less else int(offer) <= price
        )
        extreme_offer = offer is not None and (
            int(offer) < limit * 0.70 if is_pay_less else int(offer) > limit * 1.30
        )
        if accepted_offer:
            next_state["status"] = "deal"
            next_state["mood"] = "pleased"
            next_state["price"] = bounded_price(scenario, int(offer))
            return next_state
        elif extreme_offer:
            next_state["patience"] = max(0, int(next_state["patience"]) - 25)
            next_state["mood"] = "annoyed"
        elif reason not in (None, "none") and reason not in next_state["used_reasons"]:
            next_state["used_reasons"].append(reason)
            next_state["price"] = move_toward_limit(scenario, price, 0.30)
            next_state["mood"] = "stubborn"
        elif reason not in (None, "none"):
            next_state["patience"] = max(0, int(next_state["patience"]) - 10)
            next_state["mood"] = "stubborn"
        elif offer is not None:
            next_state["price"] = move_toward_limit(scenario, price, 0.15)
            next_state["patience"] = max(0, int(next_state["patience"]) - 5)
            next_state["mood"] = "stubborn"

    if next_state["status"] == "playing":
        allow_offer_deal = not move.get("rude") and not move.get("walk_away")
        if allow_offer_deal and offer is not None:
            at_or_better_than_price = (
                int(offer) >= next_state["price"]
                if is_pay_less
                else int(offer) <= next_state["price"]
            )
            if at_or_better_than_price:
                next_state["status"] = "deal"
                next_state["mood"] = "pleased"
                next_state["price"] = bounded_price(scenario, int(offer))

        if next_state["status"] == "playing" and (
            next_state["patience"] == 0 or next_state["turn"] >= int(scenario["max_turns"])
        ):
            within_limit = offer is not None and (
                int(offer) >= limit if is_pay_less else int(offer) <= limit
            )
            if allow_offer_deal and within_limit:
                next_state["status"] = "deal"
                next_state["mood"] = "pleased"
                next_state["price"] = bounded_price(scenario, int(offer))
            else:
                next_state["status"] = "no_deal"
    return next_state


def money_score(scenario: Mapping, state: Mapping) -> int:
    if state["status"] != "deal":
        return 0
    opening = int(scenario["opening_price"])
    limit = int(scenario["limit"])
    paid = int(state["price"])
    span = (opening - limit) if scenario["direction"] == "pay_less" else (limit - opening)
    if span == 0:
        return 70
    share = ((opening - paid) if scenario["direction"] == "pay_less" else (paid - opening)) / span
    return max(0, min(70, int(round(70 * share))))


def apply_politely(score: int, politeness: float | int) -> int:
    return min(100, max(0, int(score + round(float(politeness) * 6))))


def terminal_game(scenario: Mapping, random_seed: int | None = None) -> dict:
    state = create_state(scenario)
    history = []
    while state["status"] == "playing":
        offer = state["price"]
        state = apply_move(scenario, state, {"offer": offer})
        history.append(deepcopy(state))
    state["history"] = history
    return state

