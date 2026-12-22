"""Markdown helpers for the generated reports."""

from __future__ import annotations

import statistics

from .stats import Freq


def pct(f: Freq, *outcomes: str) -> str:
    return "–" if f.n == 0 else f"{f.pct(*outcomes):.1f}%"


def row(*cells) -> str:
    return "| " + " | ".join(str(c) for c in cells) + " |"


def table(header: list[str], rows: list[list]) -> str:
    return "\n".join([row(*header), row(*["---"] * len(header))] + [row(*r) for r in rows])


def median(xs) -> str:
    return f"{statistics.median(xs):.2f}" if xs else "–"
