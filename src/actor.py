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


_LANGUAGE_RULES = {
    "hi-IN": "Write Hindi words in Devanagari and English words in English.",
    "en-IN": "Write in crisp, natural Indian English.",
    "ta-IN": "Write in natural Tamil script (English product/price words allowed).",
    "te-IN": "Write in natural Telugu script (English product/price words allowed).",
    "kn-IN": "Write in natural Kannada script (English product/price words allowed).",
    "ml-IN": "Write in natural Malayalam script (English product/price words allowed).",
    "bn-IN": "Write in natural Bengali script (English product/price words allowed).",
    "mr-IN": "Write in natural Marathi Devanagari script (English product/price words allowed).",
    "gu-IN": "Write in natural Gujarati script (English product/price words allowed).",
    "pa-IN": "Write in natural Punjabi Gurmukhi script (English product/price words allowed).",
    "od-IN": "Write in natural Odia script (English product/price words allowed).",
}


def _fallback_line(scenario: dict, price: int, state: dict | None = None) -> str:
    gender = _seller_gender(scenario)
    status = (state or {}).get("status", "playing")
    lang = scenario.get("language_code", "hi-IN")
    if lang != "hi-IN":
        if scenario.get("direction") == "earn_more":
            if status == "deal":
                return f"Great, we can lock the offer at ₹{price}."
            if status == "no_deal":
                return f"Sorry, we cannot go beyond ₹{price}."
            return f"We can offer ₹{price}."
        if status == "deal":
            return f"Alright, deal closed at ₹{price}."
        if status == "no_deal":
            return f"Sorry, ₹{price} is my final price."
        return f"I can do ₹{price}."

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

    if re.search(r"(?:\bdedh|डेढ़)\s*(?:sau\b|सौ)", lowered):
        return 150
    if re.search(r"(?:\bdedh|डेढ़)\s*(?:lakh\b|लाख)", lowered):
        return 150000
    if re.search(r"(?:\bdedh\b|डेढ़)", lowered):
        bare = not re.search(r"hazaar|hajar|thousand|हज़ार|हजार", lowered)
        return 150 if bare and 0 < current_price < 500 else 1500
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


REASON_KEYWORDS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("competitor", ("competitor", "another shop", "other shop", "another place", "other place", "quoted", "cheaper", "market rate", "competing")),
    ("defect", ("defect", "scratch", "dent", "damage", "broken", "issue")),
    ("budget", ("budget", "tight", "afford", "cash", "student")),
    ("loyalty", ("loyalty", "loyal", "regular", "come back", "years", "long-term", "experience", "skills")),
    ("bulk", ("bulk", "multiple", "extra", "bundle", "add more")),
)


