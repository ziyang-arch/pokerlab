"""Checks on the GTO module (pokerlab/gto.py): the preflop model, the solver requests built from the
played line, and, if the solver is built (bash scripts/build_solver.sh), one real solve.
None of these write to the solution cache in data/gto/.
"""

import pytest

from pokerlab import gto
from pokerlab.datasets import BOTS

BOT = BOTS["pluribus"]
needs_data = pytest.mark.skipif(not BOT.exists(), reason="run scripts/fetch_data.sh first")
needs_solver = pytest.mark.skipif(not gto.solver_available(), reason="run scripts/build_solver.sh first")


@pytest.fixture(scope="module")
def hands():
    return BOT.load()


@pytest.fixture(scope="module")
def model(hands):
    return gto.PreflopModel(gto.build_preflop_table(hands, BOT.name))


@needs_data
def test_preflop_mix_is_a_distribution(hands, model):
    n = 0
    for h in hands[:500]:
        for d in h.decisions:
            if d.street == 0 and d.player == BOT.name:
                mix, _ = model.decision_mix(d)
                assert all(0 <= p <= 1 for p in mix) and abs(sum(mix) - 1) < 1e-9
                n += 1
    assert n > 300


@needs_data
def test_flop_ranges(model):
    h = BOT.load_one("41b/187")  # CO (Pluribus) opens to 2bb, BB calls
    line = gto.Line(h)
    assert (h.position(line.oop), h.position(line.ip)) == ("BB", "CO")
    co = model.range_of(h, line.ip)
    bb = model.range_of(h, line.oop)
    for r in (co, bb):
        assert max(r.values()) == pytest.approx(1.0) and min(r.values()) >= 0
    assert co["AA"] > 0.5 and co["72o"] < 0.05  # the opener keeps aces, not 72o
    assert bb["AA"] < 0.3  # the BB 3-bets aces rather than calling


@needs_data
def test_line_pot_and_stacks():
    h = BOT.load_one("41b/187")
    line = gto.Line(h)
    assert line.pot[1] == 450 and line.stack == 9800
    assert line.streets == [1, 2, 3]
    assert line.pot[3] == 450 and line.eff[3] == 9800  # checked down to the river


@needs_data
def test_requests_stay_within_the_stack(hands, model):
    checked = 0
    for h in hands:
        if gto.why_not(h):
            continue
        line = gto.Line(h)
        for street in line.streets:
            req, steps = line.request(street, "AA", "KK")
            eff = line.eff[street]
            assert req["stack"] == eff and req["pot"] > 0
            assert len(req["board"]) == 2 * (street + 2)
            for step, idx in zip(req["path"], steps):
                if "deal" in step:
                    assert idx is None and step["deal"] == h.board[street + 2]
                    continue
                d = h.decisions[idx]
                assert d.street == street
                if step["act"] == "allin":
                    assert step["amount"] == eff
                elif step["act"] in ("bet", "raise"):
                    assert 0 < step["amount"] < eff
                assert all(0 < e["amount"] < eff for e in step.get("extra", []))
        checked += 1
        if checked == 300:
            break
    assert checked == 300


@needs_data
def test_multiway_hands_are_not_solved(hands):
    reasons = {gto.why_not(h) for h in hands}
    assert any(r and "players saw the flop" in r for r in reasons)


@needs_data
@needs_solver
def test_solve_a_hand(model):
    h = BOT.load_one("106/132")  # a 3-bet pot: small ranges, solves in about a second
    out = gto.solve_line(h, model)
    assert "error" not in out, out.get("error")
    nodes = {}
    for p in out["passes"]:
        assert p["result"]["exploitability_pct"] < 2
        for node in p["result"]["nodes"]:
            nodes[p["steps"][node["step"]]] = node
    postflop = [d for d in h.decisions if d.street >= 1]
    assert set(nodes) == {d.index for d in postflop}
    same = {"bet": ("bet", "allin"), "raise": ("raise", "allin")}
    for d in postflop:
        node = nodes[d.index]
        assert abs(sum(node["strategy"]) - 1) < 1e-3 and abs(sum(node["range_strategy"]) - 1) < 1e-3
        assert node["actions"][node["taken"]]["kind"] in same.get(d.kind, (d.kind,))
        cards = lambda x: sorted([x[:2], x[2:]])  # noqa: E731
        assert cards(node["hand"]) == cards(h.hole[d.seat])
        assert len(node["ev"]) == len(node["actions"])


def test_combo_range_scales_and_keeps_actual_hands():
    from pokerlab.gto_passes import combo_range, norm

    assert norm("2sAc") == norm("Ac2s")
    pairs = [["AcKd", 0.5], ["QsQh", 0.25], ["7c2d", 0.0]]
    out = dict(combo_range(pairs, [norm("Td9d")]))
    assert out[norm("AcKd")] == 1.0 and out[norm("QsQh")] == 0.5
    assert norm("7c2d") not in out  # zero weight dropped
    assert out[norm("Td9d")] == 0.001  # the actual hand stays in


@needs_data
def test_jobs_are_self_contained(model):
    import json

    h = BOT.load_one("41b/187")
    job = json.loads(json.dumps(gto.make_job(h, model)))  # survives the trip to another machine
    assert [p["street"] for p in job["passes"]] == [1, 2, 3]
    first, *later = job["passes"]
    assert "oop_range" in first["request"] and "ip_range" in first["request"]
    for p in later:  # ranges come from the previous pass when the job runs
        assert not any(k in p["request"] for k in ("oop_range", "ip_range", "oop_combos", "ip_combos"))
    assert first["request"]["report_ranges"] and not job["passes"][-1]["request"]["report_ranges"]
