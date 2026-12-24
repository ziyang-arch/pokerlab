"""Checks on My hands (web/handhistory.js, web/formats.js), run under Node (tests/hands_check.js): every Pluribus hand,
written out as PokerStars text, must read back as the same hand and replay with the same decisions, references
and stats as the record; so must it in the other formats read, typed in, told in the short form and sent as a link.
Hands written by hand cover antes and side pots, a 9-handed table, heads-up, run it twice and the hands left out; and
a file's records must pass the shape check only as read() writes them."""

import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web" / "data"
needs_node = pytest.mark.skipif(shutil.which("node") is None, reason="needs Node.js")
needs_web = pytest.mark.skipif(not (WEB / "pluribus-sim.json").exists(), reason="run scripts/build_web.py first")


@needs_node
@needs_web
def test_hand_histories_read_and_replay():
    out = subprocess.run(["node", str(ROOT / "tests" / "hands_check.js")], capture_output=True, text=True, timeout=600)
    assert out.returncode == 0, out.stdout[-3000:] + out.stderr[-3000:]
    assert "hands_check: all good" in out.stdout
