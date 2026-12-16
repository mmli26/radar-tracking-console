"""Aircraft paths around a radar at the origin. x is east, y is north, in metres."""

import json
from dataclasses import dataclass
from pathlib import Path as FilePath
from typing import Literal

import numpy as np

SYNTHETIC_DURATION_S = 400.0
SYNTHETIC_NAMES = ("straight", "crossing", "turning")
RECORDED_FOLDER = FilePath(__file__).parent.parent / "scenarios"


@dataclass(frozen=True, eq=False)
class Path:
    id: str
    t: np.ndarray
    x: np.ndarray
    y: np.ndarray

    def position_at(self, t: float) -> np.ndarray | None:
        if not self.t[0] <= t <= self.t[-1]:
            return None
        return np.array([np.interp(t, self.t, self.x), np.interp(t, self.t, self.y)])


@dataclass(frozen=True, eq=False)
class Scenario:
    name: str
    source: Literal["synthetic", "recorded"]
    duration_s: float
    paths: tuple[Path, ...]


def synthetic(name: str) -> Scenario:
    t = np.arange(0.0, SYNTHETIC_DURATION_S + 1.0)
    if name == "straight":
        paths = (_line("A1", t, start=(-40_000, 15_000), velocity=(200, 20)),)
    elif name == "crossing":
        paths = (
            _line("A1", t, start=(-36_000, -8_000), velocity=(180, 80)),
            _line("A2", t, start=(-36_000, 24_000), velocity=(180, -80)),
        )
    elif name == "turning":
        paths = (_turn("A1", t, start=(-30_000, 10_000), speed=180, turn_deg_s=0.5),)
    else:
        raise ValueError(f"unknown synthetic scenario: {name}")
    return Scenario(name, "synthetic", SYNTHETIC_DURATION_S, paths)


def available_scenarios() -> list[str]:
    return [*SYNTHETIC_NAMES, *sorted(file.stem for file in RECORDED_FOLDER.glob("*.json"))]


def get_scenario(name: str) -> Scenario:
    if name in SYNTHETIC_NAMES:
        return synthetic(name)
    if name in available_scenarios():  # also keeps names from reaching other folders
        return load_scenario(RECORDED_FOLDER / f"{name}.json")
    raise ValueError(f"unknown scenario: {name}")


def load_scenario(file: str | FilePath) -> Scenario:
    data = json.loads(FilePath(file).read_text())
    paths = tuple(
        Path(p["id"], *(np.asarray(p[key], dtype=float) for key in ("t", "x", "y")))
        for p in data["paths"]
    )
    return Scenario(data["name"], data["source"], float(data["duration_s"]), paths)


def _line(id: str, t: np.ndarray, start, velocity) -> Path:
    return Path(id, t, start[0] + velocity[0] * t, start[1] + velocity[1] * t)


def _turn(id: str, t: np.ndarray, start, speed: float, turn_deg_s: float) -> Path:
    """Constant-rate right turn that starts heading east."""
    rate = np.radians(turn_deg_s)
    heading = np.pi / 2 + rate * t
    radius = speed / rate
    x = start[0] + radius * (np.cos(heading[0]) - np.cos(heading))
    y = start[1] + radius * (np.sin(heading) - np.sin(heading[0]))
    return Path(id, t, x, y)
