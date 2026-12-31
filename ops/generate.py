"""Produce independent snapshots. No data is read from external sources."""

import csv
import math
import random
from pathlib import Path

FEATURES = ("late_count", "mean_days_late", "paid_fraction")
LABEL = "unpaid_day30"
SPLITS = {"train": 1800, "validation": 600, "test": 600}
SEED = 268416


def generate(root=Path("data")):
    rng = random.Random(SEED)
    root.mkdir(parents=True, exist_ok=True)
    seq = 0
    for split, size in SPLITS.items():
        with (root / (split + ".csv")).open("w", newline="", encoding="utf-8") as f:
            writer = csv.writer(f, lineterminator="\n")
            writer.writerow(("synthetic_id", *FEATURES, LABEL))
            for _ in range(size):
                seq += 1
                # History of six instalments observed by the snapshot date.
                habit = rng.betavariate(1.4, 2.0)
                history = [
                    rng.randint(1, 24) if rng.random() < habit else 0 for _ in range(6)
                ]
                late = sum(d > 0 for d in history)
                mean = round(sum(history) / 6, 2)
                paid = 0.0 if rng.random() < 0.17 else round(rng.uniform(0.01, 0.98), 2)
                # Bernoulli draw for the later outcome. No future fields enter X.
                log_odds = (
                    -1.15 + 0.53 * late + 0.14 * mean - 3.5 * paid + rng.gauss(0, 0.55)
                )
                unpaid = int(rng.random() < 1 / (1 + math.exp(-log_odds)))
                writer.writerow((f"S{seq:04d}", late, mean, paid, unpaid))


if __name__ == "__main__":
    generate()
