"""Correctness checks against the recorded results of the bot hand histories.

Run:  python3 -m pytest -q
Needs the data: bash scripts/fetch_data.sh
"""

from pathlib import Path

import pytest

from pokerlab import phh
from pokerlab.cards import combos, grid_classes, hand_class
from pokerlab.evaluator import best, describe

DATA = Path(__file__).resolve().parents[1] / "data/raw/phh-dataset/data/pluribus"
needs_data = pytest.mark.skipif(not DATA.exists(), reason="run scripts/fetch_data.sh first")


@pytest.fixture(scope="module")
def hands():
    return phh.load_dir(DATA)


@needs_data
def test_all_hands_replay_to_recorded_stacks(hands):
    assert len(hands) == 10_000
    errors = [(h.hand_id, e) for h in hands for e in phh.validate(h)]
    assert errors == []


@needs_data
def test_evaluator_picks_the_paid_winner_at_every_showdown(hands):
    # All stacks start equal, so there are no side pots: the best hand(s) take the pot.
    n = 0
    for h in hands:
        sd = h.showdown_seats
        if not sd:
            continue
        ranks = {s: best(h.hole[s], h.board) for s in sd}
        top = max(ranks.values())
        assert {s for s in sd if ranks[s] == top} == {s for s in sd if h.won_chips(s) > 0}, h.hand_id
        n += 1
    assert n > 1000


def test_hand_classes_and_grid():
    assert hand_class("AsKd") == "AKo"
    assert hand_class("7h8h") == "87s"
    assert hand_class("2c2d") == "22"
    cells = [c for row in grid_classes() for c in row]
    assert len(set(cells)) == 169
    assert sum(combos(c) for c in cells) == 1326


def test_evaluator_ordering():
    board = ["Jh", "3c", "4d", "Qc", "Kc"]
    assert best("AcTc", board) > best("AsKd", board) > best("5sJs", board)
    assert describe(best("2s2d", ["2h", "2c", "Kd", "Qc", "Ks"])) == "four 2s"
    assert describe(best("Ah2d", ["3c", "4d", "5s", "Kh", "Kd"])) == "straight, 5-high"


DEEPSTACK = Path(__file__).resolve().parents[1] / "data/raw/deepstack/DeepStack_vs_IFP_pros/DeepStack_logs/ACPC/all_hands.log"


@pytest.mark.skipif(not DEEPSTACK.exists(), reason="run scripts/fetch_data.sh --deepstack first")
def test_deepstack_logs_replay_to_recorded_payoffs():
    from pokerlab import acpc

    hands = acpc.load_log(DEEPSTACK)
    assert len(hands) == 45_037
    assert [e for h in hands for e in phh.validate(h)] == []
    # heads-up: the button (SB) is in position after the flop
    h = next(h for h in hands if any(d.street == 1 for d in h.decisions))
    flop = [d for d in h.decisions if d.street == 1]
    assert flop[0].position == "BB" and not flop[0].in_position_postflop()
