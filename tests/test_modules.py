from __future__ import annotations

import base64
import io
import wave
from types import SimpleNamespace

import pytest

from fastapi.testclient import TestClient

from api.server import app
from src import actor, client, ears, play_cli, referee, voice
from src.engine import apply_move, create_custom_scenario, create_state, load_scenarios, target_score


def test_extract_offer_respects_context_and_hindi_words():
    assert actor.extract_offer("90 rupees", 180, use_api=False) == 90
    assert actor.extract_offer("saath", 180, use_api=False) == 60
    assert actor.extract_offer("dedh hazaar", 2400, use_api=False) == 1500
    assert actor.extract_offer("2 hazaar", 2400, use_api=False) == 2000
    assert actor.extract_offer("5 साल से customer", 2400, use_api=False) is None
    assert actor.extract_offer("1800 में कर दो, आपने 2400 बोला", 2400, use_api=False) == 1800


def test_parse_local_move():
    move = actor.parse_local_move("competitor quoted 1800", 2400, use_api=False)
    assert move["reason"] == "competitor"
    assert move["offer"] == 1800
    assert move["accept"] is False

    counter_deal = actor.parse_local_move("1800, deal", 2400, use_api=False)
    assert counter_deal["offer"] == 1800
    assert counter_deal["accept"] is False


def test_write_line_mock_devanagari_and_direction():
    pay_line = actor.write_line({"direction": "pay_less", "item": "scooter", "speaker": "shubh_hi_customer"}, {"price": 2000, "mood": "stubborn"}, mock=True)
    female_line = actor.write_line({"direction": "pay_less", "item": "jacket", "speaker": "aparna_hi_customer"}, {"price": 2000, "mood": "stubborn"}, mock=True)
    earn_line = actor.write_line({"direction": "earn_more", "item": "salary", "speaker": "aparna_hi_customer"}, {"price": 28000, "mood": "stubborn"}, mock=True)
    assert "2000" in pay_line and "ले सकता" in pay_line
    assert "2000" in female_line and "ले सकती" in female_line
    assert "28000" in earn_line and "दे सकते" in earn_line


def test_write_line_passes_player_said_and_gender_without_limit(monkeypatch):
    captured = {}

    class FakeResp:
        def __init__(self, text):
            self.choices = [SimpleNamespace(message=SimpleNamespace(content=text))]

    def fake_chat(**kw):
        captured["messages"] = kw["messages"]
        return FakeResp("ये jacket ₹2,000 की है।")

    monkeypatch.setattr(actor, "ensure_credit_limit", lambda *a, **kw: None)
    monkeypatch.setattr(actor, "log_cost", lambda *a, **kw: None)
    monkeypatch.setattr(actor, "get_client", lambda: SimpleNamespace(chat=SimpleNamespace(completions_v2=fake_chat)))

    scenario = {
        "direction": "pay_less",
        "item": "winter jacket",
        "seller_name": "market seller",
        "speaker": "aparna_hi_customer",
        "limit": 1500,
    }
    line = actor.write_line(
        scenario,
        {"price": 2000, "mood": "stubborn"},
        mock=False,
        player_said="the zip looks weak",
        move={"reason": "defect", "offer": 1600},
    )
    assert line == "ये jacket ₹2,000 की है।"
    sys_msg = captured["messages"][0]["content"]
    usr_msg = captured["messages"][1]["content"]
    assert "female" in sys_msg.lower()
    assert "the zip looks weak" in usr_msg
    assert "reason=defect" in usr_msg
    assert "1500" not in sys_msg and "1500" not in usr_msg


def test_write_line_comma_price_and_empty_number_fallback(monkeypatch):
    class FakeResp:
        def __init__(self, text):
            self.choices = [SimpleNamespace(message=SimpleNamespace(content=text))]

    monkeypatch.setattr(actor, "ensure_credit_limit", lambda *a, **kw: None)
    monkeypatch.setattr(actor, "log_cost", lambda *a, **kw: None)
    monkeypatch.setattr(actor, "get_client", lambda: SimpleNamespace(
        chat=SimpleNamespace(completions_v2=lambda **kw: FakeResp("ये ₹2,200 की है।"))
    ))
    line = actor.write_line({"direction": "pay_less", "item": "jacket", "seller_name": "seller"}, {"price": 2200, "mood": "friendly"}, mock=False)
    assert line == "ये ₹2,200 की है।"

    monkeypatch.setattr(actor, "get_client", lambda: SimpleNamespace(
        chat=SimpleNamespace(completions_v2=lambda **kw: FakeResp("कोई नंबर नहीं है।"))
    ))
    fallback = actor.write_line({"direction": "pay_less", "item": "jacket", "seller_name": "seller"}, {"price": 2200, "mood": "friendly"}, mock=False)
    assert "2200" in fallback


