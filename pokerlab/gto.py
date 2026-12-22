"""GTO answers for the bots' hands.

Postflop, in heads-up pots: each hand is solved with postflop-solver (the engine behind WASM Postflop;
see solver/) along the line that was actually played, one street at a time, the way DeepStack itself
re-solved each street:

1. Flop pass: solve from the flop. Gives the flop answers and both players' ranges at the turn.
2. Turn pass: re-solve from the turn with those ranges. Gives the turn answers and the river ranges.
3. River pass: re-solve the river with those ranges.

At each decision the solver reports, for the acting player's actual hand, how often equilibrium play
takes each action and what each action is worth (EV), plus the whole range's frequencies. Pots with
three or more players are not solved: two-player solvers cannot handle them.

Preflop: there is no solver here. The approximation is the bot's own frequency for that hand class
in that spot, smoothed over neighbouring classes in the 13x13 chart. Both bots were close to
equilibrium, so their frequencies are a fair stand-in, but each one comes from a sample of hands.

The ranges each player brings to the flop come from the same preflop model: a hand class's weight is
the probability that the bot, sitting in that seat, would have made that player's preflop actions
with it. Both seats use the bot's frequencies, so a solve answers "what does equilibrium play look
like here", whoever was actually sitting in the seat.

Simplifications, as in any solver study (they keep a flop solve near a minute on a laptop):
- the ranges are estimates;
- bet sizes come from a menu. On the played line: flop 50% of the pot; turn 33%, 66%, 75% or 125%;
  river 33%, 75% or 150%; raises to 3x or a geometric size on the flop and turn, 2.5x on the river;
  all-in; and always the size that was actually played. Off the played line, which only matters
  through the values it feeds back, there is one size per street;
- off the played line, at most one raise per street on the flop and turn and none on later streets
  of the same pass (all-in stays available). Each later street is re-solved with its raises;
- each pass stops at its accuracy target or its time limit (flop 60 s); the accuracy reached is kept
  with the answer. Pluribus's 100bb flops usually reach about 1% of the pot; DeepStack's 200bb
  flops often stop near 3%.
"""

from __future__ import annotations

import fcntl
import json
import os
import queue
import threading
from collections import defaultdict

from . import phh
from .cards import grid_classes, hand_class
from .datasets import ROOT, BotData
from .gto_passes import norm, run_job

SOLVER = ROOT / "solver" / "target" / "release" / "gto-solve"
CACHE = ROOT / "data" / "gto"
MODEL = "v2"  # bump when ranges, menus or targets change; cache entries of other models are ignored

COARSE = {"flop": ("50%", "e"), "turn": ("66%", "e"), "river": ("75%", "e")}
# Per pass: bet sizes everywhere, extra bets on the played line (fractions of the pot), extra raises
# on the played line (multiples of the bet faced), off-line raise caps per street, accuracy target
# (exploitability as a fraction of the pot), a time limit in seconds, and the all-in threshold.
PASSES = {
    1: dict(sizes=COARSE, line_bets=(), line_raises=(3.0,), caps=[2, 1, 1], target=0.01, seconds=60, allin=1.5),
    2: dict(sizes=COARSE, line_bets=(0.33, 0.75, 1.25), line_raises=(3.0,), caps=[0, 2, 1], target=0.005,
            seconds=30, allin=1.5),
    3: dict(sizes={**COARSE, "river": ("33%,75%,150%", "2.5x")}, line_bets=(), line_raises=(), caps=[0, 0, 0],
            target=0.005, seconds=15, allin=3.0),
}
MAX_ITER = 1000
MAX_MEM_GB = 6.0
MAX_EXPL_PCT = 5.0  # a solution with any pass less accurate than this (% of pot) counts as unsolved
MIN_CLASS_WEIGHT = 0.03  # preflop-model classes below this (relative) weight are left out of the flop ranges

GROUP = {"fold": "f", "check": "c", "call": "c", "bet": "r", "raise": "r"}
ACTIONS = "fcr"
CLASSES = [c for row in grid_classes() for c in row]


def solver_available() -> bool:
    return SOLVER.exists()


