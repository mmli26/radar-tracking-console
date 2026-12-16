import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { track } from "../fixtures";
import { TrackTable } from "./TrackTable";

const cells = (name: RegExp) =>
  within(screen.getByRole("row", { name })).getAllByRole("cell").map((c) => c.textContent);

test("shows speed in knots, heading in degrees and range in km", () => {
  render(
    <TrackTable
      tracks={[
        track({ id: 1, vx: 0, vy: 100, x: 3000, y: 4000 }),
        track({ id: 12, vx: -100, vy: 0, status: "coasting" }),
        track({ id: 13, vx: -0.1, vy: 100 }),
      ]}
      selectedId={null}
      onSelect={vi.fn()}
    />,
  );
  expect(cells(/T01/)).toEqual(["T01", "confirmed", "194", "000", "5.0"]);
  expect(cells(/T12/).slice(0, 4)).toEqual(["T12", "coasting", "194", "270"]);
  expect(cells(/T13/)[3]).toBe("000"); // 359.9 rounds to 000, never 360
});

test("rows are selected by click and by keyboard", async () => {
  const onSelect = vi.fn();
  const user = userEvent.setup();
  render(
    <TrackTable tracks={[track({ id: 1 }), track({ id: 2 })]} selectedId={1} onSelect={onSelect} />,
  );
  await user.click(screen.getAllByText("confirmed")[1]);
  expect(onSelect).toHaveBeenLastCalledWith(2);
  await user.tab();
  await user.keyboard("{Enter}");
  expect(onSelect).toHaveBeenLastCalledWith(1);
  expect(onSelect).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("button", { name: "T01" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "T02" })).toHaveAttribute("aria-pressed", "false");
});

test("tentative tracks are counted, not listed", () => {
  const tentative = [track({ id: 3, status: "tentative" }), track({ id: 4, status: "tentative" })];
  render(<TrackTable tracks={[track(), ...tentative]} selectedId={null} onSelect={vi.fn()} />);
  expect(screen.getAllByRole("row")).toHaveLength(2); // heading and T01
  expect(screen.getByText("Plus 2 tentative, not yet confirmed")).toBeVisible();
});

test("says when there are no established tracks", () => {
  render(<TrackTable tracks={[]} selectedId={null} onSelect={vi.fn()} />);
  expect(screen.getByText("No tracks")).toBeVisible();
  expect(screen.queryByText(/tentative/)).not.toBeInTheDocument();
});
