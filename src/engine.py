from __future__ import annotations

from copy import deepcopy
from datetime import date
import hashlib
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


_LANGUAGE_SPEAKERS = {
    "hi-IN": {"male": "shubh_hi_customer", "female": "aparna_hi_customer"},
    "en-IN": {"male": "dev_en_conversational", "female": "ishita_en_customer"},
    "ta-IN": {"male": "aravind_ta_ads", "female": "meenakshi_ta_narration"},
    "te-IN": {"male": "tarun_te_narration", "female": "kavitha_te_conversation"},
    "kn-IN": {"male": "chetan_kn_conversation", "female": "chaitra_kn_conversation"},
    "ml-IN": {"male": "midhun_ml_companion", "female": "anagha_ml_companion"},
    "bn-IN": {"male": "arnab_bn_conversation", "female": "roopa_bn_conversational"},
    "mr-IN": {"male": "nilesh_mr_conversation", "female": "ishita_mr_conversational"},
    "gu-IN": {"male": "bhavik_gu_conversation", "female": "pooja_gu_customer"},
    "pa-IN": {"male": "anand_pa_customer", "female": "harpreet_pa_narration"},
    "od-IN": {"male": "debasish_or_narration", "female": "subhashree_or_customer"},
}

_TONE_DEFAULTS = {
    "friendly": ("friendly", 100),
    "polite": ("friendly", 100),
    "firm": ("stubborn", 90),
    "skeptical": ("stubborn", 85),
    "impatient": ("annoyed", 75),
}

_DIFFICULTY_CFG = {
    "easy": (0.35, 9),
    "medium": (0.25, 8),
    "hard": (0.15, 7),
}


def _auto_step(opening_price: int) -> int:
    if opening_price < 500:
        return 10
    if opening_price < 5000:
        return 50
    if opening_price < 20000:
        return 100
    return 500


def create_custom_scenario(config: Mapping) -> dict:
    title = str(config.get("title") or "Custom Bargain").strip()[:60]
    seller_name = str(config.get("seller_name") or "seller").strip()[:40]
    item = str(config.get("item") or "item").strip()[:80]
    direction = "earn_more" if config.get("direction") == "earn_more" else "pay_less"
    opening = max(50, int(config.get("opening_price") or 2000))
    step = max(1, int(config.get("step") or _auto_step(opening)))
    difficulty = str(config.get("difficulty") or "medium").lower()
    if difficulty not in _DIFFICULTY_CFG:
        difficulty = "medium"
    room, max_turns = _DIFFICULTY_CFG[difficulty]

    raw_limit = opening * (1 + room) if direction == "earn_more" else opening * (1 - room)
    limit = max(step, round_to_step(raw_limit, step))
    if direction == "pay_less" and limit >= opening:
        limit = max(1, opening - step)
    elif direction == "earn_more" and limit <= opening:
        limit = opening + step

    tone = str(config.get("tone") or "friendly").lower()
    starting_mood, starting_patience = _TONE_DEFAULTS.get(tone, ("friendly", 100))
    language_code = str(config.get("language_code") or "hi-IN")
    if language_code not in _LANGUAGE_SPEAKERS:
        language_code = "hi-IN"
    gender = "female" if config.get("seller_gender") == "female" else "male"
    speaker = _LANGUAGE_SPEAKERS[language_code][gender]

    if language_code == "en-IN":
        if direction == "earn_more":
            by_tone = {
                "friendly": f"Hi! We'd love to work together — we can offer ₹{opening:,} for {item}.",
                "polite": f"Good day. For {item}, we are pleased to offer ₹{opening:,}.",
                "firm": f"For {item}, our standard offer is ₹{opening:,}.",
                "skeptical": f"For {item}, we can start at ₹{opening:,} — tell us why it should be higher.",
                "impatient": f"Let's keep this quick — {item} pays ₹{opening:,}.",
            }
        else:
            by_tone = {
                "friendly": f"Hey there! Happy to help — for {item}, the price is ₹{opening:,}.",
                "polite": f"Good day! For {item}, our quoted price is ₹{opening:,}.",
                "firm": f"For {item}, the fixed rate is ₹{opening:,}.",
                "skeptical": f"For {item}, it starts at ₹{opening:,} — let's hear your offer.",
                "impatient": f"Quickly — {item} is ₹{opening:,}.",
            }
        opening_line = by_tone.get(tone, by_tone["friendly"])
    elif language_code == "hi-IN":
        if direction == "earn_more":
            by_tone = {
                "friendly": f"नमस्ते! {item} के लिए हम खुशी से ₹{opening:,} दे सकते हैं।",
                "polite": f"नमस्ते जी, {item} के लिए हमारा offer ₹{opening:,} है।",
                "firm": f"{item} के लिए हमारा तय budget ₹{opening:,} है।",
                "skeptical": f"{item} के लिए हम ₹{opening:,} सोच रहे हैं — आप ज़्यादा क्यों चाहते हैं?",
                "impatient": f"जल्दी बताएं, {item} का offer ₹{opening:,} है।",
            }
        else:
            by_tone = {
                "friendly": f"आइए जी! {item} के लिए ₹{opening:,} लगेगा, बताएं क्या सही रहेगा।",
                "polite": f"नमस्ते जी, {item} की कीमत ₹{opening:,} है।",
                "firm": f"{item} का rate ₹{opening:,} है, ज़्यादा कम नहीं होगा।",
                "skeptical": f"{item} का ₹{opening:,} है — पहले बताएं आपका क्या offer है?",
                "impatient": f"जल्दी बताएं, {item} का ₹{opening:,} लगेगा।",
            }
        opening_line = by_tone.get(tone, by_tone["friendly"])
    else:
        opening_line = f"{item}: ₹{opening:,}."

    return {
        "id": str(config.get("id") or "custom"),
        "title": title,
        "seller_name": seller_name,
        "item": item,
        "direction": direction,
        "opening_price": opening,
        "limit": limit,
        "step": step,
        "max_turns": max_turns,
        "opening_line": opening_line,
        "speaker": speaker,
        "seller_gender": gender,
        "language_code": language_code,
        "tone": tone,
        "difficulty": difficulty,
        "starting_mood": starting_mood,
        "starting_patience": starting_patience,
        "is_custom": True,
    }


