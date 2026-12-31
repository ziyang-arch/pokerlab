"""Opponent styles for the challenge mode, from real online hands: the HandHQ histories of PokerStars no-limit
hold'em in 2009 at three stakes (25NL, 200NL, 1000NL), as the PHH dataset publishes them (CC BY 4.0).

HandHQ shows nobody's hole cards, except the ones that reached a showdown, so these hands cannot be quizzed
and a style cannot be learned hand by hand. What they do show is how often each kind of player folded,
called and raised in each spot. So a style is the pros model (pokerlab/oppmodel.py) with its frequencies
moved, spot by spot, to those of the style's players. The pros' order of hands stays: a looser style adds
first the hands the pros played more often in that spot, and a more aggressive one raises first the hands the
pros raised more often. This module counts the targets (scripts/build_styles.py writes them to
data/styles-targets.json). scripts/calibrate_styles.js moves the model to them, with the page's own engine
playing the hands, so that each style's own ranges feed its later spots.

The kinds of player, by VPIP and PFR over at least MIN_HANDS six-handed hands at one stake (`kind`):
tight-aggressive (tag), loose-aggressive (lag, maniacs included), nit, tight-passive (tp) and
loose-passive (lp). The players are pseudonymous hashes in the data. Only six-handed hands at six-max tables
count, and only the decisions of players who started the hand with at least MIN_STACK big blinds: the
challenge's opponents have 100bb.
"""

from __future__ import annotations

import re
import tomllib
from collections import Counter, defaultdict
from pathlib import Path

from . import phh, stats
from .gto import ACTIONS, GROUP, preflop_keys
from .oppmodel import SIZE_STEP, _hist, _q, post_keys, pre_size_key, street_aggressors

STAKES = {"nl25": "ps-25nl", "nl200": "ps-200nl", "nl1000": "ps-1000nl"}
KINDS = ["tag", "lag", "nit", "tp", "lp"]
MIN_STACK = 40  # bb at the start of the hand
MIN_HANDS = 150  # six-handed hands at a stake for a player's decisions to count toward a style's model
MIX_HANDS = 20  # ... and for the player to count in that stake's mix of styles (weighted by hands: the players with
# fewer hands are the looser ones, a quarter of the hands at 25NL and 200NL)


def kind(vpip: float, pfr: float) -> str:
    """A player's style from VPIP and PFR (percent of hands)."""
    if vpip >= 40 and pfr >= 25:
        return "lag"  # a maniac: loose-aggressive at its loosest
    if vpip >= 33 and pfr < 0.45 * vpip:
        return "lp"
    if vpip >= 28:
        return "lag"
    if vpip < 16:
        return "nit"
    if pfr < 0.6 * vpip:
        return "tp"
    return "tag"


def _cents(x) -> int:
    return round(float(x) * 100)


def _file_no(p: Path) -> int:
    m = re.search(r"_(\d+)-", p.name)
    return int(m.group(1)) if m else 0


def load(root: Path) -> list[phh.Hand]:
    """The six-handed hands at six-max tables in a folder of HandHQ .phhs files, amounts in cents."""
    out = []
    for f in sorted(root.glob("*.phhs"), key=_file_no):
        for key, t in tomllib.loads(f.read_text()).items():
            if len(t["players"]) != 6 or t.get("seat_count") != 6 or t.get("variant") != "NT" or any(t.get("antes", [])):
                continue
            bl = [_cents(b) for b in t["blinds_or_straddles"]]
            if bl[2:] != [0] * 4 or not 0 < bl[0] < bl[1]:
                continue  # a straddle or a dead blind (25NL's blinds are $0.10/$0.25)
            acts = []
            for a in t["actions"]:
                p = a.split()
                acts.append(f"{p[0]} cbr {_cents(p[2])}" if len(p) == 3 and p[1] == "cbr" else a)
            st = [_cents(s) for s in t["starting_stacks"]]
            data = {"variant": "NT", "antes": [], "players": t["players"], "blinds_or_straddles": bl,
                    "starting_stacks": st, "finishing_stacks": st, "actions": acts}
            try:
                out.append(phh.parse(data, f"{root.name}/{_file_no(f)}/{key}"))
            except (ValueError, IndexError):
                continue
    return out


