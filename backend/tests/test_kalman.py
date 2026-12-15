import numpy as np

from radar.kalman import gate_distance, initial, predict, to_xy, update
from radar.simulator import Detection

DT = 4.0


def detection_of(x, y):
    return Detection(float(np.hypot(x, y)), float(np.arctan2(x, y) % (2 * np.pi)))


def run_noise_free(positions, range_sigma=10.0, bearing_sigma=0.001):
    states = []
    x = P = None
    for position in positions:
        z, R = to_xy(detection_of(*position), range_sigma, bearing_sigma)
        if x is None:
            x, P = initial(z, R)
        else:
            x, P = predict(x, P, DT, 1.0)
            x, P = update(x, P, z, R)
        states.append(x)
    return np.array(states)


def test_to_xy_axes():
    north, _ = to_xy(Detection(1000, 0), 50, 0.005)
    east, _ = to_xy(Detection(1000, np.pi / 2), 50, 0.005)
    np.testing.assert_allclose(north, [0, 1000], atol=1e-9)
    np.testing.assert_allclose(east, [1000, 0], atol=1e-9)


def test_covariance_matches_samples():
    rng = np.random.default_rng(0)
    r, b, sr, sb = 30_000, np.radians(40), 50.0, np.radians(0.3)
    _, R = to_xy(Detection(r, b), sr, sb)
    rs, bs = r + rng.normal(0, sr, 50_000), b + rng.normal(0, sb, 50_000)
    sampled = np.cov(rs * np.sin(bs), rs * np.cos(bs))
    np.testing.assert_allclose(R, sampled, rtol=0.1)


def test_noise_free_path_converges():
    t = np.arange(21) * DT
    path = np.column_stack([-20_000 + 180 * t, 10_000 + 60 * t])
    last = run_noise_free(path)[-1]
    assert np.hypot(*(last[:2] - path[-1])) < 1
    assert np.hypot(*(last[2:] - [180, 60])) < 0.5


def test_due_north_crossing():
    t = np.arange(-20, 21) * DT
    path = np.column_stack([150 * t, np.full(t.size, 20_000.0)])
    errors = np.hypot(*(run_noise_free(path)[:, :2] - path).T)
    assert errors[15:].max() < 1


def test_gate_distance_is_squared_mahalanobis():
    x, P = np.zeros(4), np.diag([3.0, 8.0, 1.0, 1.0])
    R = np.eye(2)
    assert np.isclose(gate_distance(x, P, np.array([2.0, 0.0]), R), 1.0)
    assert np.isclose(gate_distance(x, P, np.array([0.0, 3.0]), R), 1.0)


def test_uncertainty_is_consistent():
    """Squared error, normalised by the filter's own covariance, should average 2."""
    rng = np.random.default_rng(0)
    q = 1.0
    F = np.eye(4) + DT * np.eye(4, k=2)
    axis = q * np.array([[DT**3 / 3, DT**2 / 2], [DT**2 / 2, DT]])
    noise = np.linalg.cholesky(np.kron(axis, np.eye(2)))
    normalised = []
    for _ in range(200):
        truth = np.array([20_000.0, 20_000.0, 150.0, -50.0])
        x = P = None
        for scan in range(30):
            if scan:
                truth = F @ truth + noise @ rng.normal(size=4)
            d = detection_of(truth[0], truth[1])
            noisy = Detection(d.range_m + rng.normal(0, 50), d.bearing_rad + rng.normal(0, 0.005))
            z, R = to_xy(noisy, 50, 0.005)
            if x is None:
                x, P = initial(z, R)
            else:
                x, P = update(*predict(x, P, DT, q), z, R)
            if scan > 10:
                error = truth[:2] - x[:2]
                normalised.append(error @ np.linalg.solve(P[:2, :2], error))
    assert 1.7 < np.mean(normalised) < 2.3