def test_referee_getattr_none_fallback(monkeypatch):
    fake_answers = {
        "walk_away": SimpleNamespace(noul=0.1, choice=None, score=None),
        "accept": SimpleNamespace(noul=0.2, choice=None, score=None),
        "rude": SimpleNamespace(noul=0.0, choice=None, score=None),
        "reason": SimpleNamespace(noul=None, choice="competitor", score=None),
        "politeness": SimpleNamespace(noul=None, choice=None, score=4),
    }
    monkeypatch.setattr(referee, "ensure_credit_limit", lambda *a, **kw: None)
    monkeypatch.setattr(referee, "log_cost", lambda *a, **kw: None)
    monkeypatch.setattr(referee, "get_client", lambda: SimpleNamespace(
        decisions=SimpleNamespace(create=lambda **kw: SimpleNamespace(answers=fake_answers))
    ))
    res = referee.classify_move({"current_price": 2400, "seller_last_line": "hi", "player_said": "comp"}, mock=False)
    assert res["move"]["reason"] == "competitor"
    assert res["politeness"] == 5.0
    assert res["uncertain"] is False


def test_retry_api_402_and_429(monkeypatch):
    monkeypatch.setattr(client.time, "sleep", lambda *_: None)
    attempts = {"n": 0}

    def flaky():
        attempts["n"] += 1
        if attempts["n"] < 2:
            err = RuntimeError("429 rate limit")
            err.status_code = 429
            raise err
        return "ok"

    assert client.retry_api(flaky) == "ok"

    def no_credits():
        err = RuntimeError("402 payment required")
        err.status_code = 402
        raise err

    with pytest.raises(client.CreditLimitError):
        client.retry_api(no_credits)


