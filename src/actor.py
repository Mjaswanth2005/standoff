from __future__ import annotations

import json
import os
import re
from datetime import datetime

from src.client import CreditLimitError, ensure_credit_limit, estimate_credits, get_client, log_cost, retry_api


FEMALE_SPEAKERS = {
    "aarti", "aditi", "amelia", "anagha", "anushka", "aparna", "arya", "barsha",
    "bindu", "chaitra", "chandrika", "chhavi", "hamsa", "harika", "ipsita",
    "ishita", "jyotirmayee", "kangkana", "kavitha", "kavya", "lavanya", "manisha",
    "meenakshi", "mouchumi", "mounika", "mrunal", "neha", "niharika", "nila",
    "nimisha", "nupur", "payal", "pooja", "priya", "rashmita", "ritu", "roopa",
    "rupali", "sahana", "sanchita", "sarika", "shabana", "shalini", "shilpa",
    "shreya", "shruti", "simran", "snigdha", "sophia", "soumya", "spoorthi",
    "sravani", "subhashree", "suchitra", "suhani", "suman", "tanya", "thenmozhi",
    "vandana", "vidya", "zarina",
}


def _seller_gender(scenario: dict) -> str:
    speaker = os.getenv("BULBUL_PRO_SPEAKER") or scenario.get("speaker", "")
    prefix = speaker.split("_")[0].lower()
    if prefix in FEMALE_SPEAKERS:
        return "female"
    if scenario.get("seller_gender") in ("female", "male"):
        return scenario["seller_gender"]
    return "male"


def _fallback_line(scenario: dict, price: int, state: dict | None = None) -> str:
    gender = _seller_gender(scenario)
    status = (state or {}).get("status", "playing")
    if scenario.get("direction") == "earn_more":
        if status == "deal":
            return f"बहुत बढ़िया, {price} rupees पर deal पक्की।"
        if status == "no_deal":
            return f"माफ़ कीजिये, {price} rupees से आगे नहीं बढ़ सकते।"
        return f"हम {price} rupees दे सकते हैं।"
    verb = "सकती हूँ" if gender == "female" else "सकता हूँ"
    if status == "deal":
        return f"ठीक है, {price} rupees में deal पक्की।"
    if status == "no_deal":
        return f"माफ़ कीजिये, {price} rupees से कम नहीं हो पाएगा।"
    return f"मैं {price} rupees ले {verb}।"


_NON_PRICE_UNITS = (
    "saal", "साल", "year", "years", "yr", "yrs", "month", "months", "mahine", "महीने",
    "day", "days", "din", "दिन", "min", "mins", "minute", "minutes", "km", "star", "stars",
    "people", "log", "लोग", "bar", "baar", "बार", "time", "times",
)


def extract_offer(text: str, current_price: int, use_api: bool = True) -> int | None:
    lowered = text.lower().replace(",", "")

    if "dedh hazaar" in lowered or "dedh hajar" in lowered or "dedh" in lowered:
        return 1500
    if "saath hazaar" in lowered or "saath hajar" in lowered:
        return 60000

    hazaar_match = re.search(r"\b(\d+(?:\.\d+)?)\s*(?:hazaar|hajar|thousand|k)\b", lowered)
    if hazaar_match:
        return int(float(hazaar_match.group(1)) * 1000)

    # Strip non-price counts like "5 साल" or "5 years" before scanning digits
    cleaned = re.sub(
        rf"\b\d+(?:\.\d+)?\s*(?:{'|'.join(_NON_PRICE_UNITS)})\b",
        " ",
        lowered,
    )
    digits = re.findall(r"\b\d+(?:\.\d+)?\b", cleaned)
    if len(digits) == 1:
        value = float(digits[0])
        # Small bare numbers (< 100) on big-ticket items may be counts or shorthand ("2" for 2000): ask 105B when live
        if 0 < value < 100 and current_price >= 500 and not any(
            w in cleaned for w in ("sau", "rupee", "rupees", "rs", "₹")
        ):
            if use_api:
                return _chat_offer(text, current_price)
            return None
        return int(value)
    if len(digits) > 1:
        if use_api:
            return _chat_offer(text, current_price)
        for d in digits:
            val = int(float(d))
            if val != current_price:
                return val
        return int(float(digits[0]))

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
    return _chat_offer(text, current_price)


