"""Player-tendency statistics computed from replayed hands.

`profile(hands, include)` walks every decision made by the seats that
`include(name)` selects and tallies the standard tracker stats (VPIP, PFR,
3-bet, c-bet, check-raise, WTSD, ...), plus bet sizes and per-hand-class
preflop frequencies for range charts.

Definitions follow common tracker conventions (HoldemManager/PokerTracker);
each spot counts the player's first decision in it.
"""

from __future__ import annotations

import math
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from typing import Callable

from .phh import Decision, Hand

OPEN_POSITIONS = ["UTG", "HJ", "CO", "BTN", "SB"]
ALL_POSITIONS = ["UTG", "HJ", "CO", "BTN", "SB", "BB"]
SIZE_BUCKETS = [  # (label, upper bound of bet/pot)
    ("<30%", 0.30),
    ("30-45%", 0.45),
    ("45-60%", 0.60),
    ("60-80%", 0.80),
    ("80-105%", 1.05),
    ("105-150%", 1.50),
    ("150%+", math.inf),
]


def size_bucket(frac: float) -> str:
    for label, hi in SIZE_BUCKETS:
        if frac < hi:
            return label
    return SIZE_BUCKETS[-1][0]


class Freq(Counter):
    """Outcome counts for one kind of spot, e.g. {'raise': 30, 'fold': 70}."""

    @property
    def n(self) -> int:
        return sum(self.values())

    def pct(self, *outcomes: str) -> float:
        n = self.n
        return 100.0 * sum(self[o] for o in outcomes) / n if n else float("nan")


@dataclass
class Profile:
    label: str
    hands: int = 0
    spots: dict[str, Freq] = field(default_factory=lambda: defaultdict(Freq))
    sizes: dict[str, list[float]] = field(default_factory=lambda: defaultdict(list))
    # per hand class: grids["RFI UTG"]["AKo"] = Freq(raise=.., call=.., fold=..)
    grids: dict[str, dict[str, Freq]] = field(
        default_factory=lambda: defaultdict(lambda: defaultdict(Freq))
    )
    net_bb: dict[str, list[float]] = field(default_factory=lambda: defaultdict(list))

    def spot(self, name: str) -> Freq:
        return self.spots[name]

    def winrate(self, key: str = "ALL") -> tuple[float, float, int]:
        """(bb/100, 95% half-width, hands) from raw chip results."""
        xs = self.net_bb[key]
        n = len(xs)
        if n < 2:
            return float("nan"), float("nan"), n
        mean = sum(xs) / n
        var = sum((x - mean) ** 2 for x in xs) / (n - 1)
        return 100 * mean, 100 * 1.96 * math.sqrt(var / n), n


def _cls(d: Decision) -> str:
    """The decision's hand class, or "??" when its cards are not known (HandHQ's hands show only what reached
    the showdown): its grid cells are then counted under "??", and every other statistic is the same."""
    return "??" if "?" in d.hole else d.hand_class


def _opener(hand: Hand) -> int | None:
    for d in hand.decisions:
        if d.street == 0 and d.kind == "raise" and d.raises_before == 0:
            return d.seat
    return None


def profile(hands: list[Hand], include: Callable[[str], bool], label: str = "") -> Profile:
    P = Profile(label)
    for h in hands:
        seats = [s for s in range(h.n) if include(h.players[s])]
        if not seats:
            continue
        opener = _opener(h)
        pfa = h.preflop_aggressor
        flop_cbettor = None
        for d in h.decisions:
            if d.street == 1 and d.seat == pfa and d.kind == "bet" and d.raises_before == 0:
                flop_cbettor = d.seat
                break
        h._street_aggressor = _street_aggressors(h)
        for s in seats:
            P.hands += 1
            pos = h.position(s)
            nb = h.net(s) / h.big_blind
            P.net_bb["ALL"].append(nb)
            P.net_bb[pos].append(nb)
            _seat_stats(P, h, s, pos, opener, pfa, flop_cbettor)
    return P


