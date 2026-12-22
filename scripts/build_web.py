"""Export quiz data for the web trainer (index.html + web/).

    python3 scripts/build_web.py                     # Pluribus only
    python3 scripts/build_web.py --deepstack         # also DeepStack (sampled)
    python3 scripts/build_web.py --stamp             # only refresh version stamps (after editing web/)

Writes web/data/<bot>.json and web/data/index.json. Each hand carries what the
page needs to draw it, and the list of the bot's decisions worth quizzing, with
the state snapshot the Python replay computed (pot, amount to call, stack) and the kind of hand
the bot holds there (pokerlab/handtype.py: group, made hand, draws, outs).
Hands already solved (scripts/gto_batch.py, cached in data/gto/) also carry the
GTO answer at each of the bot's postflop decisions. All amounts are in big blinds.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import random
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from pokerlab import gto, handtype, phh  # noqa: E402
from pokerlab.datasets import BOTS  # noqa: E402
from pokerlab.evaluator import VALUE, best  # noqa: E402
from pokerlab.spots import interesting, load_grids, preflop_spot  # noqa: E402

OUT = ROOT / "web" / "data"
INDEX_HTML = ROOT / "index.html"
ASSETS = ["web/style.css", "web/app.js"]
RANK_CHAR = {v: r for r, v in VALUE.items()}
KINDS = {"fold": "f", "check": "x", "call": "c", "bet": "b", "raise": "r"}
PREFLOP_GRIDS = ["RFI UTG", "RFI HJ", "RFI CO", "RFI BTN", "RFI SB", "vs open: BB", "vs open: all",
                 "vs 3-bet: as opener"]


def r2(x: float) -> float:
    """Round to 2 decimals and drop a trailing .0 so the JSON stays small."""
    v = round(x, 2)
    return int(v) if v == int(v) else v


GTO_KINDS = {"fold": "f", "check": "x", "call": "c", "bet": "b", "raise": "r", "allin": "A"}


def gto_record(node: dict, bb: int) -> dict:
    """A solver node for the page: actions [kind, street total in bb], GTO frequency with the bot's
    hand, EV loss against the best action (bb), whole-range frequency, the action taken, accuracy
    (% of pot), the hand's equity against the opponent's range there, and flags: o = off the
    equilibrium path, hr = GTO rarely holds this hand here."""
    best = max(node["ev"])
    return {
        "a": [[GTO_KINDS[a["kind"]], r2(a["amount"] / bb)] for a in node["actions"]],
        "f": [round(x, 3) for x in node["strategy"]],
        "l": [r2((best - v) / bb) for v in node["ev"]],
        "r": [round(x, 3) for x in node["range_strategy"]],
        "t": node["taken"],
        "x": round(node["expl"], 1),
        "o": int(node.get("opp_reach", 1) < 0.03),
        "hr": int((node.get("hand_reach") or 1) < 0.05),
        **({"e": round(node["equity"], 3)} if node.get("equity") is not None else {}),
    }


def export_hand(h: phh.Hand, hero: int, grids: dict, nodes: dict | None = None) -> dict | None:
    bb = h.big_blind
    quiz = []
    solved = {}
    for d in h.decisions:
        if d.seat != hero or not interesting(d, grids):
            continue
        quiz.append([d.index, r2(d.pot_before / bb), r2(d.to_call / bb), r2(d.stack_before / bb),
                     r2(d.street_bet_before / bb), preflop_spot(d),
                     handtype.label(h.hole[hero], d.board)])
        node = (nodes or {}).get(d.index)
        if node and node.get("strategy") and node.get("ev"):
            solved[str(d.index)] = gto_record(node, bb)
    if not quiz:
        return None
    actions = []
    for d in h.decisions:
        size = d.bet_fraction if d.kind == "bet" else d.raise_fraction if d.kind == "raise" else None
        actions.append([d.seat, d.street, KINDS[d.kind], r2(d.added / bb),
                        r2(d.raise_to / bb) if d.raise_to is not None else 0,
                        r2(size) if size is not None else 0, int(d.all_in)])
    showdown = []
    if h.showdown_seats and len(h.board) == 5:
        for s in h.showdown_seats:
            cat, *ranks = best(h.hole[s], h.board)
            top = "".join(RANK_CHAR[v] for v in ranks[:2])  # e.g. two pair Q and J -> "QJ"
            showdown.append([s, cat, top, int(h.won_chips(s) > 0)])
    rec = {
        "id": h.hand_id,
        "p": h.players,
        "h": h.hole,
        "b": "".join(h.board),
        "s": [r2(x / bb) for x in h.starting],
        "bl": [r2(x / bb) for x in h.blinds],
        "hero": hero,
        "pg": handtype.preflop_group(h.hole[hero]),
        "a": actions,
        "sd": showdown,
        "net": [r2(h.net(s) / bb) for s in range(h.n)],
        "q": quiz,
    }
    if solved:
        rec["g"] = solved
    return rec


def build(key: str, max_hands: int | None, seed: int) -> dict:
    bot = BOTS[key]
    hands = bot.load()
    grids = load_grids(bot, hands)
    g = gto.GTO(bot, hands)
    out = []
    for h in hands:
        if phh.validate(h):
            raise SystemExit(f"{key} {h.hand_id}: replay does not match the recorded result")
        hero = h.seat_of(bot.name)
        if hero is None:
            continue
        rec = export_hand(h, hero, grids, g.nodes(h))
        if rec:
            out.append(rec)
    total = len(out)
    if max_hands and total > max_hands:
        solved = [r for r in out if "g" in r]  # keep every solved hand, sample the rest
        rest = [r for r in out if "g" not in r]
        keep = random.Random(seed).sample(rest, max(0, max_hands - len(solved)))
        out = sorted(solved + keep, key=lambda r: int(r["id"]))
    grids_out = {g: grids[g] for g in PREFLOP_GRIDS if g in grids}
    return {
        "bot": bot.name,
        "key": key,
        "format": "6-max, 100bb" if key == "pluribus" else "heads-up, 200bb",
        "hands_total": total,
        "hands": out,
        "grids": grids_out,
    }


def short_hash(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()[:10]


def stamp() -> None:
    """Version every file the page loads with a hash of its content: ?v=<hash> on the CSS and JS links in
    index.html, and "v" on each dataset in index.json (the page adds it to the data URL). GitHub Pages
    lets browsers cache files for 10 minutes, and without this a fresh index.html can run a stale app.js."""
    index_path = OUT / "index.json"
    index = json.loads(index_path.read_text())
    for entry in index:
        entry["v"] = short_hash(OUT.parent / entry["file"])
    index_path.write_text(json.dumps(index, indent=1))
    html = INDEX_HTML.read_text()
    for asset in ASSETS:
        html, n = re.subn(rf'{re.escape(asset)}(\?v=[0-9a-f]+)?"', f'{asset}?v={short_hash(ROOT / asset)}"', html)
        if n != 1:
            raise SystemExit(f"index.html: expected one link to {asset}, found {n}")
    INDEX_HTML.write_text(html)
    print("stamped index.html and web/data/index.json")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--deepstack", action="store_true", help="also export DeepStack hands")
    ap.add_argument("--deepstack-hands", type=int, default=8000,
                    help="random sample of DeepStack hands to keep the file small (default 8000)")
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--stamp", action="store_true",
                    help="only refresh the version stamps (run after editing web/app.js or web/style.css)")
    args = ap.parse_args()
    if args.stamp:
        stamp()
        return

    OUT.mkdir(parents=True, exist_ok=True)
    index = []
    keys = ["pluribus"] + (["deepstack"] if args.deepstack else [])
    for key in keys:
        data = build(key, args.deepstack_hands if key == "deepstack" else None, args.seed)
        path = OUT / f"{key}.json"
        path.write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False))
        n_q = sum(len(h["q"]) for h in data["hands"])
        n_g = sum(len(h.get("g", {})) for h in data["hands"])
        print(f"{key}: {len(data['hands']):,} hands, {n_q:,} decisions ({n_g:,} with a GTO answer) -> "
              f"{path.relative_to(ROOT)} ({path.stat().st_size / 1e6:.1f} MB)")
        index.append({"key": key, "bot": data["bot"], "format": data["format"], "file": f"data/{key}.json"})
    for stale in OUT.glob("*.json"):
        if stale.stem not in keys and stale.name != "index.json":
            stale.unlink()
            print(f"removed {stale.relative_to(ROOT)}")
    (OUT / "index.json").write_text(json.dumps(index, indent=1))
    stamp()


if __name__ == "__main__":
    main()
