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


_TRICK_LINES = {
    "last_piece": (
        "आखिरी piece बचा है — अभी decide कीजिये।",
        "Last piece left — confirm soon before it goes.",
    ),
    "another_buyer": (
        "एक और customer इसी rate पर तैयार है।",
        "Another buyer is ready to close at this rate.",
    ),
    "budget_freeze": (
        "इस quarter का budget यहीं तक capped है।",
        "Our budget cap for this quarter is fixed here.",
    ),
    "other_candidate": (
        "एक और candidate इसी package पर ready है।",
        "Another shortlisted candidate is ready at this package.",
    ),
}


_TONE_INSTRUCTIONS = {
    "friendly": "Be warm, welcoming, and approachable in your phrasing.",
    "polite": "Be extra courteous, respectful, and formal ('जी', 'please').",
    "firm": "Be direct, matter-of-fact, and firm about holding your margin.",
    "skeptical": "Sound doubtful and questioning; ask the buyer to justify the price.",
    "impatient": "Sound hurried, brisk, and slightly irritated at delays.",
}


def _fallback_line(scenario: dict, price: int, state: dict | None = None) -> str:
    gender = _seller_gender(scenario)
    status = (state or {}).get("status", "playing")
    lang = scenario.get("language_code", "hi-IN")
    tone = str(scenario.get("tone") or "").lower()
    active_trick = (state or {}).get("active_trick") if status == "playing" else None
    granted_term = (state or {}).get("granted_term") if status == "playing" else None
    is_hi = lang == "hi-IN"

    if not is_hi:
        if scenario.get("direction") == "earn_more":
            if status == "deal":
                return f"Great, we can lock the offer at ₹{price}."
            if status == "no_deal":
                return f"Sorry, we cannot go beyond ₹{price}."
            tone_map = {
                "friendly": f"Happy to work with you — we can offer ₹{price}.",
                "polite": f"Thank you for sharing; kindly consider ₹{price}.",
                "firm": f"Our firm offer stands at ₹{price}.",
                "skeptical": f"I'm not fully convinced yet, so we're at ₹{price}.",
                "impatient": f"Let's decide quickly — ₹{price} is what we can offer.",
            }
            base = tone_map.get(tone, f"We can offer ₹{price}.")
        elif status == "deal":
            return f"Alright, deal closed at ₹{price}."
        elif status == "no_deal":
            return f"Sorry, ₹{price} is my final price."
        else:
            tone_map = {
                "friendly": f"For you, I can happily come down to ₹{price}.",
                "polite": f"Thank you for asking — I can respectfully do ₹{price}.",
                "firm": f"I have to stay firm at ₹{price}.",
                "skeptical": f"Hard to go lower than that — ₹{price} is already fair.",
                "impatient": f"Make it quick — ₹{price}, take it or leave it.",
            }
            base = tone_map.get(tone, f"I can do ₹{price}.")
        if granted_term:
            base = f"{base} Plus {granted_term} included."
        if active_trick and active_trick in _TRICK_LINES:
            base = f"{base} {_TRICK_LINES[active_trick][1]}"
        return base

    if scenario.get("direction") == "earn_more":
        if status == "deal":
            return f"बहुत बढ़िया, {price} rupees पर deal पक्की।"
        if status == "no_deal":
            return f"माफ़ कीजिये, {price} rupees से आगे नहीं बढ़ सकते।"
        tone_map = {
            "friendly": f"खुशी से, हम {price} rupees दे सकते हैं।",
            "polite": f"जी धन्यवाद, हम {price} rupees का offer दे सकते हैं।",
            "firm": f"हमारा तय budget {price} rupees है।",
            "skeptical": f"अभी भी थोड़ा मुश्किल है, हम {price} rupees दे सकते हैं।",
            "impatient": f"जल्दी बताएं, हम {price} rupees ही दे पाएंगे।",
        }
        base = tone_map.get(tone, f"हम {price} rupees दे सकते हैं।")
    else:
        verb = "सकती हूँ" if gender == "female" else "सकता हूँ"
        if status == "deal":
            return f"ठीक है, {price} rupees में deal पक्की।"
        if status == "no_deal":
            return f"माफ़ कीजिये, {price} rupees से कम नहीं हो पाएगा।"
        tone_map = {
            "friendly": f"चलिए आपके लिए मैं खुशी से {price} rupees ले {verb}।",
            "polite": f"जी बिल्कुल, मैं आदरपूर्वक {price} rupees ले {verb}।",
            "firm": f"मैं {price} rupees से कम नहीं, यही fix rate है।",
            "skeptical": f"इतने में मुश्किल है, फिर भी मैं {price} rupees ले {verb}।",
            "impatient": f"जल्दी बोलिए, मैं {price} rupees ले {verb}।",
        }
        base = tone_map.get(tone, f"मैं {price} rupees ले {verb}।")
    if granted_term:
        base = f"{base} {granted_term} भी शामिल कर देंगे।"
    if active_trick and active_trick in _TRICK_LINES:
        base = f"{base} {_TRICK_LINES[active_trick][0]}"
    return base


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