def player_rates(hands: list[phh.Hand]) -> dict[str, list[int]]:
    """{player: [hands with a preflop decision, VPIP hands, PFR hands]}, as stats.profile counts them."""
    out: dict[str, list[int]] = defaultdict(lambda: [0, 0, 0])
    for h in hands:
        pre: dict[int, set] = defaultdict(set)
        for d in h.decisions:
            if d.street == 0:
                pre[d.seat].add(d.kind)
        for s, kinds in pre.items():
            r = out[h.players[s]]
            r[0] += 1
            r[1] += bool(kinds & {"call", "raise"})
            r[2] += "raise" in kinds
    return dict(out)


def classify(rates: dict[str, list[int]], min_hands: int) -> dict[str, str]:
    return {p: kind(100 * v / n, 100 * r / n) for p, (n, v, r) in rates.items() if n >= min_hands}


def _can_raise(d: phh.Decision) -> bool:
    """Whether the player could have raised (more chips than the call, and someone in with chips behind)."""
    if d.stack_before <= d.to_call:
        return False
    h = d.hand
    others = [s for s in d.active_before if s != d.seat]
    return any(h.starting[s] - _put_in(d, s) > 0 for s in others)


def _put_in(d: phh.Decision, seat: int) -> int:
    """Chips `seat` had put in before decision d."""
    h = d.hand
    total = h.blinds[seat]
    for e in h.decisions[: d.index]:
        if e.seat == seat:
            total += e.added
    return total


def count(hands: list[phh.Hand], include, pre_keys: set[str]) -> dict:
    """What the players `include` (a seat's name -> bool) did, counted for calibration.

    pre: {key: [folds, checks/calls, bets/raises]} under the first of the decision's preflop keys the pros
    model has (`pre_keys`), the key the page looks up; preAll: the same under every key of the chain and the
    pooled "*|<raises>", for sparse keys to borrow from. post: under every postflop key without the hand's
    group (oppmodel.post_keys with an empty group). preSize, postSize: the sizes, as oppmodel.build counts
    them (bets: the same list for value and other hands, which these hands cannot tell apart). Decisions
    where the player could not raise are left out, as the calibration leaves them out of the simulated ones."""
    pre: dict = defaultdict(lambda: [0, 0, 0])
    pre_all: dict = defaultdict(lambda: [0, 0, 0])
    post: dict = defaultdict(lambda: [0, 0, 0])
    pre_sizes: dict = defaultdict(list)
    post_sizes: dict = defaultdict(list)
    seat_hands = 0
    for h in hands:
        bb = h.big_blind
        deep = [include(p) and h.starting[s] >= MIN_STACK * bb for s, p in enumerate(h.players)]
        if not any(deep):
            continue
        seat_hands += sum(deep)
        aggr = street_aggressors(h)
        for d in h.decisions:
            if not deep[d.seat] or not _can_raise(d):
                continue
            a = ACTIONS.index(GROUP[d.kind])
            if d.street == 0:
                keys = preflop_keys(d)
                for k in keys + [f"*|{min(d.raises_before, 3)}"]:
                    pre_all[k][a] += 1
                k = next((k for k in keys if k in pre_keys), None)
                if k:
                    pre[k][a] += 1
                if d.kind == "raise":
                    sk = pre_size_key(d)
                    if d.all_in and d.raises_before >= 2:
                        pre_sizes[sk].append(-1)
                    elif not d.all_in:
                        pre_sizes[sk].append(_q(d.raise_to / d.street_bet_before, SIZE_STEP["pre"]))
                continue
            for k in post_keys(d, aggr, ""):
                post[k][a] += 1
            if d.kind == "bet" and not d.all_in:
                x = _q(min(d.bet_fraction, 3), SIZE_STEP["post"])
                post_sizes[f"b{d.street}v"].append(x)
                post_sizes[f"b{d.street}o"].append(x)
            elif d.kind == "raise" and not d.all_in:
                post_sizes[f"r{d.street}"].append(_q(min(d.raise_fraction, 3), SIZE_STEP["post"]))
    return {
        "seatHands": seat_hands,
        "pre": {k: v for k, v in sorted(pre.items())},
        "preAll": {k: v for k, v in sorted(pre_all.items())},
        "post": {k: v for k, v in sorted(post.items())},
        # (every size: _merge_counts keeps the most common, once the stakes are added up)
        "preSize": {k: _hist(v, None) for k, v in sorted(pre_sizes.items())},
        "postSize": {k: _hist(v, None) for k, v in sorted(post_sizes.items())},
    }


