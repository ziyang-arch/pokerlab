"""Load and replay no-limit hold'em hands in the PHH format.

PHH spec: https://phh.readthedocs.io/en/stable/

This handles the subset the Pluribus files use: variant 'NT', blinds, no
antes, and the actions
    d dh pN <cards>   deal hole cards to player N
    d db <cards>      deal board cards (starts a new street)
    pN f              fold
    pN cc             check or call
    pN cbr X          bet or raise TO X (player's total on this street)
    pN sm [cards]     show or muck at showdown

Replaying a hand produces one `Decision` per player action, with a snapshot
of the state the player faced (pot, amount to call, raises so far, who is
still in, position). Every statistic in this repo is computed from those.
"""

from __future__ import annotations

import tomllib
from dataclasses import dataclass, field
from pathlib import Path

from .cards import hand_class, split_cards

# Seat order in a 6-handed PHH file: p1 posts the small blind, p2 the big blind.
POSITIONS_6MAX = ["SB", "BB", "UTG", "HJ", "CO", "BTN"]
# Heads-up: p1 is the button and posts the small blind; it acts first
# preflop and last on every later street.
POSITIONS_HU = ["SB", "BB"]
STREETS = ["preflop", "flop", "turn", "river"]


def postflop_order(n: int) -> list[int]:
    """Seats in postflop acting order."""
    return [1, 0] if n == 2 else list(range(n))


@dataclass
class Decision:
    hand: "Hand" = field(repr=False)
    seat: int
    street: int
    kind: str  # fold | check | call | bet | raise
    raise_to: int | None  # for bet/raise: the player's street total after acting
    added: int  # chips this action put in the pot
    pot_before: int  # pot (all streets, including current bets) before acting
    to_call: int
    stack_before: int
    street_bet_before: int  # highest street commitment before acting
    raises_before: int  # voluntary bets/raises earlier on this street (blinds excluded)
    callers_before: int  # calls since the last bet/raise on this street (limpers preflop)
    checked_before: frozenset  # seats that checked earlier on this street
    active_before: tuple  # seats not folded before this action
    aggressor_before: int | None  # last bettor/raiser on this street so far
    preflop_aggressor: int | None  # last preflop raiser (None in a limped pot)
    acted_before: frozenset  # seats that already acted on this street
    index: int  # position of this decision in hand.decisions
    all_in: bool = False

    @property
    def player(self) -> str:
        return self.hand.players[self.seat]

    @property
    def position(self) -> str:
        return self.hand.position(self.seat)

    @property
    def hole(self) -> str:
        return self.hand.hole[self.seat]

    @property
    def hand_class(self) -> str:
        return hand_class(self.hole)

    @property
    def board(self) -> list[str]:
        n = [0, 3, 4, 5][self.street]
        return self.hand.board[:n]

    @property
    def aggressive(self) -> bool:
        return self.kind in ("bet", "raise")

    @property
    def bet_fraction(self) -> float | None:
        """A postflop bet as a fraction of the pot (1.0 = pot-sized bet)."""
        if self.kind != "bet" or self.pot_before == 0:
            return None
        return self.raise_to / self.pot_before

    @property
    def raise_fraction(self) -> float | None:
        """A raise's increment as a fraction of the pot after calling."""
        if self.kind != "raise":
            return None
        return (self.raise_to - self.street_bet_before) / (self.pot_before + self.to_call)

    def in_position_postflop(self) -> bool:
        """True if no player still in the hand acts after this seat postflop."""
        order = postflop_order(self.hand.n)
        me = order.index(self.seat)
        return all(order.index(s) < me for s in self.active_before if s != self.seat)

    def bb(self, chips: int | float) -> float:
        return chips / self.hand.big_blind


@dataclass
class Hand:
    hand_id: str
    players: list[str]
    hole: list[str]
    board: list[str]
    blinds: list[int]
    starting: list[int]
    finishing: list[int]
    decisions: list[Decision] = field(default_factory=list)
    contributed: list[int] = field(default_factory=list)
    folded_on: list[int | None] = field(default_factory=list)  # street of fold, None if never folded
    shown: set = field(default_factory=set)
    preflop_aggressor: int | None = None  # last preflop raiser

    @property
    def n(self) -> int:
        return len(self.players)

    @property
    def big_blind(self) -> int:
        return max(self.blinds)

    def position(self, seat: int) -> str:
        if self.n == 6:
            return POSITIONS_6MAX[seat]
        if self.n == 2:
            return POSITIONS_HU[seat]
        return f"p{seat + 1}"

    def seat_of(self, name: str) -> int | None:
        return self.players.index(name) if name in self.players else None

    def net(self, seat: int) -> int:
        return self.finishing[seat] - self.starting[seat]

    def saw_street(self, seat: int, street: int) -> bool:
        """Was the seat still in when `street` was dealt?"""
        dealt = len(self.board) >= [0, 3, 4, 5][street]
        f = self.folded_on[seat]
        return dealt and (f is None or f >= street)

    @property
    def showdown_seats(self) -> list[int]:
        """Seats still in at the end, if two or more (i.e. the hand went to showdown)."""
        live = [s for s in range(self.n) if self.folded_on[s] is None]
        return live if len(live) > 1 else []

    def won_chips(self, seat: int) -> int:
        """Chips the seat collected from the pot (0 if it won nothing)."""
        return self.finishing[seat] - (self.starting[seat] - self.contributed[seat])

    def decisions_of(self, seat: int) -> list[Decision]:
        return [d for d in self.decisions if d.seat == seat]


