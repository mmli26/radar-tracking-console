"""Save one run for the shareable page, which plays it without a server.

    python backend/scripts/export_run.py
"""

import json
from pathlib import Path

from radar.server import Session

OUTPUT = Path(__file__).parents[2] / "web" / "public" / "recorded-run.json"
NORMAL = {
    "rangeSigmaM": 50, "bearingSigmaDeg": 0.3, "detectionProbability": 0.9, "clutterPerScan": 0,
}
# Scan number -> settings from then on: normal, noisy, then many missed detections, then normal.
CHANGES = {
    0: NORMAL,
    30: NORMAL | {"rangeSigmaM": 200, "bearingSigmaDeg": 1.2},
    55: NORMAL | {"detectionProbability": 0.6, "clutterPerScan": 3},
    80: NORMAL,
}


def export() -> dict:
    """Uses the live server's own session, so the saved messages have the same format."""
    session = Session()
    session.apply({"type": "start", "scenario": "recorded_busy", "seed": 1})
    session.apply({"type": "settings", **NORMAL})
    snapshot = session.snapshot()
    frames = []
    while True:
        if len(frames) in CHANGES:
            session.apply({"type": "settings", **CHANGES[len(frames)]})
        message = session.step()
        if message["type"] == "ended":
            break
        frames.append(message)
    changes = [{"scan": scan, "settings": settings} for scan, settings in CHANGES.items()]
    return {"snapshot": snapshot, "changes": changes, "frames": frames}


def _rounded(value):
    """Millimetre detail would only make the download bigger."""
    if isinstance(value, float):
        return round(value, 3)
    if isinstance(value, dict):
        return {key: _rounded(item) for key, item in value.items()}
    if isinstance(value, list):
        return [_rounded(item) for item in value]
    return value


if __name__ == "__main__":
    OUTPUT.write_text(json.dumps(_rounded(export()), separators=(",", ":")) + "\n")
    print(f"wrote {OUTPUT.stat().st_size / 1000:.0f} kB")