def parse_local_move(text: str, current_price: int = 0, use_api: bool = False) -> dict:
    lowered = text.lower()
    offer = extract_offer(text, current_price, use_api=use_api)
    wants_accept = any(word in lowered for word in ("accept", "deal", "done"))
    if offer is not None and current_price and offer != current_price:
        wants_accept = False
    detected_reason = next(
        (
            reason
            for reason, words in REASON_KEYWORDS
            if any(word in lowered for word in words)
        ),
        None,
    )
    return {
        "offer": offer,
        "reason": detected_reason,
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

    lang_code = scenario.get("language_code", "hi-IN")
    lang_rule = _LANGUAGE_RULES.get(lang_code, _LANGUAGE_RULES["hi-IN"])
    tone = scenario.get("tone", state.get("mood", "friendly"))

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
                    f"({scenario.get('direction', 'pay_less')}, tone: {tone}). {gender_rule} {status_rule} "
                    f"State the exact price {price} in digits in one or two short sentences. "
                    f"{lang_rule} Do not mention any secret limit or any other number."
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
    # Numbers that belong to the item's own name ("MacBook Air M2") are not prices.
    name = f"{scenario.get('item', '')} {scenario.get('title', '')}".replace(",", "")
    named = {int(number) for number in re.findall(r"\d+", name)}
    values = {int(number) for number in numbers}
    if price not in values or values - named - {price}:
        return _fallback_line(scenario, price, state)
    return line


def coach_mistake(
    scenario: Mapping,
    prev_state: Mapping,
    next_state: Mapping,
    move: Mapping,
    player_text: str = "",
    intervening: bool = False,
) -> dict | None:
    """Return immediate coaching feedback when a move hurts leverage; never reads secret limit."""
    accepted_opening = (
        bool(move.get("accept"))
        and int(prev_state.get("turn", 0)) == 0
        and int(next_state.get("price", 0)) == int(scenario.get("opening_price", 0))
    )
    if move.get("accept") and not accepted_opening:
        return None

    prev_patience = int(prev_state.get("patience", 100))
    cur_patience = int(next_state.get("patience", prev_patience))
    drop = max(0, prev_patience - cur_patience)
    prev_reasons = set(prev_state.get("used_reasons") or [])
    used_reasons = set(next_state.get("used_reasons") or [])
    reason = move.get("reason")
    is_earn_more = scenario.get("direction") == "earn_more"
    step = int(scenario.get("step", 100))
    cur_price = int(next_state.get("price", scenario.get("opening_price", 1000)))
    base_price = int(prev_state.get("price", cur_price)) if (intervening or accepted_opening) else cur_price
    if is_earn_more:
        next_anchor = min(int(round((base_price * 1.25) / step) * step), base_price + step * 3)
        next_anchor = max(base_price + step, next_anchor)
    else:
        floor_price = max(step, int(round((base_price * 0.78) / step) * step))
        next_anchor = max(floor_price, base_price - step * 3)
        if next_anchor >= base_price:
            next_anchor = max(step, base_price - step)

    mistake_type: str | None = None
    title = ""
    why_weak = ""

    if accepted_opening:
        mistake_type = "accepted_opening"
        title = "Accepted opening quote immediately"
        why_weak = "You accepted the very first price before asking for any concession."
    elif move.get("rude"):
        mistake_type = "rude"
        title = "Tone hurt your leverage (-30 patience)"
        why_weak = "Rude or dismissive words drop patience by 30 without moving the price."
    elif drop >= 25 or (next_state.get("mood") == "annoyed" and not move.get("rude") and drop > 0):
        mistake_type = "extreme_offer"
        title = "Offer jumped too far (-25 patience)"
        why_weak = "An extreme jump annoys the counterparty and stalls any concession."
    elif move.get("walk_away") and next_state.get("status") == "no_deal":
        mistake_type = "fatal_walk_away"
        title = "Walk-away ended the round"
        why_weak = "Walking away a second time or below 40% patience closes with no deal."
    elif reason and reason not in ("none", "") and reason in prev_reasons:
        mistake_type = "repeated_reason"
        title = f"Repeated '{reason}' tactic (-10 patience)"
        why_weak = f"Repeating {reason} a second time costs 10 patience and gives zero discount."
    elif (
        not move.get("walk_away")
        and reason in (None, "none", "")
        and next_state.get("offer") is not None
    ):
        mistake_type = "no_reason"
        title = "Offer had no reason (-5 patience)"
        why_weak = "A bare number without a reason moves the price less and costs patience."
    elif (
        not move.get("walk_away")
        and reason in (None, "none", "")
        and next_state.get("offer") is None
        and cur_price == int(prev_state.get("price", cur_price))
        and next_state.get("status") == "playing"
    ):
        mistake_type = "stalled_turn"
        title = "Turn stalled without a clear offer"
        why_weak = "Repeating their price or replying without a reason and number stalls momentum."

    if mistake_type is None:
        return None

    item = str(scenario.get("item") or "this")
    if is_earn_more:
        say_instead = (
            f"Based on market rates for {item} and my experience, ₹{next_anchor:,} feels fair."
        )
    else:
        unused = [r for r in ("competitor", "budget", "loyalty", "defect", "bulk") if r not in used_reasons]
        pick = unused[0] if unused else "budget"
        if pick == "competitor":
            say_instead = f"Another place quoted less for {item}. If we do ₹{next_anchor:,}, I can confirm now."
        elif pick == "budget":
            say_instead = f"My budget for {item} is tight right now. Can we settle at ₹{next_anchor:,}?"
        elif pick == "loyalty":
            say_instead = f"I come back regularly for {item}. Help me out at ₹{next_anchor:,} and it's done."
        elif pick == "defect":
            say_instead = f"I noticed a small issue on {item}. Considering that, ₹{next_anchor:,} is fair."
        else:
            say_instead = f"If I add more with {item}, could we close at ₹{next_anchor:,}?"

    spoken_text = (
        f"Hold on! {why_weak} Try saying: {say_instead}"
        if intervening
        else f"{why_weak} Next time try: {say_instead}"
    )
    return {
        "turn": int(next_state.get("turn", 0)),
        "mistake_type": mistake_type,
        "title": title,
        "why_weak": why_weak,
        "say_instead": say_instead,
        "spoken_text": spoken_text,
        "player_text": player_text,
    }


def _pick_weakest_turn(
    history: list[dict], scenario: Mapping | None = None
) -> tuple[int, dict, str] | None:
    if not history:
        return None
    best_idx = 0
    best_score = -1
    best_reason = "Bare counter-offers move the price slower than tying your offer to a concrete reason."
    prev_patience = 100
    seen_reasons: set[str] = set()
    opening_price = int(scenario.get("opening_price", 0)) if scenario else 0

    for idx, item in enumerate(history):
        move = item.get("move") or {}
        cur_patience = int(item.get("state", {}).get("patience", prev_patience))
        drop = max(0, prev_patience - cur_patience)
        prev_patience = cur_patience
        reason = move.get("reason")
        item_price = int(item.get("state", {}).get("price", 0))

        score = 0
        why = best_reason
        if move.get("rude"):
            score = 100
            why = "Rude or dismissive language drops seller patience by 30 points without moving the price."
        elif drop >= 25:
            score = 85
            why = "Extreme anchor offers annoy the counterparty (-25 patience) without earning a concession."
        elif idx == 0 and move.get("accept") and opening_price and item_price == opening_price:
            score = 80
            why = "Accepting the very first quote leaves all possible concessions on the table."
        elif reason and reason in seen_reasons:
            score = 70
            why = f"Repeating '{reason}' a second time only costs patience (-10) and gives zero price movement."
        elif move.get("walk_away") and item.get("state", {}).get("status") == "no_deal":
            score = 60
            why = "Walking away a second time (or at low patience) ends the negotiation without a deal."
        elif (
            not reason
            and item.get("state", {}).get("offer", move.get("offer")) is not None
            and not move.get("accept")
        ):
            score = 40
            why = "An offer without a clear reason moves the price only 15% and costs patience."
        elif idx == len(history) - 1 and item.get("state", {}).get("status") == "no_deal":
            score = 50
            why = "The round ended before locking in a compromise near your target."

        if reason:
            seen_reasons.add(reason)
        if score > best_score:
            best_score = score
            best_idx = idx
            best_reason = why

    if best_score == 0:
        best_reason = "No clear mistake in this round. To push further, name a number along with your reason."
    return best_idx + 1, history[best_idx], best_reason


def build_takeaway_card(scenario: dict, state: dict, target_price: int | None = None) -> dict:
    opening = int(scenario["opening_price"])
    step = int(scenario.get("step", 100))
    is_earn_more = scenario.get("direction") == "earn_more"
    item = str(scenario.get("item") or "this item")

    if is_earn_more:
        opening_anchor = opening + step * 4
        walk_away = int(target_price) if target_price else max(int(state.get("price", opening)), opening + step * 2)
        opening_anchor = max(opening_anchor, walk_away + step)
        reasons = [
            f"Benchmark competing compensation for {item} before quoting.",
            "Highlight measurable extra scope or skills you bring from day one.",
        ]
    else:
        opening_anchor = max(step, int(round((opening * 0.78) / step) * step))
        walk_away = (
            int(target_price)
            if target_price
            else max(step, min(int(state.get("price", opening)), opening - step * 2))
        )
        opening_anchor = max(step, min(opening_anchor, walk_away - step))
        reasons = [
            f"Cite a comparable local/online quote for {item}.",
            "Pair a firm budget cap with immediate payment or repeat business.",
        ]
    return {
        "title": scenario["title"],
        "seller_name": scenario["seller_name"],
        "opening_offer": opening_anchor,
        "reasons": reasons,
        "walk_away_price": walk_away,
    }


def coach_round(scenario: dict, state: dict, history: list[dict], mock: bool = False) -> dict:
    picked = _pick_weakest_turn(history, scenario=scenario)
    if not picked:
        return {
            "turn": 0,
            "weakest_quote": "",
            "why_weak": "No moves played yet.",
            "say_instead": "Open with a polite reason and a clear target number.",
        }

    turn_num, item, fallback_why = picked
    quote = str(item.get("player_text") or "")
    is_earn_more = scenario.get("direction") == "earn_more"
    sample_anchor = (
        int(scenario["opening_price"]) + int(scenario.get("step", 100)) * 2
        if is_earn_more
        else max(int(scenario.get("step", 100)), int(scenario["opening_price"]) - int(scenario.get("step", 100)) * 3)
    )
    # Never suggest a worse price than the player already reached.
    step = int(scenario.get("step", 100))
    reached = int(state.get("price", sample_anchor))
    sample_anchor = (
        max(sample_anchor, reached + step) if is_earn_more else max(step, min(sample_anchor, reached - step))
    )
    fallback_suggestion = (
        f"Based on market rates for {scenario['item']} and the value I bring, ₹{sample_anchor:,} feels fair. Can we work toward that?"
        if is_earn_more
        else f"Another place quoted less for {scenario['item']}, and my budget is tight; if we can do ₹{sample_anchor:,}, I'll close right now."
    )

    if mock:
        return {
            "turn": turn_num,
            "weakest_quote": quote,
            "why_weak": fallback_why,
            "say_instead": fallback_suggestion,
        }

    try:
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
                        "You are a concise real-life negotiation coach. Given the player's weakest line, "
                        "return JSON only: {\"why_weak\": \"one short sentence\", \"say_instead\": \"one natural line the player can actually say in real life\"}. "
                        "Do not mention game mechanics or any secret limit."
                    ),
                },
                {
                    "role": "user",
                    "content": (
                        f"Scenario: {scenario['title']} ({scenario['item']}, {scenario['direction']}). "
                        f"Weakest line (Turn {turn_num}): \"{quote}\". "
                        f"Issue observed: {fallback_why}. Final status: {state.get('status')}."
                    ),
                },
            ],
            temperature=0.4,
            max_tokens=140,
        )
        log_cost({
            "timestamp": datetime.now().isoformat(timespec="seconds"),
            "use": "chat:sarvam-105b-coach",
            "estimated_credits": credits,
        })
        payload = json.loads(_strip_code_fences(response.choices[0].message.content))
        return {
            "turn": turn_num,
            "weakest_quote": quote,
            "why_weak": str(payload.get("why_weak") or fallback_why),
            "say_instead": str(payload.get("say_instead") or fallback_suggestion),
        }
    except CreditLimitError:
        raise
    except Exception:
        return {
            "turn": turn_num,
            "weakest_quote": quote,
            "why_weak": fallback_why,
            "say_instead": fallback_suggestion,
        }