TERM_KEYWORDS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("warranty", ("warranty", "guarantee", "service cover", "replacement cover")),
    ("delivery", ("free delivery", "home delivery", "delivery", "shipping", "pickup")),
    ("bonus", ("joining bonus", "sign-on", "signing bonus", "relocation", "stipend")),
    ("accessories", (
        "phone case", "back cover", "screen cover", "screen guard",
        "free helmet", "with helmet", "free charger", "with charger",
        "free bag", "free cable", "accessories", "dhaniya", "mirchi",
    )),
)

_NEGATION_RE = re.compile(
    r"(?:\bno\b|\bnot\b|\bdon't\b|\bdo not\b|\bdont\b|\bwithout\b|\bskip\b|\bavoid\b|\bneither\b|\bnever\b|\bnahi\b|\bmat\b)"
)


def extract_safe_term(text: str) -> str | None:
    lowered = text.lower()
    for term, words in TERM_KEYWORDS:
        for word in words:
            idx = lowered.find(word)
            if idx == -1:
                continue
            prefix = lowered[max(0, idx - 28):idx]
            if _NEGATION_RE.search(prefix):
                continue
            return term
    return None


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
    detected_term = extract_safe_term(text)
    return {
        "offer": offer,
        "reason": detected_reason,
        "term": detected_term,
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
        if move.get("term"):
            tactic_parts.append(f"term={move['term']}")
        if move.get("offer") is not None:
            tactic_parts.append(f"offer={move['offer']}")
    tactic_summary = ", ".join(tactic_parts) if tactic_parts else "counter"
    heard = player_said.strip()[:300] or "(no player text)"
    active_trick = state.get("active_trick") or "none"
    concessions = ", ".join(state.get("concessions") or []) or "none"

    lang_code = scenario.get("language_code", "hi-IN")
    lang_rule = _LANGUAGE_RULES.get(lang_code, _LANGUAGE_RULES["hi-IN"])
    tone = str(scenario.get("tone", state.get("mood", "friendly"))).lower()
    tone_guidance = _TONE_INSTRUCTIONS.get(tone, _TONE_INSTRUCTIONS["friendly"])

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
                    f"({scenario.get('direction', 'pay_less')}, tone: {tone}). {tone_guidance} {gender_rule} {status_rule} "
                    f"If an active seller tactic is set ({active_trick}), weave it naturally into your reply without altering the price. "
                    f"State the exact price {price} in digits in one or two short sentences. "
                    f"{lang_rule} Do not mention any secret limit or any other number."
                ),
            },
            {
                "role": "user",
                "content": (
                    f"Item: {scenario['item']}. Mood: {state['mood']}. Status: {status}. "
                    f"Concessions granted: {concessions}. Player said: \"{heard}\". Detected move: {tactic_summary}. "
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


_COACH_PREFIXES = {
    "hi-IN": ("रुकिये!", "इसकी जगह बोलें:", "अगली बार बोलें:"),
    "ta-IN": ("நிறுத்துங்கள்!", "இதற்குப் பதில் சொல்லுங்கள்:", "அடுத்த முறை முயற்சிக்கவும்:"),
    "te-IN": ("ఆగండి!", "దీనికి బదులుగా ఇలా చెప్పండి:", "తరువాతసారి ఇలా ప్రయత్నించండి:"),
    "kn-IN": ("ನಿಲ್ಲಿಸಿ!", "ಇದಕ್ಕೆ ಬದಲಾಗಿ ಹೀಗೆ ಹೇಳಿ:", "ಮುಂದಿನ ಬಾರಿ ಹೀಗೆ ಪ್ರಯತ್ನಿಸಿ:"),
    "bn-IN": ("থামুন!", "এর বদলে বলুন:", "পরের বার বলুন:"),
    "mr-IN": ("थांबा!", "त्याऐवजी असे बोला:", "पुढच्या वेळी असे बोला:"),
    "gu-IN": ("રોકાઓ!", "આની જગ્યાએ બોલો:", "આગલી વખતે બોલો:"),
    "pa-IN": ("ਰੁਕੋ!", "ਇਸ ਦੀ ਥਾਂ ਕਹੋ:", "ਅਗਲੀ ਵਾਰ ਕਹੋ:"),
}


_COACH_LOCALIZED_MISTAKES = {
    "hi-IN": {
        "accepted_opening": "आपने बिना मोलभाव किए पहली ही कीमत मान ली।",
        "rude": "कठोर या गलत भाषा से सामने वाले का धैर्य 30 अंक गिर जाता है।",
        "extreme_offer": "बहुत कम या अवास्तविक दाम बोलने से सामने वाला नाराज़ हो जाता है।",
        "fatal_walk_away": "कम धैर्य में दोबारा जाने की बात कहने से डील टूट जाती है।",
        "repeated_reason": "एक ही कारण दोहराने से छूट नहीं मिलती, धैर्य कम होता है।",
        "no_reason": "बिना किसी कारण के दाम बोलने पर कम छूट मिलती है और धैर्य घटता है।",
        "stalled_turn": "सिर्फ कीमत दोहराने से बात आगे नहीं बढ़ती, एक कारण और नया दाम बताएं।",
        "say_buy": "दूसरी दुकान पर {item} कम में मिल रहा है, कृपया ₹{price} में पक्का कीजिये।",
        "say_earn": "{item} के market rate और मेरे काम के हिसाब से ₹{price} सही रहेगा।",
    },
    "ta-IN": {
        "accepted_opening": "நீங்கள் பேரம் பேசாமல் முதல் விலையையே ஒப்புக்கொண்டீர்கள்.",
        "rude": "கடுமையான வார்த்தைகள் விற்பனையாளர் பொறுமையை குறைக்கும்.",
        "extreme_offer": "மிகக் குறைந்த விலை கேட்டதால் விற்பனையாளர் எரிச்சலடைகிறார்.",
        "fatal_walk_away": "மீண்டும் வெளியேறுவதாகச் சொன்னதால் ஒப்பந்தம் முடிந்துவிடும்.",
        "repeated_reason": "ஒரே காரணத்தை மீண்டும் சொல்லாமல் புதிய காரணம் கூறுங்கள்.",
        "no_reason": "காரணம் இல்லாமல் விலை கேட்டால் தள்ளுபடி குறையும்.",
        "stalled_turn": "தெளிவான காரணத்துடன் புதிய விலையைச் சொல்லுங்கள்.",
        "say_buy": "மற்ற இடத்தில் {item} குறைவாக உள்ளது, ₹{price}க்கு முடியுமா?",
        "say_earn": "{item} சந்தை மதிப்பிற்கு ₹{price} நியாயமாக இருக்கும்.",
    },
    "te-IN": {
        "accepted_opening": "మీరు బేరం ఆడకుండా మొదటి ధరకే ఒప్పుకున్నారు.",
        "rude": "కఠినమైన మాటలు అవతలి వారి సహనాన్ని తగ్గిస్తాయి.",
        "extreme_offer": "చాలా తక్కువ ధర అడగడం వల్ల డీల్ ఆగిపోతుంది.",
        "fatal_walk_away": "రెండోసారి వెళ్లిపోతానని చెబితే డీల్ రద్దవుతుంది.",
        "repeated_reason": "అదే కారణాన్ని మళ్లీ చెప్పకండి, కొత్త కారణం చెప్పండి.",
        "no_reason": "కారణం లేకుండా ధర అడిగితే తక్కువ డిస్కౌంట్ వస్తుంది.",
        "stalled_turn": "స్పష్టమైన కారణంతో కొత్త ధర చెప్పండి.",
        "say_buy": "మరో షాప్‌లో {item} తక్కువకు ఉంది, ₹{price}కి ఇస్తారా?",
        "say_earn": "{item} మార్కెట్ రేటు ప్రకారం ₹{price} సరైనది.",
    },
    "kn-IN": {
        "accepted_opening": "ನೀವು ಚೌಕಾಸಿ ಮಾಡದೆ ಮೊದಲ ಬೆಲೆಯನ್ನೇ ಒಪ್ಪಿಕೊಂಡಿರಿ.",
        "rude": "ಕಠಿಣ ಮಾತುಗಳಿಂದ ತಾಳ್ಮೆ ಕಡಿಮೆಯಾಗುತ್ತದೆ.",
        "extreme_offer": "ತುಂಬಾ ಕಡಿಮೆ ಬೆಲೆ ಕೇಳಿದರೆ ಒಪ್ಪಂದ ಮುಂದುವರಿಯುವುದಿಲ್ಲ.",
        "fatal_walk_away": "ಎರಡನೇ ಬಾರಿ ಹೊರಡುತ್ತೇನೆ ಎಂದರೆ ಡೀಲ್ ಮುಗಿಯುತ್ತದೆ.",
        "repeated_reason": "ಒಂದೇ ಕಾರಣವನ್ನು ಮತ್ತೆ ಹೇಳಬೇಡಿ, ಹೊಸ ಕಾರಣ ನೀಡಿ.",
        "no_reason": "ಕಾರಣವಿಲ್ಲದೆ ಬೆಲೆ ಕೇಳಿದರೆ ರಿಯಾಯಿತಿ ಕಡಿಮೆಯಾಗುತ್ತದೆ.",
        "stalled_turn": "ಸರಿಯಾದ ಕಾರಣದೊಂದಿಗೆ ಹೊಸ ಬೆಲೆ ಹೇಳಿ.",
        "say_buy": "ಬೇರೆ ಕಡೆ {item} ಕಡಿಮೆ ಬೆಲೆಗೆ ಇದೆ, ₹{price}ಗೆ ಮಾಡಿಕೊಡಿ.",
        "say_earn": "{item} ಮಾರುಕಟ್ಟೆ ದರದಂತೆ ₹{price} ನ್ಯಾಯವಾಗಿದೆ.",
    },
    "bn-IN": {
        "accepted_opening": "আপনি দরদাম না করেই প্রথম দামে রাজি হয়ে গেছেন।",
        "rude": "কঠোর কথায় বিক্রেতার ধৈর্য কমে যায়।",
        "extreme_offer": "অতিরিক্ত কম দাম বলায় আলোচনা আটকে যাচ্ছে।",
        "fatal_walk_away": "দ্বিতীয়বার চলে যাওয়ার কথা বললে ডিল ভেঙে যায়।",
        "repeated_reason": "একই কারণ বারবার বলবেন না, নতুন যুক্তি দিন।",
        "no_reason": "কোনো কারণ ছাড়া দাম বললে ছাড় কম পাওয়া যায়।",
        "stalled_turn": "স্পষ্ট কারণসহ নতুন দাম বলুন।",
        "say_buy": "অন্য দোকানে {item} কম দামে পাওয়া যাচ্ছে, ₹{price}-এ দিন।",
        "say_earn": "{item}-এর বাজার দর অনুযায়ী ₹{price} ন্যায্য।",
    },
    "mr-IN": {
        "accepted_opening": "तुम्ही घासाघीस न करता पहिलीच किंमत मान्य केली.",
        "rude": "कठोर शब्दांमुळे समोरच्याचा संयम कमी होतो.",
        "extreme_offer": "खूप कमी किंमत मागितल्यामुळे समोरचा नाराज होतो.",
        "fatal_walk_away": "पुन्हा निघून जाण्याची भाषा केल्यास व्यवहार तुटतो.",
        "repeated_reason": "तेच कारण पुन्हा सांगू नका, नवीन कारण द्या.",
        "no_reason": "कारणाशिवाय किंमत मागितल्यास सवलत कमी मिळते.",
        "stalled_turn": "योग्य कारणासह नवीन किंमत सांगा.",
        "say_buy": "दुसऱ्या दुकानात {item} कमी किमतीत आहे, कृपया ₹{price} मध्ये द्या.",
        "say_earn": "{item} च्या बाजारभावानुसार ₹{price} योग्य आहेत.",
    },
    "gu-IN": {
        "accepted_opening": "તમે ભાવતાલ કર્યા વગર પહેલી જ કિંમત સ્વીકારી લીધી.",
        "rude": "કઠોર શબ્દોથી સામેવાળાની ધીરજ ઘટે છે.",
        "extreme_offer": "બહુ ઓછો ભાવ માંગવાથી વાત અટકી જાય છે.",
        "fatal_walk_away": "બીજી વાર જવાની વાત કરવાથી સોદો તૂટી જાય છે.",
        "repeated_reason": "એક જ કારણ ફરી ન કહો, નવું કારણ આપો.",
        "no_reason": "કારણ વગર ભાવ બોલવાથી ઓછી છૂટ મળે છે.",
        "stalled_turn": "સ્પષ્ટ કારણ સાથે નવો ભાવ બોલો.",
        "say_buy": "બીજી દુકાને {item} ઓછા ભાવે મળે છે, ₹{price}માં આપો.",
        "say_earn": "{item} ના બજાર ભાવ મુજબ ₹{price} યોગ્ય છે.",
    },
    "pa-IN": {
        "accepted_opening": "ਤੁਸੀਂ ਮੋਲ-ਭਾਵ ਕੀਤੇ ਬਿਨਾਂ ਪਹਿਲੀ ਕੀਮਤ ਮੰਨ ਲਈ।",
        "rude": "ਰੁੱਖੇ ਬੋਲਾਂ ਨਾਲ ਸਾਹਮਣੇ ਵਾਲੇ ਦਾ ਸਬਰ ਘਟਦਾ ਹੈ।",
        "extreme_offer": "ਬਹੁਤ ਘੱਟ ਕੀਮਤ ਬੋਲਣ ਨਾਲ ਗੱਲ ਵਿਗੜ ਸਕਦੀ ਹੈ।",
        "fatal_walk_away": "ਦੂਜੀ ਵਾਰ ਜਾਣ ਦੀ ਗੱਲ ਕਰਨ ਨਾਲ ਸੌਦਾ ਟੁੱਟ ਜਾਂਦਾ ਹੈ।",
        "repeated_reason": "ਇੱਕੋ ਕਾਰਨ ਦੁਬਾਰਾ ਨਾ ਦੱਸੋ, ਨਵਾਂ ਕਾਰਨ ਦਿਓ।",
        "no_reason": "ਬਿਨਾਂ ਕਾਰਨ ਕੀਮਤ ਦੱਸਣ ਨਾਲ ਘੱਟ ਛੂਟ ਮਿਲਦੀ ਹੈ।",
        "stalled_turn": "ਸਾਫ਼ ਕਾਰਨ ਨਾਲ ਨਵੀਂ ਕੀਮਤ ਦੱਸੋ।",
        "say_buy": "ਦੂਜੀ ਦੁਕਾਨ 'ਤੇ {item} ਘੱਟ ਰੇਟ ਵਿੱਚ ਹੈ, ₹{price} ਵਿੱਚ ਕਰ ਦਿਓ।",
        "say_earn": "{item} ਦੇ ਮਾਰਕੀਟ ਰੇਟ ਮੁਤਾਬਕ ₹{price} ਸਹੀ ਹੈ।",
    },
}


def coach_mistake(
    scenario: Mapping,
    prev_state: Mapping,
    next_state: Mapping,
    move: Mapping,
    player_text: str = "",
    intervening: bool = False,
    language_code: str = "en-IN",
    mock: bool = True,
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

    localized_pack = _COACH_LOCALIZED_MISTAKES.get(language_code)
    if localized_pack:
        why_weak = localized_pack.get(mistake_type, why_weak)
        say_instead = (
            localized_pack["say_earn"] if is_earn_more else localized_pack["say_buy"]
        ).format(item=item, price=f"{next_anchor:,}")

    if not mock and language_code != "en-IN":
        lang_rule = _LANGUAGE_RULES.get(language_code, _LANGUAGE_RULES["en-IN"])
        try:
            credits = estimate_credits(llm_calls=1)
            ensure_credit_limit(credits)
            client = get_client()
            resp = retry_api(
                client.chat.completions_v2,
                model="sarvam-105b-conversations",
                messages=[
                    {
                        "role": "system",
                        "content": (
                            "You are a concise real-time voice negotiation coach. Return JSON only: "
                            '{"why_weak": "1 short sentence", "say_instead": "1 natural counter-offer line keeping exact ₹ price"}. '
                            f"{lang_rule} Never invent a secret limit."
                        ),
                    },
                    {
                        "role": "user",
                        "content": (
                            f"Item: {item}. Player said: \"{player_text[:180]}\". "
                            f"Issue: {title}. Suggested counter price: ₹{next_anchor}."
                        ),
                    },
                ],
                temperature=0.35,
                max_tokens=130,
            )
            log_cost({
                "timestamp": datetime.now().isoformat(timespec="seconds"),
                "use": "chat:sarvam-105b-coach-live",
                "estimated_credits": credits,
            })
            payload = json.loads(_strip_code_fences(resp.choices[0].message.content))
            if payload.get("why_weak"):
                why_weak = str(payload["why_weak"])
            if payload.get("say_instead"):
                say_instead = str(payload["say_instead"])
        except CreditLimitError:
            raise
        except Exception:
            pass

    prefixes = _COACH_PREFIXES.get(language_code)
    if prefixes:
        hold, try_now, next_try = prefixes
        spoken_text = (
            f"{hold} {why_weak} {try_now} {say_instead}"
            if intervening
            else f"{why_weak} {next_try} {say_instead}"
        )
    else:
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
        "language_code": language_code,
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


def coach_round(
    scenario: dict,
    state: dict,
    history: list[dict],
    mock: bool = False,
    language_code: str = "en-IN",
) -> dict:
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
        why_text = fallback_why
        suggestion_text = fallback_suggestion
        loc_round = _COACH_LOCALIZED_MISTAKES.get(language_code)
        if loc_round:
            suggestion_text = (
                loc_round["say_earn"] if is_earn_more else loc_round["say_buy"]
            ).format(item=scenario["item"], price=f"{sample_anchor:,}")
            if "No clear mistake" not in fallback_why:
                why_text = loc_round.get("no_reason", fallback_why)
        return {
            "turn": turn_num,
            "weakest_quote": quote,
            "why_weak": why_text,
            "say_instead": suggestion_text,
            "language_code": language_code,
        }

    lang_rule = _LANGUAGE_RULES.get(language_code, _LANGUAGE_RULES["en-IN"])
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
                        f"{lang_rule} Do not mention game mechanics or any secret limit."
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
            "language_code": language_code,
        }
    except CreditLimitError:
        raise
    except Exception:
        return {
            "turn": turn_num,
            "weakest_quote": quote,
            "why_weak": fallback_why,
            "say_instead": fallback_suggestion,
            "language_code": language_code,
        }


_FILLER_PATTERNS = (
    "um", "uh", "erm", "actually", "basically", "matlab", "yaani", "arre", "hmm",
)
_FILLER_LIKE_RE = re.compile(r"(?:^|,\s*)\blike\s*,|\blike\s+(?:um+|uh+|you know)\b")


def analyze_speech_delivery(text: str, duration_seconds: float | None = None) -> dict:
    """Estimate pace (WPM), filler words, and hesitation signals from the player's utterance."""
    words = re.findall(r"[a-zA-Z\u0900-\u097F0-9]+", text)
    word_count = len(words)
    fillers = [w.lower() for w in words if w.lower() in _FILLER_PATTERNS]
    if _FILLER_LIKE_RE.search(text.lower()):
        fillers.append("like")
    hesitation_count = len(fillers) + text.count("...") + len(re.findall(r"\b(\w+)\s+\1\b", text.lower()))
    wpm: int | None = None
    if duration_seconds and duration_seconds >= 0.8 and word_count > 0:
        wpm = int(round(word_count / (duration_seconds / 60.0)))

    if wpm is None:
        pace_label = "Text / Fast entry"
    elif wpm > 165:
        pace_label = "Too fast"
    elif wpm < 90:
        pace_label = "Measured / Slow"
    else:
        pace_label = "Balanced"

    if fillers:
        summary = f"Detected filler words ({', '.join(list(dict.fromkeys(fillers))[:3])}); pause briefly before naming your price."
    elif wpm is not None and wpm > 165:
        summary = f"Fast delivery (~{wpm} WPM). Slowing down on your number makes the anchor land firmer."
    elif wpm is not None and wpm < 90:
        summary = f"Calm delivery (~{wpm} WPM) with {hesitation_count} hesitation cue(s)."
    else:
        summary = "Clean delivery with steady pacing and zero filler crutch."

    return {
        "word_count": word_count,
        "duration_seconds": round(float(duration_seconds), 1) if duration_seconds else None,
        "wpm": wpm,
        "pace_label": pace_label,
        "filler_words": list(dict.fromkeys(fillers)),
        "hesitation_count": hesitation_count,
        "summary": summary,
    }


def get_turn_hint(scenario: dict, state: dict, history: list[dict], mock: bool = True) -> dict:
    """Suggest a tactical next line without touching the hidden seller limit."""
    is_earn_more = scenario.get("direction") == "earn_more"
    cur_price = int(state.get("price", scenario.get("opening_price", 1000)))
    step = int(scenario.get("step", 100))
    used = set(state.get("used_reasons") or [])
    concessions = set(state.get("concessions") or [])
    trick = state.get("active_trick")
    item = str(scenario.get("item") or "this item")

    next_price = cur_price + step * 2 if is_earn_more else max(step, cur_price - step * 2)
    unused_reason = next(
        (r for r in ("competitor", "budget", "defect", "loyalty", "bulk") if r not in used),
        "competitor",
    )
    suggested_term = (
        ("bonus" if "bonus" not in concessions else None)
        if is_earn_more
        else next((t for t in ("warranty", "delivery", "accessories") if t not in concessions), None)
    )

    if trick == "last_piece" or trick == "another_buyer":
        tip = "Seller is using scarcity urgency. Stay calm, verify condition, and trade speed for ₹ off."
    elif trick == "budget_freeze" or trick == "other_candidate":
        tip = "They anchored on company constraints. Pivot to extra deliverables or ask for a signing bonus."
    elif int(state.get("patience", 100)) <= 45:
        tip = f"Patience is tight ({state.get('patience')}%). Use a polite tone and bring a fresh '{unused_reason}' reason."
    else:
        tip = f"Pair an unused '{unused_reason}' reason with ₹{next_price:,} — or bundle '{suggested_term or 'warranty'}'."

    if is_earn_more:
        sample = f"Market benchmarks for {item} support ₹{next_price:,}; I can commit immediately if we align there."
    elif unused_reason == "competitor":
        sample = f"Another shop quoted less for {item}; if you can do ₹{next_price:,} with {suggested_term or 'warranty'}, deal."
    elif unused_reason == "budget":
        sample = f"My cap is tight today—could we meet around ₹{next_price:,}?"
    elif unused_reason == "defect":
        sample = f"Looking closely at {item}, there's minor wear—₹{next_price:,} makes sense."
    elif unused_reason == "loyalty":
        sample = f"I buy here regularly; give me a fair regular's rate at ₹{next_price:,}."
    else:
        sample = f"If I add more today, can we close {item} at ₹{next_price:,}?"

    fallback = {
        "tip": tip,
        "suggested_reason": unused_reason,
        "suggested_term": suggested_term,
        "suggested_offer": next_price,
        "sample_line": sample,
    }
    if mock:
        return fallback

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
                        "You are a negotiation tactician. Return JSON only: "
                        '{"tip": "short 1-sentence advice", "sample_line": "1 natural line referencing the suggested offer and reason/term"}. '
                        "Never reveal or mention any secret limit."
                    ),
                },
                {
                    "role": "user",
                    "content": (
                        f"Item: {item} ({scenario.get('direction')}). Current price: {cur_price}. "
                        f"Patience: {state.get('patience')}%. Active trick: {trick or 'none'}. "
                        f"Suggested anchor: {next_price}. Suggested reason: {unused_reason}. "
                        f"Suggested non-price perk: {suggested_term or 'none'}."
                    ),
                },
            ],
            temperature=0.35,
            max_tokens=120,
        )
        log_cost({
            "timestamp": datetime.now().isoformat(timespec="seconds"),
            "use": "chat:sarvam-105b-hint",
            "estimated_credits": credits,
        })
        payload = json.loads(_strip_code_fences(response.choices[0].message.content))
        return {
            "tip": str(payload.get("tip") or tip),
            "suggested_reason": unused_reason,
            "suggested_term": suggested_term,
            "suggested_offer": next_price,
            "sample_line": str(payload.get("sample_line") or sample),
        }
    except CreditLimitError:
        raise
    except Exception:
        return fallback


