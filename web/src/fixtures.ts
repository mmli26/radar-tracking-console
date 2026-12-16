import type { Frame, Snapshot, Track } from "./protocol";

/** Builders for tests. */
export const track = (over: Partial<Track> = {}): Track => ({
  id: 1, status: "confirmed", x: 1000, y: 2000, vx: 100, vy: 0, errorM: 40, ...over,
});

export const frame = (scan: number, over: Partial<Frame> = {}): Frame => ({
  type: "frame",
  scan,
  t: scan * 4,
  detections: [{ x: 1010, y: 1990 }],
  tracks: [track()],
  reference: [{ id: "A1", x: 1000, y: 2000 }],
  metrics: {
    trackRmseM: 109.4, coastingRmseM: null, rawRmseM: 166.2,
    trackedFraction: 0.98, falseConfirmedTracks: 0, idSwitches: 0,
  },
  ...over,
});

export const snapshot = (over: Partial<Snapshot> = {}): Snapshot => ({
  type: "snapshot",
  scenario: "straight",
  source: "synthetic",
  scenarios: ["straight", "crossing", "turning"],
  seed: 1,
  settings: { rangeSigmaM: 50, bearingSigmaDeg: 0.3, detectionProbability: 0.9, clutterPerScan: 0 },
  paused: false,
  speed: 1,
  ended: false,
  frames: [],
  ...over,
});
