"""Multi-target tracker. It sees detections and sensor noise levels, nothing else."""

from collections.abc import Sequence
from dataclasses import dataclass, field, replace
from typing import Literal

import numpy as np
from scipy.optimize import linear_sum_assignment

from radar import kalman
from radar.simulator import Detection

GATE = 9.21  # 99% of true detections fall inside this (chi-square, 2 dimensions)
CONFIRM_HITS = 3
CONFIRM_WINDOW = 5
DELETE_MISSES = 5

# Process noise (m^2/s^3): how strongly the filter expects aircraft to maneuver. Over a 4 s
# scan this allows a velocity change of about 18 m/s, which matches airliners turning at
# around 5 m/s^2. Lower values are smoother on straight paths but lose turning aircraft.
# Chosen on recorded flights from 02, 12, 17 and 20 UTC, which no shipped scenario uses.
MANEUVER_Q = 80.0

Measurement = tuple[np.ndarray, np.ndarray]


@dataclass
class Track:
    id: int
    x: np.ndarray
    P: np.ndarray
    status: Literal["tentative", "confirmed", "coasting"] = "tentative"
    recent: list[bool] = field(default_factory=lambda: [True])
    misses: int = 0


class Tracker:
    def __init__(self, q: float = MANEUVER_Q):
        self._q = q
        self._tracks: list[Track] = []
        self._next_id = 1

    def step(
        self,
        detections: Sequence[Detection],
        dt: float,
        range_sigma_m: float,
        bearing_sigma_rad: float,
    ) -> list[Track]:
        unused = [kalman.to_xy(d, range_sigma_m, bearing_sigma_rad) for d in detections]
        for track in self._tracks:
            track.x, track.P = kalman.predict(track.x, track.P, dt, self._q)

        # Established tracks choose first, so clutter-born tracks cannot steal from them.
        established = [t for t in self._tracks if t.status != "tentative"]
        tentative = [t for t in self._tracks if t.status == "tentative"]
        for group in (established, tentative):
            unused = self._assign(group, unused)

        self._tracks = [t for t in self._tracks if not _is_lost(t)]
        for z, R in unused:
            self._tracks.append(Track(self._next_id, *kalman.initial(z, R)))
            self._next_id += 1
        return [replace(t) for t in self._tracks]  # copies, so callers keep a snapshot

    def _assign(self, tracks: list[Track], measurements: list[Measurement]) -> list[Measurement]:
        """Update each track with at most one measurement. Returns those left over."""
        cost = np.array(
            [[kalman.gate_distance(t.x, t.P, z, R) for z, R in measurements] for t in tracks]
        ).reshape(len(tracks), len(measurements))
        # Capping the cost at the gate makes "no match" cheaper than a far-fetched one.
        pairs = zip(*linear_sum_assignment(np.minimum(cost, GATE)))
        chosen = {int(row): int(col) for row, col in pairs if cost[row, col] < GATE}

        for row, track in enumerate(tracks):
            hit = row in chosen
            if hit:
                track.x, track.P = kalman.update(track.x, track.P, *measurements[chosen[row]])
            _record(track, hit)
        used = set(chosen.values())
        return [m for i, m in enumerate(measurements) if i not in used]


def _record(track: Track, hit: bool) -> None:
    track.recent = [*track.recent, hit][-CONFIRM_WINDOW:]
    track.misses = 0 if hit else track.misses + 1
    if track.status == "tentative":
        if sum(track.recent) >= CONFIRM_HITS:
            track.status = "confirmed"
    else:
        track.status = "confirmed" if hit else "coasting"


def _is_lost(track: Track) -> bool:
    if track.status == "tentative":
        return len(track.recent) == CONFIRM_WINDOW
    return track.misses >= DELETE_MISSES
