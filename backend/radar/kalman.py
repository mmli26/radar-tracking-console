"""Constant-velocity Kalman filter. The state is [x, y, vx, vy] in m and m/s."""

import numpy as np

from radar.simulator import Detection

INITIAL_SPEED_SIGMA = 250.0  # m/s; wide enough to cover airliner speeds

_H = np.eye(2, 4)  # picks the position out of the state


def to_xy(
    d: Detection, range_sigma_m: float, bearing_sigma_rad: float
) -> tuple[np.ndarray, np.ndarray]:
    """Convert a detection to x/y, with the covariance of that position."""
    s, c = np.sin(d.bearing_rad), np.cos(d.bearing_rad)
    # Derivatives of (r sin b, r cos b) with respect to (r, b).
    J = np.array([[s, d.range_m * c], [c, -d.range_m * s]])
    R = J @ np.diag([range_sigma_m**2, bearing_sigma_rad**2]) @ J.T
    return d.range_m * np.array([s, c]), R


def initial(z: np.ndarray, R: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Start from one position: location known to R, velocity unknown."""
    P = np.eye(4) * INITIAL_SPEED_SIGMA**2
    P[:2, :2] = R
    return np.array([z[0], z[1], 0.0, 0.0]), P


def predict(x: np.ndarray, P: np.ndarray, dt: float, q: float) -> tuple[np.ndarray, np.ndarray]:
    """Move the state forward by dt. q is how strongly the aircraft may accelerate."""
    F = np.eye(4) + dt * np.eye(4, k=2)
    Q = q * np.kron(np.array([[dt**3 / 3, dt**2 / 2], [dt**2 / 2, dt]]), np.eye(2))
    return F @ x, F @ P @ F.T + Q


def update(
    x: np.ndarray, P: np.ndarray, z: np.ndarray, R: np.ndarray
) -> tuple[np.ndarray, np.ndarray]:
    """Blend in a measured position, weighted by how uncertain each side is."""
    S = P[:2, :2] + R
    K = np.linalg.solve(S, P[:2, :]).T
    A = np.eye(4) - K @ _H
    # The Joseph form keeps P symmetric and positive despite rounding.
    return x + K @ (z - x[:2]), A @ P @ A.T + K @ R @ K.T


def gate_distance(x: np.ndarray, P: np.ndarray, z: np.ndarray, R: np.ndarray) -> float:
    """Squared distance from prediction to measurement, in units of uncertainty."""
    residual = z - x[:2]
    return float(residual @ np.linalg.solve(P[:2, :2] + R, residual))
