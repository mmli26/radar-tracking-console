import { expect, test } from "vitest";
import { frame, snapshot, track } from "./fixtures";
import type { ServerMessage } from "./protocol";
import { initialState, reducer, type ConsoleState } from "./reducer";

const receive = (state: ConsoleState, ...messages: ServerMessage[]) =>
  messages.reduce((s, message) => reducer(s, { type: "message", message, at: 1000 }), state);

const scans = (state: ConsoleState) => state.frames.map((f) => f.scan);

test("a snapshot replaces the run and its frames", () => {
  const before = receive(initialState, snapshot({ frames: [frame(0), frame(1)] }));
  const after = receive(before, snapshot({ scenario: "crossing", frames: [frame(0)] }));
  expect(after.run?.scenario).toBe("crossing");
  expect(scans(after)).toEqual([0]);
});

test("duplicate and older scans are ignored", () => {
  const state = receive(initialState, snapshot(), frame(0), frame(1), frame(1), frame(0), frame(2));
  expect(scans(state)).toEqual([0, 1, 2]);
});

test("only the latest 100 frames are kept", () => {
  const many = Array.from({ length: 130 }, (_, k) => frame(k));
  const state = receive(initialState, snapshot(), ...many);
  expect(state.frames).toHaveLength(100);
  expect(state.frames[0].scan).toBe(30);
});

test("selection clears when its track disappears", () => {
  let state = receive(initialState, snapshot(), frame(0));
  state = reducer(state, { type: "select", id: 1 });
  expect(receive(state, frame(1)).selectedId).toBe(1);
  expect(receive(state, frame(1, { tracks: [track({ id: 2 })] })).selectedId).toBeNull();
});

test("selection does not carry into a new run that reuses the track number", () => {
  let state = receive(initialState, snapshot(), frame(0), frame(1));
  state = reducer(state, { type: "select", id: 1 });
  expect(receive(state, snapshot({ frames: [frame(0), frame(1)] })).selectedId).toBe(1);
  expect(receive(state, snapshot({ frames: [frame(0)] })).selectedId).toBeNull();
});

test("ended marks the run as over", () => {
  expect(receive(initialState, snapshot(), { type: "ended" }).run?.ended).toBe(true);
});

test("an error shows until the next accepted change", () => {
  const failed = receive(initialState, snapshot(), { type: "error", message: "Unknown scenario" });
  expect(failed.error).toBe("Unknown scenario");
  expect(receive(failed, { type: "heartbeat" }).error).toBe("Unknown scenario");
  expect(receive(failed, snapshot()).error).toBeNull();
});

test("every message updates the time of last contact", () => {
  expect(receive(initialState, { type: "heartbeat" }).lastMessageAt).toBe(1000);
});
