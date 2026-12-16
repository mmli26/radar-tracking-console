import type { Connection } from "./connection";
import { parseMessage, type Frame, type ServerMessage, type Settings, type Snapshot } from "./protocol";
import type { LinkState } from "./reducer";

const SCAN_MS = 4000;

export interface Recording {
  snapshot: Snapshot;
  frames: Frame[];
  /** Radar settings and the scan each took effect. */
  changes?: { scan: number; settings: Settings }[];
}

export interface Playback {
  pause(): void;
  resume(): void;
  restart(): void;
  setSpeed(value: 1 | 4): void;
  close(): void;
}

/** Plays a saved run by sending the same messages the live server would. */
export function playRecording(
  run: Recording,
  onMessage: (message: ServerMessage) => void,
  speed: 1 | 4,
): Playback {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let next = 0;
  let paused = false;
  let ended = false;
  let settings = run.snapshot.settings;

  const sendSnapshot = () =>
    onMessage({ ...run.snapshot, settings, paused, speed, ended, frames: run.frames.slice(0, next) });

  function schedule() {
    clearTimeout(timer);
    if (!paused && !ended) timer = setTimeout(step, SCAN_MS / speed);
  }

  function step() {
    const change = run.changes?.find((c) => c.scan === next);
    if (change) {
      settings = change.settings;
      if (next > 0) sendSnapshot();
    }
    if (next < run.frames.length) {
      onMessage(run.frames[next]);
      next += 1;
    } else {
      ended = true;
      onMessage({ type: "ended" });
    }
    schedule();
  }

  function restart() {
    next = 0;
    paused = false;
    ended = false;
    settings = run.changes?.[0]?.settings ?? run.snapshot.settings;
    sendSnapshot();
    step();
  }

  /** Change how the run plays, then report it as the server would. */
  function update(change: () => void) {
    change();
    sendSnapshot();
    schedule();
  }

  restart();
  return {
    pause: () => update(() => (paused = true)),
    resume: () => update(() => (paused = false)),
    restart,
    setSpeed: (value) => update(() => (speed = value)),
    close: () => clearTimeout(timer),
  };
}

interface Callbacks {
  onMessage(message: ServerMessage): void;
  onLink(link: LinkState): void;
}

/** Loads a saved run and plays it. Stands in for a live connection. */
export function openRecording(url: string, { onMessage, onLink }: Callbacks): Connection {
  let playback: Playback | null = null;
  let closed = false;

  async function load() {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const { snapshot, frames, changes }: Recording = await response.json();
    if (!parseMessage(JSON.stringify({ ...snapshot, frames }))) throw new Error("Bad recording");
    if (closed) return;
    onLink("live");
    playback = playRecording({ snapshot, frames, changes }, onMessage, 4);
  }
  load().catch(() => onMessage({ type: "error", message: "The recorded run could not be loaded." }));

  return {
    send(message) {
      if (message.type === "speed") playback?.setSpeed(message.value);
      else if (message.type === "pause") playback?.pause();
      else if (message.type === "resume") playback?.resume();
      else if (message.type === "restart") playback?.restart();
    },
    close() {
      closed = true;
      playback?.close();
    },
  };
}
