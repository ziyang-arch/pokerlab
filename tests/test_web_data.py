"""Checks on the web trainer's data (web/data/*.json, written by scripts/build_web.py).

The page recomputes pots and amounts to call by adding up the exported actions, so
these tests replay the JSON the same way and compare with the snapshots taken by
the Python replay. They need only the committed JSON, not the raw datasets.
"""

import json
from pathlib import Path

import pytest

from pokerlab.handtype import label, preflop_group

PRE = {"PP", "pp", "BW", "As", "SC", "X"}
WEB = Path(__file__).resolve().parents[1] / "web" / "data"
INDEX = WEB / "index.json"
pytestmark = pytest.mark.skipif(not INDEX.exists(), reason="run scripts/build_web.py first")


def datasets():
    if not INDEX.exists():
        return []
    return [entry for entry in json.loads(INDEX.read_text())]


@pytest.mark.parametrize("entry", datasets(), ids=lambda e: e["key"])
def test_web_data_is_consistent(entry):
    data = json.loads((WEB.parent / entry["file"]).read_text())
    assert data["hands"], "no hands exported"
    n_quiz = 0
    for h in data["hands"]:
        n = len(h["p"])
        assert n in (2, 6) and len(h["h"]) == n and len(h["net"]) == n
        assert abs(sum(h["net"])) < 0.02, f"{h['id']}: chips not conserved"
        assert len(h["b"]) in (0, 6, 8, 10)

        # replay the exported actions the way web/app.js does
        commit = [min(b, s) for b, s in zip(h["bl"], h["s"])]
        stacks = [s - c for s, c in zip(h["s"], commit)]
        pot = sum(commit)
        street = 0
        states = []
        for seat, st, kind, added, to, size, allin in h["a"]:
            if st != street:
                street, commit = st, [0] * n
            states.append((pot, max(commit) - commit[seat], stacks[seat], max(commit)))
            if kind in "br":
                assert abs(commit[seat] + added - to) < 0.02, f"{h['id']}: raise-to mismatch"
            pot += added
            commit[seat] += added
            stacks[seat] -= added
            assert bool(allin) == (added > 0 and abs(stacks[seat]) < 0.005)

        for idx, q_pot, q_call, q_stack, q_bet, spot, lab in h["q"]:
            n_quiz += 1
            street = h["a"][idx][1]
            board = [h["b"][i : i + 2] for i in range(0, 2 * [0, 3, 4, 5][street], 2)]
            assert lab == label(h["h"][h["hero"]], board), f"{h['id']} action {idx}: hand label"
            assert (lab[0] in PRE) == (street == 0) and h["pg"] == preflop_group(h["h"][h["hero"]])
            assert h["a"][idx][0] == h["hero"], f"{h['id']}: quiz action is not the bot's"
            got = states[idx]
            assert all(abs(x - y) < 0.02 for x, y in zip(got, (q_pot, q_call, q_stack, q_bet))), \
                f"{h['id']} action {idx}: page state {got} != replay {(q_pot, q_call, q_stack, q_bet)}"
            if spot:
                assert h["a"][idx][1] == 0 and spot in data["grids"]
    assert n_quiz > 1000


def test_page_files_are_version_stamped():
    """index.html and index.json must carry the current content hashes, or browsers can mix a fresh
    page with a stale cached app.js. Fix: python3 scripts/build_web.py --stamp"""
    import hashlib
    import re

    root = WEB.parents[1]
    short = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()[:10]  # noqa: E731
    html = (root / "index.html").read_text()
    links = re.findall(r'"(web/[\w.-]+\.(?:js|css))(?:\?v=([0-9a-f]+))?"', html)
    assert {"web/style.css", "web/app.js"} <= {a for a, _ in links}
    for asset, v in links:
        assert v == short(root / asset), f"{asset} stamp is stale: run python3 scripts/build_web.py --stamp"
    for entry in json.loads(INDEX.read_text()):
        assert entry.get("v") == short(WEB.parent / entry["file"]), "data stamp is stale: run build_web.py --stamp"
        if entry.get("sim"):
            assert entry.get("simv") == short(WEB.parent / entry["sim"]), "data stamp is stale: run build_web.py --stamp"


def test_page_scripts_load_in_order():
    """Each script uses the ones before it: web/app.js the engine, web/tourney.js app.js's helpers, web/practice.js
    (the practice report) tourney.js's grading, drawing and file helpers, web/formats.js the engine, web/handhistory.js
    both, and web/hands.js (my hands), which starts the view, all of them and web/handimage.js and web/entry.js, which
    only define their parts; web/analytics.js stays before tourney.js. web/wiki.js (knowledge) comes last: it hides
    the other views' boxes, which hands.js may have shown, when it starts its own."""
    import re

    html = (WEB.parents[1] / "index.html").read_text()
    scripts = re.findall(r'<script src="(web/[\w.-]+\.js)', html)
    assert scripts == ["web/engine.js", "web/app.js", "web/analytics.js", "web/tourney.js", "web/practice.js",
                       "web/formats.js", "web/handhistory.js", "web/handimage.js", "web/entry.js", "web/hands.js",
                       "web/wiki.js"]
