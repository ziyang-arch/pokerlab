"""A model of the human pros at Pluribus's table, for simulating hands that leave the record.

The web trainer's challenge mode (web/engine.js) replays a recorded hand while you play it the way
Pluribus did. Once you do something else, nobody knows what the other players would have done, so
from then on each of them acts the way the pros as a group acted, holding the cards they really held:

- Preflop: how often the pros folded, called or raised each of the 169 hand classes in each spot.
  The spots and the smoothing (neighbouring cells of the 13x13 chart, then the spot's average) are
  the ones pokerlab/gto.py uses for its preflop model, here counted over the pros' decisions.
- Postflop: how often they checked or bet, and folded, called or raised, by street, by what they
  faced (nothing, a bet, a raise), by the price of a call, by heads-up or multiway, by who had the
  initiative and position, and by what their hand was (see `group`). Sparse cells borrow from
  coarser ones (additive smoothing along a chain of coarser keys).
- Sizes: drawn from the sizes the pros actually used in the same kind of spot.

The model knows the hand's strength class but not the board texture or the opponent's tendencies, so
it is a population sketch, not a strategy: it can be exploited, and results against it are only a
rough guide. web/engine.js computes the same features in the same way; the keys below are its
contract.
"""

from __future__ import annotations

from collections import Counter, defaultdict

from . import handtype, phh
from .gto import ACTIONS, CLASSES, GROUP, PreflopModel, preflop_keys

GROUPS = "NSTMDA"  # nut-ish (straight+), strong (two pair, trips, set), top pair / overpair, other pair, draw, air
K_POST = 6.0  # pseudo-decisions borrowed from the coarser key
ODDS_EDGES = (0.22, 0.30, 0.35)  # call price to_call / (pot + to_call): <40% pot, 40-75%, 75-110%, bigger
SIZE_STEP = {"pre": 0.25, "post": 0.05}


def group(hole: str, board: list[str]) -> str:
    """The hand's class for the model: N straight or better, S two pair / trips / set, T top pair or
    overpair, M a smaller pair, D no pair but a flush or straight draw, A air."""
    code, _ = handtype.made(hole, board)
    tier = handtype.TIER[code]
    if tier >= 6:
        return "N"
    if tier >= 4:
        return "S"
    if tier == 3:
        return "T"
    if tier >= 1:
        return "M"
    return "D" if handtype.draws(hole, board) else "A"


def odds_bucket(to_call: int, pot: int) -> int:
    x = to_call / (pot + to_call)
    return sum(x >= e for e in ODDS_EDGES)


def street_aggressors(h: phh.Hand) -> dict[int, int]:
    out: dict[int, int] = {}
    for d in h.decisions:
        if d.kind in ("bet", "raise"):
            out[d.street] = d.seat
    return out


def post_keys(d: phh.Decision, aggr: dict[int, int], g: str) -> list[str]:
    """Postflop keys from the finest to the coarsest. Unchecked: street, 0, initiative (last
    aggressor of the previous street), in position, multiway, group. Facing a bet (1) or a raise
    (2): street, level, call-price bucket, -, multiway, group."""
    s = d.street
    m = int(len(d.active_before) > 2)
    if d.raises_before == 0:
        init = int(aggr.get(s - 1) == d.seat)
        ip = int(d.in_position_postflop())
        return [f"{s}0{init}{ip}{m}{g}", f"{s}0{init}{ip}*{g}", f"{s}0{init}**{g}", f"*0{init}**{g}", f"*0***{g}"]
    f = min(d.raises_before, 2)
    z = odds_bucket(d.to_call, d.pot_before)
    return [f"{s}{f}{z}-{m}{g}", f"{s}{f}{z}-*{g}", f"{s}{f}*-*{g}", f"*{f}*-*{g}", f"*F*-*{g}"]


def all_post_keys() -> list[list[str]]:
    """Every finest postflop key with its chain, in the order web/engine.js builds them."""
    out = []
    for s in (1, 2, 3):
        for g in GROUPS:
            for init in (0, 1):
                for ip in (0, 1):
                    for m in (0, 1):
                        out.append([f"{s}0{init}{ip}{m}{g}", f"{s}0{init}{ip}*{g}", f"{s}0{init}**{g}",
                                    f"*0{init}**{g}", f"*0***{g}"])
            for f in (1, 2):
                for z in range(len(ODDS_EDGES) + 1):
                    for m in (0, 1):
                        out.append([f"{s}{f}{z}-{m}{g}", f"{s}{f}{z}-*{g}", f"{s}{f}*-*{g}", f"*{f}*-*{g}",
                                    f"*F*-*{g}"])
    return out


def _q(x: float, step: float) -> float:
    return round(round(x / step) * step, 2)


