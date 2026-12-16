import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { frame, snapshot } from "./fixtures";
import type { ServerMessage } from "./protocol";
import { playRecording, type Playback } from "./recorded";

const run = { snapshot: snapshot(), frames: [frame(0), frame(1), frame(2), frame(3)] };

let messages: ServerMessage[];
let playback: Playback;

beforeEach(() => {
  vi.useFakeTimers();
  messages = [];
  playback = playRecording(run, (m) => messages.push(m), 1);
});
afterEach(() => {
  playback.close();
  vi.useRealTimers();
});

const scans = () => messages.flatMap((m) => (m.type === "frame" ? [m.scan] : []));
const latestSnapshot = () => messages.filter((m) => m.type === "snapshot").at(-1);

test("starts with a snapshot and the first frame, then one frame every 4 s", () => {
  expect(messages[0]).toMatchObject({ type: "snapshot", frames: [], speed: 1, paused: false });
  expect(scans()).toEqual([0]);
  vi.advanceTimersByTime(8000);
  expect(scans()).toEqual([0, 1, 2]);
});

test("ends once, after the last frame", () => {
  vi.advanceTimersByTime(60_000);
  expect(scans()).toEqual([0, 1, 2, 3]);
  expect(messages.at(-1)).toEqual({ type: "ended" });
  expect(messages.filter((m) => m.type === "ended")).toHaveLength(1);
});

test("pause holds and resume continues", () => {
  playback.pause();
  expect(latestSnapshot()).toMatchObject({ paused: true, frames: [frame(0)] });
  vi.advanceTimersByTime(60_000);
  expect(scans()).toEqual([0]);
  playback.resume();
  expect(latestSnapshot()).toMatchObject({ paused: false });
  vi.advanceTimersByTime(4000);
  expect(scans()).toEqual([0, 1]);
});

test("4x plays four times as fast", () => {
  playback.setSpeed(4);
  expect(latestSnapshot()).toMatchObject({ speed: 4 });
  vi.advanceTimersByTime(2000);
  expect(scans()).toEqual([0, 1, 2]);
});

test("restart plays from the beginning, also after the end", () => {
  vi.advanceTimersByTime(60_000);
  messages.length = 0;
  playback.restart();
  expect(messages[0]).toMatchObject({ type: "snapshot", frames: [], ended: false });
  vi.advanceTimersByTime(4000);
  expect(scans()).toEqual([0, 1]);
});

test("shows the settings in force at each scan", () => {
  playback.close();
  messages = [];
  const noisy = { ...snapshot().settings, rangeSigmaM: 250 };
  playback = playRecording(
    { ...run, changes: [{ scan: 0, settings: snapshot().settings }, { scan: 2, settings: noisy }] },
    (m) => messages.push(m),
    1,
  );
  vi.advanceTimersByTime(4000);
  expect(latestSnapshot()?.settings.rangeSigmaM).toBe(50);
  vi.advanceTimersByTime(4000);
  expect(latestSnapshot()?.settings.rangeSigmaM).toBe(250);
  expect(scans()).toEqual([0, 1, 2]);
});

test("close stops playback", () => {
  playback.close();
  vi.advanceTimersByTime(60_000);
  expect(scans()).toEqual([0]);
});
