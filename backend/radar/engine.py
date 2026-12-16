"""One repeatable run: scenario -> simulated radar -> tracker -> frames."""

from dataclasses import asdict

import numpy as np

from radar.metrics import Metrics
from radar.scenario import Scenario, get_scenario
from radar.simulator import Detection, RadarSettings, simulate_scan
from radar.tracker import MANEUVER_Q, Track, Tracker

SCAN_PERIOD_S = 4.0


class Engine:
    def __init__(
        self,
        scenario: Scenario,
        seed: int,
        settings: RadarSettings,
        maneuver_q: float = MANEUVER_Q,
    ):
        self.scenario = scenario
        self.seed = seed
        self.settings = settings
        self._maneuver_q = maneuver_q
        self._tracker = Tracker(maneuver_q)
        self._metrics = Metrics()
        self._scan = 0
        self._changes = [{"scan": 0, "settings": asdict(settings)}]

    def set_settings(self, settings: RadarSettings) -> None:
        """Takes effect on the next scan."""
        self.settings = settings
        if self._changes[-1]["scan"] == self._scan:
            self._changes.pop()
        self._changes.append({"scan": self._scan, "settings": asdict(settings)})

    def step(self) -> dict | None:
        """Run one scan and return its frame, or None once the scenario is over."""
        t = self._scan * SCAN_PERIOD_S
        if t > self.scenario.duration_s:
            return None
        positions = [path.position_at(t) for path in self.scenario.paths]
        result = simulate_scan(self.seed, self._scan, positions, self.settings)
        tracks = self._tracker.step(
            result.detections,
            SCAN_PERIOD_S,
            float(self.settings.range_sigma_m),
            float(np.radians(self.settings.bearing_sigma_deg)),
        )
        reference = {
            path.id: position
            for path, position in zip(self.scenario.paths, positions)
            if position is not None
        }
        detections = [_xy(d) for d in result.detections]
        origins = [None if o is None else self.scenario.paths[o].id for o in result.origins]
        errors = self._metrics.add(tracks, reference, origins, detections)
        frame = {
            "type": "frame",
            "scan": self._scan,
            "t": t,
            "detections": [{"x": float(p[0]), "y": float(p[1])} for p in detections],
            "tracks": [_track_json(track, errors.get(track.id)) for track in tracks],
            "reference": [
                {"id": id, "x": float(p[0]), "y": float(p[1])} for id, p in reference.items()
            ],
            "metrics": self._metrics.summary(),
        }
        self._scan += 1
        return frame

    def run_log(self) -> dict:
        """Everything needed to reproduce this run."""
        return {
            "scenario": self.scenario.name,
            "seed": self.seed,
            "maneuverQ": self._maneuver_q,
            "scans": self._scan,
            "changes": [dict(change) for change in self._changes],
        }


def replay(log: dict) -> list[dict]:
    changes = {c["scan"]: RadarSettings(**c["settings"]) for c in log["changes"]}
    engine = Engine(get_scenario(log["scenario"]), log["seed"], changes[0], log["maneuverQ"])
    frames = []
    for scan in range(log["scans"]):
        if scan in changes:
            engine.set_settings(changes[scan])
        frames.append(engine.step())
    return frames


def _xy(d: Detection) -> np.ndarray:
    return d.range_m * np.array([np.sin(d.bearing_rad), np.cos(d.bearing_rad)])


def _track_json(track: Track, error_m: float | None) -> dict:
    x, y, vx, vy = (float(v) for v in track.x)
    return {
        "id": track.id, "status": track.status,
        "x": x, "y": y, "vx": vx, "vy": vy, "errorM": error_m,
    }
