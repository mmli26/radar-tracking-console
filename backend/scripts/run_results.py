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
from radar.tracker import MANEUVER_Q

RESULTS = Path(__file__).parents[2] / "results"
SEEDS = range(20)
SETTINGS = {
    "default": RadarSettings(),
    "noise x3": RadarSettings(range_sigma_m=150, bearing_sigma_deg=0.9),
    "30% missed": RadarSettings(detection_probability=0.7),
    "5 clutter": RadarSettings(clutter_per_scan=5),
    "all three": RadarSettings(150, 0.9, 0.7, 5),
}
# Maneuver settings to compare. 1 and 20 were used during development; 80 is the shipped value.
SWEEP = (1.0, 20.0, 80.0, 320.0)
SWEEP_SCENARIOS = ("straight", "turning", "recorded_busy")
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


def run_sweep(scenarios: Iterable[str], seeds: Iterable[int], values: Iterable[float]) -> list[dict]:
    """One row per scenario and maneuver setting, at the default radar settings."""
    seeds, values = list(seeds), list(values)
    rows = []
    for name in scenarios:
        for q in values:
            runs = [_final_metrics(name, seed, RadarSettings(), q) for seed in seeds]
            row = {"scenario": name, "maneuverQ": q, "seeds": len(seeds)}
            rows.append(row | {key: _mean_sd([run[key] for run in runs]) for key in METRICS})
    return rows


def _final_metrics(
    scenario: str, seed: int, settings: RadarSettings, maneuver_q: float = MANEUVER_Q
) -> dict:
    *_, last = iter(Engine(get_scenario(scenario), seed, settings, maneuver_q).step, None)
    return last["metrics"]


def _mean_sd(values: list[float | None]) -> dict:
    known = [v for v in values if v is not None]
    if not known:
        return {"mean": None, "sd": None}
    sd = np.std(known, ddof=1) if len(known) > 1 else 0.0
    return {"mean": round(float(np.mean(known)), 3), "sd": round(float(sd), 3)}


def to_markdown(rows: list[dict], sweep: list[dict]) -> str:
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
        "Each scan, aircraft and established (confirmed or coasting) tracks are paired one to one",
        "within 2 km. Pairs from the previous scan are kept while they still fit.",
        "",
        "- **Track error** is the RMS distance from the reference path, over paired tracks with a",
        "  fresh detection. Paired tracks without one are in **coasting error**.",
        "- **Raw error** is the same measure for the detections themselves, without clutter.",
        "- **Time tracked** is the share of aircraft-scans that have a paired track. A track more",
        "  than 2 km off counts as not tracking, and is left out of the error columns.",
        "- **False tracks** is how many established tracks never matched an aircraft, per run.",
        "- **ID switches** is how often an aircraft's track changed number, per run.",
        "",
        "## Maneuver setting",
        "",
        "The filter's process noise (`MANEUVER_Q`) sets how hard it expects aircraft to turn.",
        "Default radar settings, same seeds.",
        "",
        "| Scenario | Setting | Track error, m | ID switches |",
        "|---|---|---|---|",
        *(
            f"| {r['scenario']} | {r['maneuverQ']:g} | {_cell(r['trackRmseM'])} "
            f"| {_cell(r['idSwitches'], digits=2)} |"
            for r in sweep
        ),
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
    sweep = run_sweep(SWEEP_SCENARIOS, SEEDS, SWEEP)
    (RESULTS / "results.json").write_text(json.dumps(rows, indent=1) + "\n")
    (RESULTS / "maneuver_sweep.json").write_text(json.dumps(sweep, indent=1) + "\n")
    (RESULTS / "results.md").write_text(to_markdown(rows, sweep))


if __name__ == "__main__":
    main()
