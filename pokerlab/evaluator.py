"""A small, dependency-free hold'em hand evaluator (best 5 of up to 7 cards).

Hands compare as tuples: (category, tiebreak ranks...). Slow-ish (21 combos
per 7-card hand) but plenty for tens of thousands of hands.
"""

from __future__ import annotations

from collections import Counter
from itertools import combinations

from .cards import split_cards

VALUE = {r: i for i, r in enumerate("23456789TJQKA", start=2)}
CATEGORIES = [
    "high card",
    "pair",
    "two pair",
    "three of a kind",
    "straight",
    "flush",
    "full house",
    "four of a kind",
    "straight flush",
]


def rank5(cards: list[str]) -> tuple:
    vals = sorted((VALUE[c[0]] for c in cards), reverse=True)
    flush = len({c[1] for c in cards}) == 1
    uniq = sorted(set(vals), reverse=True)
    straight_high = None
    if len(uniq) == 5:
        if uniq[0] - uniq[4] == 4:
            straight_high = uniq[0]
        elif uniq == [14, 5, 4, 3, 2]:
            straight_high = 5
    groups = sorted(Counter(vals).items(), key=lambda kv: (kv[1], kv[0]), reverse=True)
    shape = [c for _, c in groups]
    ordered = [v for v, _ in groups]
    if straight_high and flush:
        return (8, straight_high)
    if shape == [4, 1]:
        return (7, *ordered)
    if shape == [3, 2]:
        return (6, *ordered)
    if flush:
        return (5, *vals)
    if straight_high:
        return (4, straight_high)
    if shape == [3, 1, 1]:
        return (3, *ordered)
    if shape == [2, 2, 1]:
        return (2, *ordered)
    if shape == [2, 1, 1, 1]:
        return (1, *ordered)
    return (0, *vals)


def best(hole: str, board: list[str]) -> tuple:
    """Best 5-card hand from two hole cards plus the board."""
    cards = split_cards(hole) + list(board)
    if len(cards) < 5:
        raise ValueError("need at least 5 cards")
    return max(rank5(list(c)) for c in combinations(cards, 5))


_CH = {v: r for r, v in VALUE.items()}


def describe(rank: tuple) -> str:
    """(1, 13, 14, 9, 5) -> 'pair of Ks'."""
    cat, *v = rank
    c = [_CH[x] for x in v]
    return [
        lambda: f"{c[0]}-high",
        lambda: f"pair of {c[0]}s",
        lambda: f"two pair, {c[0]}s and {c[1]}s",
        lambda: f"three {c[0]}s",
        lambda: f"straight, {c[0]}-high",
        lambda: f"flush, {c[0]}-high",
        lambda: f"full house, {c[0]}s full of {c[1]}s",
        lambda: f"four {c[0]}s",
        lambda: f"straight flush, {c[0]}-high",
    ][cat]()
