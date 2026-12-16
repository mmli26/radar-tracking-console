"""Compare maneuver settings on flights that no shipped scenario uses.

Needs the file made by `extract_flights nearby`. Run from the backend folder:
    python -m scripts.tune_filter ../data/raw/nearby.json.gz
"""

import gzip
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

from radar.engine import Engine
from radar.simulator import RadarSettings
from scripts.extract_flights import DURATION_S, RANGE_M, SITE, extract

OUTPUT = Path(__file__).parents[2] / "results" / "tuning.md"
HOURS_UTC = (2, 12, 17, 20)  # the shipped scenarios start at 01:00 and 22:00
SEEDS = range(100, 106)
VALUES = (20.0, 40.0, 80.0, 160.0, 320.0)


def main(nearby: Path) -> None:
    traces = json.loads(gzip.decompress(nearby.read_bytes()))
    starts = [datetime(2026, 12, 14, hour, tzinfo=timezone.utc).timestamp() for hour in HOURS_UTC]
    scenarios = [extract(traces, SITE, s, DURATION_S, RANGE_M, 10, "tuning") for s in starts]
    lines = [
        "# Choosing the maneuver setting",
        "",
        "Up to 10 recorded flights from each of 02:00, 12:00, 17:00 and 20:00 UTC on",
        f"14 December 2026, default radar settings, {len(SEEDS)} seeds per hour. Means over all runs.",
        "These flights are not in the repository; see `backend/scripts/tune_filter.py`.",
        "",
        "| Setting | Track error, m | Coasting error, m | ID switches per run |",
        "|---|---|---|---|",
    ]
    for q in VALUES:
        runs = []
        for scenario in scenarios:
            for seed in SEEDS:
                *_, last = iter(Engine(scenario, seed, RadarSettings(), q).step, None)
                runs.append(last["metrics"])
        track, coasting, switches = (
            np.mean([run[key] for run in runs]) for key in ("trackRmseM", "coastingRmseM", "idSwitches")
        )
        lines.append(f"| {q:g} | {track:.0f} | {coasting:.0f} | {switches:.2f} |")
    OUTPUT.write_text("\n".join(lines) + "\n")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
