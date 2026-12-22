"""Shared chart builders (matplotlib, static PNG, light mode).

Palette: the reference instance from the dataviz guidelines. Series 1 (blue)
is always the bot and series 2 (orange) the humans. Range grids use a single
blue sequential ramp.
"""

from __future__ import annotations

from pathlib import Path

from . import stats
from .cards import grid_classes

INK = "#191919"
INK2 = "#666666"
GRID = "#e7e7e7"
AXIS = "#c2c2c2"
BLUE = "#257de0"
ORANGE = "#f47230"
SEQ = ["#cce3fd", "#9dc8f7", "#6aabf1", "#338ced", "#2370cd", "#1757ac", "#0e3d7e"]
NEVER = "#f2f2f2"


def _plt():
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    plt.rcParams.update({
        "font.family": ["Helvetica Neue", "Helvetica", "Arial", "DejaVu Sans"],
        "text.color": INK,
        "axes.labelcolor": INK2,
        "axes.edgecolor": AXIS,
        "xtick.color": INK2,
        "ytick.color": INK2,
        "axes.titlecolor": INK,
        "figure.facecolor": "white",
        "axes.facecolor": "white",
        "savefig.facecolor": "white",
    })
    return plt


def seq_cmap():
    from matplotlib.colors import LinearSegmentedColormap

    return LinearSegmentedColormap.from_list("seq_blue", SEQ)


def grid_panel(ax, cells: dict, action: str, title: str, cmap, n_spots: int) -> None:
    """One 13x13 range chart: cell colour = share of times `action` was taken."""
    from matplotlib.patches import Rectangle

    labels = grid_classes()
    for i in range(13):
        for j in range(13):
            cls = labels[i][j]
            f = cells.get(cls)
            n = sum(f.values()) if f else 0
            if n == 0:
                color, txt, val = "white", INK2, None
            else:
                val = f.get(action, 0) / n
                color = NEVER if val == 0 else cmap(0.08 + 0.92 * val)
                txt = "white" if val > 0.55 else INK
            ax.add_patch(Rectangle((j, i), 1, 1, facecolor=color, edgecolor="white", linewidth=1.6))
            ax.text(j + 0.5, i + 0.40, cls, ha="center", va="center", fontsize=6.3, color=txt,
                    fontweight="bold" if val else "normal")
            if val:
                ax.text(j + 0.5, i + 0.74, f"{round(100 * val)}", ha="center", va="center", fontsize=5.2, color=txt)
    ax.set_xlim(0, 13)
    ax.set_ylim(13, 0)
    ax.set_aspect("equal")
    ax.axis("off")
    ax.set_title(f"{title}\n", fontsize=10.5, loc="left", fontweight="bold")
    ax.text(0, -0.35, f"{n_spots:,} spots", fontsize=8, color=INK2)


def range_figure(panels, ncols: int, title: str, subtitle: str, path: Path, panel_in: float = 5.0) -> None:
    """panels: list of (cells, action, panel title, n_spots)."""
    import matplotlib as mpl

    plt = _plt()
    cmap = seq_cmap()
    nrows = (len(panels) + ncols - 1) // ncols
    head, foot = 1.15, 1.0
    fig_h = nrows * (panel_in * 0.92 + 0.55) + head + foot
    fig, axes = plt.subplots(nrows, ncols, figsize=(ncols * panel_in, fig_h), squeeze=False)
    for ax in axes.flat[len(panels):]:
        ax.axis("off")
    for ax, (cells, action, ptitle, n) in zip(axes.flat, panels):
        grid_panel(ax, cells, action, ptitle, cmap, n)
    fig.suptitle(title, x=0.035, ha="left", fontsize=14, fontweight="bold", y=1 - 0.25 / fig_h)
    fig.text(0.035, 1 - 0.62 / fig_h, subtitle, fontsize=9.5, color=INK2)
    cax = fig.add_axes([0.30, 0.55 / fig_h, 0.40, 0.12 / fig_h])
    sm = mpl.cm.ScalarMappable(
        cmap=mpl.colors.LinearSegmentedColormap.from_list("cb", [cmap(0.08 + 0.92 * t / 20) for t in range(21)]),
        norm=mpl.colors.Normalize(vmin=0, vmax=100))
    cb = fig.colorbar(sm, cax=cax, orientation="horizontal")
    cb.outline.set_visible(False)
    cb.ax.tick_params(labelsize=8, length=0, colors=INK2)
    cb.set_label("% of times taken", fontsize=8.5, color=INK2)
    fig.subplots_adjust(left=0.03, right=0.985, top=1 - head / fig_h, bottom=foot / fig_h,
                        wspace=0.06, hspace=0.12)
    fig.savefig(path, dpi=130)
    plt.close(fig)


