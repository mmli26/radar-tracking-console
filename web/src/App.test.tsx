import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import App from "./App";
import type { ConnectionOptions } from "./connection";
import { frame, snapshot, track } from "./fixtures";

const link = vi.hoisted(() => ({ options: null as ConnectionOptions | null }));
vi.mock("./connection", () => ({
  connect: (options: ConnectionOptions) => {
    link.options = options;
    return { send: vi.fn(), close: vi.fn() };
  },
}));

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  render(<App />);
});
afterEach(() => vi.useRealTimers());

const server = (run: (options: ConnectionOptions) => void) => act(() => run(link.options!));

test("says it is simulated before and after connecting", () => {
  expect(screen.getByText(/simulated radar/i)).toBeVisible();
  server((o) => o.onMessage(snapshot()));
  expect(screen.getByText("Simulated radar, synthetic paths")).toBeVisible();
});

test("names recorded paths as recorded", () => {
  server((o) => o.onMessage(snapshot({ source: "recorded" })));
  expect(screen.getByText("Simulated radar, recorded flight paths")).toBeVisible();
});

test("stale data shows a warning with its age", () => {
  server((o) => {
    o.onMessage(snapshot({ frames: [frame(0)] }));
    o.onLink("live");
  });
  expect(screen.queryByText(/data stale/i)).not.toBeInTheDocument();
  act(() => vi.advanceTimersByTime(4000));
  server((o) => o.onLink("stale"));
  expect(screen.getByRole("alert")).toHaveTextContent("DATA STALE: last update 4 s ago");
  act(() => vi.advanceTimersByTime(3000));
  expect(screen.getByRole("alert")).toHaveTextContent("7 s ago");
});

test("an ended run says so without a stale warning", () => {
  server((o) => {
    o.onMessage(snapshot({ frames: [frame(0)] }));
    o.onLink("live");
    o.onMessage({ type: "ended" });
  });
  expect(screen.getByText(/run ended/i)).toBeVisible();
  expect(screen.queryByText(/data stale/i)).not.toBeInTheDocument();
});

test("a rejected command shows the reason", () => {
  server((o) => {
    o.onMessage(snapshot());
    o.onMessage({ type: "error", message: "Unknown scenario" });
  });
  expect(screen.getByText("Unknown scenario")).toBeVisible();
});

test("the tab keeps its session until another tab takes it", () => {
  const first = link.options!.url();
  expect(link.options!.url()).toBe(first);
  server((o) => o.onReplaced());
  expect(link.options!.url()).not.toBe(first);
});

test("selecting in the table moves the zoomed view", () => {
  const tracks = [track({ id: 1 }), track({ id: 2 })];
  server((o) => o.onMessage(snapshot({ frames: [frame(0, { tracks })] })));
  expect(screen.getByText(/Following T01/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "T02" }));
  expect(screen.getByText(/Following T02/)).toBeVisible();
});

test("compares average track error with raw detections", () => {
  server((o) => o.onMessage(snapshot({ frames: [frame(0)] })));
  expect(screen.getByText("Average error this run: tracks 109 m, raw detections 166 m")).toBeVisible();
});

test("shows no average until there is one", () => {
  const metrics = { ...frame(0).metrics, trackRmseM: null };
  server((o) => o.onMessage(snapshot({ frames: [frame(0, { metrics })] })));
  expect(screen.queryByText(/average error/i)).not.toBeInTheDocument();
});

test("credits the flight data only when it is shown", () => {
  server((o) => o.onMessage(snapshot()));
  expect(screen.queryByRole("link", { name: "adsb.lol" })).not.toBeInTheDocument();
  server((o) => o.onMessage(snapshot({ source: "recorded" })));
  expect(screen.getByRole("link", { name: "adsb.lol" })).toBeVisible();
  expect(screen.getByRole("link", { name: "ODbL 1.0" })).toBeVisible();
});

test("controls lock as soon as the connection is lost", () => {
  server((o) => {
    o.onMessage(snapshot());
    o.onLink("live");
  });
  expect(screen.getByLabelText(/noise/i)).toBeEnabled();
  server((o) => o.onLink("lost"));
  expect(screen.getByLabelText(/noise/i)).toBeDisabled();
  expect(screen.getByText("Reconnecting")).toBeVisible();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
