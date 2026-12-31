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

For Pluribus it also writes web/data/pluribus-sim.json for the challenge mode (web/engine.js): the
hands the quiz file leaves out, so the page has all 10,000 in order, the model of the pros that
plays the other seats once a hand leaves the record (pokerlab/oppmodel.py), every older version of
that model (data/pros-model-v<n>.json, frozen as published: saved challenge hands replay with the
model they were played against), and reference stats. The challenge's opponent styles,
web/data/styles.json, come from scripts/build_styles.py and scripts/calibrate_styles.js (run them again
after the pros model changes); this script keeps that file and stamps it.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import random
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from pokerlab import gto, handtype, oppmodel, phh, stats  # noqa: E402
from pokerlab.datasets import BOTS  # noqa: E402
from pokerlab.evaluator import VALUE, best  # noqa: E402
from pokerlab.spots import interesting, load_grids, preflop_spot  # noqa: E402

OUT = ROOT / "web" / "data"
STYLES = OUT / "styles.json"  # the challenge's opponent styles (scripts/calibrate_styles.js)
OLD_MODELS = ROOT / "data"  # pros-model-v<n>.json: the pros model as each older version was published
PREFLOP_EQUITY = ROOT / "data" / "guard-preflop.json"  # scripts/preflop_equity.js
INDEX_HTML = ROOT / "index.html"
ASSET_LINK = re.compile(r'"(web/[\w.-]+\.(?:js|css))(\?v=[0-9a-f]+)?"')  # every script and stylesheet index.html loads
RANK_CHAR = {v: r for r, v in VALUE.items()}
KINDS = {"fold": "f", "check": "x", "call": "c", "bet": "b", "raise": "r"}
PREFLOP_GRIDS = ["RFI UTG", "RFI HJ", "RFI CO", "RFI BTN", "RFI SB", "vs open: BB", "vs open: all",
                 "vs open: SB", "vs open: IP", "vs open: HJ", "vs open: CO", "vs open: BTN", "vs 3-bet: as opener"]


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


def export_hand(h: phh.Hand, hero: int, grids: dict, nodes: dict | None = None,
                keep: bool = False) -> dict | None:
    """The hand for the page, or None if the bot has no decision worth quizzing (unless keep)."""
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
    if not quiz and not keep:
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


def build(key: str, max_hands: int | None, seed: int) -> tuple[dict, dict | None]:
    """The quiz data, and for Pluribus the challenge-mode data (see build_sim)."""
    bot = BOTS[key]
    hands = bot.load()
    grids = load_grids(bot, hands)
    g = gto.GTO(bot, hands)
    out = []
    rest = []  # hands without a quiz spot, for the challenge mode
    for h in hands:
        if phh.validate(h):
            raise SystemExit(f"{key} {h.hand_id}: replay does not match the recorded result")
        hero = h.seat_of(bot.name)
        if hero is None:
            continue
        rec = export_hand(h, hero, grids, g.nodes(h))
        if rec:
            out.append(rec)
        elif key == "pluribus":
            rest.append(export_hand(h, hero, grids, keep=True))
    total = len(out)
    if max_hands and total > max_hands:
        solved = [r for r in out if "g" in r]  # keep every solved hand, sample the rest
        rest = [r for r in out if "g" not in r]
        keep = random.Random(seed).sample(rest, max(0, max_hands - len(solved)))
        out = sorted(solved + keep, key=lambda r: int(r["id"]))
    grids_out = {g: grids[g] for g in PREFLOP_GRIDS if g in grids}
    data = {
        "bot": bot.name,
        "key": key,
        "format": "6-max, 100bb" if key == "pluribus" else "heads-up, 200bb",
        "hands_total": total,
        "hands": out,
        "grids": grids_out,
    }
    return data, (build_sim(bot, hands, rest) if key == "pluribus" else None)


# The human pros of Pluribus's games (5 humans and Pluribus at each table), under the pseudonyms the release gives
# them (Tarantino characters: MrBlue, Bill, ...). Each one with enough hands is a practice subject of its own.
PRO_MIN_HANDS = 1300


def pro_key(name: str) -> str:
    return "pro-" + re.sub(r"[^a-z0-9]+", "", name.lower())


