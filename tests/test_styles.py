"""Checks on the challenge's opponent styles: pokerlab/styles.py (the kinds of player and the targets counted from
the HandHQ hands) and web/data/styles.json (scripts/calibrate_styles.js: the pros model moved to each kind). The
page's own play of them is checked by tests/engine_check.js (section 9)."""

import json
from pathlib import Path

import pytest

from pokerlab import oppmodel, styles
from pokerlab.gto import CLASSES

ROOT = Path(__file__).resolve().parents[1]
STYLES = ROOT / "web" / "data" / "styles.json"
TARGETS = ROOT / "data" / "styles-targets.json"
SIM = ROOT / "web" / "data" / "pluribus-sim.json"
needs_styles = pytest.mark.skipif(not (STYLES.exists() and SIM.exists()), reason="run scripts/calibrate_styles.js first")


def test_kinds_of_player():
    assert styles.kind(45, 30) == "lag"  # a maniac counts as loose-aggressive
    assert styles.kind(45, 12) == "lp"
    assert styles.kind(30, 20) == "lag"
    assert styles.kind(12, 9) == "nit"
    assert styles.kind(22, 9) == "tp"
    assert styles.kind(21, 17) == "tag"


def _load():
    """The styles, and the pros model they were moved from (styles.json modelV): the current one, or after the pros
    model has changed, that version as it was published (data/pros-model-v<n>.json). The styles keep playing it."""
    S = json.loads(STYLES.read_text())
    pros = json.loads(SIM.read_text())["model"]
    if S["modelV"] != pros["v"]:
        pros = json.loads((ROOT / "data" / f"pros-model-v{S['modelV']}.json").read_text())
    return S, pros


@needs_styles
def test_every_kind_is_a_whole_model_of_the_pros_shape():
    S, pros = _load()
    assert set(S["kinds"]) == set(styles.KINDS)
    assert S["modelV"] == pros["v"] and S["guard"]["fold"] == pros.get("guard", S["guard"])["fold"]
    for kind, k in S["kinds"].items():
        m = k["model"]
        assert set(m["pre"]) == set(pros["pre"]), kind
        assert all(len(v) == 2 * len(CLASSES) for v in m["pre"].values()), kind
        assert set(m["post"]) == set(pros["post"]), kind
        for key, p in m["post"].items():
            assert len(p) == len(pros["post"][key]) and abs(sum(p) - 1) < 0.01, (kind, key, p)
        assert m["preSize"] and m["postSize"] and m["odds"] == pros["odds"]
        assert sum(k["players"].values()) >= 30, kind  # enough players behind each kind


@needs_styles
def test_tables_are_mixes_of_the_kinds():
    S, _ = _load()
    for key, tab in S["tables"].items():
        assert set(tab["mix"]) <= set(S["kinds"]), key
        assert abs(sum(tab["mix"].values()) - 1) < 0.01, key
    for stake in styles.STAKES:
        tab = S["tables"][stake]
        assert tab["ref"]["spots"]["VPIP"] and tab["hands"] > 20000, stake
    # the stakes differ the way the hands do: 25NL raises less before the flop, and has more nits and loose-passive
    # players, than 1000NL
    vpfr = {k: S["tables"][k]["ref"]["spots"]["PFR"] for k in ("nl25", "nl1000")}
    share = {k: v["yes"] / (v["yes"] + v["no"]) for k, v in vpfr.items()}
    assert share["nl25"] < share["nl1000"] - 0.02
    assert S["tables"]["nl25"]["mix"]["nit"] > S["tables"]["nl1000"]["mix"]["nit"]
    assert S["tables"]["nl25"]["mix"]["lp"] > S["tables"]["nl1000"]["mix"]["lp"]


@needs_styles
def test_a_kind_keeps_the_pros_order_of_hands():
    """Within a preflop spot, a hand the pros played clearly more often than another, and at least as strong (equity
    against a random hand), is not played less often by any kind (a hand's shift is weighted by its strength only, and
    the 1/90 steps of the encoding allow a step's difference)."""
    S, pros = _load()
    eq = S["guard"]["pre"][0]
    bad = 0
    total = 0
    for kind, k in S["kinds"].items():
        for key, s in pros["pre"].items():
            base = [1 - oppmodel.decode(s, i)[0] for i in range(len(CLASSES))]
            mine = [1 - oppmodel.decode(k["model"]["pre"][key], i)[0] for i in range(len(CLASSES))]
            for i in range(len(CLASSES)):
                for j in range(len(CLASSES)):
                    if 0.05 < base[i] - base[j] and eq[i] >= eq[j]:
                        total += 1
                        bad += mine[i] < mine[j] - 1.5 / 90
    assert total > 1000 and bad == 0, f"{bad} of {total} pairs out of order"


@needs_styles
def test_no_kind_folds_the_best_hands_more_than_the_pros():
    """Aces, kings and queens do not tighten (their strength takes them out of a tightening shift), so no kind folds
    them before the flop more often than the pros did, give or take the encoding's steps and the loosening of the
    hands around them."""
    S, pros = _load()
    for kind, k in S["kinds"].items():
        for key, s in k["model"]["pre"].items():
            for cls in ("AA", "KK", "QQ"):
                i = CLASSES.index(cls)
                assert oppmodel.decode(s, i)[0] <= oppmodel.decode(pros["pre"][key], i)[0] + 0.05, (kind, key, cls)


@needs_styles
def test_a_tight_kind_drops_the_weak_hands_first():
    """Defending the big blind against an open, where the pros went on with almost every playable hand alike (big pairs,
    big cards and suited connectors all close to always) and the 2009 nits with about one hand in seven: the nit keeps
    the big pairs and big cards and drops the suited connector."""
    S, pros = _load()
    key = "BB|1|0|0|0"
    go = lambda m, c: 1 - oppmodel.decode(m["pre"][key], CLASSES.index(c))[0]  # noqa: E731
    assert go(pros, "76s") > 0.95 and go(pros, "AKo") > 0.95
    nit = S["kinds"]["nit"]["model"]
    assert go(nit, "JJ") > 0.95 and go(nit, "AKo") > 0.9 and go(nit, "KQs") > 0.85
    assert go(nit, "76s") < 0.5


@needs_styles
def test_the_kinds_differ_where_their_players_do():
    """The loose-passive kind plays more hands than the nit and raises a smaller share of them; the loose-aggressive
    one raises first in more often than the tight-passive one (the opening spot from the cutoff)."""
    S, _ = _load()

    def open_share(kind, key="CO|0|0|0|0"):
        s = S["kinds"][kind]["model"]["pre"][key]
        mixes = [oppmodel.decode(s, i) for i in range(len(CLASSES))]
        w = [6 if len(c) == 2 else 4 if c.endswith("s") else 12 for c in CLASSES]
        go = sum(wi * (1 - m[0]) for wi, m in zip(w, mixes)) / sum(w)
        raise_ = sum(wi * m[2] for wi, m in zip(w, mixes)) / sum(w)
        return go, raise_

    lp, nit, lag, tp = (open_share(k) for k in ("lp", "nit", "lag", "tp"))
    assert lp[0] > nit[0] + 0.1
    assert lp[1] / lp[0] < nit[1] / nit[0]
    assert lag[1] > tp[1] + 0.05


@needs_styles
def test_targets_file_matches_the_styles():
    S, _ = _load()
    T = json.loads(TARGETS.read_text())
    assert set(T["kinds"]) == set(S["kinds"]) and set(T["stakes"]) == set(styles.STAKES)
    for k in S["kinds"]:
        assert S["kinds"][k]["ref"] == T["kinds"][k]["ref"]