def ref(hands: list[phh.Hand], include, spots: list[str]) -> dict:
    """Tracker stats (pokerlab/stats.py, the challenge report's definitions) of the players `include`."""
    P = stats.profile(hands, include)
    return {"hands": P.hands, "spots": {s: dict(P.spots[s]) for s in spots if s in P.spots}}


def merge_refs(refs: list[dict]) -> dict:
    spots: dict = defaultdict(Counter)
    for r in refs:
        for s, f in r["spots"].items():
            spots[s].update(f)
    return {"hands": sum(r["hands"] for r in refs), "spots": {s: dict(f) for s, f in spots.items()}}


def build(raw: Path, pre_keys: set[str], spots: list[str], log=print) -> dict:
    """Everything data/styles-targets.json holds: per style, the calibration targets and tracker stats of its
    players at every stake; per stake, its hands, its tracker stats and its mix of styles."""
    by_stake = {}
    for sk, folder in STAKES.items():
        hands = load(raw / folder)
        rates = player_rates(hands)
        by_stake[sk] = (hands, classify(rates, MIN_HANDS), classify(rates, MIX_HANDS), rates)
        log(f"{sk}: {len(hands):,} six-handed hands, {sum(1 for r in rates.values() if r[0] >= MIN_HANDS)} players "
            f"with {MIN_HANDS}+ of them")
    out_kinds = {}
    for kd in KINDS:
        counts = [count(hands, lambda p, c=cls: c.get(p) == kd, pre_keys) for hands, cls, _, _ in by_stake.values()]
        merged = _merge_counts(counts)
        refs = [ref(hands, lambda p, c=cls: c.get(p) == kd, spots) for hands, cls, _, _ in by_stake.values()]
        players = {sk: sum(1 for k in cls.values() if k == kd) for sk, (_, cls, _, _) in by_stake.items()}
        out_kinds[kd] = {"players": players, **merged, "ref": merge_refs(refs)}
        log(f"{kd}: {sum(players.values())} players, {merged['seatHands']:,} hands")
    out_stakes = {}
    for sk, (hands, _, mix_cls, rates) in by_stake.items():
        w = Counter()
        for p, k in mix_cls.items():
            w[k] += rates[p][0]
        tot = sum(w.values())
        out_stakes[sk] = {"hands": len(hands), "players": len(mix_cls),
                          "mix": {k: round(w[k] / tot, 3) for k in KINDS},
                          "ref": ref(hands, lambda p: True, spots)}
    return {"source": "HandHQ (PokerStars, 2009), via the PHH dataset, CC BY 4.0", "minStack": MIN_STACK,
            "minHands": MIN_HANDS, "mixHands": MIX_HANDS, "kinds": out_kinds, "stakes": out_stakes}


def _merge_counts(counts: list[dict]) -> dict:
    out: dict = {"seatHands": sum(c["seatHands"] for c in counts)}
    for part in ("pre", "preAll", "post"):
        acc: dict = defaultdict(lambda: [0, 0, 0])
        for c in counts:
            for k, v in c[part].items():
                acc[k] = [x + y for x, y in zip(acc[k], v)]
        out[part] = dict(sorted(acc.items()))
    for part, top in (("preSize", 12), ("postSize", 16)):
        acc2: dict = defaultdict(Counter)
        for c in counts:
            for k, hist in c[part].items():
                for x, n in hist:
                    acc2[k][x] += n
        out[part] = {k: [[x, n] for x, n in v.most_common(top)] for k, v in sorted(acc2.items())}
    return out