def _seat_stats(P: Profile, h: Hand, s: int, pos: str, opener, pfa, flop_cbettor) -> None:
    mine = h.decisions_of(s)
    pre = [d for d in mine if d.street == 0]

    # --- VPIP / PFR (hands where the player had a preflop decision; walks excluded)
    if pre:
        P.spot("VPIP")["yes" if any(d.kind in ("call", "raise") for d in pre) else "no"] += 1
        P.spot("PFR")["yes" if any(d.kind == "raise" for d in pre) else "no"] += 1

    seen_first = False
    for d in mine:
        k = d.kind
        first_on_street = s not in d.acted_before

        if d.street == 0:
            if first_on_street and not seen_first:
                seen_first = True
                cls = _cls(d)
                if d.raises_before == 0 and d.callers_before == 0 and pos != "BB":
                    P.spot(f"RFI {pos}")[k] += 1
                    P.grids[f"RFI {pos}"][cls][k] += 1
                    if k == "raise":
                        P.sizes[f"open {pos}"].append(d.bb(d.raise_to))
                elif d.raises_before == 0 and d.callers_before > 0:
                    if pos == "BB":
                        P.spot("BB vs limp(s)")[k] += 1
                    else:
                        P.spot("vs limp(s)")[k] += 1
                elif d.raises_before == 1 and d.callers_before == 0:
                    group = pos if pos in ("BB", "SB") else "IP cold"
                    P.spot(f"vs open: {group}")[k] += 1
                    P.spot("vs open: all")[k] += 1
                    P.grids["vs open: all"][cls][k] += 1
                    if pos == "BB":
                        P.grids["vs open: BB"][cls][k] += 1
                    # the small blind (out of position, nobody behind but the BB) plays its own game: apart from
                    # the seats that act after the opener and have position on it (HJ, CO, BTN), which have a chart
                    # each and one together, for a hand one seat saw too seldom
                    elif pos == "SB":
                        P.grids["vs open: SB"][cls][k] += 1
                    else:
                        P.grids["vs open: IP"][cls][k] += 1
                        P.grids[f"vs open: {pos}"][cls][k] += 1
                    if k == "raise":
                        P.sizes["3-bet (x open)"].append(d.raise_to / d.street_bet_before)
                elif d.raises_before == 1 and d.callers_before > 0:
                    P.spot("vs open + caller(s)")[k] += 1
                elif d.raises_before == 2:
                    P.spot("vs 3-bet: cold")[k] += 1
            elif d.raises_before == 2 and s == opener and _first_facing(d, mine, 2):
                P.spot("vs 3-bet: as opener")[k] += 1
                P.grids["vs 3-bet: as opener"][_cls(d)][k] += 1
                if k == "raise":
                    P.sizes["4-bet (x 3-bet)"].append(d.raise_to / d.street_bet_before)
            elif d.raises_before == 3 and _first_facing(d, mine, 3):
                P.spot("vs 4-bet")[k] += 1
            continue

        # ---------------- postflop ----------------
        street = ["", "flop", "turn", "river"][d.street]
        hu = len(d.active_before) == 2
        ip = d.in_position_postflop()

        if d.kind == "bet":
            P.sizes[f"bet {street}"].append(d.bet_fraction)
        if d.kind == "raise":
            P.sizes[f"raise {street}"].append(d.raise_fraction)

        if d.to_call == 0 or d.raises_before == 1:
            # c-bet: preflop raiser's first flop decision, nobody bet yet
            if d.street == 1 and s == pfa and first_on_street and d.raises_before == 0:
                tag = ("IP" if ip else "OOP") + (" HU" if hu else " MW")
                P.spot("flop c-bet")[k] += 1
                P.spot(f"flop c-bet {tag}")[k] += 1
                if k == "bet":
                    P.sizes["c-bet flop"].append(d.bet_fraction)
            # turn barrel after a flop c-bet
            if d.street == 2 and s == flop_cbettor and first_on_street and d.raises_before == 0:
                P.spot("turn barrel")[k] += 1
            # donk bet: lead into the player who made the last bet/raise on the
            # previous street, before that player has acted on this street
            prev_aggr = h._street_aggressor.get(d.street - 1)
            if (
                prev_aggr is not None
                and s != prev_aggr
                and prev_aggr in d.active_before
                and prev_aggr not in d.acted_before
                and d.raises_before == 0
            ):
                P.spot(f"donk {street}")[k] += 1
                if k == "bet":
                    P.sizes[f"donk {street}"].append(d.bet_fraction)
            # facing the c-bet
            if (
                d.street == 1
                and s != pfa
                and d.raises_before == 1
                and d.aggressor_before == pfa
            ):
                P.spot("vs flop c-bet")[k] += 1
            # check-raise opportunity: I checked, now face a single bet
            if s in d.checked_before and d.raises_before == 1:
                P.spot(f"check-raise {street}")[k] += 1
            # bet when everyone checked to me in position
            if d.raises_before == 0 and ip and all(
                o in d.checked_before for o in d.active_before if o != s
            ):
                P.spot(f"stab IP {street}")[k] += 1
            # facing a single bet on this street
            if d.raises_before == 1 and d.to_call > 0:
                P.spot(f"vs bet {street}")[k] += 1
                faced = _faced_bet_fraction(d)
                if faced is not None:
                    big = "vs overbet" if faced > 1.05 else "vs bet <=pot"
                    P.spot(f"{big} {street}")[k] += 1
        if d.raises_before >= 2 and d.to_call > 0 and _first_facing(d, mine, d.raises_before):
            P.spot(f"vs raise {street}")[k] += 1

        P.spot("postflop AFq")["agg" if d.aggressive else ("pass" if k in ("call", "fold") else "check")] += 1

    # --- showdown
    if h.saw_street(s, 1):
        P.spot("saw flop")["yes"] += 1
        sd = s in h.showdown_seats
        P.spot("WTSD")["yes" if sd else "no"] += 1
        if sd:
            P.spot("W$SD")["yes" if h.won_chips(s) > 0 else "no"] += 1
    else:
        P.spot("saw flop")["no"] += 1


