"""WebSocket server. Each session ID gets its own run.

Start it with:
    uvicorn --factory radar.server:create_app --host 127.0.0.1 --port 8000
"""

import json
import time
from collections import deque

import anyio
from fastapi import FastAPI, Query, WebSocket, WebSocketDisconnect

from radar.engine import Engine
from radar.scenario import available_scenarios, get_scenario
from radar.simulator import RadarSettings

FRAMES_KEPT = 100
REPLACED = 4000  # close code: another connection took over this session
MAX_SEED = 2**32 - 1

# JSON name -> (RadarSettings field, largest allowed value). The smallest is 0.
SETTING_FIELDS = {
    "rangeSigmaM": ("range_sigma_m", 500),
    "bearingSigmaDeg": ("bearing_sigma_deg", 3),
    "detectionProbability": ("detection_probability", 1),
    "clutterPerScan": ("clutter_per_scan", 50),
}


class BadMessage(ValueError):
    """The client sent something we cannot act on. The text is shown to the user."""


class Session:
    def __init__(self) -> None:
        self.socket: WebSocket | None = None
        self.left_at = 0.0
        self.paused = False
        self.speed = 1
        self.settings = RadarSettings()
        self.start("straight", 1)

    def start(self, scenario: str, seed: int) -> None:
        self.engine = Engine(get_scenario(scenario), seed, self.settings)
        self.frames: deque[dict] = deque(maxlen=FRAMES_KEPT)
        self.ended = False

    def step(self) -> dict:
        """Advance one scan. Returns the message to send."""
        frame = self.engine.step()
        if frame is None:
            self.ended = True
            return {"type": "ended"}
        self.frames.append(frame)
        return frame

    def apply(self, message: dict) -> None:
        match message.get("type"):
            case "start":
                self.start(_scenario(message), _seed(message))
                self.paused = False
            case "restart":
                self.start(self.engine.scenario.name, self.engine.seed)
                self.paused = False
            case "settings":
                self.settings = _settings(message)
                self.engine.set_settings(self.settings)
            case "pause":
                self.paused = True
            case "resume":
                self.paused = False
            case "speed":
                self.speed = _speed(message)
            case _:
                raise BadMessage("Unknown message type")

    def snapshot(self) -> dict:
        return {
            "type": "snapshot",
            "scenario": self.engine.scenario.name,
            "source": self.engine.scenario.source,
            "scenarios": available_scenarios(),
            "seed": self.engine.seed,
            "settings": {
                name: getattr(self.settings, field) for name, (field, _) in SETTING_FIELDS.items()
            },
            "paused": self.paused,
            "speed": self.speed,
            "ended": self.ended,
            "frames": list(self.frames),
        }


class Connection:
    """Drives one session over one socket until either side goes away."""

    def __init__(self, socket: WebSocket, session: Session, scan_s: float, heartbeat_s: float):
        self._socket = socket
        self._session = session
        self._scan_s = scan_s
        self._heartbeat_s = heartbeat_s
        # Held while changing the session and sending the result, so messages stay in order.
        self._lock = anyio.Lock()

    async def run(self) -> None:
        async with self._lock:
            await self._send(self._session.snapshot())
        async with anyio.create_task_group() as group:

            async def until_closed(loop) -> None:
                try:
                    await loop()
                except WebSocketDisconnect:
                    pass
                group.cancel_scope.cancel()  # one loop ending ends the connection

            for loop in (self._receive, self._scan, self._heartbeat):
                group.start_soon(until_closed, loop)

    async def _receive(self) -> None:
        while True:
            raw = await self._socket.receive()
            if raw["type"] == "websocket.disconnect":
                return
            async with self._lock:
                try:
                    self._session.apply(_parse(raw.get("text")))
                except BadMessage as error:
                    await self._send({"type": "error", "message": str(error)})
                else:
                    await self._send(self._session.snapshot())

    async def _scan(self) -> None:
        session = self._session
        tick = min(0.05, self._scan_s / 4)
        engine, waited = None, 0.0
        last = time.monotonic()
        while session.socket is self._socket:
            now = time.monotonic()
            if not session.paused:
                waited += (now - last) * session.speed
            last = now
            if engine is not session.engine:  # a new run shows its first scan at once
                engine, waited = session.engine, self._scan_s
            if waited >= self._scan_s and not session.paused and not session.ended:
                waited = 0.0
                async with self._lock:
                    if session.socket is self._socket:
                        await self._send(session.step())
            await anyio.sleep(tick)

    async def _heartbeat(self) -> None:
        while True:
            await anyio.sleep(self._heartbeat_s)
            async with self._lock:
                await self._send({"type": "heartbeat"})

    async def _send(self, message: dict) -> None:
        try:
            await self._socket.send_json(message)
        except RuntimeError as error:  # Starlette raises this once the socket is closed
            raise WebSocketDisconnect from error


def create_app(
    scan_seconds: float = 4.0, heartbeat_seconds: float = 1.0, retain_seconds: float = 60.0
) -> FastAPI:
    app = FastAPI(title="Radar tracking console")
    sessions: dict[str, Session] = {}

    @app.websocket("/ws")
    async def stream(socket: WebSocket, session: str = Query(min_length=1, max_length=64)):
        await socket.accept()
        now = time.monotonic()
        for key, old in list(sessions.items()):
            if old.socket is None and now - old.left_at >= retain_seconds:
                del sessions[key]

        current = sessions.setdefault(session, Session())
        previous, current.socket = current.socket, socket
        if previous is not None:
            try:
                await previous.close(code=REPLACED)
            except (RuntimeError, WebSocketDisconnect):
                pass  # it was already closing
        try:
            await Connection(socket, current, scan_seconds, heartbeat_seconds).run()
        except WebSocketDisconnect:
            pass
        finally:
            if current.socket is socket:
                current.socket = None
                current.left_at = time.monotonic()

    return app


def _parse(text: str | None) -> dict:
    try:
        message = json.loads(text or "")
    except (ValueError, RecursionError):
        raise BadMessage("Message is not valid JSON") from None
    if not isinstance(message, dict):
        raise BadMessage("Message must be a JSON object")
    return message


def _settings(message: dict) -> RadarSettings:
    values = {}
    for name, (field, largest) in SETTING_FIELDS.items():
        value = message.get(name)
        # NaN fails the range check too, because every comparison with it is false.
        if type(value) not in (int, float) or not 0 <= value <= largest:
            raise BadMessage(f"{name} must be a number from 0 to {largest}")
        values[field] = float(value)
    return RadarSettings(**values)


def _scenario(message: dict) -> str:
    name = message.get("scenario")
    if name not in available_scenarios():
        raise BadMessage("Unknown scenario")
    return name


def _seed(message: dict) -> int:
    seed = message.get("seed")
    if type(seed) is not int or not 0 <= seed <= MAX_SEED:
        raise BadMessage(f"seed must be a whole number from 0 to {MAX_SEED}")
    return seed


def _speed(message: dict) -> int:
    value = message.get("value")
    if type(value) is not int or value not in (1, 4):
        raise BadMessage("speed must be 1 or 4")
    return value
