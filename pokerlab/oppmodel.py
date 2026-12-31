"""A model of the human pros at Pluribus's table, for simulating hands that leave the record.

The web trainer's challenge mode (web/engine.js) replays a recorded hand while you play it the way
Pluribus did. Once you do something else, nobody knows what the other players would have done, so
from then on each of them acts the way the pros as a group acted, holding the cards they really held:

- Preflop: how often the pros folded, called or raised each of the 169 hand classes in each spot.
  The spots are the ones pokerlab/gto.py uses for its preflop model, here counted over the pros'
  decisions. A class seen only a few times in a spot borrows from neighbouring cells of the 13x13
  chart and from the same class in the next coarser spot, down to every spot with as many raises
  (see `pre_mix`). Version 1 borrowed from the spot's average instead, as gto.py does, and that
  made the hands the pros rarely hold in a spot play like the hands they usually hold there: aces
  and kings, which the pros never folded before the flop, folded up to 99% of the time facing a
  four-bet they had not raised before.
- Postflop: how often they checked or bet, and folded, called or raised, by street, by what they
  faced (nothing, a bet, a raise), by the price of a call, by heads-up or multiway, by who had the
  initiative and position, and by what their hand was (see `group`). Sparse cells borrow from
  coarser ones (additive smoothing along a chain of coarser keys). Version 3 split the air (no pair,
  no draw) by its high card: an ace in the hand (H), a king (K), neither (A). The pros played them
  very differently: facing a bet on the river they called with ace-high 17% of the time, king-high
  7% and the rest 2%, and unchecked on the river they bet ace-high 16% of the time, king-high 24%
  and the rest 50%. Version 2 pooled them, so its players called a river bet with ace-high about
  half as often as the pros did and bet it about twice as often.
- Sizes: drawn from the sizes the pros actually used in the same kind of spot.
- The guard (GUARD, from version 2): facing a bet, the page also weighs the hand's equity against
  random hands and the price of a call (web/engine.js guardMix). A call that would not pay even
  against random hands folds instead, and a hand with at least GUARD["fold"][street] never folds.
  Over the pros' 57,700 decisions facing a bet, they called below that price 0.1% (flop) to 1.4%
  (river) of the time. They never folded with 78% or more preflop (jacks and smaller pairs, at
  76-77%, they did fold), nor with 90% or more on the flop and turn; the river line is higher
  because the pros did fold flushes and straights to raises on paired and four-flush boards.
  Without the guard, the model called 99bb shoves preflop with hands like T5o and called off on a
  2-7-2 flop with six-three.

The model knows the hand's strength class but not the board texture or the opponent's tendencies, so
it is a population sketch, not a strategy: it can be exploited, and results against it are only a
rough guide. web/engine.js computes the same features in the same way; the keys below are its
contract.

VERSION goes into the model. A challenge hand is replayed from its seed and your actions alone, so
the page keeps every older model (data/pros-model-v<n>.json, frozen as it was published) and
replays each hand with the model it was played against (web/engine.js modelAt).
"""

from __future__ import annotations

from collections import Counter, defaultdict

from . import handtype, phh
from .cards import split_cards
from .evaluator import VALUE, best
from .gto import ACTIONS, CLASSES, GROUP, NEIGHBOURS, PreflopModel, preflop_keys

VERSION = 3
# nut-ish (straight+), strong (two pair, trips, set), top pair / overpair, other pair, draw, air with an ace, air
# with a king, other air (H and K from version 3)
GROUPS = "NSTMDHKA"
K_POST = 6.0  # pseudo-decisions borrowed from the coarser key
K_PRE = 1.0  # pseudo-decisions borrowed from the same hand class in the coarser preflop spot
ODDS_EDGES = (0.22, 0.30, 0.35)  # call price to_call / (pot + to_call): <40% pot, 40-75%, 75-110%, bigger
SIZE_STEP = {"pre": 0.25, "post": 0.05}
# Equity against random hands at or above which a hand facing a bet never folds, by street, and the
# deals that estimate it, by street (preflop once per hand class; exact on the river against one
# hand). See the module notes.
GUARD = {"fold": [0.8, 0.9, 0.9, 0.98], "samples": [6000, 1000, 1000, 1000]}


def group(hole: str, board: list[str]) -> str:
    """The hand's class for the model: N straight or better, S two pair / trips / set, T top pair or
    overpair, M a smaller pair, D no pair but a flush or straight draw, H air with an ace in the hand,
    K air with a king and no ace, A other air. Version 2 had neither H nor K: all air was A.

    A full house made of three of a kind on the board and a pair from the hole cards counts as that
    pair: T when the pair is at least as high as every other board card, else M. Sevens on an
    ace-ace-ace flop are a full house, but they lose to every ace and every bigger pair, and the
    pros folded them to a raise. Version 1 counted them as N, which taught the model to fold real
    full houses and straights to a raise on the flop about half the time."""
    code, _ = handtype.made(hole, board)
    if code == "fh":
        _, t, p = best(hole, board)
        br = [VALUE[c[0]] for c in board]
        if br.count(t) >= 3:
            return "T" if all(p >= r for r in br if r != t) else "M"
    tier = handtype.TIER[code]
    if tier >= 6:
        return "N"
    if tier >= 4:
        return "S"
    if tier == 3:
        return "T"
    if tier >= 1:
        return "M"
    if handtype.draws(hole, board):
        return "D"
    ranks = [c[0] for c in split_cards(hole)]
    return "H" if "A" in ranks else "K" if "K" in ranks else "A"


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