def _hist(values: list, top: int = 12) -> list[list]:
    """The most common values with their counts, most common first."""
    return [[v, n] for v, n in Counter(values).most_common(top)]


def pre_size_key(d: phh.Decision) -> str:
    if d.raises_before == 0:
        return "iso" if d.callers_before else f"open {d.position}"
    return ["", "3b", "4b", "5b"][min(d.raises_before, 3)]


def build(hands: list[phh.Hand], exclude: str) -> dict:
    """Count every decision of the players other than `exclude` (the bot) and return the model the
    web page loads: {"pre": {key: "<2 chars per hand class>"}, "post": {key: [p0, p1(, p2)]},
    "preSize": {key: [[x, n]...]}, "postSize": {key: [[x, n]...]}, "n": decisions counted}."""
    pre: dict = defaultdict(lambda: defaultdict(lambda: [0, 0, 0]))
    post: dict = defaultdict(lambda: [0, 0, 0])
    pre_sizes: dict = defaultdict(list)
    post_sizes: dict = defaultdict(list)
    n_pre = n_post = 0
    for h in hands:
        aggr = street_aggressors(h)
        for d in h.decisions:
            if d.player == exclude:
                continue
            a = ACTIONS.index(GROUP[d.kind])
            if d.street == 0:
                n_pre += 1
                for k in preflop_keys(d):
                    pre[k][d.hand_class][a] += 1
                if d.kind == "raise":
                    k = pre_size_key(d)
                    if d.all_in and d.raises_before >= 2:
                        pre_sizes[k].append(-1)  # a jam: sized by the stack, not the bet
                    else:
                        pre_sizes[k].append(_q(d.raise_to / d.street_bet_before, SIZE_STEP["pre"]))
                continue
            n_post += 1
            g = group(d.hole, d.board)
            for k in post_keys(d, aggr, g):
                post[k][a] += 1
            if d.kind == "bet":
                post_sizes[f"b{d.street}{'v' if g in 'NST' else 'o'}"].append(_q(min(d.bet_fraction, 3), SIZE_STEP["post"]))
            elif d.kind == "raise":
                post_sizes[f"r{d.street}"].append(_q(min(d.raise_fraction, 3), SIZE_STEP["post"]))

    # Preflop: the smoothed mix of every class, for each key gto.PreflopModel would use.
    # A key is kept if PreflopModel.mix would use it: enough decisions, or the coarsest level.
    model = PreflopModel({k: dict(v) for k, v in pre.items()})
    pre_out = {}
    for k, cells in sorted(pre.items()):
        n = sum(sum(v) for v in cells.values())
        if n < PreflopModel.MIN_SPOT and not k.startswith("*|"):
            continue
        pre_out[k] = "".join(_enc(model.mix([k], cls)[0]) for cls in CLASSES)

    # Postflop: smooth each key toward its parent, root first.
    def smooth(chain: list[str], nact: int) -> list[float]:
        p = [1 / nact] * nact
        for k in reversed(chain):
            c = post.get(k, [0, 0, 0])
            c = [c[0] + c[1], c[2]] if nact == 2 else c  # unchecked: check (no fold possible) or bet
            n = sum(c)
            p = [(c[i] + K_POST * p[i]) / (n + K_POST) for i in range(nact)]
        return p

    post_out = {}
    for chain in all_post_keys():
        nact = 2 if chain[0][1] == "0" else 3
        post_out[chain[0]] = [round(x, 3) for x in smooth(chain, nact)]

    return {
        "v": 1,
        "classes": "row-major 13x13 chart; each class: 2 chars, fold and check/call as (code - 35) / 90",
        "pre": pre_out,
        "post": post_out,
        "preSize": {k: _hist(v) for k, v in sorted(pre_sizes.items())},
        "postSize": {k: _hist(v, 16) for k, v in sorted(post_sizes.items())},
        "odds": list(ODDS_EDGES),
        "n": {"preflop": n_pre, "postflop": n_post},
    }


def _enc(mix: list[float]) -> str:
    """Two printable characters for [fold, check/call, raise]: fold and check/call on a 0-90 scale
    (raise is the rest). Characters 35..125 avoid the quote and backslash."""
    f = round(mix[0] * 90)
    c = min(round(mix[1] * 90), 90 - f)
    return chr(35 + f) + chr(35 + c)


def decode(s: str, i: int) -> list[float]:
    f = (ord(s[2 * i]) - 35) / 90
    c = (ord(s[2 * i + 1]) - 35) / 90
    return [f, c, max(0.0, 1 - f - c)]


def preflop_mix(model: dict, keys: list[str], cls: str) -> list[float] | None:
    """The model's [fold, check/call, raise] for a hand class, from the first key the model has."""
    for k in keys:
        if k in model["pre"]:
            return decode(model["pre"][k], CLASSES.index(cls))
    return None