def annotate_history_turns(scenario: dict, history: list[dict]) -> list[dict]:
    """Generate a turn-by-turn 'What you could have said' coaching breakdown."""
    is_earn_more = scenario.get("direction") == "earn_more"
    step = int(scenario.get("step", 100))
    item = str(scenario.get("item") or "this item")
    seen_reasons: set[str] = set()
    prev_patience = 100
    rows: list[dict] = []

    for idx, entry in enumerate(history):
        move = entry.get("move") or {}
        st = entry.get("state") or {}
        cur_price = int(st.get("price", scenario.get("opening_price", 0)))
        cur_patience = int(st.get("patience", prev_patience))
        drop = max(0, prev_patience - cur_patience)
        prev_patience = cur_patience
        reason = move.get("reason")
        term = move.get("term")

        unused = [r for r in ("competitor", "budget", "loyalty", "defect", "bulk") if r not in seen_reasons]
        alt_reason = unused[0] if unused else "competitor"
        better_price = cur_price + step if is_earn_more else max(step, cur_price - step)

        if move.get("rude"):
            verdict = "Weak"
            note = "Rude wording dropped patience sharply."
            could_have_said = f"I'd really appreciate ₹{better_price:,}—based on {alt_reason}, that works cleanly for both of us."
        elif drop >= 25:
            verdict = "Weak"
            note = "Extreme price jump triggered seller pushback."
            could_have_said = f"Based on comparable quotes for {item}, could we step closer to ₹{better_price:,}?"
        elif reason and reason in seen_reasons:
            verdict = "Weak"
            note = f"Repeated '{reason}' without bringing a new angle."
            could_have_said = f"Aside from that, my {alt_reason} constraint makes ₹{better_price:,} my fair target."
        elif reason in (None, "none", "") and st.get("offer") is not None and not move.get("accept"):
            verdict = "Fair"
            note = "Named a number without tying it to a concrete reason."
            could_have_said = f"Since I'm paying immediately for {item}, let's close at ₹{better_price:,}."
        else:
            verdict = "Strong"
            note = f"Good move ({reason or term or 'calibrated response'})."
            could_have_said = (
                f"Hold firm at ₹{better_price:,} and also ask for "
                f"{'a signing bonus' if is_earn_more else 'free warranty/delivery'}."
            )

        if reason and reason != "none":
            seen_reasons.add(str(reason))

        rows.append({
            "turn": idx + 1,
            "player_text": str(entry.get("player_text") or ""),
            "seller_text": str(entry.get("seller_line") or entry.get("seller_text") or ""),
            "audio_digest": str(entry.get("audio_digest") or ""),
            "price": cur_price,
            "patience": cur_patience,
            "mood": str(st.get("mood") or "friendly"),
            "verdict": verdict,
            "note": note,
            "could_have_said": could_have_said,
        })
    return rows


