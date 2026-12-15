"""Simulated 2D radar: noisy range and bearing, missed detections, and clutter.

All parameter values are illustrative. They do not describe a real radar.
"""

from collections.abc import Sequence
from dataclasses import dataclass

import numpy as np


@dataclass(frozen=True)
class RadarSettings:
    range_sigma_m: float = 50.0
    bearing_sigma_deg: float = 0.3
    detection_probability: float = 0.9
    clutter_per_scan: float = 0.0
    max_range_m: float = 60_000.0


@dataclass(frozen=True)
class Detection:
    range_m: float
    bearing_rad: float  # clockwise from north, in [0, 2*pi)


@dataclass(frozen=True)
class ScanResult:
    detections: list[Detection]
    origins: list[int | None]  # index into positions, or None for clutter


def simulate_scan(
    seed: int,
    scan: int,
    positions: Sequence[np.ndarray | None],
    settings: RadarSettings,
) -> ScanResult:
    # Seeding each scan separately means a settings change cannot shift later scans.
    rng = np.random.default_rng([seed, scan])
    found: list[tuple[Detection, int | None]] = []

    for index, position in enumerate(positions):
        if position is None:
            continue
        true_range = float(np.hypot(*position))
        if true_range > settings.max_range_m or rng.random() >= settings.detection_probability:
            continue
        measured_range = abs(true_range + rng.normal(0, settings.range_sigma_m))
        bearing = np.arctan2(position[0], position[1])
        bearing += rng.normal(0, np.radians(settings.bearing_sigma_deg))
        found.append((_detection(measured_range, bearing), index))

    for _ in range(rng.poisson(settings.clutter_per_scan)):
        # The square root spreads clutter evenly over area, not over range.
        clutter_range = settings.max_range_m * np.sqrt(rng.random())
        found.append((_detection(clutter_range, rng.uniform(0, 2 * np.pi)), None))

    # Shuffle so that list order says nothing about where a detection came from.
    found = [found[i] for i in rng.permutation(len(found))]
    return ScanResult([d for d, _ in found], [origin for _, origin in found])


def _detection(range_m: float, bearing_rad: float) -> Detection:
    return Detection(float(range_m), float(bearing_rad % (2 * np.pi)))