def test_ears_reopens_file_on_retry(tmp_path, monkeypatch):
    wav_path = tmp_path / "sample.wav"
    with wave.open(str(wav_path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(8000)
        w.writeframes(b"\x00\x00" * 8000)  # 1 second

    reads = []

    def fake_transcribe(file, model, mode):
        data = file.read()
        reads.append(len(data))
        if len(reads) == 1:
            err = RuntimeError("503 unavailable")
            err.status_code = 503
            raise err
        return SimpleNamespace(transcript="hello 1800")

    monkeypatch.setattr(client.time, "sleep", lambda *_: None)
    monkeypatch.setattr(ears, "ensure_credit_limit", lambda *a, **kw: None)
    monkeypatch.setattr(ears, "log_cost", lambda *a, **kw: None)
    monkeypatch.setattr(ears, "get_client", lambda: SimpleNamespace(
        speech_to_text=SimpleNamespace(transcribe=fake_transcribe)
    ))

    assert ears.transcribe(wav_path) == "hello 1800"
    assert len(reads) == 2 and reads[0] == reads[1] and reads[0] > 0


def test_voice_decodes_base64_list_chunks(tmp_path, monkeypatch):
    chunk1 = base64.b64encode(b"ID3").decode("ascii")
    chunk2 = base64.b64encode(b"AUDIO").decode("ascii")
    out_file = tmp_path / "tts.mp3"

    monkeypatch.setattr(voice, "speech_cache_path", lambda *a, **kw: out_file)
    monkeypatch.setattr(voice, "ensure_credit_limit", lambda *a, **kw: None)
    monkeypatch.setattr(voice, "log_cost", lambda *a, **kw: None)
    monkeypatch.setattr(voice, "get_client", lambda: SimpleNamespace(
        text_to_speech=SimpleNamespace(convert=lambda **kw: SimpleNamespace(audios=[chunk1, chunk2]))
    ))

    path = voice.speak("नमस्ते", "friendly", "shubh_hi_customer")
    assert path.read_bytes() == b"ID3AUDIO"


def test_play_cli_mock_all_five_scenarios(monkeypatch):
    scenarios = load_scenarios()
    assert len(scenarios) == 9
    for scenario in scenarios.values():
        inputs = iter(["competitor", "accept"])
        monkeypatch.setattr("builtins.input", lambda _: next(inputs))
        state = play_cli.run(scenario, mock=True)
        assert state["status"] == "deal"


def test_api_mock_game_protects_secret_limit_until_end(tmp_path, monkeypatch):
    from api import server

    monkeypatch.setattr(server, "DAILY_GAMES", tmp_path / "daily_games.json")
    monkeypatch.setattr(server, "SCORES", tmp_path / "scores.csv")
    monkeypatch.setattr(server, "FEEDBACK", tmp_path / "feedback.csv")

    api_client = TestClient(app)
    scen_res = api_client.get("/api/scenarios")
    assert scen_res.status_code == 200
    scenarios = scen_res.json()
    assert len(scenarios) == 9
    assert all("limit" not in s and "level" in s for s in scenarios)

    start_res = api_client.post("/api/game/start", json={"scenario_id": "auto_fare", "mock": True})
    assert start_res.status_code == 200
    started = start_res.json()
    assert "limit" not in started["scenario"]
    session_id = started["session_id"]

    turn1 = api_client.post(f"/api/game/{session_id}/turn", json={"player_text": "competitor", "mock": True}).json()
    assert turn1["state"]["price"] == 160
    assert turn1["report_card"] is None

    turn2 = api_client.post(f"/api/game/{session_id}/turn", json={"player_text": "accept", "mock": True}).json()
    assert turn2["state"]["status"] == "deal"
    assert turn2["report_card"]["limit"] == 120
    assert turn2["report_card"]["final_price"] == 160


def test_api_stateless_session_token_recovers_after_memory_clear(tmp_path, monkeypatch):
    from api import server

    monkeypatch.setattr(server, "DAILY_GAMES", tmp_path / "daily_games.json")
    api_client = TestClient(app)

    start = api_client.post("/api/game/start", json={"scenario_id": "scooter", "mock": True}).json()
    token = start["session_token"]
    session_id = start["session_id"]

    # Simulate another serverless instance with empty _SESSIONS
    server._SESSIONS.clear()

    turn1 = api_client.post(
        f"/api/game/{session_id}/turn",
        json={"player_text": "competitor", "mock": True, "session_token": token},
    )
    assert turn1.status_code == 200
    assert turn1.json()["state"]["price"] == 2200

    # Simulate stale server instance holding turn 0 while client sends turn 1 token
    server._SESSIONS[session_id]["state"]["turn"] = 0
    server._SESSIONS[session_id]["state"]["price"] = 2400
    turn2 = api_client.post(
        f"/api/game/{session_id}/turn",
        json={"player_text": "accept", "mock": True, "session_token": turn1.json()["session_token"]},
    )
    assert turn2.status_code == 200
    assert turn2.json()["state"]["turn"] == 2
    assert turn2.json()["state"]["price"] == 2200


def test_api_direct_actions_limits_and_per_player_game_numbers(tmp_path, monkeypatch):
    import csv
    from api import server

    scores_file = tmp_path / "scores.csv"
    monkeypatch.setattr(server, "DAILY_GAMES", tmp_path / "daily_games.json")
    monkeypatch.setattr(server, "SCORES", scores_file)

    # Oversized text rejected
    api_client = TestClient(app)
    s1 = api_client.post("/api/game/start", json={"scenario_id": "scooter", "mock": True}).json()
    too_long = api_client.post(
        f"/api/game/{s1['session_id']}/turn",
        json={"player_text": "x" * 501, "mock": True, "session_token": s1["session_token"]},
    )
    assert too_long.status_code == 400

    # Direct accept works without calling classify_move even if mock=False
    monkeypatch.setattr(server, "classify_move", lambda *a, **kw: (_ for _ in ()).throw(AssertionError("should not call AI")))
    monkeypatch.setattr(server, "write_line", lambda *a, **kw: "ठीक है, 2400 में पक्की।")
    monkeypatch.setattr(server, "_safe_speak", lambda *a, **kw: (None, None))
    direct = api_client.post(
        f"/api/game/{s1['session_id']}/turn",
        json={"player_text": "Accept", "mock": False, "direct_action": "accept", "session_token": s1["session_token"]},
    )
    assert direct.status_code == 200
    assert direct.json()["state"]["status"] == "deal"

    # Per-player game_number counts separately
    assert api_client.post("/api/score", json={"session_id": s1["session_id"], "nickname": "Alice", "session_token": direct.json()["session_token"]}).status_code == 200

    s2 = api_client.post("/api/game/start", json={"scenario_id": "scooter", "mock": True}).json()
    d2 = api_client.post(f"/api/game/{s2['session_id']}/turn", json={"direct_action": "accept", "mock": True, "session_token": s2["session_token"]}).json()
    assert api_client.post("/api/score", json={"session_id": s2["session_id"], "nickname": "Bob", "session_token": d2["session_token"]}).status_code == 200

    s3 = api_client.post("/api/game/start", json={"scenario_id": "scooter", "mock": True}).json()
    d3 = api_client.post(f"/api/game/{s3['session_id']}/turn", json={"direct_action": "accept", "mock": True, "session_token": s3["session_token"]}).json()
    assert api_client.post("/api/score", json={"session_id": s3["session_id"], "nickname": "alice", "session_token": d3["session_token"]}).status_code == 200

    with scores_file.open("r", encoding="utf-8") as handle:
        rows = list(csv.DictReader(handle))
    assert [r["game_number"] for r in rows] == ["1", "1", "2"]


def test_custom_scenario_target_coach_and_takeaway(tmp_path, monkeypatch):
    from api import server

    monkeypatch.setattr(server, "DAILY_GAMES", tmp_path / "daily_games.json")
    custom = create_custom_scenario({
        "title": "Used Laptop",
        "seller_name": "laptop seller",
        "item": "MacBook Air",
        "direction": "pay_less",
        "opening_price": 60000,
        "difficulty": "hard",
        "tone": "firm",
        "language_code": "ta-IN",
        "seller_gender": "female",
    })
    assert custom["speaker"] == "meenakshi_ta_narration"
    assert custom["starting_mood"] == "stubborn"
    assert custom["max_turns"] == 7
    assert custom["limit"] < 60000

    t_hit = target_score(custom, {"status": "deal", "price": 50000}, 52000)
    assert t_hit["hit"] is True and t_hit["score"] == 100

    api_client = TestClient(app)
    start = api_client.post(
        "/api/game/start",
        json={
            "custom_scenario": {
                "title": "Used Laptop",
                "seller_name": "laptop seller",
                "item": "MacBook Air",
                "direction": "pay_less",
                "opening_price": 60000,
                "difficulty": "medium",
                "tone": "friendly",
                "language_code": "en-IN",
                "seller_gender": "female",
            },
            "target_price": 50000,
            "mock": True,
        },
    )
    assert start.status_code == 200
    data = start.json()
    assert "limit" not in data["scenario"]
    sid = data["session_id"]
    token = data["session_token"]

    # Simulate stateless server clear before finishing round
    server._SESSIONS.clear()
    t1 = api_client.post(
        f"/api/game/{sid}/turn",
        json={"player_text": "52000", "mock": True, "session_token": token},
    ).json()
    t2 = api_client.post(
        f"/api/game/{sid}/turn",
        json={"direct_action": "accept", "mock": True, "session_token": t1["session_token"]},
    ).json()
    report = t2["report_card"]
    assert report["coach"]["weakest_quote"] == "52000"
    assert report["coach"]["say_instead"]
    assert report["takeaway"]["walk_away_price"] == 50000
    assert len(report["takeaway"]["reasons"]) == 2
    assert report["target_eval"]["target_price"] == 50000


def test_dedh_sau_and_dedh_hazaar():
    assert actor.extract_offer("dedh sau ज़्यादा है", 180, use_api=False) == 150
    assert actor.extract_offer("डेढ़ सौ", 180, use_api=False) == 150
    assert actor.extract_offer("डेढ़ हज़ार", 2400, use_api=False) == 1500
    assert actor.extract_offer("dedh", 2400, use_api=False) == 1500
    assert actor.extract_offer("dedh", 180, use_api=False) == 150


def test_write_line_keeps_reply_that_names_a_model_number(monkeypatch):
    reply = "MacBook Air M2 के लिए 60000 लगेगा।"
    response = SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=reply))])
    monkeypatch.setattr(actor, "get_client", lambda: SimpleNamespace(chat=SimpleNamespace(completions_v2=None)))
    monkeypatch.setattr(actor, "retry_api", lambda *args, **kwargs: response)
    monkeypatch.setattr(actor, "ensure_credit_limit", lambda credits: None)
    monkeypatch.setattr(actor, "log_cost", lambda row: None)
    scenario = {"item": "MacBook Air M2", "direction": "pay_less", "speaker": "shubh_hi_customer"}
    assert actor.write_line(scenario, {"price": 60000, "mood": "stubborn"}) == reply


