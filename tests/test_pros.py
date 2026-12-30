"""The human pros of Pluribus's games as practice subjects (scripts/build_web.py build_pros): one quiz file each,
listed in web/data/index.json, whose hands are seen from that pro's seat and quiz that pro's own decisions."""

import json
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web" / "data"
needs_web = pytest.mark.skipif(not (WEB / "index.json").exists(), reason="run scripts/build_web.py first")


def pros():
    return [e for e in json.loads((WEB / "index.json").read_text()) if e.get("group") == "pros"]


@needs_web
def test_pros_are_listed_with_their_style():
    entries = pros()
    assert len(entries) >= 8
    assert len({e["key"] for e in entries}) == len(entries)
    for e in entries:
        assert e["key"].startswith("pro-") and e["of"] == "Pluribus" and e["format"] == "6-max, 100bb"
        assert (WEB.parent / e["file"]).exists(), e["file"]
        s = e["style"]
        assert s["hands"] >= 1300 and 0 < s["pfr"] <= s["vpip"] < 1 and 0 <= s["afq"] <= 1


@needs_web
def test_a_pros_hands_quiz_that_pro():
    for e in pros()[:3]:
        d = json.loads((WEB.parent / e["file"]).read_text())
        assert d["bot"] == e["bot"] and d["of"] == "Pluribus" and d["hands"]
        assert {"RFI CO", "vs open: BB"} <= set(d["grids"])
        for h in d["hands"]:
            assert h["p"][h["hero"]] == e["bot"]
            assert h["q"] and all(h["a"][q[0]][0] == h["hero"] for q in h["q"])  # the pro's own decisions
            assert "g" not in h  # no GTO answers: the solver ran on Pluribus's decisions only
