"""Where the bot datasets live and how to load them."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


@dataclass(frozen=True)
class BotData:
    key: str
    name: str  # player name in the logs
    path: Path
    stats: Path  # generated stats.json with the preflop grids
    fetch: str  # how to get it

    def exists(self) -> bool:
        return self.path.exists()

    def load(self):
        from . import acpc, phh

        if not self.exists():
            raise SystemExit(f"{self.path} not found. Run: {self.fetch}")
        if self.key == "deepstack":
            return acpc.load_log(self.path)
        return phh.load_dir(self.path)

    def load_one(self, hand_id: str):
        from . import acpc, phh

        if self.key == "deepstack":
            n = int(hand_id)
            with self.path.open(encoding="utf-8") as f:
                for i, line in enumerate(f, start=1):
                    if i == n:
                        return phh.parse(acpc.to_phh(line), hand_id=str(n))
            raise SystemExit(f"no hand {n}")
        return phh.load(self.path / f"{hand_id}.phh", hand_id)


BOTS = {
    "pluribus": BotData(
        "pluribus", "Pluribus",
        ROOT / "data/raw/phh-dataset/data/pluribus",
        ROOT / "analysis/pluribus/stats.json",
        "bash scripts/fetch_data.sh",
    ),
    "deepstack": BotData(
        "deepstack", "DeepStack",
        ROOT / "data/raw/deepstack/DeepStack_vs_IFP_pros/DeepStack_logs/ACPC/all_hands.log",
        ROOT / "analysis/deepstack/stats.json",
        "bash scripts/fetch_data.sh --deepstack",
    ),
}
