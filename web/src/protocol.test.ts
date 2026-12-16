import { expect, test } from "vitest";
import { frame, snapshot, track } from "./fixtures";
import { parseMessage } from "./protocol";

const parse = (value: unknown) => parseMessage(JSON.stringify(value));

test.each([
  ["snapshot", snapshot({ frames: [frame(0)] })],
  ["frame", frame(3)],
  ["frame with an unmatched track", frame(3, { tracks: [track({ errorM: null })] })],
  ["heartbeat", { type: "heartbeat" }],
  ["ended", { type: "ended" }],
  ["error", { type: "error", message: "Unknown scenario" }],
])("accepts %s", (_, message) => {
  expect(parse(message)).toEqual(message);
});

test.each([
  ["bad JSON", "{nope"],
  ["null", "null"],
  ["an unknown type", '{"type":"launch"}'],
  ["a frame without tracks", JSON.stringify({ ...frame(0), tracks: undefined })],
  ["a text position", JSON.stringify(frame(0, { detections: [{ x: "1" as never, y: 2 }] }))],
  ["a null position", JSON.stringify(frame(0, { tracks: [track({ x: null as never })] }))],
  ["an unknown track status", JSON.stringify(frame(0, { tracks: [track({ status: "lost" as never })] }))],
  ["a frame without metrics", JSON.stringify({ ...frame(0), metrics: undefined })],
  ["a text metric", JSON.stringify(frame(0, { metrics: { ...frame(0).metrics, rawRmseM: "x" as never } }))],
  ["a snapshot holding a bad frame", JSON.stringify(snapshot({ frames: [{} as never] }))],
  ["a snapshot without settings", JSON.stringify({ ...snapshot(), settings: undefined })],
])("rejects %s", (_, raw) => {
  expect(parseMessage(raw)).toBeNull();
});