# ---------------------------------------------------------------- preflop model


def _raised_before(d: phh.Decision) -> bool:
    return any(x.seat == d.seat and x.street == 0 and x.kind in ("bet", "raise")
               for x in d.hand.decisions[: d.index])


def preflop_keys(d: phh.Decision) -> list[str]:
    """Names of the preflop spot a decision belongs to, from the finest to the coarsest:
    position | voluntary raises so far | limped | this player raised earlier | callers after the raise."""
    r = min(d.raises_before, 3)
    limped = int(r == 0 and d.callers_before > 0)
    callers = int(r >= 1 and d.callers_before > 0)
    me = int(_raised_before(d))
    return [f"{d.position}|{r}|{limped}|{me}|{callers}", f"{d.position}|{r}|{limped}|{me}", f"*|{r}|{limped}|{me}"]


def _neighbours() -> dict[str, list[str]]:
    grid = grid_classes()
    out = {}
    for r in range(13):
        for c in range(13):
            cls = grid[r][c]
            if r == c:  # pairs: the next pair up and down
                out[cls] = [grid[i][i] for i in (r - 1, r + 1) if 0 <= i < 13]
                continue
            nb = []
            for rr, cc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
                if 0 <= rr < 13 and 0 <= cc < 13 and rr != cc and (rr < cc) == (r < c):
                    nb.append(grid[rr][cc])
            out[cls] = nb
    return out


NEIGHBOURS = _neighbours()


def build_preflop_table(hands: list[phh.Hand], bot_name: str) -> dict:
    """{spot key: {hand class: [folds, checks/calls, bets/raises]}} over the bot's preflop decisions."""
    table: dict = defaultdict(lambda: defaultdict(lambda: [0, 0, 0]))
    for h in hands:
        for d in h.decisions:
            if d.street or d.player != bot_name:
                continue
            a = ACTIONS.index(GROUP[d.kind])
            for k in preflop_keys(d):
                table[k][d.hand_class][a] += 1
    return {k: dict(v) for k, v in table.items()}


class PreflopModel:
    MIN_SPOT = 60  # decisions needed before a spot key is used instead of a coarser one
    NEIGHBOUR_WEIGHT = 0.5
    PRIOR = 1.0  # pseudo-decisions at the spot's average frequency

    def __init__(self, table: dict):
        self.table = table

    def mix(self, keys: list[str], cls: str) -> tuple[list[float], int]:
        """Smoothed [fold, check/call, bet/raise] frequencies of a hand class, and how many times the
        bot actually held that class in the spot used."""
        for k in keys:
            cells = self.table.get(k)
            if not cells:
                continue
            totals = [sum(v[a] for v in cells.values()) for a in range(3)]
            n = sum(totals)
            if n < self.MIN_SPOT and k != keys[-1]:
                continue
            own = cells.get(cls, [0, 0, 0])
            num = [own[a] + self.PRIOR * totals[a] / n for a in range(3)]
            den = sum(own) + self.PRIOR
            for nb in NEIGHBOURS[cls]:
                v = cells.get(nb)
                if v:
                    num = [num[a] + self.NEIGHBOUR_WEIGHT * v[a] for a in range(3)]
                    den += self.NEIGHBOUR_WEIGHT * sum(v)
            return [x / den for x in num], sum(own)
        return [1 / 3] * 3, 0

    def decision_mix(self, d: phh.Decision) -> tuple[list[float], int]:
        return self.mix(preflop_keys(d), d.hand_class)

    def range_of(self, hand: phh.Hand, seat: int) -> dict[str, float]:
        """Weight of each hand class for a seat at the start of the flop (max 1)."""
        decisions = [(preflop_keys(d), ACTIONS.index(GROUP[d.kind]))
                     for d in hand.decisions if d.street == 0 and d.seat == seat]
        w = {}
        for cls in CLASSES:
            p = 1.0
            for keys, a in decisions:
                p *= self.mix(keys, cls)[0][a]
            w[cls] = p
        top = max(w.values()) or 1.0
        return {c: v / top for c, v in w.items()}


