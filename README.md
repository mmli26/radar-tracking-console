# Radar Tracking Console

[![Tests](https://github.com/mmli26/radar-tracking-console/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/mmli26/radar-tracking-console/actions/workflows/tests.yml)

A live display of a multi-target tracker at work. It replays real airline flight paths,
simulates what a noisy radar would detect, and shows a Python tracker turning those detections
into tracks. You can raise the noise, drop detections or add clutter and watch it cope.

**Simulated radar, recorded flight paths.** No real radar data is used, and the radar settings
are illustrative.

![The console tracking ten flights with 2x noise, 30% missed detections and false detections](docs/screenshot.jpg)

## Run it

Needs Python 3.12+ and Node 22.22.2+, 24.15+ or 26+.

```bash
python3.12 -m venv .venv && .venv/bin/pip install -e 'backend[dev]'
npm --prefix web ci
```

Start the server and the page in two terminals, then open http://localhost:5173:

```bash
.venv/bin/uvicorn --factory radar.server:create_app --host 127.0.0.1 --port 8000
```

```bash
npm --prefix web run dev
```

Tests:

```bash
.venv/bin/pytest backend
npm --prefix web test -- --run
```

## How it works

```
flight paths -> radar simulator -> tracker -> WebSocket -> React console
      └──────────── reference ───────> metrics ───┘
```

- **Radar simulator:** one scan every 4 s, with noise in range and bearing, missed detections
  and clutter (false detections).
- **Tracker:** a constant-velocity Kalman filter per aircraft. Each scan, detections outside a
  99% gate are ruled out and the rest are paired one to one with tracks at the lowest total
  cost. A track is confirmed after 3 hits in 5 scans, coasts through misses, and is deleted
  after 5 in a row.
- **The tracker sees only detections** and the radar's noise levels. A test checks that it never
  receives true positions, identities or clutter labels.
- **Runs repeat exactly:** the same scenario, seed and setting changes give identical frames.
- **React console:** every message is checked before use. If the stream goes quiet for 3 s, the
  display dims, says DATA STALE with the age of the data, and reconnects by itself.

## Results

Mean over 20 seeded runs on ten recorded flights (`recorded_busy`). Errors are RMS distances
from the reference path.

| Radar settings | Track error | Raw detection error | Time tracked | ID switches per run |
|---|---|---|---|---|
| Default | 154 m | 205 m | 97.6% | 0.30 |
| 3x noise | 395 m | 615 m | 97.5% | 0.35 |
| 30% missed detections | 161 m | 206 m | 95.6% | 1.90 |
| 3x noise, 30% missed, 5 clutter per scan | 420 m | 618 m | 95.1% | 2.20 |

Track error covers confirmed tracks with a fresh detection, within 2 km of an aircraft. While coasting, error is higher
(273 m at default settings). All scenarios, spreads and definitions are in
[results/results.md](results/results.md), made by:

```bash
.venv/bin/python backend/scripts/run_results.py
```

**What tuning showed.** The filter has one setting for how hard it expects aircraft to turn.
Raising it costs accuracy on straight paths but keeps hold of turning aircraft:

| Setting | `straight` track error | `recorded_busy` ID switches per run |
|---|---|---|
| 1 (first version) | 85 m | 38.15 |
| 20 (tuned on synthetic paths) | 109 m | 9.95 |
| 80 (shipped) | 121 m | 0.30 |

The synthetic turn was gentler than real ones, so 20 looked fine until it met recorded flights.
The switches in `recorded_busy` and `recorded_few` prompted the last change. The value 80 was then
chosen on [flights from four other hours](results/tuning.md), not on the scenarios reported here.

## Limitations

- The radar is two-dimensional: it measures range and bearing, not altitude.
- One constant-velocity model covers both cruise and turns, so it is a compromise for each.
- The reference is the aircraft's own ADS-B broadcast, which has gaps and errors of its own.
- With many missed detections, tracks are sometimes lost and restarted under a new number.

## Shareable version

This plays a saved run with no server, for static hosting:

```bash
cd web && VITE_RECORDED=1 npx vite build --outDir dist-recorded
```

## Flight data

Flight paths contain information from [adsb.lol](https://www.adsb.lol/docs/open-data/historical/),
made available under the [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Aircraft
IDs, registrations and callsigns are removed. See [backend/scenarios/LICENSE.md](backend/scenarios/LICENSE.md).

## License

The code is under the [MIT License](LICENSE). The flight data keeps its own license, described
above.
