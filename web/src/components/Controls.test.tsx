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
  await user.click(screen.getByRole("checkbox", { name: "True path" }));
  expect(onLayers).toHaveBeenCalledWith({ ...layers, reference: false });
});

test("pause is disabled once the run has ended", () => {
  setup({ ended: true });
  expect(screen.getByRole("button", { name: "Pause" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Restart" })).toBeEnabled();
});
