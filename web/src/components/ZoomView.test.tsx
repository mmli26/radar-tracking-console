import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { frame, track } from "../fixtures";
import { ZoomView } from "./ZoomView";

const layers = { raw: true, tracks: true, reference: true };

test("names the track it follows", () => {
  const frames = [frame(0, { tracks: [track({ id: 1 }), track({ id: 2 })] })];
  const { rerender } = render(<ZoomView frames={frames} selectedId={null} layers={layers} />);
  expect(screen.getByText("Following T01, 6 km across")).toBeVisible();
  rerender(<ZoomView frames={frames} selectedId={2} layers={layers} />);
  expect(screen.getByText("Following T02, 6 km across")).toBeVisible();
});

test("says so when there is nothing to follow", () => {
  render(<ZoomView frames={[frame(0, { tracks: [] })]} selectedId={null} layers={layers} />);
  expect(screen.getByText("No track to follow")).toBeVisible();
});
