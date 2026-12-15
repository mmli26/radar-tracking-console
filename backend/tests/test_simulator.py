import numpy as np

from radar.simulator import RadarSettings, simulate_scan

TARGET = np.array([3000.0, 4000.0])


def test_same_seed_and_scan_repeat():
    settings = RadarSettings(clutter_per_scan=3)
    first = simulate_scan(1, 5, [TARGET], settings)
    assert first == simulate_scan(1, 5, [TARGET], settings)
    assert first != simulate_scan(1, 6, [TARGET], settings)


def test_zero_noise_returns_true_position():
    settings = RadarSettings(range_sigma_m=0, bearing_sigma_deg=0, detection_probability=1)
    [d] = simulate_scan(1, 0, [TARGET], settings).detections
    position = [d.range_m * np.sin(d.bearing_rad), d.range_m * np.cos(d.bearing_rad)]
    np.testing.assert_allclose(position, TARGET, atol=1e-6)


def test_detection_rate():
    settings = RadarSettings(detection_probability=0.7)
    hits = sum(len(simulate_scan(1, k, [TARGET], settings).detections) for k in range(5000))
    assert abs(hits / 5000 - 0.7) < 0.03


def test_clutter_mean():
    settings = RadarSettings(clutter_per_scan=5)
    scans = [simulate_scan(1, k, [], settings) for k in range(2000)]
    assert abs(np.mean([len(s.detections) for s in scans]) - 5) < 0.2
    assert all(0 <= d.range_m <= settings.max_range_m for s in scans for d in s.detections)
    assert all(origin is None for s in scans for origin in s.origins)


def test_origins_follow_shuffled_detections():
    far = np.array([0.0, 50_000.0])
    settings = RadarSettings(detection_probability=1)
    orders = set()
    for k in range(30):
        scan = simulate_scan(1, k, [TARGET, far], settings)
        orders.add(tuple(scan.origins))
        for d, origin in zip(scan.detections, scan.origins):
            assert (d.range_m > 25_000) == (origin == 1)
    assert orders == {(0, 1), (1, 0)}


def test_absent_and_out_of_range_aircraft_are_not_detected():
    settings = RadarSettings(detection_probability=1)
    assert simulate_scan(1, 0, [None, np.array([70_000.0, 0.0])], settings).detections == []


def test_zero_probability_and_no_clutter_is_empty():
    settings = RadarSettings(detection_probability=0, clutter_per_scan=0)
    assert simulate_scan(1, 0, [TARGET], settings).detections == []