# ---------------------------------------------------------------- postflop requests


def flop_seats(hand: phh.Hand) -> list[int]:
    return [s for s in range(hand.n) if hand.folded_on[s] is None or hand.folded_on[s] >= 1]


def why_not(hand: phh.Hand) -> str | None:
    """None if the hand's postflop play can be solved, else the reason it can't."""
    if len(hand.board) < 3 or not any(d.street >= 1 for d in hand.decisions):
        return "no postflop decisions"
    n = len(flop_seats(hand))
    if n != 2:
        return f"{n} players saw the flop; the solver handles heads-up pots only"
    return None


def class_range(weights: dict[str, float], keep: set[str]) -> str:
    """Range text from hand-class weights. Classes in `keep` (the actual hands) stay in at a small
    weight so the solver reports a strategy for them."""
    parts = []
    for cls, w in weights.items():
        if cls in keep:
            w = max(w, 0.01)
        if w >= MIN_CLASS_WEIGHT or cls in keep:
            parts.append(f"{cls}:{min(w, 1.0):.3f}")
    return ",".join(parts)


class Line:
    """The played postflop line of a heads-up hand, with what each pass needs to know."""

    def __init__(self, hand: phh.Hand):
        self.hand = hand
        order = phh.postflop_order(hand.n)
        self.oop, self.ip = sorted(flop_seats(hand), key=order.index)
        pre_in = [min(b, st) for b, st in zip(hand.blinds, hand.starting)]
        for d in hand.decisions:
            if d.street == 0:
                pre_in[d.seat] += d.added
        self.stack = min(hand.starting[s] - pre_in[s] for s in (self.oop, self.ip))
        self.decisions = [d for d in hand.decisions if d.street >= 1]
        self.streets = sorted({d.street for d in self.decisions})
        # pot and effective stack at the start of each street
        self.pot = {1: sum(pre_in)}
        self.eff = {1: self.stack}
        commit = {self.oop: 0, self.ip: 0}
        street = 1
        for d in self.decisions:
            while street < d.street:
                matched = min(commit.values())
                self.eff[street + 1] = self.eff[street] - matched
                self.pot[street + 1] = d.pot_before
                commit = {self.oop: 0, self.ip: 0}
                street += 1
            if d.kind in ("bet", "raise"):
                commit[d.seat] = min(d.raise_to, self.eff[street])
            elif d.kind == "call":
                commit[d.seat] = min(commit[d.seat] + d.added, self.eff[street])
        self.holes = [hand.hole[self.oop], hand.hole[self.ip]]

    def board(self, street: int) -> str:
        return "".join(self.hand.board[: street + 2])

    def request(self, street: int, oop_range=None, ip_range=None) -> tuple[dict, list]:
        """Request for the pass that starts on `street`, and the decision index of each path step.
        `oop_range`/`ip_range`: range text, (hand, weight) pairs, or None for a later street, whose
        ranges come from the previous pass when the job runs."""
        cfg = PASSES[street]
        eff = self.eff[street]
        path, steps = [], []
        for d in self.decisions:
            if d.street != street:
                continue
            step: dict = {"act": d.kind}
            if d.kind in ("bet", "raise"):
                step = {"act": "allin", "amount": eff} if d.raise_to >= eff else {"act": d.kind, "amount": d.raise_to}
            if d.to_call == 0:
                extra = [{"act": "bet", "amount": round(f * d.pot_before)} for f in cfg["line_bets"]]
            else:
                extra = [{"act": "raise", "amount": round(x * d.street_bet_before)} for x in cfg["line_raises"]]
            extra = [e for e in extra if 0 < e["amount"] < eff]
            if extra:
                step["extra"] = extra
            path.append(step)
            steps.append(d.index)
        nxt = street + 1
        report = nxt in self.streets
        if report:
            path.append({"deal": self.hand.board[nxt + 1]})
            steps.append(None)
        ranges = {}
        for who, r in (("oop", oop_range), ("ip", ip_range)):
            if r is not None:
                ranges[f"{who}_range" if isinstance(r, str) else f"{who}_combos"] = r
        req = {
            **ranges,
            "board": self.board(street),
            "pot": self.pot[street],
            "stack": eff,
            "sizes": {st: {"oop_bet": b, "oop_raise": r, "ip_bet": b, "ip_raise": r}
                      for st, (b, r) in cfg["sizes"].items()},
            "add_allin_threshold": cfg["allin"],
            "path": path,
            "holes": self.holes,
            "target": cfg["target"],
            "max_iter": MAX_ITER,
            "max_seconds": cfg["seconds"],
            "max_mem_gb": MAX_MEM_GB,
            "offline_raise_cap": cfg["caps"],
            "report_ranges": report,
        }
        return req, steps