def _seat(tok: str) -> int:
    return int(tok[1:]) - 1


def parse(data: dict, hand_id: str = "") -> Hand:
    """Build a Hand from a parsed PHH table and replay its actions."""
    if data.get("variant") != "NT":
        raise ValueError(f"{hand_id}: only no-limit hold'em ('NT') is supported")
    if any(data.get("antes", [])):
        raise ValueError(f"{hand_id}: antes are not supported")
    players = list(data["players"])
    n = len(players)
    hand = Hand(
        hand_id=hand_id,
        players=players,
        hole=["????"] * n,
        board=[],
        blinds=list(data["blinds_or_straddles"]),
        starting=list(data["starting_stacks"]),
        finishing=list(data["finishing_stacks"]),
    )

    stacks = list(hand.starting)
    commit = [0] * n  # this street
    total = [0] * n
    for s, b in enumerate(hand.blinds):
        amt = min(b, stacks[s])
        stacks[s] -= amt
        commit[s] += amt
        total[s] += amt
    folded_on: list[int | None] = [None] * n
    street = 0
    raises = 0
    callers = 0
    aggressor = None
    preflop_aggressor = None
    checked: set[int] = set()
    acted: set[int] = set()

    for a in data["actions"]:
        t = a.split()
        if t[0] == "d":
            if t[1] == "dh":
                hand.hole[_seat(t[2])] = t[3]
            elif t[1] == "db":
                if street == 0:
                    preflop_aggressor = aggressor
                hand.board += split_cards(t[2])
                street += 1
                commit = [0] * n
                raises = callers = 0
                aggressor = None
                checked, acted = set(), set()
            continue

        seat, op = _seat(t[0]), t[1]
        if op == "sm":
            if len(t) > 2:
                hand.shown.add(seat)
            continue

        street_bet = max(commit)
        to_call = street_bet - commit[seat]
        if op == "f":
            kind, added, raise_to = "fold", 0, None
        elif op == "cc":
            added = min(to_call, stacks[seat])
            kind, raise_to = ("check" if to_call == 0 else "call"), None
        elif op == "cbr":
            raise_to = int(t[2])
            added = raise_to - commit[seat]
            kind = "bet" if street_bet == 0 else "raise"
        else:
            raise ValueError(f"{hand_id}: unknown action {a!r}")

        d = Decision(
            hand=hand,
            seat=seat,
            street=street,
            kind=kind,
            raise_to=raise_to,
            added=added,
            pot_before=sum(total),
            to_call=to_call,
            stack_before=stacks[seat],
            street_bet_before=street_bet,
            raises_before=raises,
            callers_before=callers,
            checked_before=frozenset(checked),
            active_before=tuple(s for s in range(n) if folded_on[s] is None),
            aggressor_before=aggressor,
            preflop_aggressor=preflop_aggressor if street > 0 else None,
            acted_before=frozenset(acted),
            index=len(hand.decisions),
            all_in=added > 0 and added == stacks[seat],
        )
        hand.decisions.append(d)

        stacks[seat] -= added
        commit[seat] += added
        total[seat] += added
        acted.add(seat)
        if kind == "fold":
            folded_on[seat] = street
        elif kind == "check":
            checked.add(seat)
        elif kind == "call":
            callers += 1
        else:
            raises += 1
            callers = 0
            aggressor = seat

    if street == 0:
        preflop_aggressor = aggressor
    hand.contributed = total
    hand.folded_on = folded_on
    hand.preflop_aggressor = preflop_aggressor
    return hand


def load(path: str | Path, hand_id: str | None = None) -> Hand:
    path = Path(path)
    with path.open("rb") as f:
        data = tomllib.load(f)
    return parse(data, hand_id or path.stem)


def load_dir(root: str | Path, pattern: str = "*.phh") -> list[Hand]:
    """Load every hand under root, sorted by session folder then hand number."""
    root = Path(root)

    def key(p: Path):
        rel = p.relative_to(root)
        parts = rel.parts[:-1]
        return (parts, int(p.stem) if p.stem.isdigit() else p.stem)

    files = sorted(root.rglob(pattern), key=key)
    return [load(p, str(p.relative_to(root).with_suffix(""))) for p in files]


def validate(hand: Hand) -> list[str]:
    """Check the replay against the recorded finishing stacks.

    Folded players must finish with start - contributed; chips are conserved
    (no rake); if everyone but one folded, that player collects the whole pot.
    """
    errs = []
    if sum(hand.starting) != sum(hand.finishing):
        errs.append("chips not conserved")
    pot = sum(hand.contributed)
    for s in range(hand.n):
        if hand.folded_on[s] is not None and hand.won_chips(s) != 0:
            errs.append(f"seat {s + 1} folded but won {hand.won_chips(s)}")
    live = [s for s in range(hand.n) if hand.folded_on[s] is None]
    if len(live) == 1 and hand.won_chips(live[0]) != pot:
        errs.append(f"uncontested winner got {hand.won_chips(live[0])}, pot {pot}")
    if sum(hand.won_chips(s) for s in range(hand.n)) != pot:
        errs.append("payouts do not sum to the pot")
    return errs
