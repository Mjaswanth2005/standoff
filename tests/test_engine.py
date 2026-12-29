import random

from src.engine import (
    apply_move,
    create_custom_scenario,
    create_state,
    daily_challenge,
    load_scenario,
    load_scenarios,
    money_score,
    skill_scores,
)


SCENARIO = load_scenario("scenarios/scooter.yaml")
EARN = load_scenario("scenarios/first_job_salary.yaml")


def test_rude_lowers_patience():
    state = create_state(SCENARIO)
    state = apply_move(SCENARIO, state, {"rude": True})
    assert state["patience"] == 70
    assert state["mood"] == "annoyed"
    assert state["price"] == 2400


def test_accept_deals_at_current_price():
    state = apply_move(SCENARIO, create_state(SCENARIO), {"accept": True})
    assert state["status"] == "deal"
    assert state["price"] == 2400


def test_first_walk_back_moves_toward_limit():
    state = apply_move(SCENARIO, create_state(SCENARIO), {"walk_away": True})
    assert state["status"] == "playing"
    assert state["price"] == 2000
    assert state["walked_once"] is True


def test_second_walk_away_no_deal():
    state = apply_move(SCENARIO, create_state(SCENARIO), {"walk_away": True})
    state = apply_move(SCENARIO, state, {"walk_away": True})
    assert state["status"] == "no_deal"


def test_repeated_reasons_reduce_patience_only():
    state = apply_move(SCENARIO, create_state(SCENARIO), {"reason": "competitor"})
    old_price = state["price"]
    state = apply_move(SCENARIO, state, {"reason": "competitor"})
    assert state["price"] == old_price
    assert state["patience"] == 90


def test_random_games_never_pass_limit():
    rng = random.Random(42)
    for _ in range(1000):
        state = create_state(SCENARIO)
        while state["status"] == "playing":
            kind = rng.choice(("offer", "reason", "walk", "accept", "rude"))
            move = {"offer": rng.randint(1000, 3000)}
            if kind == "reason":
                move = {"reason": rng.choice(("competitor", "defect", "budget"))}
            elif kind == "walk":
                move = {"walk_away": True}
            elif kind == "accept":
                move = {"accept": True}
            elif kind == "rude":
                move = {"rude": True}
            state = apply_move(SCENARIO, state, move)
        assert SCENARIO["limit"] <= state["price"] <= SCENARIO["opening_price"]


def test_earn_more_mirrors_price_rules():
    state = apply_move(EARN, create_state(EARN), {"offer": 42000})
    assert state["patience"] == 75
    assert state["mood"] == "annoyed"
    assert state["price"] == 25000

    state = apply_move(EARN, create_state(EARN), {"reason": "loyalty"})
    assert state["price"] == 27000


def test_money_score():
    state = {"status": "deal", "price": 1700}
    assert money_score(SCENARIO, state) == 70


def test_all_scenarios_finish_with_repeated_accept():
    for scenario in load_scenarios().values():
        state = create_state(scenario)
        state = apply_move(scenario, state, {"accept": True})
        assert state["status"] == "deal"


def test_rude_does_not_fall_through_to_offer_or_reason():
    state = create_state(SCENARIO)
    state = apply_move(SCENARIO, state, {"rude": True, "reason": "competitor", "offer": 2400})
    assert state["status"] == "playing"
    assert state["patience"] == 70
    assert state["mood"] == "annoyed"
    assert state["price"] == 2400
    assert state["used_reasons"] == []


def test_pay_less_lowball_at_zero_patience_is_no_deal():
    state = create_state(SCENARIO)
    state["patience"] = 20
    state = apply_move(SCENARIO, state, {"offer": 1})
    assert state["patience"] == 0
    assert state["status"] == "no_deal"


def test_pay_less_within_limit_at_max_turns_deals_at_offer():
    state = create_state(SCENARIO)
    state["turn"] = SCENARIO["max_turns"] - 1
    state = apply_move(SCENARIO, state, {"offer": 1800})
    assert state["status"] == "deal"
    assert state["price"] == 1800


def test_walk_away_on_max_turns_ends_game():
    state = create_state(SCENARIO)
    state["turn"] = SCENARIO["max_turns"] - 1
    state = apply_move(SCENARIO, state, {"walk_away": True})
    assert state["status"] == "no_deal"


def test_earn_more_highball_at_zero_patience_is_no_deal():
    state = create_state(EARN)
    state["patience"] = 20
    state = apply_move(EARN, state, {"offer": 99999})
    assert state["patience"] == 0
    assert state["status"] == "no_deal"