def make_job(hand: phh.Hand, model: "PreflopModel") -> dict:
    """Everything needed to solve a heads-up hand, as plain JSON (see pokerlab/gto_passes.py)."""
    line = Line(hand)
    keep_cls = {hand_class(h) for h in line.holes}
    passes = []
    for street in line.streets:
        rng = ([class_range(model.range_of(hand, s), keep_cls) for s in (line.oop, line.ip)]
               if street == 1 else [None, None])
        req, steps = line.request(street, *rng)
        passes.append({"street": street, "steps": steps, "request": req})
    return {"hand": hand.hand_id, "model": MODEL, "pot": line.pot[1], "stack": line.stack,
            "keep": [norm(h) for h in line.holes], "passes": passes}


def solve_line(hand: phh.Hand, model: "PreflopModel") -> dict:
    """Solve a heads-up hand here and return its cache entry ("error" if a pass failed)."""
    return run_job(make_job(hand, model), str(SOLVER))


def eligible_hands(bot: BotData, hands: list[phh.Hand]) -> list[phh.Hand]:
    """Solvable hands where the bot made a postflop decision, in a fixed random order with the web
    trainer's hands first, so batches (here or remote) continue where earlier ones stopped."""
    import random

    pool = [h for h in hands if why_not(h) is None
            and any(d.player == bot.name and d.street >= 1 for d in h.decisions)]
    random.Random(0).shuffle(pool)
    web = ROOT / "web" / "data" / f"{bot.key}.json"
    if web.exists():
        ids = {h["id"] for h in json.loads(web.read_text())["hands"]}
        pool.sort(key=lambda h: h.hand_id not in ids)  # stable: keeps the random order within each group
    return pool


# ---------------------------------------------------------------- cache + API


def good(e: dict) -> bool:
    """A cache entry of the current model whose passes all reached MAX_EXPL_PCT. A pass stopped by its
    time limit far from that (a slow or busy machine) gets solved again instead of being shown."""
    return e.get("model") == MODEL and all(
        p["result"]["exploitability_pct"] <= MAX_EXPL_PCT for p in e.get("passes", []))


