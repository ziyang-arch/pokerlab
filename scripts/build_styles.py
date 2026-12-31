#!/usr/bin/env python3
"""Count the challenge's opponent styles from the HandHQ hands (pokerlab/styles.py) into data/styles-targets.json,
for scripts/calibrate_styles.js, which writes web/data/styles.json.

usage: python3 scripts/build_styles.py [--raw data/raw/handhq]

The HandHQ files (100 of the 1,000-hand .phhs files at each stake, about 220 MB) come from the history of the PHH
dataset's repository: bash scripts/fetch_data.sh --handhq. Run scripts/build_web.py first: the targets are counted under
the preflop keys of the pros model in web/data/pluribus-sim.json.
"""

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "scripts"))

from pokerlab import styles  # noqa: E402
from build_web import REF_SPOTS  # noqa: E402

OUT = ROOT / "data" / "styles-targets.json"


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--raw", type=Path, default=ROOT / "data" / "raw" / "handhq")
    args = ap.parse_args()
    sim = json.loads((ROOT / "web" / "data" / "pluribus-sim.json").read_text())
    pre_keys = set(sim["model"]["pre"])
    data = styles.build(args.raw, pre_keys, REF_SPOTS)
    data["modelV"] = sim["model"]["v"]
    OUT.write_text(json.dumps(data, separators=(",", ":")))
    print(f"-> {OUT.relative_to(ROOT)} ({OUT.stat().st_size / 1e3:.0f} kB)")

    def rate(r, spots, yes):
        n = sum(v for s in spots for v in r["spots"].get(s, {}).values())
        y = sum(r["spots"].get(s, {}).get(k, 0) for s in spots for k in yes)
        return f"{100 * y / n:5.1f}" if n else "    –"
    cols = [("VPIP", ["VPIP"], ["yes"]), ("PFR", ["PFR"], ["yes"]), ("3bet", ["vs open: all"], ["raise"]),
            ("F3b", ["vs 3-bet: as opener"], ["fold"]), ("Cbet", ["flop c-bet"], ["bet"]),
            ("FvCb", ["vs flop c-bet"], ["fold"]), ("WTSD", ["WTSD"], ["yes"]), ("AFq", ["postflop AFq"], ["agg"])]
    print(f"{'':8} {'hands':>8} " + " ".join(f"{c[0]:>5}" for c in cols) + "  mix")
    for k, s in data["stakes"].items():
        print(f"{k:8} {s['ref']['hands']:>8} " + " ".join(rate(s["ref"], sp, y) for _, sp, y in cols) + "  "
              + " ".join(f"{a} {100 * x:.0f}%" for a, x in s["mix"].items()))
    for k, s in data["kinds"].items():
        print(f"{k:8} {s['ref']['hands']:>8} " + " ".join(rate(s["ref"], sp, y) for _, sp, y in cols)
              + f"  players {s['players']}")


if __name__ == "__main__":
    main()
