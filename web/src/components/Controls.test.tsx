import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { snapshot } from "../fixtures";
import type { RunInfo } from "../protocol";
import { Controls } from "./Controls";

const layers = { raw: true, tracks: true, reference: true };

function setup(run: Partial<RunInfo> = {}, disabled = false) {
  const onSend = vi.fn();
  const onLayers = vi.fn();
  render(
    <Controls run={snapshot(run)} disabled={disabled} onSend={onSend} layers={layers} onLayers={onLayers} />,
  );
  return { onSend, onLayers, user: userEvent.setup() };
}

test("the noise slider scales both noise settings and keeps the others", () => {
  const { onSend } = setup();
  const slider = screen.getByLabelText(/noise/i);
  expect(slider).toHaveValue("1");
  fireEvent.change(slider, { target: { value: "3" } });
  expect(onSend).toHaveBeenCalledExactlyOnceWith({
    type: "settings",
    rangeSigmaM: 150,
    bearingSigmaDeg: 0.9,
    detectionProbability: 0.9,
    clutterPerScan: 0,
  });
  expect(slider).toHaveValue("3");
});

test("the button offers pause or resume to match the run", async () => {
  const { onSend, user } = setup({ paused: false });
  await user.click(screen.getByRole("button", { name: "Pause" }));
  expect(onSend).toHaveBeenCalledWith({ type: "pause" });
});

test("a paused run offers resume", async () => {
  const { onSend, user } = setup({ paused: true });
  await user.click(screen.getByRole("button", { name: "Resume" }));
  expect(onSend).toHaveBeenCalledWith({ type: "resume" });
});

test("restart and speed are sent", async () => {
  const { onSend, user } = setup();
  await user.click(screen.getByRole("button", { name: "Restart" }));
  await user.click(screen.getByRole("radio", { name: "4x" }));
  expect(onSend.mock.calls).toEqual([[{ type: "restart" }], [{ type: "speed", value: 4 }]]);
});

test("run controls are disabled without a live link, but layers still work", async () => {
  const { onLayers, user } = setup({}, true);
  for (const name of ["Pause", "Restart"]) {
    expect(screen.getByRole("button", { name })).toBeDisabled();
  }
  expect(screen.getByLabelText(/noise/i)).toBeDisabled();
  expect(screen.getByRole("radio", { name: "4x" })).toBeDisabled();
  await user.click(screen.getByRole("checkbox", { name: "Reference path" }));
  expect(onLayers).toHaveBeenCalledWith({ ...layers, reference: false });
});

test("pause is disabled once the run has ended", () => {
  setup({ ended: true });
  expect(screen.getByRole("button", { name: "Pause" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Restart" })).toBeEnabled();
});

test("missed detections are sent as a detection probability", () => {
  const { onSend } = setup();
  const slider = screen.getByLabelText(/missed detections/i);
  expect(slider).toHaveValue("10");
  fireEvent.change(slider, { target: { value: "30" } });
  expect(onSend.mock.calls[0][0]).toMatchObject({ detectionProbability: 0.7, rangeSigmaM: 50 });
});

test("false detections are sent as clutter per scan", () => {
  const { onSend } = setup();
  fireEvent.change(screen.getByLabelText(/false detections/i), { target: { value: "5" } });
  expect(onSend.mock.calls[0][0]).toMatchObject({ type: "settings", clutterPerScan: 5 });
});

test("choosing a scenario starts it with the same seed", async () => {
  const { onSend, user } = setup({ seed: 7 });
  await user.selectOptions(screen.getByLabelText("Scenario"), "crossing");
  expect(onSend).toHaveBeenCalledWith({ type: "start", scenario: "crossing", seed: 7 });
});

test("a recorded run explains why the faults are fixed but can still be played", () => {
  render(
    <Controls run={snapshot()} disabled={false} recorded onSend={vi.fn()} layers={layers} onLayers={vi.fn()} />,
  );
  for (const name of [/noise/i, /missed detections/i, /false detections/i, "Scenario"]) {
    expect(screen.getByLabelText(name)).toBeDisabled();
  }
  expect(screen.getByText("Recorded run: faults were set when it was recorded")).toBeVisible();
  expect(screen.getByRole("button", { name: "Pause" })).toBeEnabled();
});

test("quick changes to two sliders are both kept", () => {
  const { onSend } = setup();
  fireEvent.change(screen.getByLabelText(/noise/i), { target: { value: "4" } });
  fireEvent.change(screen.getByLabelText(/missed detections/i), { target: { value: "30" } });
  expect(onSend.mock.lastCall![0]).toMatchObject({ rangeSigmaM: 200, detectionProbability: 0.7 });
});

test("a change lost with the connection does not stay on the slider", () => {
  const view = (disabled: boolean) => (
    <Controls run={snapshot()} disabled={disabled} onSend={vi.fn()} layers={layers} onLayers={vi.fn()} />
  );
  const { rerender } = render(view(false));
  fireEvent.change(screen.getByLabelText(/noise/i), { target: { value: "3" } });
  rerender(view(true));
  expect(screen.getByLabelText(/noise/i)).toHaveValue("1");
  rerender(view(false));
  expect(screen.getByLabelText(/noise/i)).toHaveValue("1");
});

test("sliders follow the server once it has confirmed a change", () => {
  const settings = { ...snapshot().settings, rangeSigmaM: 150, bearingSigmaDeg: 0.9 };
  const view = (run: RunInfo) => (
    <Controls run={run} disabled={false} onSend={vi.fn()} layers={layers} onLayers={vi.fn()} />
  );
  const { rerender } = render(view(snapshot()));
  fireEvent.change(screen.getByLabelText(/noise/i), { target: { value: "3" } });
  rerender(view(snapshot({ settings })));
  rerender(view(snapshot()));
  expect(screen.getByLabelText(/noise/i)).toHaveValue("1");
});