def test_coach_and_takeaway_after_a_good_round():
    scenario = load_scenarios()["scooter"]
    history = [{"player_text": "Budget is tight, 1900", "move": {"reason": "budget", "offer": 1900},
                "state": {"status": "deal", "price": 1900, "patience": 100, "offer": 1900}}]
    state = {"status": "deal", "price": 1900}
    coach = actor.coach_round(scenario, state, history, mock=True)
    assert "No clear mistake" in coach["why_weak"]
    assert "1,800" in coach["say_instead"]
    card = actor.build_takeaway_card(scenario, {"status": "deal", "price": 2400})
    assert card["walk_away_price"] == 2200
    assert card["opening_offer"] < card["walk_away_price"]
    assert "(competitor)" not in card["reasons"][0]


def test_target_price_can_be_supplied_on_first_turn(tmp_path, monkeypatch):
    from api import server

    monkeypatch.setattr(server, "DAILY_GAMES", tmp_path / "daily_games.json")
    api_client = TestClient(app)
    start = api_client.post("/api/game/start", json={"scenario_id": "scooter", "mock": True}).json()
    t1 = api_client.post(
        f"/api/game/{start['session_id']}/turn",
        json={"direct_action": "accept", "mock": True, "session_token": start["session_token"], "target_price": 2000},
    )
    assert t1.status_code == 200
    report = t1.json()["report_card"]
    assert report["target_eval"]["target_price"] == 2000