def create_state(scenario: Mapping) -> dict:
    return {
        "price": int(scenario["opening_price"]),
        "patience": int(scenario.get("starting_patience", 100)),
        "turn": 0,
        "used_reasons": [],
        "concessions": [],
        "active_trick": None,
        "used_tricks": [],
        "walked_once": False,
        "status": "playing",
        "mood": str(scenario.get("starting_mood", "friendly")),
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


def _mood_for_tone(scenario: Mapping, patience: int, action: str) -> str:
    tone = str(scenario.get("tone") or "").lower()
    if tone in ("friendly", "polite"):
        if action == "reason":
            return "friendly" if patience >= 55 else "stubborn"
        return "friendly" if patience >= 65 else "stubborn"
    if tone == "impatient":
        return "annoyed"
    return "stubborn"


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

    # A number that repeats the current price, or is worse for the player, is not an
    # offer ("2400 is too much"). Only an explicit accept can close at that price.
    if offer is not None and not move.get("accept"):
        if int(offer) >= price if is_pay_less else int(offer) <= price:
            offer = None

    next_state["turn"] = int(next_state["turn"]) + 1
    next_state["offer"] = offer
    next_state.setdefault("concessions", [])
    next_state.setdefault("used_tricks", [])
    had_trick = next_state.get("active_trick")
    next_state["active_trick"] = None
    next_state["granted_term"] = None
    term = move.get("term")

    is_counter_accept = bool(
        move.get("accept")
        and offer is not None
        and (int(offer) < price if is_pay_less else int(offer) > price)
    )

    if move.get("rude"):
        next_state["patience"] = max(0, int(next_state["patience"]) - 30)
        next_state["mood"] = "annoyed"
    elif move.get("timeout"):
        next_state["patience"] = max(0, int(next_state["patience"]) - 8)
        next_state["mood"] = "annoyed" if next_state["patience"] < 40 else "stubborn"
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
        extreme_offer = offer is not None and (
            int(offer) < limit * 0.70 if is_pay_less else int(offer) > limit * 1.30
        )
        if extreme_offer:
            next_state["patience"] = max(0, int(next_state["patience"]) - 25)
            next_state["mood"] = "annoyed"
        elif reason not in (None, "none") and reason not in next_state["used_reasons"]:
            next_state["used_reasons"].append(reason)
            next_state["price"] = move_toward_limit(scenario, price, 0.30)
            next_state["mood"] = _mood_for_tone(scenario, next_state["patience"], "reason")
        elif reason not in (None, "none"):
            next_state["patience"] = max(0, int(next_state["patience"]) - 10)
            next_state["mood"] = _mood_for_tone(scenario, next_state["patience"], "repeat")
        elif term and term not in next_state["concessions"]:
            if int(next_state["patience"]) >= 25:
                next_state["concessions"].append(str(term))
                next_state["granted_term"] = str(term)
                next_state["price"] = move_toward_limit(scenario, price, 0.15)
                next_state["patience"] = max(0, int(next_state["patience"]) - 8)
            else:
                next_state["patience"] = max(0, int(next_state["patience"]) - 5)
            next_state["mood"] = _mood_for_tone(scenario, next_state["patience"], "term")
        elif term:
            next_state["patience"] = max(0, int(next_state["patience"]) - 10)
            next_state["mood"] = _mood_for_tone(scenario, next_state["patience"], "repeat")
        elif offer is not None:
            next_state["price"] = move_toward_limit(scenario, price, 0.15)
            next_state["patience"] = max(0, int(next_state["patience"]) - 5)
            next_state["mood"] = _mood_for_tone(scenario, next_state["patience"], "offer")
        elif had_trick:
            next_state["patience"] = max(0, int(next_state["patience"]) - 5)

        if (
            term
            and term not in next_state["concessions"]
            and not extreme_offer
            and int(next_state["patience"]) >= 25
            and (reason not in (None, "none") or offer is not None)
        ):
            next_state["concessions"].append(str(term))
            next_state["granted_term"] = str(term)
            next_state["patience"] = max(0, int(next_state["patience"]) - 8)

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

    # Trigger deterministic seller pressure tricks mid-round when negotiation tightens
    if (
        next_state["status"] == "playing"
        and next_state["turn"] >= 2
        and not move.get("walk_away")
        and next_state["patience"] >= 35
    ):
        pool = (
            ("budget_freeze", "other_candidate")
            if direction == "earn_more"
            else ("last_piece", "another_buyer")
        )
        if next_state["turn"] in (2, 4):
            candidate = pool[0] if next_state["turn"] == 2 else pool[1]
            if candidate not in next_state["used_tricks"]:
                next_state["active_trick"] = candidate
                next_state["used_tricks"].append(candidate)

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


def target_score(scenario: Mapping, state: Mapping, target_price: int) -> dict:
    opening = int(scenario["opening_price"])
    paid = int(state["price"])
    is_pay_less = scenario["direction"] == "pay_less"
    if state["status"] != "deal":
        return {"target_price": int(target_price), "hit": False, "score": 0, "delta": 0}
    hit = paid <= target_price if is_pay_less else paid >= target_price
    delta = (target_price - paid) if is_pay_less else (paid - target_price)
    span = (opening - target_price) if is_pay_less else (target_price - opening)
    if span <= 0:
        pct = 100 if hit else 0
    else:
        gained = (opening - paid) if is_pay_less else (paid - opening)
        pct = max(0, min(100, int(round(100 * gained / span))))
    return {"target_price": int(target_price), "hit": hit, "score": pct, "delta": delta}


def terminal_game(scenario: Mapping, random_seed: int | None = None) -> dict:
    state = create_state(scenario)
    history = []
    while state["status"] == "playing":
        offer = state["price"]
        state = apply_move(scenario, state, {"accept": True, "offer": offer})
        history.append(deepcopy(state))
    state["history"] = history
    return state


_SCENARIO_LEVELS = {
    "scooter": 1,
    "auto_fare": 1,
    "vegetable_market": 1,
    "market_jacket": 2,
    "tailor": 2,
    "used_phone": 2,
    "house_rent": 3,
    "first_job_salary": 3,
    "freelance_rate": 3,
}


def scenario_level(scenario_id: str) -> int:
    return _SCENARIO_LEVELS.get(scenario_id, 1)


def skill_scores(scenario: Mapping, state: Mapping, history: list[dict]) -> dict:
    opening = int(scenario["opening_price"])
    final_p = int(state.get("price", opening))
    direction = scenario["direction"]
    is_pay_less = direction == "pay_less"

    # 1. Opening strength (did they avoid accepting immediately & set a concrete anchor?)
    if not history:
        open_score = 0
    else:
        first_move = history[0].get("move") or {}
        first_price = int(history[0].get("state", {}).get("price", opening))
        if first_move.get("accept") and first_price == opening:
            open_score = 20
        elif first_move.get("reason") and first_move.get("offer") is not None:
            open_score = 95
        elif first_move.get("reason") or first_move.get("offer") is not None:
            open_score = 75
        else:
            open_score = 50

    # 2. Reasons & non-price terms depth
    unique_reasons = len(set(state.get("used_reasons") or []))
    concessions = len(set(state.get("concessions") or []))
    reasons_score = min(100, unique_reasons * 35 + concessions * 20)

    # 3. Tone & composure
    politeness_vals = [float(h.get("move", {}).get("politeness", 3)) for h in history]
    avg_pol = sum(politeness_vals) / len(politeness_vals) if politeness_vals else 3.0
    rude_count = sum(1 for h in history if h.get("move", {}).get("rude"))
    tone_score = max(0, min(100, int(round((avg_pol / 5.0) * 100 - rude_count * 35))))

    # 4. Walking away & closing discipline
    walked = any(h.get("move", {}).get("walk_away") for h in history)
    dealt = state.get("status") == "deal"
    gained = (opening - final_p) if is_pay_less else (final_p - opening)
    if dealt:
        walk_score = 95 if walked else (80 if gained > 0 else 40)
    else:
        walk_score = 25 if walked else 35

    return {
        "opening": open_score,
        "reasons": reasons_score,
        "tone": tone_score,
        "walking_away": walk_score,
    }


def daily_challenge(scenarios: Mapping[str, dict], day: str | None = None) -> dict:
    day_key = day or date.today().isoformat()
    keys = sorted(scenarios.keys())
    digest = int(hashlib.sha256(day_key.encode("utf-8")).hexdigest()[:8], 16)
    chosen_id = keys[digest % len(keys)]
    scenario = scenarios[chosen_id]
    opening = int(scenario["opening_price"])
    step = int(scenario.get("step", 100))
    # Derive an ambitious public daily target purely from opening_price (never limit)
    offset = max(step * 2, round_to_step(opening * 0.20, step))
    target = (opening + offset) if scenario["direction"] == "earn_more" else max(step, opening - offset)
    return {
        "date": day_key,
        "scenario_id": chosen_id,
        "target_price": target,
    }