def parse_local_move(text: str, current_price: int = 0, use_api: bool = False) -> dict:
    lowered = text.lower()
    offer = extract_offer(text, current_price, use_api=use_api)
    wants_accept = any(word in lowered for word in ("accept", "deal", "done"))
    if offer is not None and current_price and offer != current_price:
        wants_accept = False
    return {
        "offer": offer,
        "reason": next(
            (
                reason
                for reason in ("competitor", "defect", "budget", "loyalty", "bulk")
                if reason in lowered
            ),
            None,
        ),
        "walk_away": any(word in lowered for word in ("walk away", "walk", "leaving", "bye")),
        "accept": wants_accept,
        "rude": any(word in lowered for word in ("stupid", "idiot", "ignore")),
    }


def _strip_code_fences(content: str) -> str:
    stripped = content.strip()
    if stripped.startswith("```"):
        stripped = re.sub(r"^```(?:json)?\s*", "", stripped)
        stripped = re.sub(r"\s*```$", "", stripped)
    return stripped.strip()


def _chat_offer(text: str, current_price: int = 0) -> int | None:
    credits = estimate_credits(llm_calls=1)
    ensure_credit_limit(credits)
    try:
        client = get_client()
        response = retry_api(
            client.chat.completions_v2,
            model="sarvam-105b-conversations",
            messages=[
                {
                    "role": "system",
                    "content": (
                        "Extract ONLY the player's proposed counter-offer price as JSON: {\"offer\": number or null}. "
                        f"The seller's current quoted price is {current_price}. If the player merely cites {current_price} "
                        "(e.g., 'you said 2400, do 1800'), return the player's proposed price (1800), NOT the seller's quote. "
                        "Return null for non-price numbers like years/duration/counts ('5 years customer')."
                    ),
                },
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


def write_line(
    scenario: dict,
    state: dict,
    mock: bool = False,
    player_said: str = "",
    move: dict | None = None,
) -> str:
    price = int(state["price"])
    if mock:
        return _fallback_line(scenario, price, state)

    gender = _seller_gender(scenario)
    gender_rule = (
        "Speak as a female speaker using feminine Hindi verb forms (e.g. 'सकती हूँ', 'करूँगी')."
        if gender == "female"
        else "Speak as a male speaker using masculine Hindi verb forms (e.g. 'सकता हूँ', 'करूँगा')."
    )
    status = state.get("status", "playing")
    status_rule = (
        "Confirm the deal in natural everyday Hindi-English at the exact final price (never echo prompt words like 'warmly confirm')."
        if status == "deal"
        else "Politely end the negotiation without a deal while stating your final price."
        if status == "no_deal"
        else "Answer what the player just said (their reason, offer, or walk-away) directly."
    )
    tactic_parts = []
    if move:
        if move.get("rude"):
            tactic_parts.append("rude")
        if move.get("accept"):
            tactic_parts.append("accept")
        if move.get("walk_away"):
            tactic_parts.append("walk_away")
        if move.get("reason"):
            tactic_parts.append(f"reason={move['reason']}")
        if move.get("offer") is not None:
            tactic_parts.append(f"offer={move['offer']}")
    tactic_summary = ", ".join(tactic_parts) if tactic_parts else "counter"
    heard = player_said.strip()[:300] or "(no player text)"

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
                    f"({scenario.get('direction', 'pay_less')}). {gender_rule} {status_rule} "
                    f"State the exact price {price} in digits in one or two short sentences. "
                    "Write Hindi words in Devanagari and English words in English. "
                    "Do not mention any secret limit or any other number."
                ),
            },
            {
                "role": "user",
                "content": (
                    f"Item: {scenario['item']}. Mood: {state['mood']}. Status: {status}. "
                    f"Player said: \"{heard}\". Detected move: {tactic_summary}. "
                    f"Price set by the Python engine: {price}."
                ),
            },
        ],
        temperature=0.7,
        max_tokens=90,
    )
    log_cost({
        "timestamp": datetime.now().isoformat(timespec="seconds"),
        "use": "chat:sarvam-105b-line",
        "estimated_credits": credits,
    })
    line = response.choices[0].message.content.strip()
    numbers = re.findall(r"\d+", line.replace(",", ""))
    if not numbers or any(int(number) != price for number in numbers):
        return _fallback_line(scenario, price, state)
    return line
