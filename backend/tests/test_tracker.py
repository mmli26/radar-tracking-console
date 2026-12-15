import numpy as np

from radar.simulator import Detection
from radar.tracker import Tracker

DT = 4.0


def at(x, y):
    return Detection(float(np.hypot(x, y)), float(np.arctan2(x, y) % (2 * np.pi)))


def aircraft(scan):
    return at(-10_000 + 150 * DT * scan, 20_000)


def run(tracker, scans, seen=True):
    """Step through scans of one aircraft, returning the tracks after each."""
    return [tracker.step([aircraft(k)] if seen else [], DT, 50, 0.005) for k in scans]


def test_confirms_after_three_hits():
    history = run(Tracker(), range(3))
    assert [tracks[0].status for tracks in history] == ["tentative", "tentative", "confirmed"]


def test_coasts_then_recovers():
    tracker = Tracker()
    track_id = run(tracker, range(6))[-1][0].id
    assert [t[0].status for t in run(tracker, range(6, 8), seen=False)] == ["coasting"] * 2
    [track] = run(tracker, [8])[-1]
    assert (track.id, track.status) == (track_id, "confirmed")


def test_coasting_track_keeps_moving():
    tracker = Tracker()
    before = run(tracker, range(10))[-1][0].x[0]
    after = run(tracker, [10], seen=False)[-1][0].x[0]
    assert 500 < after - before < 700


def test_deleted_after_five_misses():
    tracker = Tracker()
    run(tracker, range(6))
    counts = [len(t) for t in run(tracker, range(6, 11), seen=False)]
    assert counts == [1, 1, 1, 1, 0]


def test_unconfirmed_track_is_dropped():
    tracker = Tracker()
    run(tracker, [0])
    counts = [len(t) for t in run(tracker, range(1, 5), seen=False)]
    assert counts == [1, 1, 1, 0]


def test_ids_are_not_reused():
    tracker = Tracker()
    first = run(tracker, [0])[-1][0].id
    run(tracker, range(1, 6), seen=False)
    assert run(tracker, [0])[-1][0].id != first


def test_two_aircraft_get_separate_tracks():
    tracker = Tracker()
    for k in range(5):
        tracks = tracker.step([aircraft(k), at(600 * k, -30_000)], DT, 50, 0.005)
    assert [t.status for t in tracks] == ["confirmed", "confirmed"]


def test_confirmed_track_gets_first_choice():
    tracker = Tracker()
    confirmed = run(tracker, range(6))[-1][0].id
    stray = at(-10_000 + 150 * DT * 6 + 1500, 20_000)
    tracker.step([aircraft(6), stray], DT, 50, 0.005)
    tracks = {t.id: t for t in run(tracker, [7])[-1]}
    assert tracks[confirmed].misses == 0