def pre_parent(key: str) -> str | None:
    """The next coarser preflop spot: without the callers, then any seat, then every spot with as many
    raises ("*|<raises>"), then none."""
    parts = key.split("|")
    if len(parts) == 5:
        return "|".join(parts[:4])
    if parts[0] != "*":
        return "|".join(["*", *parts[1:]])
    if len(parts) == 4:
        return f"*|{parts[1]}"
    return None


def pre_mix(table: dict, key: str, cls: str, memo: dict | None = None) -> list[float]:
    """Smoothed [fold, check/call, bet/raise] of a hand class at a preflop spot: its own decisions, the
    neighbouring cells' at half weight (gto.NEIGHBOURS), and K_PRE pseudo-decisions at the class's own
    mix one spot coarser; the coarsest spot ("*|<raises>") falls back to its average. `table` is
    {key: {class: [folds, checks/calls, bets/raises]}}, coarser keys included."""
    memo = {} if memo is None else memo
    if (key, cls) in memo:
        return memo[key, cls]
    cells = table[key]
    parent = pre_parent(key)
    if parent is None:
        totals = [sum(v[a] for v in cells.values()) for a in range(3)]
        prior = [t / sum(totals) for t in totals]
    else:
        prior = pre_mix(table, parent, cls, memo)
    own = cells.get(cls, [0, 0, 0])
    num = [own[a] + K_PRE * prior[a] for a in range(3)]
    den = sum(own) + K_PRE
    for nb in NEIGHBOURS[cls]:
        v = cells.get(nb)
        if v:
            num = [num[a] + PreflopModel.NEIGHBOUR_WEIGHT * v[a] for a in range(3)]
            den += PreflopModel.NEIGHBOUR_WEIGHT * sum(v)
    memo[key, cls] = out = [x / den for x in num]
    return out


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
                for k in preflop_keys(d) + [f"*|{min(d.raises_before, 3)}"]:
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

    # Preflop: the smoothed mix of every class (pre_mix), for each key the page looks up.
    # A key is kept if gto.PreflopModel.mix would use it: enough decisions, or the coarsest level the
    # page knows ("*|r|limped|me"; the pooled "*|r" only feeds the smoothing).
    table = {k: dict(v) for k, v in pre.items()}
    memo: dict = {}
    pre_out = {}
    for k, cells in sorted(pre.items()):
        if k.count("|") < 3:
            continue
        n = sum(sum(v) for v in cells.values())
        if n < PreflopModel.MIN_SPOT and not k.startswith("*|"):
            continue
        pre_out[k] = "".join(_enc(pre_mix(table, k, cls, memo)) for cls in CLASSES)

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
    cap_folds(post_out)

    return {
        "v": VERSION,
        "classes": "row-major 13x13 chart; each class: 2 chars, fold and check/call as (code - 35) / 90",
        "pre": pre_out,
        "post": post_out,
        "preSize": {k: _hist(v) for k, v in sorted(pre_sizes.items())},
        "postSize": {k: _hist(v, 16) for k, v in sorted(post_sizes.items())},
        "odds": list(ODDS_EDGES),
        "guard": GUARD,
        "n": {"preflop": n_pre, "postflop": n_post},
    }


def cap_folds(post: dict) -> None:
    """Facing a bet or a raise, a stronger hand folds no more often than a weaker one in the same spot,
    up the order A (other air), K (king-high air), H (ace-high air), M (a smaller pair), T (top pair,
    overpair), S (two pair, trips, set), N (straight or better); version 2 started at M. A capped fold goes to
    calling and raising in their own proportion. Sparse cells borrow from coarser ones across
    streets, and without the cap a straight or better on the flop folded to a raise about one time in
    ten, borrowed from the straights and flushes the pros folded on the turn and river, most of them
    on four-flush or paired boards; on the flop they never folded one."""
    for key, p in post.items():
        if key[1] == "0" or key[-1] != "A":
            continue
        cap = p[0]
        for g in "KHMTSN":
            k = key[:-1] + g
            q = post[k]
            if q[0] > cap:
                rest = q[1] + q[2]
                q = [cap, *(round(x * (1 - cap) / rest, 3) for x in q[1:])] if rest else [cap, round(1 - cap, 3), 0.0]
                post[k] = q
            cap = q[0]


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
