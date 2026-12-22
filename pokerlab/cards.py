"""Card helpers: starting-hand classes (AKs, T9o, 77) and the 13x13 grid."""

from __future__ import annotations

RANKS = "AKQJT98765432"  # high to low; grid row/column order
RANK_VALUE = {r: 14 - i for i, r in enumerate(RANKS)}


def split_cards(s: str) -> list[str]:
    """'AsKd' -> ['As', 'Kd']; '????' (unknown cards) -> ['??', '??']."""
    return [s[i : i + 2] for i in range(0, len(s), 2)]


def hand_class(hole: str) -> str:
    """Two hole cards -> one of the 169 classes: 'AA', 'AKs', 'AKo'."""
    a, b = split_cards(hole)
    if RANK_VALUE[a[0]] < RANK_VALUE[b[0]]:
        a, b = b, a
    if a[0] == b[0]:
        return a[0] + b[0]
    return a[0] + b[0] + ("s" if a[1] == b[1] else "o")


def combos(cls: str) -> int:
    """Number of card combinations in a class: pairs 6, suited 4, offsuit 12."""
    if len(cls) == 2:
        return 6
    return 4 if cls[2] == "s" else 12


def grid_cell(cls: str) -> tuple[int, int]:
    """(row, col) in the usual 13x13 chart: pairs on the diagonal,
    suited above it, offsuit below it."""
    i, j = RANKS.index(cls[0]), RANKS.index(cls[1])
    if len(cls) == 2:
        return i, i
    return (i, j) if cls[2] == "s" else (j, i)


def grid_classes() -> list[list[str]]:
    """The 169 classes laid out as the 13x13 chart."""
    out = []
    for i, r1 in enumerate(RANKS):
        row = []
        for j, r2 in enumerate(RANKS):
            if i == j:
                row.append(r1 + r2)
            elif i < j:
                row.append(r1 + r2 + "s")
            else:
                row.append(r2 + r1 + "o")
        out.append(row)
    return out


SUIT_SYMBOL = {"s": "\u2660", "h": "\u2665", "d": "\u2666", "c": "\u2663"}


def pretty(cards: str) -> str:
    """'AsKd' -> 'A♠ K♦'."""
    return " ".join(c[0] + SUIT_SYMBOL.get(c[1], c[1]) for c in split_cards(cards))
