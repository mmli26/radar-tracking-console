import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import App from "./App";
import type { ConnectionOptions } from "./connection";
import { frame, snapshot } from "./fixtures";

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
