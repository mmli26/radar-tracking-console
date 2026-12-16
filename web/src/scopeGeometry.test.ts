import { expect, test } from "vitest";
import { track } from "./fixtures";
import { followedTrack, toPixel, trackAt } from "./scopeGeometry";

const SIZE = 600;
const RANGE = 60_000; // so 200 m per pixel

test("the radar sits at the centre", () => {
  expect(toPixel({ x: 0, y: 0 }, SIZE, RANGE)).toEqual({ px: 300, py: 300 });
});

test("north is up and east is right", () => {
  expect(toPixel({ x: 0, y: 60_000 }, SIZE, RANGE)).toEqual({ px: 300, py: 0 });
  expect(toPixel({ x: 60_000, y: 0 }, SIZE, RANGE)).toEqual({ px: 600, py: 300 });
});

test("picks the nearest track within 12 pixels", () => {
  const tracks = [track({ id: 1, x: 0, y: 0 }), track({ id: 2, x: 2000, y: 0 })];
  expect(trackAt(301, 300, tracks, SIZE, RANGE)).toBe(1);
  expect(trackAt(308, 300, tracks, SIZE, RANGE)).toBe(2);
  expect(trackAt(322, 300, tracks, SIZE, RANGE)).toBe(2);
  expect(trackAt(323, 300, tracks, SIZE, RANGE)).toBeNull();
});

test("a view can be centred away from the radar", () => {
  const center = { x: 10_000, y: 5000 };
  expect(toPixel(center, SIZE, 3000, center)).toEqual({ px: 300, py: 300 });
  expect(toPixel({ x: 13_000, y: 5000 }, SIZE, 3000, center)).toEqual({ px: 600, py: 300 });
});

test("follows the selected track, then the first confirmed one, then any", () => {
  const tentative = track({ id: 1, status: "tentative" });
  const coasting = track({ id: 2, status: "coasting" });
  const confirmed = track({ id: 3, status: "confirmed" });
  expect(followedTrack([tentative, coasting, confirmed], 2)).toBe(coasting);
  expect(followedTrack([tentative, coasting, confirmed], null)).toBe(confirmed);
  expect(followedTrack([tentative, coasting], null)).toBe(coasting);
  expect(followedTrack([tentative], null)).toBe(tentative);
  expect(followedTrack([], null)).toBeNull();
});
