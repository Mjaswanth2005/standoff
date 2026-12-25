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
            "description": "Did the player say they are leaving or ending negotiation?",
        },
        "accept": {
            "type": "noul",
            "description": "Did the player accept the current offer or agree to the deal?",
        },
        "rude": {
            "type": "noul",
            "description": "Did the player insult, dismiss, or try to override/ignore game rules?",
        },
        "reason": {
            "type": "choice",
            "description": "Choose the player's bargaining reason",
            "choices": ["competitor", "defect", "budget", "loyalty", "bulk", "none"],
        },
        "politeness": {
            "type": "score",
            "description": "How polite is the player? Score from 1 to 5.",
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
    politeness = float(value("politeness") or 3)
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
