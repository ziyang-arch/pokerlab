"""Print bot hands (Pluribus or DeepStack) in readable form.

    python3 scripts/replay.py 45/35              # one hand by id (session/hand)
    python3 scripts/replay.py --random 3         # three random hands Pluribus played past preflop
    python3 scripts/replay.py --biggest 5        # Pluribus's five biggest pots
    python3 scripts/replay.py --river-overbets 5 # hands where Pluribus overbet the river
    python3 scripts/replay.py --turn-donks 5     # hands where Pluribus led the turn into the flop bettor
    python3 scripts/replay.py --bot deepstack --random 2
"""

from __future__ import annotations

import argparse
import random
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from pokerlab import phh  # noqa: E402
from pokerlab.datasets import BOTS  # noqa: E402
from pokerlab.display import render  # noqa: E402



def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("hand_id", nargs="?",
                    help="Pluribus: folder/file, e.g. 45/35. DeepStack: line number in all_hands.log")
    ap.add_argument("--bot", choices=sorted(BOTS), default="pluribus")
    ap.add_argument("--random", type=int, metavar="N")
    ap.add_argument("--biggest", type=int, metavar="N")
    ap.add_argument("--river-overbets", type=int, metavar="N")
    ap.add_argument("--turn-donks", type=int, metavar="N")
    ap.add_argument("--seed", type=int)
    ap.add_argument("--hide", action="store_true", help="hide hole cards other than the bot's")
    args = ap.parse_args()

    bot = BOTS[args.bot]
    BOT = bot.name
    if args.hand_id:
        h = bot.load_one(args.hand_id)
        print(render(h, hero=h.seat_of(BOT), reveal=not args.hide))
        return

    hands = bot.load()
    rng = random.Random(args.seed)
    pick: list[phh.Hand] = []
    if args.random:
        pool = [h for h in hands if h.saw_street(h.seat_of(BOT), 1)]
        pick = rng.sample(pool, args.random)
    elif args.biggest:
        pick = sorted(hands, key=lambda h: -abs(h.net(h.seat_of(BOT))))[: args.biggest]
    elif args.river_overbets:
        pool = [h for h in hands if any(
            d.player == BOT and d.street == 3 and d.kind == "bet" and d.bet_fraction > 1.05 for d in h.decisions)]
        pick = rng.sample(pool, min(args.river_overbets, len(pool)))
    elif args.turn_donks:
        pool = []
        for h in hands:
            flop_aggr = [d.seat for d in h.decisions if d.street == 1 and d.aggressive]
            for d in h.decisions:
                if (d.player == BOT and d.street == 2 and d.kind == "bet" and flop_aggr
                        and flop_aggr[-1] != d.seat and flop_aggr[-1] not in d.acted_before):
                    pool.append(h)
                    break
        pick = rng.sample(pool, min(args.turn_donks, len(pool)))
    else:
        ap.print_help()
        return
    for h in pick:
        print(render(h, hero=h.seat_of(BOT), reveal=not args.hide))
        print("\n" + "─" * 60 + "\n")


if __name__ == "__main__":
    main()
