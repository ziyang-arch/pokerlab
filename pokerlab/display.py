"""Render a replayed hand as readable text."""

from __future__ import annotations

from .cards import pretty
from .evaluator import best, describe
from .phh import STREETS, Decision, Hand


def fmt_bb(x: float) -> str:
    return f"{x:.2f}".rstrip("0").rstrip(".") + "bb"


def action_text(d: Decision) -> str:
    bb = d.hand.big_blind
    allin = " (all-in)" if d.all_in else ""
    if d.kind == "fold":
        return "folds"
    if d.kind == "check":
        return "checks"
    if d.kind == "call":
        return f"calls {fmt_bb(d.added / bb)}{allin}"
    if d.kind == "bet":
        return f"bets {fmt_bb(d.raise_to / bb)} ({100 * d.bet_fraction:.0f}% pot){allin}"
    return f"raises to {fmt_bb(d.raise_to / bb)}{allin}"


def _name_width(hand: Hand) -> int:
    return max(len(p) for p in hand.players)


def render(
    hand: Hand,
    upto: int | None = None,
    hero: int | None = None,
    reveal: bool = True,
    show_result: bool = True,
    notes: dict[int, str] | None = None,
) -> str:
    """Text of the hand. `upto` stops before decision number `upto`;
    `hero` marks a seat; reveal=False hides every hole card but the hero's;
    `notes` adds a line under a decision, keyed by its index (e.g. the GTO answer)."""
    bb = hand.big_blind
    nw = _name_width(hand)
    lines = [
        f"Hand {hand.hand_id}  ·  blinds {hand.blinds[0]}/{hand.blinds[1]}  ·  "
        f"stacks {fmt_bb(hand.starting[0] / bb)}" if len(set(hand.starting)) == 1 else f"Hand {hand.hand_id}",
        "",
    ]
    for s in range(hand.n):
        mark = "→" if s == hero else " "
        cards = pretty(hand.hole[s]) if (reveal or s == hero) else "?? ??"
        lines.append(f" {mark} {hand.position(s):<4} {hand.players[s]:<{nw}}  {cards}")
    decisions = hand.decisions if upto is None else hand.decisions[:upto]
    last_street = decisions[-1].street if decisions else 0
    if upto is None:
        last_street = {0: 0, 3: 1, 4: 2, 5: 3}[len(hand.board)]
    elif upto < len(hand.decisions):
        last_street = max(last_street, hand.decisions[upto].street)

    pot = sum(min(b, st) for b, st in zip(hand.blinds, hand.starting))
    live = set(range(hand.n))
    i = 0
    for street in range(last_street + 1):
        board = hand.board[: [0, 3, 4, 5][street]]
        head = STREETS[street].upper()
        if street:
            head += "  " + pretty("".join(board))
        lines += ["", f"{head}   (pot {fmt_bb(pot / bb)}, {len(live)} players)"]
        while i < len(decisions) and decisions[i].street == street:
            d = decisions[i]
            mark = "→" if d.seat == hero else " "
            lines.append(f" {mark} {d.position:<4} {d.player:<{nw}}  {action_text(d)}")
            if notes and d.index in notes:
                lines.append(f"   {'':<4} {'':<{nw}}  ↳ {notes[d.index]}")
            pot += d.added
            if d.kind == "fold":
                live.discard(d.seat)
            i += 1

    if upto is None and show_result:
        sd = hand.showdown_seats
        if sd and len(hand.board) == 5:
            lines += ["", "SHOWDOWN"]
            for s in sd:
                r = best(hand.hole[s], hand.board)
                won = " wins" if hand.won_chips(s) > 0 else ""
                lines.append(f"   {hand.players[s]:<{nw}}  {pretty(hand.hole[s])}  {describe(r)}{won}")
        lines += ["", "RESULT"]
        for s in range(hand.n):
            net = hand.net(s)
            if net:
                lines.append(f"   {hand.players[s]:<{nw}}  {'+' if net > 0 else ''}{fmt_bb(net / bb)}")
    return "\n".join(lines)
