"""Checks on the challenge mode's table engine (web/engine.js) and its model of the pros
(pokerlab/oppmodel.py). The engine checks run under Node (tests/engine_check.js): every recorded hand
must replay on the engine with the recorded results, and the pros model must play legal poker close
to the pros' real stats. The key check makes sure the page looks the model up with the same keys the
Python side counted it with."""

import json
import shutil
import subprocess
from pathlib import Path

import pytest

from pokerlab import oppmodel
from pokerlab.datasets import BOTS

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web" / "data"
BOT = BOTS["pluribus"]
needs_node = pytest.mark.skipif(shutil.which("node") is None, reason="needs Node.js")
needs_web = pytest.mark.skipif(not (WEB / "pluribus-sim.json").exists(), reason="run scripts/build_web.py first")
needs_data = pytest.mark.skipif(not BOT.exists(), reason="run scripts/fetch_data.sh first")


def run_check(*args):
    out = subprocess.run(["node", str(ROOT / "tests" / "engine_check.js"), *map(str, args)],
                         capture_output=True, text=True, timeout=600)
    assert out.returncode == 0, out.stdout[-3000:] + out.stderr[-3000:]
    return out.stdout


@needs_node
@needs_web
def test_engine_replays_every_recorded_hand():
    print(run_check())


@needs_node
@needs_web
@needs_data
def test_engine_uses_the_models_keys(tmp_path):
    from pokerlab.gto import preflop_keys

    hands = BOT.load()[:800]
    want = {}
    for h in hands:
        aggr = oppmodel.street_aggressors(h)
        rows = []
        for d in h.decisions:
            if d.street == 0:
                rows.append([d.index, ",".join(preflop_keys(d))])
            else:
                rows.append([d.index, oppmodel.post_keys(d, aggr, oppmodel.group(d.hole, d.board))[0]])
        want[h.hand_id] = rows
    f = tmp_path / "keys.json"
    f.write_text(json.dumps(want))
    out = run_check(f)
    assert "model keys match" in out


@needs_data
def test_model_is_complete_and_normalised():
    m = oppmodel.build(BOT.load()[:3000], BOT.name)
    assert len(m["post"]) == len(oppmodel.all_post_keys())
    for key, p in m["post"].items():
        assert len(p) == (2 if key[1] == "0" else 3) and abs(sum(p) - 1) < 0.01, key
    for key, s in m["pre"].items():
        assert len(s) == 2 * 169, key
        for i in range(169):
            mix = oppmodel.decode(s, i)
            assert min(mix) >= 0 and abs(sum(mix) - 1) < 1e-9
    # the pros raise aces from any seat and fold the worst hands under the gun
    assert oppmodel.preflop_mix(m, ["UTG|0|0|0|0"], "AA")[2] > 0.9
    assert oppmodel.preflop_mix(m, ["UTG|0|0|0|0"], "72o")[0] > 0.95


def test_board_trips_full_house_counts_as_the_pair():
    assert oppmodel.group("7h7s", ["As", "Ah", "Ac"]) == "T"  # sevens over aces: as good as an overpair
    assert oppmodel.group("QsQd", ["7s", "7d", "7c", "Kc"]) == "M"  # queens under a king on the board
    assert oppmodel.group("AhKd", ["7s", "7d", "7c", "Kc"]) == "T"
    assert oppmodel.group("KhKd", ["Ks", "7c", "7d"]) == "N"  # a real full house
    assert oppmodel.group("Kh3c", ["7s", "7d", "7c", "Kc", "Kd"]) == "N"  # the hand's king makes the three of a kind
    assert oppmodel.group("Ah2c", ["Ac", "Ad", "As"]) == "N"  # quads


@needs_data
def test_model_never_folds_the_best_hands():
    """Version 1 folded aces and kings preflop (up to 99% facing a cold four-bet) and straights or
    better to a raise on the flop (up to half the time); the pros never did either."""
    from pokerlab.gto import CLASSES

    m = oppmodel.build(BOT.load(), BOT.name)
    assert m["v"] == oppmodel.VERSION
    for key, s in m["pre"].items():
        for cls in ("AA", "KK"):
            assert oppmodel.decode(s, CLASSES.index(cls))[0] < 0.05, (key, cls)
    for key, p in m["post"].items():
        if key[0] == "1" and key[1] != "0" and key[-1] == "N":
            assert p[0] < 0.05, key
        if key[1] != "0":  # facing a bet: no stronger group folds more than a weaker one
            folds = [m["post"][key[:-1] + g][0] for g in "MTSN"]
            assert folds == sorted(folds, reverse=True), key


@needs_web
def test_page_keeps_every_older_model():
    """Saved challenge hands replay with the model they were played against (web/engine.js modelAt)."""
    sim = json.loads((WEB / "pluribus-sim.json").read_text())
    assert sim["model"]["v"] == oppmodel.VERSION
    assert sorted(sim["models"], key=int) == [str(v) for v in range(1, oppmodel.VERSION)]
    for v, model in sim["models"].items():
        assert model["v"] == int(v)
        assert model == json.loads((ROOT / "data" / f"pros-model-v{v}.json").read_text())


@needs_node
@needs_web
def test_guard_overrules_plainly_wrong_calls_and_folds():
    """Facing a bet, the model folds a call that would not pay even against random hands, and never folds a
    hand with the guard's equity (web/engine.js guardMix; tests/guard_check.js)."""
    out = subprocess.run(["node", str(ROOT / "tests" / "guard_check.js")], capture_output=True, text=True, timeout=600)
    assert out.returncode == 0, out.stdout[-3000:] + out.stderr[-3000:]
    assert "none below the price" in out.stdout
