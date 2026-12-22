"""Quiz: you sit in the bot's seat (Pluribus or DeepStack). Decide, then see what it did.

    python3 scripts/quiz.py                    # mixed spots from all streets
    python3 scripts/quiz.py --street river     # river decisions only
    python3 scripts/quiz.py --street preflop --seed 1
    python3 scripts/quiz.py --bot deepstack    # heads-up spots from DeepStack's match
    python3 scripts/quiz.py --solved           # only spots whose GTO answer is already computed

At each prompt type one of:
    f            fold
    x            check
    c            call
    b 50%  /  b 3     bet (as % of pot, or in big blinds)
    r 9               raise to 9bb (or r 300% for a pot-relative raise size)
    s            skip     q  quit

You match Pluribus if you pick the same kind of action (fold / check-or-call /
bet-or-raise); the size is shown for comparison. Pluribus plays a *mixed*
strategy, so a mismatch is not automatically a mistake.

GTO answers (see pokerlab/gto.py):
  - postflop, heads-up pots: the solver's mix for this hand and the EV of each
    action, so you see how much your choice costs. A hand is solved the first
    time it comes up (about 20 s for Pluribus, a minute for DeepStack; the quiz
    solves upcoming spots while you think) and cached in data/gto/.
    Pre-solve a pool with scripts/gto_batch.py, then use --solved.
  - preflop: the bot's own frequencies with that hand in that spot (smoothed),
    as an approximation of GTO.
  - pots with three or more players: no GTO answer (two-player solvers only).
"""

from __future__ import annotations

import argparse
import random
import re
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from pokerlab import gto, phh  # noqa: E402
from pokerlab.spots import interesting, kind_group, load_grids  # noqa: E402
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


def answer_amount(d: phh.Decision, kind: str, frac: float | None) -> float | None:
    """A bet or raise answer as the street total in chips (what the solver's actions use)."""
    if frac is None:
        return None
    if kind == "bet":
        return frac * d.pot_before
    return d.street_bet_before + frac * (d.pot_before + d.to_call)


class GtoScore:
    def __init__(self):
        self.n = self.ok = 0
        self.loss = 0.0

    def add(self, ok: bool, loss: float) -> None:
        self.n += 1
        self.ok += ok
        self.loss += loss

    def text(self) -> str:
        if not self.n:
            return ""
        return (f"GTO-approved on {self.ok}/{self.n} solved spots, "
                f"average cost {self.loss / self.n:.2f}bb per decision")


def show_preflop_gto(g: gto.GTO, d: phh.Decision, ans: str, BOT: str) -> None:
    mix, n = g.preflop.decision_mix(d)
    print("   " + gto.preflop_text(mix, n, BOT, d.hand_class))
    mine = mix[gto.ACTIONS.index(gto.GROUP[ans])]
    if gto.GROUP[ans] != gto.GROUP[d.kind] and mine >= 0.05:
        print(f"   Your choice is part of that mix ({100 * mine:.0f}%), so it isn't a clear mistake.")