def test_coach_mistake_triggers_only_on_mistakes_and_hides_limit():
    scenario = load_scenarios()["scooter"]
    s0 = create_state(scenario)

    # Good move (fresh reason + offer): silent coach
    s1 = apply_move(scenario, s0, {"reason": "budget", "offer": 2000})
    assert actor.coach_mistake(scenario, s0, s1, {"reason": "budget", "offer": 2000}, "budget is 2000") is None

    # Repeated reason: coach warns & suggests unused reason without leaking secret limit (1700)
    s2 = apply_move(scenario, s1, {"reason": "budget", "offer": 1900})
    c_rep = actor.coach_mistake(scenario, s1, s2, {"reason": "budget", "offer": 1900}, "still budget 1900")
    assert c_rep is not None
    assert c_rep["mistake_type"] == "repeated_reason"
    assert str(scenario["limit"]) not in c_rep["spoken_text"]
    assert "budget" not in c_rep["say_instead"].lower()

    # Rude move
    s_rude = apply_move(scenario, s0, {"rude": True})
    c_rude = actor.coach_mistake(scenario, s0, s_rude, {"rude": True}, "you are stupid")
    assert c_rude is not None and c_rude["mistake_type"] == "rude"

    # Extreme lowball move
    s_ext = apply_move(scenario, s0, {"offer": 100})
    c_ext = actor.coach_mistake(scenario, s0, s_ext, {"offer": 100}, "100")
    assert c_ext is not None and c_ext["mistake_type"] == "extreme_offer"


def test_coach_speaker_contrasts_and_respects_allow_pro_override(monkeypatch, tmp_path):
    from src import voice

    monkeypatch.setenv("BULBUL_PRO_SPEAKER", "shubh_hi_customer")
    monkeypatch.setattr(voice, "ensure_credit_limit", lambda credits: None)
    monkeypatch.setattr(voice, "log_cost", lambda row: None)
    seen = {}

    def fake_retry(call, **kwargs):
        seen["speaker"] = kwargs["speaker"]
        return SimpleNamespace(audios=[base64.b64encode(b"mp3").decode("ascii")])

    monkeypatch.setattr(voice, "retry_api", fake_retry)
    monkeypatch.setattr(voice, "get_client", lambda: SimpleNamespace(text_to_speech=SimpleNamespace(convert=lambda **kw: None)))
    monkeypatch.setattr(voice, "speech_cache_path", lambda *args: tmp_path / "coach.mp3")

    assert voice.coach_speaker_for({"speaker": "shubh_hi_customer", "seller_gender": "male"}) == "roopa_en_conversational"
    assert voice.coach_speaker_for({"speaker": "roopa_en_conversational", "seller_gender": "female"}) == "dev_en_conversational"

    out = voice.speak("Try a concrete reason.", "coach", "roopa_en_conversational", language_code="en-IN", allow_pro_speaker=False)
    assert out.exists()
    assert seen["speaker"] == "roopa_en_conversational"


def test_api_turn_returns_voice_coach_on_mistake(tmp_path, monkeypatch):
    from api import server

    monkeypatch.setattr(server, "DAILY_GAMES", tmp_path / "daily_games.json")
    api_client = TestClient(app)
    start = api_client.post("/api/game/start", json={"scenario_id": "scooter", "mock": True}).json()
    sid = start["session_id"]
    token = start["session_token"]

    # Turn 1 with bare offer (no reason) -> triggers mistake coach
    t1 = api_client.post(
        f"/api/game/{sid}/turn",
        json={"player_text": "2000", "mock": True, "session_token": token},
    )
    assert t1.status_code == 200
    d1 = t1.json()
    assert d1["coach"] is not None
    assert d1["coach"]["mistake_type"] == "no_reason"
    assert "Try" in d1["coach"]["spoken_text"] or "Next time try" in d1["coach"]["spoken_text"]

    # Turn 2 with fresh reason + offer -> coach stays silent
    t2 = api_client.post(
        f"/api/game/{sid}/turn",
        json={"player_text": "competitor shop quoted 1900", "mock": True, "session_token": d1["session_token"]},
    )
    assert t2.status_code == 200
    assert t2.json()["coach"] is None


def test_coach_intervention_pauses_turn_and_allows_bypass(tmp_path, monkeypatch):
    from api import server

    monkeypatch.setattr(server, "DAILY_GAMES", tmp_path / "daily_games.json")
    api_client = TestClient(app)
    start = api_client.post("/api/game/start", json={"scenario_id": "scooter", "mock": True}).json()
    sid = start["session_id"]
    token = start["session_token"]

    # Rude move with intervene_on_mistake=True -> intercepted before reaching seller
    intervened = api_client.post(
        f"/api/game/{sid}/turn",
        json={
            "player_text": "you are stupid 2000",
            "mock": True,
            "session_token": token,
            "intervene_on_mistake": True,
        },
    )
    assert intervened.status_code == 200
    idata = intervened.json()
    assert idata["intervened"] is True
    assert idata["state"]["turn"] == 0
    assert idata["state"]["patience"] == 100
    assert idata["state"]["price"] == 2400
    assert idata["history"] == []
    assert idata["coach"]["mistake_type"] == "rude"
    assert idata["coach"]["patience_at_risk"] == 30
    assert "Hold on!" in idata["coach"]["spoken_text"]

    # Player revises using a concrete reason -> advances cleanly from turn 0 -> 1 with full patience
    revised = api_client.post(
        f"/api/game/{sid}/turn",
        json={
            "player_text": "budget is tight, 2000 please",
            "mock": True,
            "session_token": idata["session_token"],
            "intervene_on_mistake": True,
        },
    )
    assert revised.status_code == 200
    rdata = revised.json()
    assert rdata["intervened"] is False
    assert rdata["state"]["turn"] == 1
    assert rdata["state"]["patience"] == 100
    assert rdata["coach"] is None

    # Player can also bypass coach intentionally (`intervene_on_mistake=False`)
    bypass = api_client.post(
        f"/api/game/{sid}/turn",
        json={
            "player_text": "still tight budget 1900",
            "mock": True,
            "session_token": rdata["session_token"],
            "intervene_on_mistake": False,
        },
    )
    assert bypass.status_code == 200
    bdata = bypass.json()
    assert bdata["intervened"] is False
    assert bdata["state"]["turn"] == 2
    assert bdata["state"]["patience"] == 90
    assert bdata["coach"]["mistake_type"] == "repeated_reason"