def build_pros(bot, hands: list[phh.Hand]) -> list[dict]:
    """A quiz file for each pro in the bot's hands with at least PRO_MIN_HANDS of them: the same export as the
    bot's, from the pro's seat, with the pro's own preflop charts and style. No GTO answers: the solver ran on
    the bot's decisions only."""
    seen = Counter(p for h in hands for p in h.players if p != bot.name)
    out = []
    for name, n in seen.most_common():
        if n < PRO_MIN_HANDS:
            continue
        P = stats.profile(hands, lambda p, name=name: p == name)
        grids = {g: {c: dict(f) for c, f in cells.items()} for g, cells in P.grids.items()}
        recs = []
        for h in hands:
            hero = h.seat_of(name)
            if hero is not None:
                rec = export_hand(h, hero, grids)
                if rec:
                    recs.append(rec)
        share = lambda spot, yes: round(P.spot(spot)[yes] / max(1, sum(P.spot(spot).values())), 3)
        out.append({
            "bot": name,
            "key": pro_key(name),
            "format": "6-max, 100bb",
            "of": bot.name,  # whose games
            "hands_total": len(recs),
            "hands": recs,
            "grids": {g: grids[g] for g in PREFLOP_GRIDS if g in grids},
            "style": {"hands": n, "vpip": share("VPIP", "yes"), "pfr": share("PFR", "yes"),
                      "afq": share("postflop AFq", "agg")},
        })
    return out


def write_pros(index: list[dict]) -> set[str]:
    """Write the pros' quiz files (build_pros) and add their lines to index.json's list; their file names back."""
    bot = BOTS["pluribus"]
    stems = set()
    for data in build_pros(bot, bot.load()):
        path = OUT / f"{data['key']}.json"
        path.write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False))
        n_q = sum(len(h["q"]) for h in data["hands"])
        print(f"{data['key']}: {data['bot']}, {len(data['hands']):,} hands, {n_q:,} decisions -> "
              f"{path.relative_to(ROOT)} ({path.stat().st_size / 1e6:.1f} MB)")
        index.append({"key": data["key"], "bot": data["bot"], "format": data["format"], "file": f"data/{data['key']}.json",
                      "group": "pros", "of": data["of"], "style": data["style"]})
        stems.add(data["key"])
    return stems


# Tracker stats (pokerlab/stats.py) the challenge report compares you with.
REF_SPOTS = ["VPIP", "PFR", "RFI UTG", "RFI HJ", "RFI CO", "RFI BTN", "RFI SB", "vs open: all", "vs open: BB",
             "vs 3-bet: as opener", "vs 4-bet", "flop c-bet", "turn barrel", "donk flop", "donk turn",
             "vs flop c-bet", "vs bet flop", "vs bet turn", "vs bet river", "check-raise flop",
             "check-raise turn", "check-raise river", "stab IP flop", "vs raise flop", "saw flop", "WTSD",
             "W$SD", "postflop AFq"]


def build_sim(bot, hands: list[phh.Hand], rest: list[dict]) -> dict:
    """Challenge mode (web/engine.js): every hand the quiz file lacks, so the page has all of them in
    order; the model of the pros that plays the other seats once a hand leaves the record
    (pokerlab/oppmodel.py); and the bot's and the pros' tracker stats for the report."""
    ref = {}
    if bot.stats.exists():
        st = json.loads(bot.stats.read_text())
        for who, k in (("bot", bot.key), ("pros", "humans")):
            spots = st.get(k, {}).get("spots", {})
            ref[who] = {s: spots[s] for s in REF_SPOTS if s in spots}
    model = oppmodel.build(hands, bot.name)
    # the guard's preflop equities, computed in advance by the page's own code (scripts/preflop_equity.js)
    pre = json.loads(PREFLOP_EQUITY.read_text()) if PREFLOP_EQUITY.exists() else None
    if pre is None or pre["samples"] != model["guard"]["samples"][0] or pre["classes"] != " ".join(gto.CLASSES):
        raise SystemExit(f"{PREFLOP_EQUITY.relative_to(ROOT)} is missing or stale: run node scripts/preflop_equity.js")
    model["guard"] = {**model["guard"], "pre": pre["eq"]}
    older = {}
    for v in range(1, model["v"]):
        path = OLD_MODELS / f"pros-model-v{v}.json"
        if not path.exists():
            raise SystemExit(f"{path.relative_to(ROOT)} is missing: saved challenges need every older model")
        older[str(v)] = json.loads(path.read_text())
    return {
        "bot": bot.name,
        "key": bot.key,
        "hands": rest,
        "model": model,
        "models": older,
        "ref": ref,
    }


