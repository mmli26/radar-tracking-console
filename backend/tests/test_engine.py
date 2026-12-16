import json
from dataclasses import replace

from radar.engine import Engine, replay
from radar.scenario import synthetic
from radar.simulator import Detection, RadarSettings
from radar.tracker import Tracker


def run_all(engine):
    return list(iter(engine.step, None))


def test_runs_one_frame_per_scan_then_ends():
    engine = Engine(synthetic("straight"), 1, RadarSettings())
    frames = run_all(engine)
    assert [f["scan"] for f in frames] == list(range(101))
    assert frames[-1]["t"] == 400
    assert engine.step() is None


def test_tracks_the_aircraft():
    last = run_all(Engine(synthetic("straight"), 1, RadarSettings(detection_probability=1)))[-1]
    [track] = [t for t in last["tracks"] if t["status"] == "confirmed"]
    assert track["errorM"] < 500
    assert abs(track["vx"] - 200) < 30


def test_tracker_sees_detections_only(monkeypatch):
    calls = []
    original = Tracker.step

    def spy(self, *args, **kwargs):
        calls.append((args, kwargs))
        return original(self, *args, **kwargs)

    monkeypatch.setattr(Tracker, "step", spy)
    run_all(Engine(synthetic("straight"), 1, RadarSettings(clutter_per_scan=2)))
    assert len(calls) == 101
    for (detections, *numbers), kwargs in calls:
        assert kwargs == {}
        assert all(type(d) is Detection for d in detections)
        assert all(type(n) is float for n in numbers)


def test_settings_apply_next_scan():
    engine = Engine(synthetic("straight"), 1, RadarSettings(detection_probability=1))
    for _ in range(3):
        assert len(engine.step()["detections"]) == 1
    engine.set_settings(RadarSettings(detection_probability=0))
    frame = engine.step()
    assert (frame["scan"], frame["detections"]) == (3, [])
    assert [c["scan"] for c in engine.run_log()["changes"]] == [0, 3]


def test_replay_is_identical():
    settings = RadarSettings()
    engine = Engine(synthetic("crossing"), 7, settings)
    frames = []
    for k in range(101):
        if k == 20:
            engine.set_settings(replace(settings, range_sigma_m=200.0))
        if k == 50:
            engine.set_settings(replace(settings, clutter_per_scan=4.0))
        frames.append(engine.step())
    log = json.loads(json.dumps(engine.run_log()))
    assert replay(log) == frames


def test_frame_is_valid_json():
    engine = Engine(synthetic("turning"), 1, RadarSettings(clutter_per_scan=3))
    for frame in run_all(engine):
        json.dumps(frame, allow_nan=False)


def test_works_with_no_noise():
    settings = RadarSettings(range_sigma_m=0, bearing_sigma_deg=0)
    for frame in run_all(Engine(synthetic("straight"), 1, settings)):
        json.dumps(frame, allow_nan=False)


def test_replay_keeps_the_maneuver_setting():
    engine = Engine(synthetic("turning"), 1, RadarSettings(), maneuver_q=5.0)
    frames = run_all(engine)
    assert replay(json.loads(json.dumps(engine.run_log()))) == frames
    assert frames != run_all(Engine(synthetic("turning"), 1, RadarSettings()))
