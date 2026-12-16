import { render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { frame, snapshot } from "./fixtures";

vi.hoisted(() => vi.stubEnv("VITE_RECORDED", "1"));
afterEach(() => vi.unstubAllGlobals());

const respond = (body: unknown, ok = true) =>
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok, status: ok ? 200 : 404, json: async () => body })));

test("plays a saved run without claiming to be connected", async () => {
  respond({ snapshot: snapshot({ source: "recorded" }), frames: [frame(0), frame(1)], changes: [] });
  const { default: App } = await import("./App");
  render(<App />);
  expect(await screen.findByText("Recorded run, scan 0 (0 s)")).toBeVisible();
  expect(screen.queryByText(/^connected/i)).not.toBeInTheDocument();
});

test("says so when the saved run is missing or damaged", async () => {
  const { default: App } = await import("./App");
  respond({ snapshot: snapshot(), frames: [{ type: "frame" }] });
  const { unmount } = render(<App />);
  expect(await screen.findByText("The recorded run could not be loaded.")).toBeVisible();
  unmount();
  respond(null, false);
  render(<App />);
  expect(await screen.findByText("The recorded run could not be loaded.")).toBeVisible();
});