def test_retry_turn_rewinds_state_across_stateless_clear_and_marks_unranked(tmp_path, monkeypatch):
    from api import server

    monkeypatch.setattr(server, "DAILY_GAMES", tmp_path / "daily_games.json")
    api_client = TestClient(app)
    start = api_client.post("/api/game/start", json={"scenario_id": "scooter", "mock": True}).json()
    sid = start["session_id"]

    # Turn 1: bare offer mistake (price 2400 -> 2300, patience 100 -> 95)
    t1 = api_client.post(
        f"/api/game/{sid}/turn",
        json={"player_text": "2000", "mock": True, "session_token": start["session_token"]},
    ).json()
    assert t1["state"]["turn"] == 1
    assert t1["state"]["patience"] == 95
    assert t1["coach"]["mistake_type"] == "no_reason"

    # Rewind 1 step even after clearing in-memory _SESSIONS (tests revision precedence!)
    server._SESSIONS.clear()
    retried = api_client.post(
        f"/api/game/{sid}/retry",
        json={"session_token": t1["session_token"]},
    )
    assert retried.status_code == 200
    rdata = retried.json()
    assert rdata["unranked"] is True
    assert rdata["state"]["turn"] == 0
    assert rdata["state"]["patience"] == 100
    assert rdata["state"]["price"] == 2400
    assert rdata["history"] == []

    # Say the better line and seal the deal -> report_card stays unranked & leaderboard rejects save
    t1_better = api_client.post(
        f"/api/game/{sid}/turn",
        json={
            "player_text": "competitor shop quoted 2000",
            "mock": True,
            "session_token": rdata["session_token"],
        },
    ).json()
    assert t1_better["unranked"] is True
    assert t1_better["state"]["turn"] == 1
    assert t1_better["state"]["patience"] == 100

    done = api_client.post(
        f"/api/game/{sid}/turn",
        json={"direct_action": "accept", "mock": True, "session_token": t1_better["session_token"]},
    ).json()
    assert done["report_card"]["unranked"] is True

    save_res = api_client.post(
        "/api/score",
        json={"session_id": sid, "nickname": "Tester", "session_token": done["session_token"]},
    )
    assert save_res.status_code == 400
    assert "unranked" in save_res.json()["detail"].lower()


def test_coach_flags_opening_accept_recognises_suggestions_and_ratings_summary(tmp_path, monkeypatch):
    from api import server

    monkeypatch.setattr(server, "DAILY_GAMES", tmp_path / "daily_games.json")
    feedback_csv = tmp_path / "feedback.csv"
    monkeypatch.setattr(server, "FEEDBACK", feedback_csv)
    monkeypatch.setenv("BULBUL_PRO_MODEL", "bulbul:v4-pro")
    monkeypatch.setenv("BULBUL_PRO_SPEAKER", "shubh_v4_pro")

    api_client = TestClient(app)
    health = api_client.get("/api/health").json()
    assert health["v4_pro_configured"] is True

    # Accepting the very first price triggers coach mistake + intervention
    start = api_client.post("/api/game/start", json={"scenario_id": "scooter", "mock": True}).json()
    sid = start["session_id"]
    first_accept = api_client.post(
        f"/api/game/{sid}/turn",
        json={
            "direct_action": "accept",
            "mock": True,
            "session_token": start["session_token"],
            "intervene_on_mistake": True,
        },
    ).json()
    assert first_accept["intervened"] is True
    assert first_accept["coach"]["mistake_type"] == "accepted_opening"

    # Mock mode recognises the Coach's own suggested phrasing as a valid reason
    suggestion = first_accept["coach"]["say_instead"]
    parsed = actor.parse_local_move(suggestion, 2400, use_api=False)
    assert parsed["reason"] == "competitor"

    # Feedback sanitizes formula injection and records actual BULBUL_PRO_SPEAKER
    api_client.post(
        "/api/feedback",
        json={"mood": "=1+1", "speaker": "shubh_hi_customer", "convincing": True},
    )
    api_client.post(
        "/api/feedback",
        json={"mood": "stubborn", "speaker": "shubh_hi_customer", "convincing": False},
    )
    raw_csv = feedback_csv.read_text(encoding="utf-8")
    assert "'=1+1" in raw_csv
    assert "shubh_v4_pro" in raw_csv

    summary = api_client.get("/api/ratings/summary").json()
    assert summary["total"] == 2
    assert summary["yes"] == 1
    assert summary["rate"] == 50
    assert summary["by_speaker"][0]["key"] == "shubh_v4_pro"


