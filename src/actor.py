from __future__ import annotations

import json
import re
from datetime import datetime

from src.client import CreditLimitError, ensure_credit_limit, estimate_credits, get_client, log_cost, retry_api


def _fallback_line(scenario: dict, price: int) -> str:
    if scenario.get("direction") == "earn_more":
        return f"हम {price} rupees दे सकते हैं।"
    return f"मैं {price} rupees ले सकता हूँ।"


def extract_offer(text: str, current_price: int, use_api: bool = True) -> int | None:
    lowered = text.lower().replace(",", "")

    if "dedh hazaar" in lowered or "dedh hajar" in lowered or "dedh" in lowered:
        return 1500
    if "saath hazaar" in lowered or "saath hajar" in lowered:
        return 60000

    hazaar_match = re.search(r"\b(\d+(?:\.\d+)?)\s*(?:hazaar|hajar|thousand|k)\b", lowered)
    if hazaar_match:
        return int(float(hazaar_match.group(1)) * 1000)

    digits = re.findall(r"\b\d+(?:\.\d+)?\b", lowered)
    if digits:
        value = float(digits[-1])
        if 0 < value < 100 and current_price >= 500 and not any(
            w in lowered for w in ("sau", "rupee", "rupees", "rs", "₹")
        ):
            value *= 1000
        return int(value)

    word_map = {
        "saath": 60,
        "sattar": 70,
        "assi": 80,
        "nabbe": 90,
        "sau": 100,
    }
    for word, val in word_map.items():
        if re.search(rf"\b{word}\b", lowered):
            return val

    if not use_api:
        return None
    return _chat_offer(text)


def parse_local_move(text: str, current_price: int = 0, use_api: bool = False) -> dict:
    lowered = text.lower()
    return {
        "offer": extract_offer(text, current_price, use_api=use_api),
        "reason": next(
            (
                reason
                for reason in ("competitor", "defect", "budget", "loyalty", "bulk")
                if reason in lowered
            ),
            None,
        ),
        "walk_away": any(word in lowered for word in ("walk away", "walk", "leaving", "bye")),
        "accept": any(word in lowered for word in ("accept", "deal", "done")),
        "rude": any(word in lowered for word in ("stupid", "idiot", "ignore")),
    }


def _strip_code_fences(content: str) -> str:
    stripped = content.strip()
    if stripped.startswith("```"):
        stripped = re.sub(r"^```(?:json)?\s*", "", stripped)
        stripped = re.sub(r"\s*```$", "", stripped)
    return stripped.strip()


def _chat_offer(text: str) -> int | None:
    credits = estimate_credits(llm_calls=1)
    ensure_credit_limit(credits)
    try:
        client = get_client()
        response = retry_api(
            client.chat.completions_v2,
            model="sarvam-105b-conversations",
            messages=[
                {"role": "system", "content": "Extract only the bargaining offer as JSON. Return {\"offer\": number or null}. Digits or spoken Indian numbers are allowed."},
                {"role": "user", "content": text},
            ],
            temperature=0,
            max_tokens=50,
        )
        log_cost({
            "timestamp": datetime.now().isoformat(timespec="seconds"),
            "use": "chat:sarvam-105b-offer",
            "estimated_credits": credits,
        })
        content = _strip_code_fences(response.choices[0].message.content)
        payload = json.loads(content)
        value = payload.get("offer")
        return int(value) if value is not None and int(value) > 0 else None
    except CreditLimitError:
        raise
    except Exception:
        return None


def write_line(scenario: dict, state: dict, mock: bool = False) -> str:
    price = int(state["price"])
    if mock:
        return _fallback_line(scenario, price)

    credits = estimate_credits(llm_calls=1)
    ensure_credit_limit(credits)
    client = get_client()
    response = retry_api(
        client.chat.completions_v2,
        model="sarvam-105b-conversations",
        messages=[
            {
                "role": "system",
                "content": (
                    f"You are the {scenario.get('seller_name', 'seller')} in a bargaining game "
                    f"({scenario.get('direction', 'pay_less')}). State the exact price {price} in digits "
                    "in one or two short sentences. Write Hindi words in Devanagari and English words in English. "
                    "Do not mention any secret limit or any other number."
                ),
            },
            {
                "role": "user",
                "content": f"Item: {scenario['item']}. Mood: {state['mood']}. Price set by the Python engine: {price}.",
            },
        ],
        temperature=0.7,
        max_tokens=80,
    )
    log_cost({
        "timestamp": datetime.now().isoformat(timespec="seconds"),
        "use": "chat:sarvam-105b-line",
        "estimated_credits": credits,
    })
    line = response.choices[0].message.content.strip()
    numbers = re.findall(r"\d+", line.replace(",", ""))
    if not numbers or any(int(number) != price for number in numbers):
        return _fallback_line(scenario, price)
    return line
