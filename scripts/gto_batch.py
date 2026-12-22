"""Pre-solve hands so their GTO answers are instant (quiz.py --solved, replay.py --gto, the web trainer).

    python3 scripts/gto_batch.py --bot pluribus --hands 100     # solve 100 more hands
    python3 scripts/gto_batch.py --bot pluribus --all           # every solvable hand (about 9 hours)
    python3 scripts/gto_batch.py --bot deepstack --hours 8      # keep solving for 8 hours
    python3 scripts/gto_batch.py --status                       # how many hands are solved

Takes the heads-up hands in which the bot acted after the flop, in a fixed random order (hands in the
web trainer's data first), so a later run continues where an earlier one stopped. Results are added
to data/gto/<bot>.jsonl. A hand takes about 20 s for Pluribus and about a minute for DeepStack, using
every CPU core. On a Mac, keep the machine awake while it runs:

    caffeinate -i python3 scripts/gto_batch.py --bot pluribus --all

Afterwards, python3 scripts/build_web.py puts the answers into the web trainer.
"""

from __future__ import annotations

import argparse
import json
import random
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from pokerlab import gto  # noqa: E402
from pokerlab.datasets import BOTS  # noqa: E402


def eligible(bot, hands) -> list:
    """Solvable hands where the bot made a postflop decision, web-trainer hands first."""
    pool = [h for h in hands if gto.why_not(h) is None
            and any(d.player == bot.name and d.street >= 1 for d in h.decisions)]
    random.Random(0).shuffle(pool)
    web = ROOT / "web" / "data" / f"{bot.key}.json"
    if web.exists():
        ids = {h["id"] for h in json.loads(web.read_text())["hands"]}
        pool.sort(key=lambda h: h.hand_id not in ids)  # stable: keeps the random order within each group
    return pool


def status() -> None:
    for key, bot in BOTS.items():
        if not bot.exists():
            print(f"{key}: data not downloaded")
            continue
        hands = bot.load()
        g = gto.GTO(bot, hands)
        pool = eligible(bot, hands)
        done = [g.cached(h) for h in pool if g.cached(h)]
        full = sum(1 for e in done if not e.get("error"))
        walls = [e["wall"] for e in done if "wall" in e]
        avg = f", {sum(walls) / len(walls):.0f} s per hand on average" if walls else ""
        print(f"{key}: {len(done):,} of {len(pool):,} solvable hands solved ({full:,} completely){avg}")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--bot", choices=sorted(BOTS), default="pluribus")
    ap.add_argument("--hands", type=int, help="solve this many more hands")
    ap.add_argument("--hours", type=float, help="stop starting new hands after this many hours")
    ap.add_argument("--all", action="store_true", help="solve every solvable hand")
    ap.add_argument("--status", action="store_true")
    args = ap.parse_args()

    if args.status:
        status()
        return
    if not (args.hands or args.hours or args.all):
        ap.error("say how much to solve: --hands N, --hours H or --all")
    if not gto.solver_available():
        raise SystemExit("The solver is not built. Run: bash scripts/build_solver.sh")

    bot = BOTS[args.bot]
    hands = bot.load()
    g = gto.GTO(bot, hands)
    todo = [h for h in eligible(bot, hands) if not g.cached(h)]
    if args.hands:
        todo = todo[: args.hands]
    deadline = time.time() + args.hours * 3600 if args.hours else None
    print(f"{len(todo):,} hands to solve for {bot.name}. Ctrl-C stops (finished hands are kept).", flush=True)
    t0 = time.time()
    try:
        for i, h in enumerate(todo, 1):
            if deadline and time.time() > deadline:
                print("Time is up.")
                break
            e = g.solve(h)
            accs = " ".join(f"{('flop', 'turn', 'river')[p['street'] - 1]} {p['result']['exploitability_pct']:.1f}%"
                            for p in e.get("passes", []))
            rate = (time.time() - t0) / i
            eta = f"ETA {rate * (len(todo) - i) / 60:.0f} min" if not deadline else ""
            err = f"  ({e['error']})" if e.get("error") else ""
            print(f"[{i}/{len(todo)}] {h.hand_id:>8}  {e.get('wall', 0):5.1f}s  accuracy {accs}  {eta}{err}", flush=True)
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
