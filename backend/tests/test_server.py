import pytest
from fastapi.testclient import TestClient

from radar.server import create_app

SETTINGS = {
    "type": "settings", "rangeSigmaM": 50, "bearingSigmaDeg": 0.3,
    "detectionProbability": 0.9, "clutterPerScan": 0,
}


@pytest.fixture
def client():
    with TestClient(create_app(scan_seconds=0.04, heartbeat_seconds=0.02)) as client:
        yield client


def connect(client, session="a"):
    return client.websocket_connect(f"/ws?session={session}")


def receive(ws, kind):
    """Next message of one kind, skipping others."""
    for _ in range(2000):
        message = ws.receive_json()
        if message["type"] == kind:
            return message
    raise AssertionError(f"no {kind} message")


def test_snapshot_then_frames(client):
    with connect(client) as ws:
        snapshot = ws.receive_json()
        assert snapshot["type"] == "snapshot"
        assert snapshot["scenario"] == "straight"
        assert snapshot["source"] == "synthetic"
        assert set(snapshot["scenarios"]) >= {"straight", "crossing", "turning"}
        assert (snapshot["seed"], snapshot["paused"], snapshot["speed"]) == (1, False, 1)
        assert snapshot["ended"] is False
        assert snapshot["settings"] == {k: v for k, v in SETTINGS.items() if k != "type"}
        assert [receive(ws, "frame")["scan"] for _ in range(4)] == [0, 1, 2, 3]


@pytest.mark.parametrize("text", [
    "not json",
    "[]",
    '{"type": "launch"}',
    '{"type": ["pause"]}',
    '{"type": "speed", "value": 3}',
    '{"type": "speed", "value": true}',
    '{"type": "start", "scenario": "../secrets", "seed": 1}',
    '{"type": "start", "scenario": "straight", "seed": -1}',
    '{"type": "settings"}',
    '{"type": "settings", "rangeSigmaM": NaN, "bearingSigmaDeg": 0.3, '
    '"detectionProbability": 0.9, "clutterPerScan": 0}',
    '{"type": "settings", "rangeSigmaM": 50, "bearingSigmaDeg": 0.3, '
    '"detectionProbability": 1.5, "clutterPerScan": 0}',
])
def test_bad_messages_get_error_and_stay_connected(client, text):
    with connect(client) as ws:
        ws.send_text(text)
        assert receive(ws, "error")["message"]
        receive(ws, "heartbeat")
        receive(ws, "frame")


def test_settings_while_paused_apply_on_resume(client):
    with connect(client) as ws:
        receive(ws, "frame")
        ws.send_json({"type": "pause"})
        assert receive(ws, "snapshot")["paused"] is True
        ws.send_json({**SETTINGS, "detectionProbability": 0})
        snapshot = receive(ws, "snapshot")
        assert snapshot["settings"]["detectionProbability"] == 0
        before = snapshot["frames"][-1]["scan"]
        for _ in range(5):
            assert ws.receive_json()["type"] == "heartbeat"
        ws.send_json({"type": "resume"})
        frame = receive(ws, "frame")
        assert (frame["scan"], frame["detections"]) == (before + 1, [])


def test_sessions_are_independent(client):
    with connect(client, "a") as a, connect(client, "b") as b:
        a.send_json({"type": "pause"})
        assert receive(a, "snapshot") and receive(a, "snapshot")["paused"]
        assert receive(b, "snapshot")["paused"] is False
        first = receive(b, "frame")["scan"]
        assert receive(b, "frame")["scan"] == first + 1


def test_reconnect_resumes_same_run(client):
    with connect(client) as ws:
        for _ in range(3):
            last = receive(ws, "frame")
    with connect(client) as ws:
        frames = ws.receive_json()["frames"]
        assert last in frames
        assert receive(ws, "frame")["scan"] == frames[-1]["scan"] + 1


def test_start_and_restart(client):
    with connect(client) as ws:
        receive(ws, "frame")
        ws.send_json({"type": "start", "scenario": "crossing", "seed": 5})
        snapshot = receive(ws, "snapshot")
        while snapshot["scenario"] != "crossing":
            snapshot = receive(ws, "snapshot")
        assert (snapshot["seed"], snapshot["frames"]) == (5, [])
        first = receive(ws, "frame")
        assert first["scan"] == 0
        ws.send_json({"type": "restart"})
        assert receive(ws, "snapshot")["frames"] == []
        assert receive(ws, "frame") == first


def test_end_sends_ended_and_heartbeats_continue():
    with TestClient(create_app(scan_seconds=0.001, heartbeat_seconds=0.01)) as client:
        with connect(client) as ws:
            receive(ws, "ended")
            assert ws.receive_json()["type"] == "heartbeat"
        with connect(client) as ws:
            snapshot = ws.receive_json()
            assert snapshot["ended"] is True
            assert len(snapshot["frames"]) == 100


def test_second_connection_replaces_first(client):
    with connect(client) as first:
        receive(first, "frame")
        with connect(client) as second:
            receive(second, "frame")
            assert first_is_closed(first)
            receive(second, "frame")


def first_is_closed(ws):
    from starlette.websockets import WebSocketDisconnect

    with pytest.raises(WebSocketDisconnect):
        for _ in range(2000):
            ws.receive_json()
    return True


def test_abandoned_session_is_discarded():
    app = create_app(scan_seconds=0.01, heartbeat_seconds=0.01, retain_seconds=0)
    with TestClient(app) as client:
        with connect(client) as ws:
            receive(ws, "frame")
        with connect(client, "b") as other:
            receive(other, "frame")
        with connect(client) as ws:
            assert ws.receive_json()["frames"] == []
