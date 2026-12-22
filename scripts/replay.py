"""Print bot hands (Pluribus or DeepStack) in readable form.

    python3 scripts/replay.py 45/35              # one hand by id (session/hand)
    python3 scripts/replay.py --random 3         # three random hands Pluribus played past preflop
    python3 scripts/replay.py --biggest 5        # Pluribus's five biggest pots
    python3 scripts/replay.py --river-overbets 5 # hands where Pluribus overbet the river
    python3 scripts/replay.py --turn-donks 5     # hands where Pluribus led the turn into the flop bettor
    python3 scripts/replay.py --bot deepstack --random 2
    python3 scripts/replay.py 41b/187 --gto      # add the GTO answer under every decision

With --gto, each heads-up postflop decision gets the solver's mix for that player's hand and how the
action played scores; preflop decisions get the bot's own (smoothed) frequencies as an approximation.
A hand that isn't solved yet is solved first: about 20 s for Pluribus, about a minute for DeepStack.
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

GTO_NOTE_MIN = 0.97  # preflop: skip decisions the bot makes this reliably (e.g. folding 72o)


def gto_notes(g, h: phh.Hand) -> dict[int, str]:
    from pokerlab import gto

    notes = {}
    reason = gto.why_not(h)
    if reason is None:
        if not g.cached(h):
            print(f"Solving hand {h.hand_id}…", file=sys.stderr, flush=True)
        e = g.solve(h)
        if e.get("error"):
            print(f"  ({e['error']})", file=sys.stderr)
        for idx, node in g.nodes(h).items():
            notes[idx] = gto.compact(node, h.decisions[idx])
    for d in h.decisions:
        if d.street == 0:
            mix, _ = g.preflop.decision_mix(d)
            if max(mix) < GTO_NOTE_MIN:
                notes[d.index] = gto.preflop_compact(mix, d)
        elif reason and d.index not in notes:
            notes[d.index] = f"GTO: not solved ({reason})"
    return notes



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
    ap.add_argument("--gto", action="store_true", help="show the GTO answer under each decision")
    args = ap.parse_args()

    bot = BOTS[args.bot]
    BOT = bot.name
    g = None
    if args.gto:
        from pokerlab.gto import GTO

        g = GTO(bot)

    def show(h: phh.Hand) -> None:
        notes = gto_notes(g, h) if g else None
        print(render(h, hero=h.seat_of(BOT), reveal=not args.hide, notes=notes))

    if args.hand_id:
        show(bot.load_one(args.hand_id))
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
        show(h)
        print("\n" + "─" * 60 + "\n")


if __name__ == "__main__":
    main()