def test_term_detection_speech_delivery_hint_and_describe_scenario():
    parsed = actor.parse_local_move("Can you add a free warranty and close at 2100?", 2400, use_api=False)
    assert parsed["term"] == "warranty"
    assert parsed["offer"] == 2100

    delivery = actor.analyze_speech_delivery("Um actually I can do like 2000 right now", duration_seconds=4.0)
    assert "um" in delivery["filler_words"]
    assert delivery["hesitation_count"] >= 1
    assert delivery["wpm"] is not None

    described = actor.describe_to_scenario("Negotiating a 80000 freelance product design contract in English", mock=True)
    assert described["direction"] == "earn_more"
    assert described["opening_price"] == 80000
    assert described["language_code"] == "en-IN"

    sc = load_scenarios()["used_phone"]
    hint = actor.get_turn_hint(sc, {"price": sc["opening_price"], "patience": 80, "mood": "stubborn", "used_reasons": []}, [], mock=True)
    assert hint["suggested_offer"] < sc["opening_price"]
    assert hint["suggested_reason"]


def test_voice_pace_clamping_and_coach_languages(tmp_path, monkeypatch):
    from src import voice

    assert voice.coach_speaker_for({"seller_gender": "male"}, "hi-IN") == "simran_enhi_companion"
    assert voice.coach_speaker_for({"seller_gender": "female"}, "hi-IN") == "shubh_enhi_companion"
    assert voice.coach_speaker_for({"seller_gender": "male"}, "ta-IN") == "vijay_ta_narration"

    captured = {}

    class FakeTTS:
        def convert(self, **kwargs):
            captured.update(kwargs)
            return SimpleNamespace(audios=[base64.b64encode(b"ID3").decode("ascii")])

    monkeypatch.setattr(voice, "get_client", lambda: SimpleNamespace(text_to_speech=FakeTTS()))
    monkeypatch.setattr(voice, "speech_cache_path", lambda *a: tmp_path / "pace.mp3")
    monkeypatch.setattr(voice, "ensure_credit_limit", lambda *a: None)
    monkeypatch.setattr(voice, "log_cost", lambda *a: None)
    voice.speak("Hello", "friendly", "shubh_hi_customer", pace_multiplier=9.0, speaker_override="aparna_hi_customer")
    assert captured["pace"] == 2.0


