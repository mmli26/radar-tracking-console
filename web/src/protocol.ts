/** Messages exchanged with the server. Positions are metres: x east, y north. */

export interface Point {
  x: number;
  y: number;
}

export const TRACK_STATUSES = ["tentative", "confirmed", "coasting"] as const;
export type TrackStatus = (typeof TRACK_STATUSES)[number];

export interface Track extends Point {
  id: number;
  status: TrackStatus;
  vx: number;
  vy: number;
  errorM: number | null;
}

/** Averages over the run so far. Null means there is nothing to average yet. */
export interface Metrics {
  trackRmseM: number | null;
  coastingRmseM: number | null;
  rawRmseM: number | null;
  trackedFraction: number | null;
  falseConfirmedTracks: number;
  idSwitches: number;
}

export interface Frame {
  type: "frame";
  scan: number;
  t: number;
  detections: Point[];
  tracks: Track[];
  reference: (Point & { id: string })[];
  metrics: Metrics;
}

export interface Settings {
  rangeSigmaM: number;
  bearingSigmaDeg: number;
  detectionProbability: number;
  clutterPerScan: number;
}

export interface RunInfo {
  scenario: string;
  source: "synthetic" | "recorded";
  scenarios: string[];
  seed: number;
  settings: Settings;
  paused: boolean;
  speed: number;
  ended: boolean;
}

export interface Snapshot extends RunInfo {
  type: "snapshot";
  frames: Frame[];
}

export type ServerMessage =
  | Snapshot
  | Frame
  | { type: "heartbeat" }
  | { type: "ended" }
  | { type: "error"; message: string };

export type ClientMessage =
  | { type: "start"; scenario: string; seed: number }
  | ({ type: "settings" } & Settings)
  | { type: "pause" | "resume" | "restart" }
  | { type: "speed"; value: 1 | 4 };

/** Checks a message at runtime. Returns null for anything we cannot safely use. */
export function parseMessage(raw: string): ServerMessage | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  return isServerMessage(value) ? value : null;
}

type Fields = Record<string, unknown>;

const isObject = (v: unknown): v is Fields => typeof v === "object" && v !== null;
const isNumber = (v: unknown): v is number => Number.isFinite(v);
const isNumberOrNull = (v: unknown) => v === null || isNumber(v);
const isString = (v: unknown): v is string => typeof v === "string";
const isBoolean = (v: unknown): v is boolean => typeof v === "boolean";
const isListOf = (v: unknown, check: (item: unknown) => boolean) =>
  Array.isArray(v) && v.every(check);

const isPoint = (v: unknown) => isObject(v) && isNumber(v.x) && isNumber(v.y);

const isTrack = (v: unknown) =>
  isObject(v) &&
  isPoint(v) &&
  isNumber(v.id) &&
  isNumber(v.vx) &&
  isNumber(v.vy) &&
  isNumberOrNull(v.errorM) &&
  TRACK_STATUSES.some((status) => status === v.status);

const isMetrics = (v: unknown) =>
  isObject(v) &&
  isNumberOrNull(v.trackRmseM) &&
  isNumberOrNull(v.coastingRmseM) &&
  isNumberOrNull(v.rawRmseM) &&
  isNumberOrNull(v.trackedFraction) &&
  isNumber(v.falseConfirmedTracks) &&
  isNumber(v.idSwitches);

const isFrame = (v: unknown) =>
  isObject(v) &&
  v.type === "frame" &&
  isNumber(v.scan) &&
  isNumber(v.t) &&
  isListOf(v.detections, isPoint) &&
  isListOf(v.tracks, isTrack) &&
  isListOf(v.reference, (r) => isPoint(r) && isString((r as Fields).id)) &&
  isMetrics(v.metrics);

const isSettings = (v: unknown) =>
  isObject(v) &&
  isNumber(v.rangeSigmaM) &&
  isNumber(v.bearingSigmaDeg) &&
  isNumber(v.detectionProbability) &&
  isNumber(v.clutterPerScan);

const isSnapshot = (v: Fields) =>
  isString(v.scenario) &&
  (v.source === "synthetic" || v.source === "recorded") &&
  isListOf(v.scenarios, isString) &&
  isNumber(v.seed) &&
  isSettings(v.settings) &&
  isBoolean(v.paused) &&
  isNumber(v.speed) &&
  isBoolean(v.ended) &&
  isListOf(v.frames, isFrame);

function isServerMessage(v: unknown): v is ServerMessage {
  if (!isObject(v)) return false;
  switch (v.type) {
    case "snapshot":
      return isSnapshot(v);
    case "frame":
      return isFrame(v);
    case "heartbeat":
    case "ended":
      return true;
    case "error":
      return isString(v.message);
    default:
      return false;
  }
}
