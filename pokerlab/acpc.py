"""Convert ACPC-format logs (Annual Computer Poker Competition) to Hands.

Used for the DeepStack vs. professionals logs. One hand per line:

    STATE:<n>:<betting>:<cards>:<payoffs>:<players> # <timestamp>

Heads-up no-limit convention in these logs: players are listed big blind
first; 'rX' raises TO X counting the player's chips for the whole hand;
'/' separates betting rounds; blinds (50/100) are implicit.
See data/raw/deepstack/.../DeepStack_logs/ACPC/README.txt.
"""

from __future__ import annotations

import re
from pathlib import Path

from .phh import Hand, parse

TOKEN = re.compile(r"f|c|r\d+")


def strip_table(name: str) -> str:
    """'laak.phil.1' -> 'laak.phil' (logs append a table number)."""
    return re.sub(r"\.\d+$", "", name.replace("\\", ""))


def to_phh(line: str, stack: int = 20000, blinds=(50, 100)) -> dict:
    body = line.split("#", 1)[0].strip()
    _, num, betting, cards, payoff, players = body.split(":")
    bb_name, sb_name = players.split("|")
    holes_part, *boards = cards.split("/")
    bb_hole, sb_hole = holes_part.split("|")
    bb_net, sb_net = (round(float(x)) for x in payoff.split("|"))

    # PHH order: p1 = small blind (button), p2 = big blind
    actions = [f"d dh p1 {sb_hole}", f"d dh p2 {bb_hole}"]
    committed = list(blinds)  # whole-hand totals
    street_start = [0, 0]
    rounds = betting.split("/")
    for r, rnd in enumerate(rounds):
        if r > 0:
            actions.append(f"d db {boards[r - 1]}")
            street_start = committed[:]
        actor = 0 if r == 0 else 1  # SB first preflop, BB first afterwards
        for tok in TOKEN.findall(rnd):
            if tok == "f":
                actions.append(f"p{actor + 1} f")
            elif tok == "c":
                actions.append(f"p{actor + 1} cc")
                committed[actor] = min(max(committed), stack)
            else:
                x = int(tok[1:])
                actions.append(f"p{actor + 1} cbr {x - street_start[actor]}")
                committed[actor] = x
            actor = 1 - actor
    for b in boards[len(rounds) - 1 :]:  # run-out after an all-in
        actions.append(f"d db {b}")
    return {
        "variant": "NT",
        "antes": [0, 0],
        "blinds_or_straddles": list(blinds),
        "min_bet": blinds[1],
        "starting_stacks": [stack, stack],
        "actions": actions,
        "players": [strip_table(sb_name), strip_table(bb_name)],
        "finishing_stacks": [stack + sb_net, stack + bb_net],
        "hand": int(num),
    }


def load_log(path: str | Path, stack: int = 20000) -> list[Hand]:
    hands = []
    with open(path, encoding="utf-8") as f:
        for i, line in enumerate(f):
            if line.startswith("STATE:"):
                hands.append(parse(to_phh(line, stack), hand_id=f"{i + 1}"))
    return hands
