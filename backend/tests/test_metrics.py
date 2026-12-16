import numpy as np
import pytest

from radar.engine import Engine
from radar.metrics import Metrics
from radar.scenario import Scenario, get_scenario, synthetic
from radar.simulator import RadarSettings
from radar.tracker import Track


def track(id, x, y, status="confirmed"):
    return Track(id, np.array([x, y, 0.0, 0.0]), np.eye(4), status)


def add(metrics, tracks, aircraft, detections=(), origins=()):
    references = {name: np.array(p, dtype=float) for name, p in aircraft.items()}
    return metrics.add(tracks, references, list(origins), [np.array(d, float) for d in detections])


def test_empty_run_has_no_values():
    metrics = Metrics()
    add(metrics, [], {})
    assert metrics.summary() == {
        "trackRmseM": None, "coastingRmseM": None, "rawRmseM": None,
        "trackedFraction": None, "falseConfirmedTracks": 0, "idSwitches": 0,
    }


def test_rmse_by_hand():
    metrics = Metrics()
    add(metrics, [track(1, 3, 4)], {"A1": (0, 0)}, [(0, 10), (500, 500)], ["A1", None])
    add(metrics, [track(1, 0, 1)], {"A1": (0, 0)}, [(0, 2)], ["A1"])
    add(metrics, [track(1, 0, 30, "coasting")], {"A1": (0, 0)})
    summary = metrics.summary()
    assert summary["trackRmseM"] == pytest.approx(np.sqrt((25 + 1) / 2))
    assert summary["coastingRmseM"] == pytest.approx(30)
    assert summary["rawRmseM"] == pytest.approx(np.sqrt((100 + 4) / 2))


def test_returns_error_for_each_matched_track():
    errors = add(Metrics(), [track(1, 0, 50), track(2, 9000, 0)], {"A1": (0, 0)})
    assert errors == {1: pytest.approx(50)}


def test_tracked_fraction_counts_aircraft_scans():
    metrics = Metrics()
    add(metrics, [track(1, 0, 0, "tentative")], {"A1": (0, 0), "A2": (9000, 0)})
    add(metrics, [track(1, 0, 0)], {"A1": (0, 0), "A2": (9000, 0)})
    assert metrics.summary()["trackedFraction"] == pytest.approx(1 / 4)


def test_one_track_per_aircraft():
    metrics = Metrics()
    errors = add(metrics, [track(1, 0, 10), track(2, 0, 80)], {"A1": (0, 0)})
    assert set(errors) == {1}
    assert metrics.summary()["falseConfirmedTracks"] == 1


def test_track_that_matched_once_is_not_false():
    metrics = Metrics()
    add(metrics, [track(1, 0, 0)], {"A1": (0, 0)})
    add(metrics, [track(1, 9000, 0)], {"A1": (0, 0)})
    assert metrics.summary()["falseConfirmedTracks"] == 0


def test_id_switch_is_counted_once_even_after_a_gap():
    metrics = Metrics()
    add(metrics, [track(1, 0, 0)], {"A1": (0, 0)})
    add(metrics, [], {"A1": (0, 0)})
    add(metrics, [track(2, 0, 0)], {"A1": (0, 0)})
    add(metrics, [track(2, 0, 0)], {"A1": (0, 0)})
    assert metrics.summary()["idSwitches"] == 1


def test_existing_match_is_kept_when_two_aircraft_meet():
    """Passing close by must not look like a swap when each track stays on its aircraft."""
    metrics = Metrics()
    add(metrics, [track(1, 0, 0), track(2, 5000, 0)], {"A1": (0, 0), "A2": (5000, 0)})
    add(metrics, [track(1, 60, 0), track(2, 40, 0)], {"A1": (0, 0), "A2": (100, 0)})
    assert metrics.summary()["idSwitches"] == 0


# Whole runs. Seeds are fixed in advance; a failure here means the tracker needs work.


def run(scenario, seed=1, **settings):
    frames = list(iter(Engine(scenario, seed, RadarSettings(**settings)).step, None))
    return frames, frames[-1]["metrics"]


def test_crossing_targets_keep_ids():
    frames, metrics = run(synthetic("crossing"))
    assert metrics["idSwitches"] == 0
    settled = [t for t in frames[-1]["tracks"] if t["status"] != "tentative"]
    assert len(settled) == 2


def test_clutter_rarely_confirms():
    empty = Scenario("empty", "synthetic", 400.0, ())
    _, metrics = run(empty, clutter_per_scan=5)
    assert metrics["falseConfirmedTracks"] <= 2


@pytest.mark.parametrize(
    "name", ["straight", "crossing", "turning", "recorded_few", "recorded_busy"]
)
def test_tracking_beats_raw(name):
    results = [run(get_scenario(name), seed)[1] for seed in range(20)]
    tracked = np.mean([m["trackRmseM"] for m in results])
    raw = np.mean([m["rawRmseM"] for m in results])
    assert tracked < raw


@pytest.mark.parametrize("name", ["turning", "recorded_few", "recorded_busy"])
def test_keeps_hold_of_turning_aircraft(name):
    switches = [run(get_scenario(name), seed)[1]["idSwitches"] for seed in range(20)]
    assert np.mean(switches) < 0.5
