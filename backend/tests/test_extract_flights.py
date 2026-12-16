import gzip
import io
import json
import tarfile

import numpy as np
import pytest

from radar.scenario import available_scenarios, get_scenario, load_scenario
from scripts.extract_flights import JoinedFiles, extract, read_traces, save

SITE = (39.0, -76.0)
START = 1_000_000.0


def trace(icao="abc123", callsign="UAL123", points=None, **extra):
    """A readsb trace flying east, 10 km north of the site, one point every 5 s."""
    if points is None:
        points = [point(t, lon=-76.2 + t * 0.002) for t in range(0, 401, 5)]
    points[0][8] = {"flight": f"{callsign:<8}"}
    return {"icao": icao, "r": "N12345", "t": "B738", "timestamp": START, "trace": points, **extra}


def point(t, lat=39.09, lon=-76.0, altitude=20_000, flags=0):
    return [t, lat, lon, altitude, 400.0, 90.0, flags, 0, None, "adsb_icao", None, None, None, None]


def run(*traces, limit=10):
    return extract(traces, SITE, START, 400.0, 60_000.0, limit, name="demo")


def test_positions_become_local_metres():
    points = [point(t, lat=39.1, lon=-76.0) for t in range(0, 401, 5)]
    [path] = run(trace(points=points)).paths
    assert path.y[0] == pytest.approx(11_120, rel=0.005)
    assert path.x[0] == pytest.approx(0, abs=1)
    east = [point(t, lat=39.0, lon=-75.9) for t in range(0, 401, 5)]
    [path] = run(trace(points=east)).paths
    assert path.x[0] == pytest.approx(11_120 * np.cos(np.radians(39)), rel=0.005)


def test_ground_and_stale_points_are_left_out():
    points = [point(t) for t in range(0, 401, 5)]
    points[10] = point(50, lat=39.3, altitude="ground")
    points[20] = point(100, lat=39.3, flags=1)
    [path] = run(trace(points=points)).paths
    assert 50 not in path.t and 100 not in path.t
    assert path.y.max() < 11_000


def test_path_with_a_long_gap_is_dropped():
    points = [point(t) for t in range(0, 401, 5) if not 100 < t < 125]
    assert run(trace(points=points)).paths == ()


def test_short_visits_are_dropped():
    assert run(trace(points=[point(t) for t in range(0, 101, 5)])).paths == ()


def test_only_the_part_in_range_and_in_the_window_is_kept():
    points = [point(t, lon=-76.9 + t * 0.002) for t in range(-100, 501, 5)]
    [path] = run(trace(points=points)).paths
    assert path.t[0] >= 0 and path.t[-1] <= 400
    assert np.hypot(path.x, path.y).max() <= 60_000


@pytest.mark.parametrize("other", [
    {"callsign": "N12345"}, {"callsign": ""}, {"callsign": "RCH123", "dbFlags": 1},
])
def test_only_airline_flights_are_kept(other):
    assert len(run(trace(), trace(icao="def456", **other)).paths) == 1


def test_identity_is_removed(tmp_path):
    scenario = run(trace(), trace(icao="def456", callsign="DAL9"))
    assert [p.id for p in scenario.paths] == ["A1", "A2"]
    file = tmp_path / "demo.json"
    save(scenario, file)
    text = file.read_text()
    for secret in ("abc123", "def456", "UAL", "DAL", "N12345", "B738", "icao", "flight", "1000000"):
        assert secret not in text
    again = load_scenario(file)
    assert (again.source, again.duration_s, len(again.paths)) == ("recorded", 400, 2)


def test_limit_keeps_the_longest_visits():
    short = trace(icao="000001", points=[point(t) for t in range(0, 201, 5)])
    [path] = run(short, trace(icao="ffffff"), limit=1).paths
    assert path.t[-1] == 400


def test_reads_gzipped_traces_from_a_split_archive(tmp_path):
    buffer = io.BytesIO()
    with tarfile.open(fileobj=buffer, mode="w") as tar:
        for name, data in {
            "./traces/23/trace_full_abc123.json": gzip.compress(json.dumps(trace()).encode()),
            "./traces/56/trace_full_def456.json": json.dumps(trace(icao="def456")).encode(),
            "./heatmap/01.bin": b"not json",
        }.items():
            info = tarfile.TarInfo(name)
            info.size = len(data)
            tar.addfile(info, io.BytesIO(data))
    data = buffer.getvalue()
    parts = [tmp_path / "day.tar.aa", tmp_path / "day.tar.ab"]
    parts[0].write_bytes(data[:700])
    parts[1].write_bytes(data[700:])
    assert io.BufferedReader(JoinedFiles(parts)).read() == data
    assert [t["icao"] for t in read_traces(parts)] == ["abc123", "def456"]


def test_every_listed_scenario_loads():
    names = available_scenarios()
    assert names[:3] == ["straight", "crossing", "turning"]
    for name in names:
        assert get_scenario(name).name == name
    with pytest.raises(ValueError):
        get_scenario("../secrets")