def sizing_chart(series, path: Path, title: str) -> None:
    """series: list of (Profile, color, name). Share of first bets per street by size bucket."""
    import numpy as np

    plt = _plt()
    labels = [b for b, _ in stats.SIZE_BUCKETS]
    fig, axes = plt.subplots(1, 3, figsize=(14, 4.4), sharey=True)
    x = np.arange(len(labels))
    wbar = 0.38
    for ax, st in zip(axes, ["flop", "turn", "river"]):
        counts = []
        for k, (prof, color, name) in enumerate(series):
            xs = prof.sizes[f"bet {st}"]
            counts.append(len(xs))
            share = [100 * sum(1 for v in xs if stats.size_bucket(v) == b) / max(1, len(xs)) for b in labels]
            ax.bar(x + (k - 0.5) * (wbar + 0.03), share, width=wbar, color=color, label=name, linewidth=0)
        ax.set_title(f"{st.capitalize()}  ·  {' / '.join(f'{c:,}' for c in counts)} bets",
                     fontsize=10.5, loc="left", fontweight="bold")
        ax.set_xticks(x, labels, fontsize=8)
        ax.tick_params(axis="x", length=0)
        ax.tick_params(axis="y", length=0, labelsize=8)
        ax.yaxis.grid(True, color=GRID, linewidth=0.8)
        ax.set_axisbelow(True)
        for side in ("top", "right", "left"):
            ax.spines[side].set_visible(False)
        ax.set_xlabel("bet size, % of pot", fontsize=8.5)
    axes[0].set_ylabel("% of that player's bets", fontsize=8.5)
    axes[0].legend(frameon=False, fontsize=9, loc="upper right")
    fig.suptitle(title, x=0.035, ha="left", fontsize=14, fontweight="bold", y=0.98)
    fig.subplots_adjust(left=0.06, right=0.99, top=0.80, bottom=0.16, wspace=0.08)
    fig.savefig(path, dpi=130)
    plt.close(fig)


def dumbbell(rows, A: stats.Profile, B: stats.Profile, names: tuple[str, str], path: Path, title: str) -> None:
    """rows: list of (label, spot, outcomes). A is drawn blue, B orange."""
    plt = _plt()
    fig, ax = plt.subplots(figsize=(9.5, 0.42 * len(rows) + 0.7))
    for i, (label, spot, outs) in enumerate(rows):
        a, b = A.spot(spot).pct(*outs), B.spot(spot).pct(*outs)
        ax.plot([a, b], [i, i], color=AXIS, linewidth=2, zorder=1, solid_capstyle="round")
        ax.scatter([b], [i], s=70, color=ORANGE, zorder=3, edgecolor="white", linewidth=1.5)
        ax.scatter([a], [i], s=70, color=BLUE, zorder=4, edgecolor="white", linewidth=1.5)
        lo, hi = (a, b) if a < b else (b, a)
        ax.text(lo - 1.6, i, f"{lo:.0f}", ha="right", va="center", fontsize=8, color=INK2)
        ax.text(hi + 1.6, i, f"{hi:.0f}", ha="left", va="center", fontsize=8, color=INK2)
    ax.set_yticks(range(len(rows)), [r[0] for r in rows], fontsize=9, color=INK)
    ax.set_ylim(len(rows) - 0.4, -1.2)
    ax.set_xlim(-4, 100)
    ax.tick_params(length=0, labelsize=8)
    ax.xaxis.grid(True, color=GRID, linewidth=0.8)
    ax.set_axisbelow(True)
    for side in ("top", "right", "left", "bottom"):
        ax.spines[side].set_visible(False)
    ax.set_xlabel("% of spots", fontsize=8.5)
    ax.scatter([], [], s=70, color=BLUE, label=names[0])
    ax.scatter([], [], s=70, color=ORANGE, label=names[1])
    ax.legend(frameon=False, fontsize=9, loc="upper right", ncol=2, bbox_to_anchor=(1, 1.07))
    fig.suptitle(title, x=0.03, ha="left", fontsize=14, fontweight="bold", y=0.985)
    fig.subplots_adjust(left=0.26, right=0.97, top=1 - 0.75 / (0.42 * len(rows) + 0.7), bottom=0.08)
    fig.savefig(path, dpi=130)
    plt.close(fig)
