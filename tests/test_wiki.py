"""Checks on Knowledge (web/wiki.js), run under Node (tests/wiki_check.js): the MDF, pot odds and call-or-fold
drills' formulas, cheat sheet, random spots, choices and the grading of typed answers."""

import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
needs_node = pytest.mark.skipif(shutil.which("node") is None, reason="needs Node.js")


@needs_node
def test_wiki_drills():
    out = subprocess.run(["node", str(ROOT / "tests" / "wiki_check.js")], capture_output=True, text=True, timeout=120)
    assert out.returncode == 0, out.stdout[-3000:] + out.stderr[-3000:]
    assert "wiki_check: all good" in out.stdout