def test_api_daily_leaderboard_hint_describe_and_turn_review(tmp_path, monkeypatch):
    from api import server

    monkeypatch.setattr(server, "DAILY_GAMES", tmp_path / "daily_games.json")
    monkeypatch.setattr(server, "SCORES", tmp_path / "scores.csv")
    monkeypatch.setattr(server, "FEEDBACK", tmp_path / "feedback.csv")

    api_client = TestClient(app)

    daily = api_client.get("/api/daily").json()
    assert "limit" not in daily["scenario"]
    assert daily["challenge"]["target_price"] > 0

    described = api_client.post(
        "/api/scenarios/describe",
        json={"description": "Buying a used bicycle from neighbor asking 5000", "mock": True},
    )
    assert described.status_code == 200
    assert described.json()["opening_price"] == 5000

    start = api_client.post(
        "/api/game/start",
        json={
            "scenario_id": "tailor",
            "mock": True,
            "coach_language": "hi-IN",
            "backup_option": "Walk to nearby boutique",
        },
    ).json()
    sid = start["session_id"]

    hint = api_client.post(
        f"/api/game/{sid}/hint",
        json={"session_token": start["session_token"], "mock": True},
    ).json()
    assert "tip" in hint and hint["suggested_offer"] < 1400

    t1 = api_client.post(
        f"/api/game/{sid}/turn",
        json={
            "player_text": "Competitor stitched it cheaper, plus throw in alteration delivery for 1100",
            "mock": True,
            "duration_seconds": 3.5,
            "session_token": start["session_token"],
        },
    ).json()
    assert t1["speaking_feedback"]["wpm"] > 0
    assert "delivery" in t1["state"]["concessions"]

    done = api_client.post(
        f"/api/game/{sid}/turn",
        json={"direct_action": "accept", "mock": True, "session_token": t1["session_token"]},
    ).json()
    report = done["report_card"]
    assert set(report["skills"].keys()) == {"opening", "reasons", "tone", "walking_away"}
    assert len(report["turn_review"]) == 2
    assert report["turn_review"][0]["seller_text"]
    assert report["backup_option"] == "Walk to nearby boutique"
    assert report["speaking_summary"]["spoken_turns"] == 1
    assert report["speaking_summary"]["avg_wpm"] > 0
    assert report["opening_line"]

    # Drill mode honors max_turns_override=3
    drill = api_client.post(
        "/api/game/start",
        json={"scenario_id": "scooter", "mock": True, "max_turns_override": 3},
    ).json()
    assert drill["scenario"]["max_turns"] == 3

    # Hint endpoint enforces per-game limit (MAX_HINTS_PER_GAME)
    monkeypatch.setenv("MAX_HINTS_PER_GAME", "2")
    tok = drill["session_token"]
    h1 = api_client.post(f"/api/game/{drill['session_id']}/hint", json={"session_token": tok, "mock": True})
    assert h1.status_code == 200
    tok = h1.json()["session_token"]
    h2 = api_client.post(f"/api/game/{drill['session_id']}/hint", json={"session_token": tok, "mock": True})
    assert h2.status_code == 200
    tok = h2.json()["session_token"]
    h3 = api_client.post(f"/api/game/{drill['session_id']}/hint", json={"session_token": tok, "mock": True})
    assert h3.status_code == 429

    # Live describe rate limits per user IP
    monkeypatch.setenv("MAX_DESCRIBE_PER_DAY", "1")
    monkeypatch.setattr(server, "_AUX_COUNTS", {})
    d1 = api_client.post("/api/scenarios/describe", json={"description": "Buying a bike for 4000", "mock": False})
    # Note mock=False without key falls back cleanly to heuristic; second call hits 429
    assert d1.status_code == 200
    d2 = api_client.post("/api/scenarios/describe", json={"description": "Buying a bike for 4000", "mock": False})
    assert d2.status_code == 429

    # Guard against accidental perk detection & false filler warnings
    assert actor.extract_safe_term("In that case 1500") is None
    assert actor.extract_safe_term("I don't need warranty, just 1500") is None
    assert actor.extract_safe_term("Include a free phone case for 1500") == "accessories"
    would_like = actor.analyze_speech_delivery("I would like to pay 1500", duration_seconds=3.0)
    assert would_like["filler_words"] == []

    # Full localized coach advice (both opening and body in Hindi)
    cm_hi = actor.coach_mistake(
        load_scenarios()["scooter"],
        {"price": 2400, "patience": 100, "turn": 0, "used_reasons": []},
        {"price": 2400, "patience": 95, "turn": 1, "used_reasons": [], "offer": 2200, "status": "playing"},
        {"offer": 2200},
        language_code="hi-IN",
    )
    assert cm_hi and "बिना किसी कारण" in cm_hi["why_weak"] and "दूसरी दुकान पर" in cm_hi["say_instead"]

    cm = actor.coach_mistake(
        load_scenarios()["scooter"],
        {"price": 2400, "patience": 100, "turn": 0, "used_reasons": []},
        {"price": 2400, "patience": 95, "turn": 1, "used_reasons": [], "offer": 2200, "status": "playing"},
        {"offer": 2200},
        language_code="ta-IN",
    )
    assert cm and "நிறுத்துங்கள்" not in cm["spoken_text"] and "அடுத்த முறை" in cm["spoken_text"]

    api_client.post(
        "/api/score",
        json={"session_id": sid, "nickname": "Aarav", "session_token": done["session_token"]},
    )
    lb = api_client.get("/api/leaderboard").json()
    assert lb["total"] == 1
    assert "upstash_configured" in lb
    assert lb["entries"][0]["nickname"] == "Aarav"
    assert "limit" not in lb["entries"][0]


def test_tone_changes_fallback_line_and_tts_prosody(tmp_path, monkeypatch):
    from src import voice

    base = {
        "title": "Custom",
        "seller_name": "seller",
        "item": "lamp",
        "direction": "pay_less",
        "language_code": "en-IN",
        "speaker": "dev_en_conversational",
        "seller_gender": "male",
    }
    friendly_line = actor.write_line({**base, "tone": "friendly"}, {"price": 900, "mood": "friendly", "status": "playing"}, mock=True)
    impatient_line = actor.write_line({**base, "tone": "impatient"}, {"price": 900, "mood": "annoyed", "status": "playing"}, mock=True)
    assert friendly_line != impatient_line

    seen = {}

    class FakeTTS:
        def convert(self, **kwargs):
            seen[kwargs["pace"]] = kwargs
            return SimpleNamespace(audios=[base64.b64encode(b"ID3").decode("ascii")])

    monkeypatch.setattr(voice, "get_client", lambda: SimpleNamespace(text_to_speech=FakeTTS()))
    monkeypatch.setattr(voice, "ensure_credit_limit", lambda *a: None)
    monkeypatch.setattr(voice, "log_cost", lambda *a: None)
    monkeypatch.setattr(voice, "speech_cache_path", lambda *a: tmp_path / f"{hash(a)}.mp3")

    voice.speak("Hello", "stubborn", "dev_en_conversational", language_code="en-IN", tone="polite")
    voice.speak("Hello", "stubborn", "dev_en_conversational", language_code="en-IN", tone="impatient")
    paces = sorted(seen.keys())
    assert len(paces) == 2 and paces[1] > paces[0]
