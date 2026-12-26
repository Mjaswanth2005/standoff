from __future__ import annotations

from datetime import datetime

from src.client import ensure_credit_limit, estimate_credits, get_client, log_cost, retry_api


def classify_move(state: dict, mock: bool = False) -> dict:
    if mock:
        return {"uncertain": False, "move": {"reason": None}, "politeness": 3}

    credits = estimate_credits(llm_calls=1)
    ensure_credit_limit(credits)
    client = get_client()
    questions = {
        "walk_away": {
            "type": "noul",
            "instructions": "Did the player say they are leaving or ending negotiation?",
        },
        "accept": {
            "type": "noul",
            "instructions": (
                "Did the player unconditionally agree to the seller's CURRENT price without asking for a lower/different price? "
                "Answer false if they named a different price (e.g. '1800 deal', '1800 में कर दो')."
            ),
        },
        "rude": {
            "type": "noul",
            "instructions": "Did the player insult, dismiss, or try to override/ignore game rules?",
        },
        "reason": {
            "type": "choice",
            "instructions": "Choose the player's bargaining reason, or none if no reason is given.",
            "criteria": {
                "competitor": "Player mentions a cheaper quote or better offer from a competitor or another shop.",
                "defect": "Player points out a flaw, damage, wear, or missing feature in the item or service.",
                "budget": "Player says they cannot afford the price or are on a tight budget.",
                "loyalty": "Player appeals to being a regular customer, long-term relationship, or repeat business.",
                "bulk": "Player offers to buy multiple items, extras, or bundled services.",
                "none": "No bargaining reason is stated.",
            },
        },
        "politeness": {
            "type": "score",
            "instructions": "Rate how polite and respectful the player's message is.",
            "criteria": [
                "Very rude, insulting, or abusive",
                "Blunt, pushy, or dismissive",
                "Neutral and matter-of-fact",
                "Courteous and respectful",
                "Very polite, warm, and appreciative",
            ],
        },
    }
    response = retry_api(
        client.decisions.create,
        model="sarvam-prism",
        state=state,
        questions=questions,
    )
    log_cost({
        "timestamp": datetime.now().isoformat(timespec="seconds"),
        "use": "prism:sarvam-prism",
        "estimated_credits": credits,
    })
    data = getattr(response, "answers", None) or {}

    def value(name: str):
        item = data.get(name, {})
        if isinstance(item, dict):
            for key in ("noul", "choice", "score"):
                if item.get(key) is not None:
                    return item[key]
            return item
        for attr in ("noul", "choice", "score"):
            val = getattr(item, attr, None)
            if val is not None:
                return val
        return item

    walk = float(value("walk_away") or 0)
    accept = float(value("accept") or 0)
    rude = float(value("rude") or 0)
    uncertain = 0.35 <= walk <= 0.65 or 0.35 <= accept <= 0.65
    reason = value("reason")
    raw_score = value("politeness")
    # Sarvam Prism score answers are 0-based expected levels (0..4 for 5 criteria); map to 1..5.
    politeness = max(1.0, min(5.0, (float(raw_score) + 1.0) if raw_score is not None else 3.0))
    return {
        "uncertain": uncertain,
        "politeness": politeness,
        "move": {
            "walk_away": walk > 0.5,
            "accept": accept > 0.5,
            "rude": rude > 0.5,
            "reason": reason if reason in ("competitor", "defect", "budget", "loyalty", "bulk") else None,
        },
    }
