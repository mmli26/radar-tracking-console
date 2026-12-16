import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { frame, track } from "../fixtures";
import type { Frame } from "../protocol";
import { ErrorPlot } from "./ErrorPlot";

const withErrors = (errors: (number | null)[]): Frame[] =>
  errors.map((errorM, scan) => frame(scan, { tracks: [track({ id: 1, errorM })] }));

const segments = () =>
  [...document.querySelectorAll("polyline")].map((line) => line.getAttribute("points")!.split(" "));

test("draws the error of the chosen track and states the latest value", () => {
  render(<ErrorPlot frames={withErrors([100, 50, 80.4])} trackId={1} />);
  expect(segments().map((s) => s.length)).toEqual([3]);
  expect(screen.getByText("T01 error now: 80 m")).toBeVisible();
});

test("a missing error leaves a gap, not a zero", () => {
  render(<ErrorPlot frames={withErrors([100, 50, null, 80, 90])} trackId={1} />);
  expect(segments().map((s) => s.length)).toEqual([2, 2]);
});

test("says when the latest scan has no matching aircraft", () => {
  render(<ErrorPlot frames={withErrors([100, null])} trackId={1} />);
  expect(screen.getByText("T01 matches no aircraft right now")).toBeVisible();
});

test("the axis is labelled in metres and rounds up to a clear number", () => {
  render(<ErrorPlot frames={withErrors([100, 320])} trackId={1} />);
  expect(screen.getByText("500 m")).toBeInTheDocument();
  expect(screen.getByText("0 m")).toBeInTheDocument();
});

test("larger errors are drawn higher", () => {
  render(<ErrorPlot frames={withErrors([10, 400])} trackId={1} />);
  const [low, high] = segments()[0].map((point) => Number(point.split(",")[1]));
  expect(high).toBeLessThan(low);
});

test("says when there is no track", () => {
  render(<ErrorPlot frames={withErrors([100])} trackId={null} />);
  expect(screen.getByText("No track to plot")).toBeVisible();
});
