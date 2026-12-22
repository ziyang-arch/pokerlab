"""Export quiz data for the web trainer (index.html + web/).

    python3 scripts/build_web.py                     # Pluribus only
    python3 scripts/build_web.py --deepstack         # also DeepStack (sampled)

Writes web/data/<bot>.json and web/data/index.json. Each hand carries what the
page needs to draw it, and the list of the bot's decisions worth quizzing, with
the state snapshot the Python replay computed (pot, amount to call, stack).
All amounts are in big blinds.
"""

from __future__ import annotations

import argparse
import json
import random
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from pokerlab import phh  # noqa: E402
from pokerlab.datasets import BOTS  # noqa: E402
from pokerlab.evaluator import VALUE, best  # noqa: E402
from pokerlab.spots import interesting, load_grids, preflop_spot  # noqa: E402

OUT = ROOT / "web" / "data"
RANK_CHAR = {v: r for r, v in VALUE.items()}
KINDS = {"fold": "f", "check": "x", "call": "c", "bet": "b", "raise": "r"}
PREFLOP_GRIDS = ["RFI UTG", "RFI HJ", "RFI CO", "RFI BTN", "RFI SB", "vs open: BB", "vs open: all",
                 "vs 3-bet: as opener"]


def r2(x: float) -> float:
    """Round to 2 decimals and drop a trailing .0 so the JSON stays small."""
    v = round(x, 2)
    return int(v) if v == int(v) else v


def export_hand(h: phh.Hand, hero: int, grids: dict) -> dict | None:
    bb = h.big_blind
    quiz = []
    for d in h.decisions:
        if d.seat != hero or not interesting(d, grids):
            continue
        quiz.append([d.index, r2(d.pot_before / bb), r2(d.to_call / bb), r2(d.stack_before / bb),
                     r2(d.street_bet_before / bb), preflop_spot(d)])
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
    return {
        "id": h.hand_id,
        "p": h.players,
        "h": h.hole,
        "b": "".join(h.board),
        "s": [r2(x / bb) for x in h.starting],
        "bl": [r2(x / bb) for x in h.blinds],
        "hero": hero,
        "a": actions,
        "sd": showdown,
        "net": [r2(h.net(s) / bb) for s in range(h.n)],
        "q": quiz,
    }


def build(key: str, max_hands: int | None, seed: int) -> dict:
    bot = BOTS[key]
    hands = bot.load()
    grids = load_grids(bot, hands)
    out = []
    for h in hands:
        if phh.validate(h):
            raise SystemExit(f"{key} {h.hand_id}: replay does not match the recorded result")
        hero = h.seat_of(bot.name)
        if hero is None:
            continue
        rec = export_hand(h, hero, grids)
        if rec:
            out.append(rec)
    total = len(out)
    if max_hands and total > max_hands:
        out = sorted(random.Random(seed).sample(out, max_hands), key=lambda r: int(r["id"]))
    grids_out = {g: grids[g] for g in PREFLOP_GRIDS if g in grids}
    return {
        "bot": bot.name,
        "key": key,
        "format": "6-max, 100bb" if key == "pluribus" else "heads-up, 200bb",
        "hands_total": total,
        "hands": out,
        "grids": grids_out,
    }


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--deepstack", action="store_true", help="also export DeepStack hands")
    ap.add_argument("--deepstack-hands", type=int, default=8000,
                    help="random sample of DeepStack hands to keep the file small (default 8000)")
    ap.add_argument("--seed", type=int, default=1)
    args = ap.parse_args()

    OUT.mkdir(parents=True, exist_ok=True)
    index = []
    keys = ["pluribus"] + (["deepstack"] if args.deepstack else [])
    for key in keys:
        data = build(key, args.deepstack_hands if key == "deepstack" else None, args.seed)
        path = OUT / f"{key}.json"
        path.write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False))
        n_q = sum(len(h["q"]) for h in data["hands"])
        print(f"{key}: {len(data['hands']):,} hands, {n_q:,} decisions -> {path.relative_to(ROOT)} "
              f"({path.stat().st_size / 1e6:.1f} MB)")
        index.append({"key": key, "bot": data["bot"], "format": data["format"], "file": f"data/{key}.json"})
    for stale in OUT.glob("*.json"):
        if stale.stem not in keys and stale.name != "index.json":
            stale.unlink()
            print(f"removed {stale.relative_to(ROOT)}")
    (OUT / "index.json").write_text(json.dumps(index, indent=1))


if __name__ == "__main__":
    main()
