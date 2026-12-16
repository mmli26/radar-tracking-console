"""How well tracks match the reference paths. Only this module may compare the two."""

from collections.abc import Sequence

import numpy as np
from scipy.optimize import linear_sum_assignment

from radar.tracker import Track

References = dict[str, np.ndarray]


class Metrics:
    def __init__(self, match_radius_m: float = 2000.0):
        self._radius = match_radius_m
        self._matches: dict[str, int] = {}  # aircraft -> track, as of the last scan
        self._last_track: dict[str, int] = {}  # aircraft -> latest track it ever had
        self._squared: dict[str, list[float]] = {"confirmed": [], "coasting": [], "raw": []}
        self._aircraft_scans = 0
        self._tracked_scans = 0
        self._id_switches = 0
        self._confirmed_ids: set[int] = set()
        self._matched_ids: set[int] = set()

    def add(
        self,
        tracks: Sequence[Track],
        references: References,
        origins: Sequence[str | None],
        detections: Sequence[np.ndarray],
    ) -> dict[int, float]:
        """Score one scan. Returns the error in metres of each track that has an aircraft.

        origins names the aircraft behind each detection, or None for clutter.
        """
        for origin, position in zip(origins, detections):
            if origin is not None:
                self._squared["raw"].append(_distance(position, references[origin]) ** 2)

        settled = {t.id: t for t in tracks if t.status != "tentative"}
        self._matches = self._match(settled, references)
        self._confirmed_ids |= settled.keys()
        self._matched_ids |= set(self._matches.values())
        self._aircraft_scans += len(references)
        self._tracked_scans += len(self._matches)

        errors = {}
        for aircraft, track_id in self._matches.items():
            track = settled[track_id]
            errors[track_id] = _distance(track.x[:2], references[aircraft])
            self._squared[track.status].append(errors[track_id] ** 2)
            if self._last_track.get(aircraft, track_id) != track_id:
                self._id_switches += 1
            self._last_track[aircraft] = track_id
        return errors

    def summary(self) -> dict:
        fraction = self._tracked_scans / self._aircraft_scans if self._aircraft_scans else None
        return {
            "trackRmseM": _root_mean(self._squared["confirmed"]),
            "coastingRmseM": _root_mean(self._squared["coasting"]),
            "rawRmseM": _root_mean(self._squared["raw"]),
            "trackedFraction": fraction,
            "falseConfirmedTracks": len(self._confirmed_ids - self._matched_ids),
            "idSwitches": self._id_switches,
        }

    def _match(self, tracks: dict[int, Track], references: References) -> dict[str, int]:
        """Pair aircraft with tracks one to one, keeping earlier pairs that still fit."""
        kept = {
            aircraft: id
            for aircraft, id in self._matches.items()
            if aircraft in references
            and id in tracks
            and _distance(tracks[id].x[:2], references[aircraft]) <= self._radius
        }
        aircraft = [a for a in references if a not in kept]
        ids = [id for id in tracks if id not in kept.values()]
        cost = np.array(
            [[_distance(tracks[id].x[:2], references[a]) for id in ids] for a in aircraft]
        ).reshape(len(aircraft), len(ids))
        for row, col in zip(*linear_sum_assignment(np.minimum(cost, self._radius))):
            if cost[row, col] < self._radius:
                kept[aircraft[row]] = ids[col]
        return kept


def _distance(a: np.ndarray, b: np.ndarray) -> float:
    return float(np.hypot(*(a - b)))


def _root_mean(squares: list[float]) -> float | None:
    return float(np.sqrt(np.mean(squares))) if squares else None