def describe_to_scenario(description: str, mock: bool = False) -> dict:
    """Turn a 1-line real-life description into custom scenario parameters."""
    text = description.strip() or "Bargaining at a local market for ₹1500"
    lowered = text.lower()
    is_earn_more = any(
        w in lowered for w in ("salary", "hike", "raise", "freelance", "retainer", "contract", "job", "offer", "fee", "ctc")
    )
    nums = [int(n) for n in re.findall(r"\d+", text.replace(",", "")) if int(n) >= 50]
    opening = nums[0] if nums else (45000 if is_earn_more else 2000)

    lang = "hi-IN"
    for code, hint_words in (
        ("en-IN", ("english", "hr", "founder", "startup", "corporate", "freelance", "salary")),
        ("ta-IN", ("tamil", "chennai")),
        ("te-IN", ("telugu", "hyderabad")),
        ("kn-IN", ("kannada", "bengaluru", "bangalore")),
        ("mr-IN", ("marathi", "pune", "mumbai")),
        ("bn-IN", ("bengali", "kolkata")),
    ):
        if any(w in lowered for w in hint_words):
            lang = code
            break

    words = [w for w in re.split(r"[^a-zA-Z0-9\u0900-\u097F]+", text) if w]
    short_title = " ".join(words[:5]).strip() or "Custom Scenario"
    if len(short_title) > 42:
        short_title = short_title[:42].rstrip()

    fallback = {
        "title": short_title,
        "seller_name": "Client / HR" if is_earn_more else "Seller",
        "item": text[:80],
        "direction": "earn_more" if is_earn_more else "pay_less",
        "opening_price": opening,
        "difficulty": "medium",
        "tone": "firm" if is_earn_more else "conversational",
        "language_code": lang,
        "target_price": int(round(opening * (1.22 if is_earn_more else 0.78))),
    }
    if mock:
        return fallback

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
                        "Convert a 1-line real-life negotiation into JSON only: "
                        '{"title": str, "seller_name": str, "item": str, "direction": "pay_less"|"earn_more", '
                        '"opening_price": int, "difficulty": "easy"|"medium"|"hard", '
                        '"tone": "friendly"|"conversational"|"firm"|"impatient", '
                        '"language_code": "hi-IN"|"en-IN"|"ta-IN"|"te-IN"|"kn-IN"|"bn-IN"|"mr-IN", "target_price": int}.'
                    ),
                },
                {"role": "user", "content": text},
            ],
            temperature=0.2,
            max_tokens=180,
        )
        log_cost({
            "timestamp": datetime.now().isoformat(timespec="seconds"),
            "use": "chat:sarvam-105b-describe",
            "estimated_credits": credits,
        })
        payload = json.loads(_strip_code_fences(response.choices[0].message.content))
        direction = payload.get("direction") if payload.get("direction") in ("pay_less", "earn_more") else fallback["direction"]
        op = max(10, int(payload.get("opening_price") or opening))
        tp = max(10, int(payload.get("target_price") or fallback["target_price"]))
        return {
            "title": str(payload.get("title") or fallback["title"])[:60],
            "seller_name": str(payload.get("seller_name") or fallback["seller_name"])[:40],
            "item": str(payload.get("item") or fallback["item"])[:100],
            "direction": direction,
            "opening_price": op,
            "difficulty": payload.get("difficulty") if payload.get("difficulty") in ("easy", "medium", "hard") else "medium",
            "tone": str(payload.get("tone") or fallback["tone"])[:24],
            "language_code": str(payload.get("language_code") or fallback["language_code"]),
            "target_price": tp,
        }
    except CreditLimitError:
        raise
    except Exception:
        return fallback
