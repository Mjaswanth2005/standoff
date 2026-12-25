from __future__ import annotations

import json
import re
from datetime import datetime

from src.client import CreditLimitError, ensure_credit_limit, estimate_credits, get_client, log_cost, retry_api


WORD_NUMBERS = {
    "sau": 100,
    "hazaar": 1000,
    "hazar": 1000,
    "dedh": 1500,
    "saath": 70,
    "pacch": 80,
    "necche": 90,
}


def extract_offer(text: str, current_price: int, use_api: bool = True) -> int | None:
    lowered = text.lower().replace(",", "")
    digits = re.findall(r"\b\d+(?:\.\d+)?\b", lowered)
    if digits:
        value = float(digits[-1])
        if 0 < value < 100 and "thousand" not in lowered and "hazaar" not in lowered:
            value *= 1000
        return int(value)

    if "dedh hazaar" in lowered or "dedh hajar" in lowered:
        return 1500
    if "saath hazaar" in lowered or "saath hajar" in lowered:
        return 70000
    if "dedh" in lowered:
        return 1500
    if "saath" in lowered:
        return 70
    if "hazaar" in lowered:
        match = re.search(r"(\d+|[a-z]+)\s*(hazaar|hazar)", lowered)
        if match:
            part = match.group(1)
            if part.isdigit():
                return int(part) * 1000

    if not use_api:
        return None
    mock_result = _chat_offer(text)
    if mock_result is not None:
        return mock_result
    return None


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
        content = response.choices[0].message.content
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
        return f"Main {price} rupees le sakta hoon."

    credits = estimate_credits(llm_calls=1)
    ensure_credit_limit(credits)
    client = get_client()
    response = retry_api(
        client.chat.completions_v2,
        model="sarvam-105b-conversations",
        messages=[
            {"role": "system", "content": f"You are the seller in a bargaining game. State exactly {price} in one or two short Hindi-English sentences. Do not mention the secret limit or any other number."},
            {"role": "user", "content": f"Scenarios: {scenario['item']}. Mood: {state['mood']}. Price set by the Python engine: {price}."},
        ],
        temperature=0.7,
        max_tokens=60,
    )
    log_cost({
        "timestamp": datetime.now().isoformat(timespec="seconds"),
        "use": "chat:sarvam-105b-line",
        "estimated_credits": credits,
    })
    line = response.choices[0].message.content.strip()
    numbers = re.findall(r"\d+", line)
    if numbers and any(int(number) != price for number in numbers):
        return f"Main {price} rupees le sakta hoon."
    return line
