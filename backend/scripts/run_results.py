"""Score the tracker over many repeatable runs and write results/.

    python backend/scripts/run_results.py
"""

import json
from collections.abc import Iterable
from pathlib import Path

import numpy as np

from radar.engine import Engine
from radar.scenario import available_scenarios, get_scenario
from radar.simulator import RadarSettings

RESULTS = Path(__file__).parents[2] / "results"
SEEDS = range(20)
SETTINGS = {
    "default": RadarSettings(),
    "noise x3": RadarSettings(range_sigma_m=150, bearing_sigma_deg=0.9),
    "30% missed": RadarSettings(detection_probability=0.7),
    "5 clutter": RadarSettings(clutter_per_scan=5),
    "all three": RadarSettings(150, 0.9, 0.7, 5),
}
METRICS = (
    "trackRmseM", "coastingRmseM", "rawRmseM",
    "trackedFraction", "falseConfirmedTracks", "idSwitches",
)


def run_grid(
    scenarios: Iterable[str], seeds: Iterable[int], settings: dict[str, RadarSettings]
) -> list[dict]:
    """One row per scenario and setting, with the mean and spread over the seeds."""
    seeds = list(seeds)
    rows = []
    for name in scenarios:
        for label, values in settings.items():
            runs = [_final_metrics(name, seed, values) for seed in seeds]
            row = {"scenario": name, "settings": label, "seeds": len(seeds)}
            rows.append(row | {key: _mean_sd([run[key] for run in runs]) for key in METRICS})
    return rows


def _final_metrics(scenario: str, seed: int, settings: RadarSettings) -> dict:
    *_, last = iter(Engine(get_scenario(scenario), seed, settings).step, None)
    return last["metrics"]


def _mean_sd(values: list[float | None]) -> dict:
    known = [v for v in values if v is not None]
    if not known:
        return {"mean": None, "sd": None}
    sd = np.std(known, ddof=1) if len(known) > 1 else 0.0
    return {"mean": round(float(np.mean(known)), 3), "sd": round(float(sd), 3)}


def to_markdown(rows: list[dict]) -> str:
    lines = [
        "# Tracking results",
        "",
        "Simulated radar with illustrative settings. `recorded_*` scenarios follow real flight",
        "paths; the rest are synthetic. Each value is the mean ± standard deviation over",
        f"{rows[0]['seeds']} seeded runs of 400 s.",
        "",
        "| Scenario | Settings | Track error, m | Raw error, m | Coasting error, m "
        "| Time tracked | False tracks | ID switches |",
        "|---|---|---|---|---|---|---|---|",
    ]
    for row in rows:
        cells = [
            row["scenario"], row["settings"],
            _cell(row["trackRmseM"]), _cell(row["rawRmseM"]), _cell(row["coastingRmseM"]),
            _cell(row["trackedFraction"], scale=100, unit="%", digits=1),
            _cell(row["falseConfirmedTracks"], digits=2), _cell(row["idSwitches"], digits=2),
        ]
        lines.append(f"| {' | '.join(cells)} |")
    lines += [
        "",
        "- **Track error** is the RMS distance from the reference path while a track is confirmed",
        "  and has a fresh detection. Scans without one are in **coasting error**.",
        "- **Raw error** is the same measure for the detections themselves.",
        "- **False tracks** and **ID switches** are counts per run.",
        "",
        "Regenerate with `.venv/bin/python backend/scripts/run_results.py`.",
        "",
    ]
    return "\n".join(lines)


def _cell(value: dict, scale: float = 1, unit: str = "", digits: int = 0) -> str:
    if value["mean"] is None:
        return "none"
    return f"{value['mean'] * scale:.{digits}f} ± {value['sd'] * scale:.{digits}f}{unit}"


def main() -> None:
    rows = run_grid(available_scenarios(), SEEDS, SETTINGS)
    RESULTS.mkdir(exist_ok=True)
    (RESULTS / "results.json").write_text(json.dumps(rows, indent=1) + "\n")
    (RESULTS / "results.md").write_text(to_markdown(rows))


if __name__ == "__main__":
    main()
