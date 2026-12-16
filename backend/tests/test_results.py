import json

import pytest

from radar.simulator import RadarSettings
from scripts.run_results import run_grid, run_sweep, to_markdown

SETTINGS = {"default": RadarSettings(), "30% missed": RadarSettings(detection_probability=0.7)}


@pytest.fixture(scope="module")
def rows():
    return run_grid(["straight"], range(3), SETTINGS)


def test_same_grid_gives_identical_output(rows):
    assert json.dumps(run_grid(["straight"], range(3), SETTINGS)) == json.dumps(rows)


def test_rows_say_what_was_run(rows):
    assert [(r["scenario"], r["settings"], r["seeds"]) for r in rows] == [
        ("straight", "default", 3), ("straight", "30% missed", 3),
    ]


def test_mean_and_spread_come_from_the_runs(rows):
    from radar.engine import Engine
    from radar.scenario import synthetic

    values = []
    for seed in range(3):
        *_, last = iter(Engine(synthetic("straight"), seed, RadarSettings()).step, None)
        values.append(last["metrics"]["trackRmseM"])
    cell = rows[0]["trackRmseM"]
    assert cell["mean"] == pytest.approx(sum(values) / 3, abs=0.01)
    mean = sum(values) / 3
    assert cell["sd"] == pytest.approx((sum((v - mean) ** 2 for v in values) / 2) ** 0.5, abs=0.01)


def test_markdown_has_a_line_per_row(rows):
    text = to_markdown(rows, run_sweep(["straight"], range(2), (1.0, 80.0)))
    assert text.count("\n| straight |") == 4  # two settings, two sweep values
    assert "simulated radar" in text.lower()
    assert "2 km" in text


def test_sweep_compares_maneuver_settings():
    sweep = run_sweep(["turning"], range(5), (1.0, 80.0))
    assert [(r["scenario"], r["maneuverQ"]) for r in sweep] == [("turning", 1.0), ("turning", 80.0)]
    assert sweep[0]["idSwitches"]["mean"] > sweep[1]["idSwitches"]["mean"]
