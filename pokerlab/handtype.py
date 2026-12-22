"""What kind of hand a player holds at a decision.

Each decision gets a coarse group, used to pick which spots to practise, and a finer label with the
draws and the outs, used to explain the answer.

Preflop groups (the starting hand alone):
    PP  big pairs, TT+            pp  small and middle pairs, 22-99
    BW  broadways: both cards T+  As  suited aces, A2s-A9s
    SC  suited connectors and one-gappers below the broadways
    X   everything else

Postflop, only what the hole cards add counts: a pair on the board is not the player's pair, and a
hand the board makes on its own is labelled "board". Groups:
    S  strong: two pair or better      T  top pair or an overpair
    M  a smaller pair                  D  no pair, but a flush or straight draw
    A  air: no pair and no draw

Outs are the unseen cards that lift the hand to at least top pair and to a better made hand than it
has now (a flush draw's outs make the flush, an underpair's outs make a set). They are the
textbook outs: a card that improves the hand can still give the opponent a better one.
"""

from __future__ import annotations

from collections import Counter

from .cards import split_cards
from .evaluator import VALUE, best, rank5

# Made hands, weakest first, with the tier that orders them.
TIER = {
    "hc": 0, "board": 0,           # high card; the board's own hand
    "up": 1, "bp": 1,              # pocket pair below the board; bottom pair
    "mpp": 2, "mp": 2,             # pocket pair between board cards; middle pair
    "tp": 3, "op": 3,              # top pair; overpair
    "2p": 4, "trips": 5, "set": 5,  # two pair with both hole cards; a board pair plus a hole card; a pocket pair plus a board card
    "st": 6, "fl": 7, "fh": 8, "quads": 8, "sf": 9,
}
BIG_CATEGORY = {4: "st", 5: "fl", 6: "fh", 7: "quads", 8: "sf"}
DECK = [r + s for r in "23456789TJQKA" for s in "shdc"]


def preflop_group(hole: str) -> str:
    a, b = split_cards(hole)
    hi, lo = sorted((VALUE[a[0]], VALUE[b[0]]), reverse=True)
    suited = a[1] == b[1]
    if hi == lo:
        return "PP" if hi >= 10 else "pp"
    if lo >= 10:
        return "BW"
    if suited and hi == 14:
        return "As"
    if suited and hi - lo <= 2:
        return "SC"
    return "X"


def made(hole: str, board: list[str]) -> tuple[str, int]:
    """The made hand as (code, kicker); the kicker is only set for top pair."""
    hr = [VALUE[c[0]] for c in split_cards(hole)]
    br = [VALUE[c[0]] for c in board]
    rank = best(hole, board)
    if len(board) == 5 and rank == rank5(board):
        return "board", 0
    bc = Counter(br)
    if rank[0] >= 4:
        if rank[0] == 7 and 4 in bc.values():
            return "board", 0  # four of a kind on the board, the hole cards only add a kicker
        return BIG_CATEGORY[rank[0]], 0
    if hr[0] == hr[1]:
        p = hr[0]
        if bc[p]:
            return "set", 0
        if p > max(br):
            return "op", 0
        return ("up", 0) if p < min(br) else ("mpp", 0)
    if any(bc[r] >= 2 for r in hr):
        return "trips", 0
    hits = [r for r in hr if bc[r]]
    if len(hits) == 2:
        return "2p", 0
    if len(hits) == 1:
        ranks = sorted(bc, reverse=True)
        pos = ranks.index(hits[0])
        if pos == 0:
            return "tp", hr[0] if hr[1] == hits[0] else hr[1]
        return ("mp", 0) if pos == 1 else ("bp", 0)
    return "hc", 0


def draws(hole: str, board: list[str]) -> list[str]:
    """Flush and straight draws that use a hole card: nfd (nut flush draw), fd, oe (open-ended or
    double gutshot: eight outs), gs (gutshot). Only on the flop and turn."""
    if len(board) not in (3, 4):
        return []
    hc = split_cards(hole)
    out = []
    suits = Counter(c[1] for c in hc + board)
    for s, n in suits.items():
        if n == 4 and any(c[1] == s for c in hc):
            missing = max(v for v in range(2, 15) if not any(VALUE[c[0]] == v and c[1] == s for c in board))
            out.append("nfd" if any(VALUE[c[0]] == missing and c[1] == s for c in hc) else "fd")
    low = lambda vals: set(vals) | ({1} if 14 in vals else set())  # the ace also plays low
    hole_r = low([VALUE[c[0]] for c in hc])
    board_r = low([VALUE[c[0]] for c in board])
    have = hole_r | board_r
    if not any(set(range(lo, lo + 5)) <= have for lo in range(1, 11)):
        fills = set()
        for x in range(1, 15):
            if x in have:
                continue
            for lo in range(max(1, x - 4), min(10, x) + 1):
                rest = set(range(lo, lo + 5)) - {x}
                if rest <= have and not rest <= board_r:
                    fills.add(14 if x == 1 else x)
        if len(fills) >= 2:
            out.append("oe")
        elif fills:
            out.append("gs")
    return out


def outs(hole: str, board: list[str]) -> list[tuple[str, list[str]]]:
    """Unseen cards that improve the hand, grouped by the hand they make, best hand first."""
    if len(board) not in (3, 4):
        return []
    now = TIER[made(hole, board)[0]]
    seen = set(split_cards(hole)) | set(board)
    by: dict[str, list[str]] = {}
    for c in DECK:
        if c in seen:
            continue
        code = made(hole, board + [c])[0]
        if TIER[code] >= max(now + 1, 3):
            by.setdefault(code, []).append(c)
    return sorted(by.items(), key=lambda kv: -TIER[kv[0]])


def postflop_group(code: str, drawing: list[str]) -> str:
    tier = TIER[code]
    if tier >= 4:
        return "S"
    if tier == 3:
        return "T"
    if tier >= 1:
        return "M"
    return "D" if drawing else "A"


def label(hole: str, board: list[str]) -> list:
    """[group, made-hand code, top-pair kicker, draws joined by '+', outs] for the web trainer.
    Preflop (no board) only the group is meaningful."""
    if not board:
        return [preflop_group(hole), "", 0, "", []]
    code, kicker = made(hole, board)
    drawing = draws(hole, board)
    return [postflop_group(code, drawing), code, kicker, "+".join(drawing),
            [[k, "".join(cards)] for k, cards in outs(hole, board)]]