def _street_aggressors(h: Hand) -> dict[int, int]:
    """street -> seat of the last bet/raise on that street."""
    out: dict[int, int] = {}
    for d in h.decisions:
        if d.aggressive:
            out[d.street] = d.seat
    return out


def mixing_rate(P: Profile, spots: list[str], min_obs: int = 2) -> tuple[float, int]:
    """How often the player takes *different* actions with the same hand class
    in the same spot: the chance that two random observations of one
    (spot, class) disagree, pooled over all pairs. 0 = fully deterministic.
    Returns (rate in %, number of observation pairs)."""
    disagree = pairs = 0
    for spot in spots:
        for f in P.grids[spot].values():
            n = f.n
            if n < min_obs:
                continue
            p = n * (n - 1) // 2
            same = sum(c * (c - 1) // 2 for c in f.values())
            pairs += p
            disagree += p - same
    return (100.0 * disagree / pairs if pairs else float("nan")), pairs


def _first_facing(d: Decision, mine: list[Decision], level: int) -> bool:
    """Is d the player's first decision facing `level` raises on this street?"""
    for m in mine:
        if m.street == d.street and m.raises_before == level:
            return m is d
    return False


def _faced_bet_fraction(d: Decision) -> float | None:
    """Size (bet/pot) of the bet the decision faces."""
    for prev in reversed(d.hand.decisions[: d.index]):
        if prev.street == d.street and prev.kind == "bet":
            return prev.bet_fraction
    return None


RIVER_BUCKETS = [("<45% pot", 0.45), ("45-80% pot", 0.80), ("80-105% pot", 1.05), ("overbet >105%", math.inf)]


def bluff_share_theory(frac: float) -> float:
    """Share of bluffs that makes a caller indifferent to a bet of `frac` x pot
    on the river: bet / (pot + 2*bet)."""
    return frac / (1 + 2 * frac)


def river_showdown_value(hands: list[Hand], include: Callable[[str], bool]) -> dict:
    """Use the revealed hole cards to label river actions.

    A river bet/raise is 'value' if the bettor held the best hand among the
    players still in at that moment (ties count as value), else 'bluff'
    ("not the best hand", which includes thin value bets that ran into a
    better hand). 'air' counts the subset that held only high card.
    A river call is 'good' if the caller held the best hand at that moment.
    Note this judges against the opponents' actual cards, not their ranges.
    """
    from .evaluator import best

    bets: dict[str, Counter] = defaultdict(Counter)
    fracs: dict[str, list[float]] = defaultdict(list)
    calls: Counter = Counter()
    for h in hands:
        if len(h.board) < 5:
            continue
        ranks = None
        for d in h.decisions:
            if d.street != 3 or not include(d.player) or d.kind not in ("bet", "raise", "call"):
                continue
            if ranks is None:
                ranks = {s: best(h.hole[s], h.board) for s in range(h.n)}
            opp = max(ranks[o] for o in d.active_before if o != d.seat)
            ahead = ranks[d.seat] >= opp
            # 'bluff' = not the best hand; 'air' = not best and only high card
            tags = ["value"] if ahead else (["bluff", "air"] if ranks[d.seat][0] == 0 else ["bluff"])
            if d.kind == "bet":
                f = d.bet_fraction
                for label, hi in RIVER_BUCKETS:
                    if f < hi:
                        break
                fracs[label].append(f)
                for t in tags:
                    bets[label][t] += 1
                    bets["all river bets"][t] += 1
            elif d.kind == "raise":
                for t in tags:
                    bets["river raises"][t] += 1
            else:
                calls["good" if ahead else "bad"] += 1
    return {"bets": bets, "fracs": fracs, "calls": calls}
