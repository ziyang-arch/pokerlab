"""Quiz helpers shared by the terminal quiz and the web export:
which decisions are worth quizzing and which preflop chart a decision belongs to."""

from __future__ import annotations

import json

from . import phh, stats


def kind_group(kind: str) -> str:
    return {"fold": "fold", "check": "passive", "call": "passive", "bet": "aggressive", "raise": "aggressive"}[kind]


def preflop_spot(d: phh.Decision) -> str | None:
    """Name of the preflop grid this decision belongs to (see pokerlab.stats)."""
    if d.street != 0:
        return None
    if d.seat not in d.acted_before:
        if d.raises_before == 0 and d.callers_before == 0 and d.position != "BB":
            return f"RFI {d.position}"
        if d.raises_before == 1 and d.callers_before == 0:
            return "vs open: BB" if d.position == "BB" else "vs open: all"
    elif d.raises_before == 2:
        return "vs 3-bet: as opener"
    return None


def load_grids(bot, hands) -> dict:
    """Preflop grids {spot: {hand class: {action: count}}} for the bot."""
    if bot.stats.exists():
        return json.loads(bot.stats.read_text())[bot.key]["grids"]
    P = stats.profile(hands, lambda n: n == bot.name)
    return {g: {c: dict(f) for c, f in cells.items()} for g, cells in P.grids.items()}


def interesting(d: phh.Decision, grids: dict) -> bool:
    """Skip the automatic preflop folds (hands the bot always folds in that spot)."""
    if d.street > 0 or d.kind != "fold":
        return True
    spot = preflop_spot(d)
    f = grids.get(spot, {}).get(d.hand_class) if spot else None
    return bool(f) and f.get("fold", 0) < sum(f.values())