def show_postflop_gto(g: gto.GTO, pf: gto.Prefetcher | None, d: phh.Decision, ans: tuple, BOT: str,
                      score: GtoScore) -> None:
    h = d.hand
    reason = gto.why_not(h)
    if reason:
        print(f"   GTO: no answer ({reason}).")
        return
    if not g.cached(h):
        if pf is None:
            print("   GTO: not solved yet (solver not built: bash scripts/build_solver.sh).")
            return
        print("   Solving this hand… ", end="", flush=True)
        t = time.time()
        pf.wait(h)
        print(f"{time.time() - t:.0f}s")
    e = g.cached(h) or {}
    node = g.nodes(h).get(d.index)
    if node is None or not node.get("strategy"):
        print(f"   GTO: no answer ({e.get('error') or 'this decision was not reached by the solver'}).")
        return
    kind, frac = ans
    amount = answer_amount(d, kind, frac)
    you = gto.match_action(node, kind, amount)
    bot = node["taken"]
    marks = {bot: f"← {BOT}"}
    if you is not None:
        marks[you] = "← you" + (f" and {BOT}" if you == bot else "")
    print(f"\n   GTO with {pretty(d.hole)}   (frequency · EV against the best option · whole range)"
          f"   solver accuracy ≈{node['expl']:.1f}% of the pot")
    print("\n".join(gto.node_table(node, d, marks)))
    if you is None:
        print("   Your action isn't in the solver's tree here.")
    else:
        if amount is not None and abs(node["actions"][you]["amount"] - amount) > 0.1 * d.pot_before:
            print(f"   (your size is matched to the nearest solver option: {gto.action_label(node['actions'][you], d)})")
        print(f"   You: {gto.verdict(node, you, d)}")
        loss = gto.ev_loss_bb(node, you, d) or 0.0
        ok = round(100 * node["strategy"][you]) >= 10 or 100 * loss * h.big_blind / d.pot_before < 2
        score.add(ok, loss)
    if you != bot:
        print(f"   {BOT}: {gto.verdict(node, bot, d)}")
    for note in gto.reliability_notes(node):
        print(f"   Note: {note}")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--street", choices=["all", "preflop", "flop", "turn", "river", "postflop"], default="all")
    ap.add_argument("--seed", type=int)
    ap.add_argument("--bot", choices=sorted(BOTS), default="pluribus",
                    help="pluribus: 6-max, 100bb; deepstack: heads-up, 200bb")
    ap.add_argument("--solved", action="store_true",
                    help="only postflop spots from hands whose GTO answer is already computed")
    ap.add_argument("--no-gto", action="store_true", help="don't show GTO answers")
    args = ap.parse_args()

    bot = BOTS[args.bot]
    BOT = bot.name
    hands = bot.load()
    grids = load_grids(bot, hands)
    g = None if args.no_gto else gto.GTO(bot, hands)
    pf = gto.Prefetcher(g) if g and gto.solver_available() else None
    want = {"all": {0, 1, 2, 3}, "preflop": {0}, "flop": {1}, "turn": {2}, "river": {3}, "postflop": {1, 2, 3}}[args.street]
    pool = [d for h in hands for d in h.decisions if d.player == BOT and d.street in want and interesting(d, grids)]
    if args.solved:
        if g is None:
            raise SystemExit("--solved needs GTO answers: drop --no-gto")
        pool = [d for d in pool if d.street >= 1 and d.index in g.nodes(d.hand)]
        if not pool:
            raise SystemExit("No solved spots yet. Solve some first: python3 scripts/gto_batch.py "
                             f"--bot {args.bot} --hands 50")
    rng = random.Random(args.seed)
    rng.shuffle(pool)
    print(f"{len(pool):,} {BOT} decisions in the pool. Type q to stop.\n")

    played = matched = 0
    score = GtoScore()
    for i, d in enumerate(pool):
        h = d.hand
        bb = h.big_blind
        if pf:  # solve this spot's hand and the next ones while you think
            for nxt in pool[i:i + 3]:
                if nxt.street >= 1:
                    pf.want(nxt.hand)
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
        if g is not None:
            if d.street == 0:
                show_preflop_gto(g, d, ans[0], BOT)
            else:
                show_postflop_gto(g, pf, d, ans, BOT, score)
        print("\n" + render(h, hero=d.seat, reveal=True))
        print(f"\nScore: {matched}/{played} matched {BOT}" + (f"  ·  {score.text()}" if score.n else ""))
        try:
            input("\n[Enter] next ")
        except EOFError:
            break
    if played:
        print(f"\nFinal: matched {BOT} on {matched} of {played} decisions ({100 * matched / played:.0f}%).")
        if score.n:
            print(f"       {score.text()}.")


if __name__ == "__main__":
    main()
