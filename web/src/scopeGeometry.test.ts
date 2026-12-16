import { expect, test } from "vitest";
import { track } from "./fixtures";
import { toPixel, trackAt } from "./scopeGeometry";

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