def test_counter_offer_with_accept_flag_does_not_deal_at_full_price():
    state = create_state(SCENARIO)
    state = apply_move(SCENARIO, state, {"accept": True, "offer": 1800})
    assert state["status"] == "playing"
    assert state["price"] == 2300

    earn_state = create_state(EARN)
    earn_state = apply_move(EARN, earn_state, {"accept": True, "offer": 28000})
    assert earn_state["status"] == "playing"
    assert earn_state["price"] == 26000


def test_repeating_or_worse_number_never_closes_or_raises_the_price():
    state = create_state(SCENARIO)
    opening = state["price"]
    complained = apply_move(SCENARIO, state, {"offer": opening})
    assert complained["status"] == "playing" and complained["price"] == opening

    lowered = apply_move(SCENARIO, state, {"reason": "budget", "offer": 2000})
    again = apply_move(SCENARIO, lowered, {"offer": opening})
    assert again["status"] == "playing" and again["price"] == lowered["price"]

    accepted = apply_move(SCENARIO, lowered, {"accept": True, "offer": opening})
    assert accepted["status"] == "deal" and accepted["price"] == lowered["price"]

    earn = create_state(EARN)
    earn_again = apply_move(EARN, earn, {"offer": earn["price"]})
    assert earn_again["status"] == "playing"


def test_non_price_term_concession_triggers_and_tracks_concessions():
    state = create_state(SCENARIO)
    state = apply_move(SCENARIO, state, {"term": "warranty"})
    assert "warranty" in state["concessions"]
    assert state["granted_term"] == "warranty"
    assert state["patience"] == 92

    # Repeating an already-granted term drops patience without granting twice
    state_rep = apply_move(SCENARIO, state, {"term": "warranty"})
    assert state_rep["patience"] == 82

    # Low patience (< 25) refuses free perks
    tired = create_state(SCENARIO)
    tired["patience"] = 20
    refused = apply_move(SCENARIO, tired, {"term": "delivery"})
    assert "delivery" not in refused["concessions"]

    state2 = apply_move(SCENARIO, state, {"reason": "competitor", "offer": 2000})
    assert state2["active_trick"] in ("last_piece", "another_buyer")


def test_timeout_move_drops_patience_without_price_change():
    state = create_state(SCENARIO)
    opening = state["price"]
    timed = apply_move(SCENARIO, state, {"timeout": True})
    assert timed["price"] == opening
    assert timed["patience"] == 92


def test_skill_scores_and_daily_challenge():
    scenarios = load_scenarios()
    assert len(scenarios) == 9
    ch = daily_challenge(scenarios, day="2026-12-29")
    assert ch["scenario_id"] in scenarios
    assert "limit" not in ch
    assert ch["target_price"] > 0

    state = create_state(SCENARIO)
    history = [
        {"move": {"reason": "competitor", "offer": 2000, "politeness": 5}, "state": {"price": 2100, "patience": 100}},
        {"move": {"accept": True}, "state": {"price": 2100, "patience": 100, "status": "deal"}},
    ]
    state.update({"status": "deal", "price": 2100, "used_reasons": ["competitor"]})
    skills = skill_scores(SCENARIO, state, history)
    assert set(skills.keys()) == {"opening", "reasons", "tone", "walking_away"}
    assert all(0 <= v <= 100 for v in skills.values())


def test_custom_scenario_tone_drives_opening_and_ongoing_mood():
    friendly = create_custom_scenario({
        "title": "Friendly Deal",
        "seller_name": "shopkeeper",
        "item": "jacket",
        "opening_price": 2000,
        "tone": "friendly",
        "language_code": "en-IN",
        "seller_gender": "male",
    })
    impatient = create_custom_scenario({
        "title": "Impatient Deal",
        "seller_name": "shopkeeper",
        "item": "jacket",
        "opening_price": 2000,
        "tone": "impatient",
        "language_code": "en-IN",
        "seller_gender": "male",
    })
    assert friendly["opening_line"] != impatient["opening_line"]
    assert friendly["speaker"] == "dev_en_conversational"

    f1 = apply_move(friendly, create_state(friendly), {"reason": "budget", "offer": 1800})
    i1 = apply_move(impatient, create_state(impatient), {"reason": "budget", "offer": 1800})
    assert f1["mood"] == "friendly"
    assert i1["mood"] == "annoyed"