class GTO:
    """Preflop model + solver + cache for one bot."""

    def __init__(self, bot: BotData, hands: list[phh.Hand] | None = None):
        self.bot = bot
        CACHE.mkdir(parents=True, exist_ok=True)
        table_path = CACHE / f"preflop_{bot.key}.json"
        table = None
        if table_path.exists():
            saved = json.loads(table_path.read_text())
            if saved.get("model") == MODEL:
                table = saved["table"]
        if table is None:
            table = build_preflop_table(hands if hands is not None else bot.load(), bot.name)
            table_path.write_text(json.dumps({"model": MODEL, "table": table}))
        self.preflop = PreflopModel(table)
        self.cache_path = CACHE / f"{bot.key}.jsonl"
        self.entries: dict[str, dict] = {}
        self.reload()
        self._lock = threading.Lock()

    def reload(self) -> None:
        """Read the cache file again (another process may have added solutions)."""
        if not self.cache_path.exists():
            return
        for line in self.cache_path.read_text().splitlines():
            try:
                e = json.loads(line)
            except json.JSONDecodeError:
                continue
            if good(e):
                self.entries[e["hand"]] = e

    def cached(self, hand: phh.Hand) -> dict | None:
        return self.entries.get(hand.hand_id)

    def solve(self, hand: phh.Hand) -> dict:
        """The cache entry for a hand, solving it first if needed. Entries with an "error" key failed
        (fully, or after some passes)."""
        e = self.cached(hand)
        if e is not None:
            return e
        reason = why_not(hand)
        if reason:
            return {"hand": hand.hand_id, "error": reason}
        if not solver_available():
            return {"hand": hand.hand_id, "error": "solver not built: run bash scripts/build_solver.sh"}
        e = solve_line(hand, self.preflop)
        with self._lock:
            self.entries[hand.hand_id] = e
            self._append(e)
        return e

    def add(self, e: dict) -> bool:
        """Add an entry solved elsewhere (scripts/gto_remote.py). False if it's for another model or
        not accurate enough (see good())."""
        if not good(e):
            return False
        with self._lock:
            self.entries[e["hand"]] = e
            self._append(e)
        return True

    def _append(self, e: dict) -> None:
        """Append one entry as a single locked write, so a batch run and a quiz can share the file."""
        data = (json.dumps(e, separators=(",", ":")) + "\n").encode()
        fd = os.open(self.cache_path, os.O_WRONLY | os.O_APPEND | os.O_CREAT, 0o644)
        try:
            fcntl.flock(fd, fcntl.LOCK_EX)
            os.write(fd, data)
        finally:
            fcntl.flock(fd, fcntl.LOCK_UN)
            os.close(fd)

    def nodes(self, hand: phh.Hand) -> dict[int, dict]:
        """{decision index: solver node} for a solved hand (empty if not solved). Each node also
        carries `expl`, the accuracy its pass reached (exploitability, % of the pot)."""
        e = self.cached(hand)
        out = {}
        for p in (e or {}).get("passes", []):
            for node in p["result"]["nodes"]:
                idx = p["steps"][node["step"]]
                if idx is not None:
                    out[idx] = {**node, "expl": p["result"]["exploitability_pct"]}
        return out


class Prefetcher:
    """Solves hands one at a time in a background thread, so the next quiz spot is ready sooner."""

    def __init__(self, gto: GTO):
        self.gto = gto
        self.q: queue.Queue = queue.Queue()
        self.done: dict[str, threading.Event] = {}
        threading.Thread(target=self._work, daemon=True).start()

    def want(self, hand: phh.Hand) -> None:
        if hand.hand_id in self.done or self.gto.cached(hand) or why_not(hand) or not solver_available():
            return
        self.done[hand.hand_id] = threading.Event()
        self.q.put(hand)

    def wait(self, hand: phh.Hand) -> dict:
        self.want(hand)
        ev = self.done.get(hand.hand_id)
        if ev is not None:
            ev.wait()
        return self.gto.solve(hand)

    def _work(self) -> None:
        while True:
            hand = self.q.get()
            try:
                self.gto.solve(hand)
            finally:
                self.done[hand.hand_id].set()


# ---------------------------------------------------------------- presentation helpers


def action_label(a: dict, d: phh.Decision) -> str:
    bb = d.hand.big_blind
    kind, amt = a["kind"], a["amount"]
    if kind in ("fold", "check", "call"):
        return kind
    if kind == "bet":
        return f"bet {amt / bb:.3g}bb ({100 * amt / d.pot_before:.0f}%)"
    if kind == "raise":
        return f"raise to {amt / bb:.3g}bb"
    return f"all-in {amt / bb:.3g}bb"


def match_action(node: dict, kind: str, amount: float | None = None) -> int | None:
    """Index of the solver action closest to a choice (kind = fold/check/call/bet/raise; amount = street total)."""
    acts = node["actions"]
    if kind in ("fold", "check", "call"):
        return next((i for i, a in enumerate(acts) if a["kind"] == kind), None)
    cands = [(abs(a["amount"] - (amount or 0)), i) for i, a in enumerate(acts) if a["kind"] in ("bet", "raise", "allin")]
    return min(cands)[1] if cands else None


def ev_loss_bb(node: dict, i: int, d: phh.Decision) -> float | None:
    if not node.get("ev"):
        return None
    return (max(node["ev"]) - node["ev"][i]) / d.hand.big_blind


