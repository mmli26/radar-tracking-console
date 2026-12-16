import { beforeEach, expect, test, vi } from "vitest";

const KEY = "radar-session";

/** Runs the module as a newly loaded page would. */
async function loadPage() {
  vi.resetModules();
  return import("./session");
}
const leavePage = () => window.dispatchEvent(new Event("pagehide"));

beforeEach(() => sessionStorage.clear());

test("a reload keeps the session", async () => {
  const before = (await loadPage()).currentSession();
  leavePage();
  expect((await loadPage()).currentSession()).toBe(before);
});

test("a duplicated tab gets its own session", async () => {
  const original = (await loadPage()).currentSession();
  // Duplicating copies sessionStorage while the original page is still open.
  const duplicate = (await loadPage()).currentSession();
  expect(duplicate).not.toBe(original);
});

test("coming back with the browser's back button keeps it out of storage again", async () => {
  await loadPage();
  leavePage();
  expect(sessionStorage.getItem(KEY)).not.toBeNull();
  window.dispatchEvent(new Event("pageshow"));
  expect(sessionStorage.getItem(KEY)).toBeNull();
});

test("a replaced session is different from then on", async () => {
  const { currentSession, replaceSession } = await loadPage();
  const before = currentSession();
  replaceSession();
  expect(currentSession()).not.toBe(before);
  expect(currentSession()).toBe(currentSession());
});