def short_hash(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()[:10]


def stamp() -> None:
    """Version every file the page loads with a hash of its content: ?v=<hash> on each web/*.js and
    web/*.css link in index.html, and "v" (and "simv" for the challenge data) on each dataset in
    index.json (the page adds it to the data URL). GitHub Pages lets browsers cache files for 10
    minutes, and without this a fresh index.html can run a stale app.js."""
    index_path = OUT / "index.json"
    index = json.loads(index_path.read_text())
    for entry in index:
        entry["v"] = short_hash(OUT.parent / entry["file"])
        if entry.get("sim"):
            entry["simv"] = short_hash(OUT.parent / entry["sim"])
            # the challenge's opponent styles (scripts/calibrate_styles.js), loaded with its data
            if STYLES.exists():
                entry["styles"] = f"data/{STYLES.name}"
                entry["stylesv"] = short_hash(STYLES)
    index_path.write_text(json.dumps(index, indent=1))
    html = INDEX_HTML.read_text()
    assets = sorted({m.group(1) for m in ASSET_LINK.finditer(html)})
    if "web/app.js" not in assets:
        raise SystemExit("index.html: no link to web/app.js")
    html = ASSET_LINK.sub(lambda m: f'"{m.group(1)}?v={short_hash(ROOT / m.group(1))}"', html)
    INDEX_HTML.write_text(html)
    print(f"stamped index.html ({', '.join(assets)}) and web/data/index.json")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--deepstack", action="store_true", help="also export DeepStack hands")
    ap.add_argument("--deepstack-hands", type=int, default=8000,
                    help="random sample of DeepStack hands to keep the file small (default 8000)")
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--stamp", action="store_true",
                    help="only refresh the version stamps (run after editing web/app.js or web/style.css)")
    ap.add_argument("--pros", action="store_true",
                    help="only the pros' quiz files (web/data/pro-*.json); the other datasets stay as they are")
    args = ap.parse_args()
    if args.stamp:
        stamp()
        return
    if args.pros:
        index = [e for e in json.loads((OUT / "index.json").read_text()) if e.get("group") != "pros"]
        for stale in OUT.glob("pro-*.json"):
            stale.unlink()
        write_pros(index)
        (OUT / "index.json").write_text(json.dumps(index, indent=1))
        stamp()
        return

    OUT.mkdir(parents=True, exist_ok=True)
    index = []
    keys = ["pluribus"] + (["deepstack"] if args.deepstack else [])
    for key in keys:
        data, sim = build(key, args.deepstack_hands if key == "deepstack" else None, args.seed)
        path = OUT / f"{key}.json"
        path.write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False))
        n_q = sum(len(h["q"]) for h in data["hands"])
        n_g = sum(len(h.get("g", {})) for h in data["hands"])
        print(f"{key}: {len(data['hands']):,} hands, {n_q:,} decisions ({n_g:,} with a GTO answer) -> "
              f"{path.relative_to(ROOT)} ({path.stat().st_size / 1e6:.1f} MB)")
        entry = {"key": key, "bot": data["bot"], "format": data["format"], "file": f"data/{key}.json"}
        if sim:
            sim_path = OUT / f"{key}-sim.json"
            sim_path.write_text(json.dumps(sim, separators=(",", ":"), ensure_ascii=False))
            entry["sim"] = f"data/{key}-sim.json"
            print(f"{key} challenge mode: {len(sim['hands']):,} more hands and the pros model -> "
                  f"{sim_path.relative_to(ROOT)} ({sim_path.stat().st_size / 1e6:.1f} MB)")
        index.append(entry)
    # (styles.json: scripts/calibrate_styles.js writes it, from the pros model in pluribus-sim.json)
    produced = set(keys) | {f"{k}-sim" for k in keys} | write_pros(index) | {STYLES.stem}
    for stale in OUT.glob("*.json"):
        if stale.stem not in produced and stale.name != "index.json":
            stale.unlink()
            print(f"removed {stale.relative_to(ROOT)}")
    (OUT / "index.json").write_text(json.dumps(index, indent=1))
    stamp()


if __name__ == "__main__":
    main()
