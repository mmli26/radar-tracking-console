import json

import numpy as np
import pytest

from radar.scenario import Path, load_scenario, synthetic


def test_position_interpolates_and_is_none_outside():
    path = Path("A1", np.array([0.0, 10.0]), np.array([0.0, 100.0]), np.array([0.0, 0.0]))
    assert path.position_at(5)[0] == 50
    assert path.position_at(11) is None
    assert path.position_at(-1) is None


@pytest.mark.parametrize("name,count", [("straight", 1), ("crossing", 2), ("turning", 1)])
def test_synthetic_scenarios_are_realistic(name, count):
    scenario = synthetic(name)
    assert scenario.source == "synthetic"
    assert scenario.duration_s == 400
    assert len(scenario.paths) == count
    for path in scenario.paths:
        assert np.hypot(path.x, path.y).max() < 60_000
        speed = np.hypot(np.diff(path.x), np.diff(path.y)) / np.diff(path.t)
        assert speed.min() > 100 and speed.max() < 230


def test_turning_path_changes_heading():
    path = synthetic("turning").paths[0]
    heading = np.unwrap(np.arctan2(np.diff(path.x), np.diff(path.y)))
    assert abs(heading[-1] - heading[0]) > np.pi / 2


def test_load_scenario(tmp_path):
    file = tmp_path / "demo.json"
    file.write_text(json.dumps({
        "name": "demo", "source": "recorded", "duration_s": 8,
        "paths": [{"id": "A1", "t": [0, 8], "x": [0, 800], "y": [5, 5]}],
    }))
    scenario = load_scenario(file)
    assert (scenario.name, scenario.source, scenario.duration_s) == ("demo", "recorded", 8)
    np.testing.assert_allclose(scenario.paths[0].position_at(4), [400, 5])
