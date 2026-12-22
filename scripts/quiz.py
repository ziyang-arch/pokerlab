"""Quiz: you sit in the bot's seat (Pluribus or DeepStack). Decide, then see what it did.

    python3 scripts/quiz.py                    # mixed spots from all streets
    python3 scripts/quiz.py --street river     # river decisions only
    python3 scripts/quiz.py --street preflop --seed 1
    python3 scripts/quiz.py --bot deepstack    # heads-up spots from DeepStack's match

At each prompt type one of:
    f            fold
    x            check
    c            call
    b 50%  /  b 3     bet (as % of pot, or in big blinds)
    r 9               raise to 9bb (or r 300% for a pot-relative raise size)
    s            skip     q  quit

You match Pluribus if you pick the same kind of action (fold / check-or-call /
bet-or-raise); the size is shown for comparison. Pluribus plays a *mixed*
strategy, so a mismatch is not automatically a mistake: for preflop spots
the quiz also shows how often Pluribus took each action with that hand.
"""

from __future__ import annotations

import argparse
import random
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from pokerlab import phh  # noqa: E402
from pokerlab.spots import interesting, kind_group, load_grids, preflop_spot  # noqa: E402
from pokerlab.datasets import BOTS  # noqa: E402
from pokerlab.cards import pretty  # noqa: E402
from pokerlab.display import action_text, fmt_bb, render  # noqa: E402


def ask(d: phh.Decision) -> tuple[str, float | None] | None:
    bb = d.hand.big_blind
    opts = "f / c" if d.to_call else "x / b <size>"
    opts = f"{opts} / {'r <to>' if d.to_call else ''}".rstrip(" /") + " / s / q"
    while True:
        try:
            raw = input(f"Your move ({opts}) > ").strip().lower()
        except EOFError:
            return None
        if raw in ("q", "quit"):
            return None
        if raw in ("s", "skip"):
            return ("skip", None)
        if raw in ("f", "fold"):
            return ("fold", None)
        if raw in ("x", "k", "check"):
            if d.to_call:
                print("  You're facing a bet: you can fold, call or raise.")
                continue
            return ("check", None)
        if raw in ("c", "call"):
            if not d.to_call:
                print("  Nothing to call: check (x) or bet (b).")
                continue
            return ("call", None)
        m = re.fullmatch(r"([br])\s*([\d.]+)\s*(%|bb)?", raw)
        if m:
            amount = float(m.group(2))
            if m.group(3) == "%":  # bet as % of pot
                frac = amount / 100
            else:
                chips = amount * bb
                if d.to_call:  # raise-to amount -> pot-relative raise size
                    if chips <= d.street_bet_before:
                        print(f"  A raise must be to more than {fmt_bb(d.street_bet_before / bb)}.")
                        continue
                    frac = (chips - d.street_bet_before) / (d.pot_before + d.to_call)
                else:
                    frac = chips / d.pot_before if d.pot_before else 0
            return ("raise" if d.to_call else "bet", frac)
        print("  Didn't understand. Examples: f, x, c, b 50%, b 3, r 9")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--street", choices=["all", "preflop", "flop", "turn", "river", "postflop"], default="all")
    ap.add_argument("--seed", type=int)
    ap.add_argument("--bot", choices=sorted(BOTS), default="pluribus",
                    help="pluribus: 6-max, 100bb; deepstack: heads-up, 200bb")
    args = ap.parse_args()

    bot = BOTS[args.bot]
    BOT = bot.name
    hands = bot.load()
    grids = load_grids(bot, hands)
    want = {"all": {0, 1, 2, 3}, "preflop": {0}, "flop": {1}, "turn": {2}, "river": {3}, "postflop": {1, 2, 3}}[args.street]
    pool = [d for h in hands for d in h.decisions if d.player == BOT and d.street in want and interesting(d, grids)]
    rng = random.Random(args.seed)
    rng.shuffle(pool)
    print(f"{len(pool):,} {BOT} decisions in the pool. Type q to stop.\n")

    played = matched = 0
    for d in pool:
        h = d.hand
        bb = h.big_blind
        print("═" * 64)
        print(render(h, upto=d.index, hero=d.seat, reveal=False))
        print(f"\nYou are {d.position} with {pretty(d.hole)}.  Pot {fmt_bb(d.pot_before / bb)}"
              f"  ·  to call {fmt_bb(d.to_call / bb)}  ·  stack {fmt_bb(d.stack_before / bb)}")
        ans = ask(d)
        if ans is None:
            break
        if ans[0] == "skip":
            continue
        played += 1
        same = kind_group(ans[0]) == kind_group(d.kind)
        matched += same
        print(f"\n{BOT} {action_text(d)}.   {'✓ same kind of action' if same else '✗ different'}")
        if same and ans[1] is not None and d.aggressive:
            theirs = d.bet_fraction if d.kind == "bet" else d.raise_fraction
            label = "pot" if d.kind == "bet" else "pot (raise increment over pot after calling)"
            print(f"   Size: you {100 * ans[1]:.0f}% vs {BOT} {100 * theirs:.0f}% {label}")
        spot = preflop_spot(d)
        f = grids.get(spot, {}).get(d.hand_class) if spot else None
        if f:
            n = sum(f.values())
            mix = ", ".join(f"{k} {100 * v / n:.0f}%" for k, v in sorted(f.items(), key=lambda kv: -kv[1]))
            print(f"   Across all hands, {BOT} with {d.hand_class} in '{spot}': {mix}  (n={n})")
            mine = sum(v for k, v in f.items() if kind_group(k) == kind_group(ans[0]))
            if not same and mine:
                print(f"   Your choice is part of its mix ({100 * mine / n:.0f}% of the time), so it isn't a clear mistake.")
        print("\n" + render(h, hero=d.seat, reveal=True))
        print(f"\nScore: {matched}/{played} matched")
        try:
            input("\n[Enter] next ")
        except EOFError:
            break
    if played:
        print(f"\nFinal: matched {BOT} on {matched} of {played} decisions ({100 * matched / played:.0f}%).")


if __name__ == "__main__":
    main()
