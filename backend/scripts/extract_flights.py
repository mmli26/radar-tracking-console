"""Cut short flight scenarios, without aircraft identities, out of an adsb.lol daily archive.

Run from the backend folder. First collect the airline traces near a site (slow, once):
    python -m scripts.extract_flights nearby ../data/raw/day.tar.a? --out ../data/raw/nearby.json.gz
Then cut scenarios from that file:
    python -m scripts.extract_flights cut ../data/raw/nearby.json.gz --start 2026-12-14T18:00 \\
        --limit 5 --name recorded_few
"""

import argparse
import gzip
import io
import json
import re
import tarfile
from collections.abc import Iterable, Iterator, Sequence
from datetime import datetime, timezone
from pathlib import Path as FilePath

import numpy as np

from radar.scenario import RECORDED_FOLDER, Path, Scenario

SITE = (39.0, -76.8)  # a notional radar position between Baltimore and Washington
RANGE_M = 60_000.0
DURATION_S = 400.0
MAX_GAP_S = 20.0
MIN_VISIT_S = 120.0
EARTH_RADIUS_M = 6_371_000.0

AIRLINE_CALLSIGN = re.compile(r"[A-Z]{3}\d")
MILITARY = 1  # bit in dbFlags
STALE = 1  # bit in a point's flags


class JoinedFiles(io.RawIOBase):
    """Reads several files one after another, as if they were one."""

    def __init__(self, files: Sequence[FilePath]):
        self._files = [open(file, "rb") for file in files]

    def readable(self) -> bool:
        return True

    def readinto(self, buffer) -> int:
        while self._files:
            count = self._files[0].readinto(buffer)
            if count:
                return count
            self._files.pop(0).close()
        return 0


def read_traces(parts: Sequence[FilePath]) -> Iterator[dict]:
    """Yield every aircraft trace in a split tar archive, without unpacking it to disk."""
    stream = io.BufferedReader(JoinedFiles(parts), 2**20)
    with tarfile.open(fileobj=stream, mode="r|") as tar:
        for member in tar:
            if member.isfile() and "trace_full_" in member.name:
                data = tar.extractfile(member).read()
                yield json.loads(gzip.decompress(data) if data[:2] == b"\x1f\x8b" else data)


def extract(
    traces: Iterable[dict],
    site: tuple[float, float],
    start_s: float,
    duration_s: float,
    max_range_m: float,
    limit: int,
    name: str,
) -> Scenario:
    """Build a scenario from the airline flights near a site, with identities removed."""
    visits = []
    for trace in traces:
        if not is_airline(trace):
            continue
        visit = _visit(trace, site, start_s, duration_s, max_range_m)
        if visit is not None:
            visits.append(visit)
    visits.sort(key=lambda visit: visit[0][0] - visit[0][-1])  # longest first
    paths = tuple(Path(f"A{i}", *visit) for i, visit in enumerate(visits[:limit], start=1))
    return Scenario(name, "recorded", duration_s, paths)


def is_airline(trace: dict) -> bool:
    if trace.get("dbFlags", 0) & MILITARY:
        return False
    details = (p[8] for p in trace["trace"] if p[8])
    callsigns = [d["flight"] for d in details if d.get("flight", "").strip()]
    return bool(callsigns) and all(AIRLINE_CALLSIGN.match(c) for c in callsigns)


def _visit(trace, site, start_s, duration_s, max_range_m):
    """The t, x and y of one aircraft's stay in range, or None if it is unusable."""
    offset = trace["timestamp"] - start_s
    rows = [
        (p[0] + offset, *_to_local(p[1], p[2], site))
        for p in trace["trace"]
        if 0 <= p[0] + offset <= duration_s and p[3] != "ground" and not p[6] & STALE
    ]
    rows = [row for row in rows if np.hypot(row[1], row[2]) <= max_range_m]
    if len(rows) < 2:
        return None
    t, x, y = np.array(rows).T
    if t[-1] - t[0] < MIN_VISIT_S or np.diff(t).max() > MAX_GAP_S or np.diff(t).min() <= 0:
        return None
    return t, x, y


def _to_local(lat: float, lon: float, site: tuple[float, float]) -> tuple[float, float]:
    """Flat-earth metres east and north of the site. Good enough within 60 km."""
    north = EARTH_RADIUS_M * np.radians(lat - site[0])
    east = EARTH_RADIUS_M * np.radians(lon - site[1]) * np.cos(np.radians(site[0]))
    return float(east), float(north)


def save(scenario: Scenario, file: FilePath) -> None:
    data = {
        "name": scenario.name,
        "source": scenario.source,
        "duration_s": scenario.duration_s,
        "paths": [
            {"id": p.id, "t": _rounded(p.t, 2), "x": _rounded(p.x, 1), "y": _rounded(p.y, 1)}
            for p in scenario.paths
        ],
    }
    file.write_text(json.dumps(data, separators=(",", ":")) + "\n")


def _rounded(values: np.ndarray, digits: int) -> list[float]:
    return [round(float(v), digits) for v in values]


def _nearby(parts: Sequence[FilePath], out: FilePath) -> None:
    kept = []
    for count, trace in enumerate(read_traces(parts), start=1):
        if count % 10_000 == 0:
            print(f"{count} aircraft read, {len(kept)} kept", flush=True)
        near = [p for p in trace["trace"] if np.hypot(*_to_local(p[1], p[2], SITE)) <= RANGE_M]
        if near and is_airline(trace):
            near[0][8] = near[0][8] or next(p[8] for p in trace["trace"] if p[8])
            kept.append({k: trace.get(k, 0) for k in ("timestamp", "dbFlags")} | {"trace": near})
    out.write_bytes(gzip.compress(json.dumps(kept).encode()))
    print(f"kept {len(kept)} airline traces")


def _cut(nearby: FilePath, start: datetime, limit: int, name: str) -> None:
    traces = json.loads(gzip.decompress(nearby.read_bytes()))
    scenario = extract(traces, SITE, start.timestamp(), DURATION_S, RANGE_M, limit, name)
    save(scenario, RECORDED_FOLDER / f"{name}.json")
    print(f"{name}: {len(scenario.paths)} aircraft")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    commands = parser.add_subparsers(dest="command", required=True)
    nearby = commands.add_parser("nearby")
    nearby.add_argument("parts", nargs="+", type=FilePath)
    nearby.add_argument("--out", type=FilePath, required=True)
    cut = commands.add_parser("cut")
    cut.add_argument("nearby", type=FilePath)
    cut.add_argument("--start", type=datetime.fromisoformat, required=True, help="UTC")
    cut.add_argument("--limit", type=int, required=True)
    cut.add_argument("--name", required=True)
    args = parser.parse_args()
    if args.command == "nearby":
        _nearby(args.parts, args.out)
    else:
        _cut(args.nearby, args.start.replace(tzinfo=timezone.utc), args.limit, args.name)


if __name__ == "__main__":
    main()