def verdict(node: dict, i: int, d: phh.Decision) -> str:
    """One-line judgement of choosing action i."""
    if not node.get("strategy"):
        return ""
    pct = round(100 * node["strategy"][i])  # judge the number shown in the table
    loss = ev_loss_bb(node, i, d) or 0.0
    pot_pct = 100 * loss * d.hand.big_blind / d.pot_before
    if pct >= 10:
        return f"✓ part of the GTO strategy ({pct}% of the time)"
    how_often = "never" if pct == 0 else f"only {pct}% of the time"
    if pot_pct < 2:
        return f"≈ small deviation: GTO does this {how_often}, but it costs just {loss:.2f}bb ({pot_pct:.1f}% of the pot)"
    return f"✗ GTO does this {how_often}; it costs {loss:.2f}bb ({pot_pct:.0f}% of the pot) against the best option"


def node_table(node: dict, d: phh.Decision, marks: dict[int, str] | None = None) -> list[str]:
    """Rows: action, GTO frequency with this hand, EV loss vs. the best action, range frequency."""
    marks = marks or {}
    labels = [action_label(a, d) for a in node["actions"]]
    w = max(len(s) for s in labels)
    rows = []
    best = max(range(len(node["ev"])), key=lambda i: node["ev"][i]) if node.get("ev") else None
    for i, lab in enumerate(labels):
        freq = f"{100 * node['strategy'][i]:3.0f}%" if node.get("strategy") else "  ? "
        loss = ev_loss_bb(node, i, d)
        if best is None:
            ev = ""
        elif loss < 0.005:
            ev = "  best"
        else:
            ev = f"  −{loss:.2f}bb"
        rng = f"{100 * node['range_strategy'][i]:3.0f}%"
        rows.append(f"   {lab:<{w}}  {freq}{ev:<10}  range {rng}  {marks.get(i, '')}".rstrip())
    return rows


def reliability_notes(node: dict) -> list[str]:
    notes = []
    if node.get("opp_reach", 1) < 0.03:
        notes.append(f"Only {100 * node['opp_reach']:.1f}% of the opponent's flop range plays this way in the "
                     "solution, so this spot is off the equilibrium path and the answer is less reliable.")
    hr = node.get("hand_reach")
    if hr is not None and hr < 0.05:
        notes.append("GTO would rarely hold this hand here: it would usually have played it differently earlier.")
    return notes


def compact(node: dict, d: phh.Decision) -> str:
    """One line for a replay: the solver's mix with this hand and how the played action scores."""
    if not node.get("strategy"):
        return "GTO: no answer for this hand"
    parts = [f"{action_label(a, d)} {100 * f:.0f}%" for a, f in zip(node["actions"], node["strategy"]) if f >= 0.01]
    i = node["taken"]
    pct = round(100 * node["strategy"][i])
    tail = f"played: {pct}%" if pct >= 10 else f"played: {pct}%, −{ev_loss_bb(node, i, d) or 0:.2f}bb"
    flag = "  [off the equilibrium path]" if node.get("opp_reach", 1) < 0.03 else ""
    return f"GTO: {' · '.join(parts)}   ({tail}){flag}"


def preflop_compact(mix: list[float], d: phh.Decision) -> str:
    names = {"f": "fold", "c": "call" if d.to_call else "check", "r": "raise"}
    parts = " · ".join(f"{names[a]} {100 * p:.0f}%" for a, p in sorted(zip(ACTIONS, mix), key=lambda t: -t[1]) if p >= 0.01)
    return f"≈GTO (bot frequencies): {parts}"


def preflop_text(mix: list[float], n: int, bot_name: str, cls: str) -> str:
    names = {"f": "fold", "c": "call/check", "r": "raise"}
    parts = " · ".join(f"{names[a]} {100 * p:.0f}%" for a, p in sorted(zip(ACTIONS, mix), key=lambda t: -t[1]) if p >= 0.005)
    return f"Approx. GTO preflop ({bot_name}'s own frequencies with {cls} here, smoothed; n={n}): {parts}"

