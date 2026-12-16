import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { connect, type Connection } from "./connection";

class FakeSocket {
  static all: FakeSocket[] = [];
  static get last() {
    return FakeSocket.all[FakeSocket.all.length - 1];
  }
  readyState = 0;
  sent: string[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null;
  url: string;
  constructor(url: string) {
    this.url = url;
    FakeSocket.all.push(this);
  }
  send(text: string) {
    this.sent.push(text);
  }
  close() {
    this.closed = true;
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  beat() {
    this.onmessage?.({ data: '{"type":"heartbeat"}' });
  }
  drop(code = 1006) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
}

let connection: Connection;
const onMessage = vi.fn();
const onLink = vi.fn();
const onReplaced = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("WebSocket", FakeSocket);
  FakeSocket.all = [];
  vi.clearAllMocks();
  connection = connect({ url: () => "ws://test/ws", onMessage, onLink, onReplaced });
});

afterEach(() => {
  connection.close();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function goLive() {
  FakeSocket.last.open();
  FakeSocket.last.beat();
}

test("goes live on the first valid message", () => {
  FakeSocket.last.open();
  FakeSocket.last.onmessage?.({ data: "garbage" });
  expect(onLink).not.toHaveBeenCalledWith("live");
  FakeSocket.last.beat();
  expect(onLink).toHaveBeenLastCalledWith("live");
  expect(onMessage).toHaveBeenCalledExactlyOnceWith({ type: "heartbeat" });
});

test("goes stale after 3 seconds of silence", () => {
  goLive();
  vi.advanceTimersByTime(2900);
  expect(onLink).toHaveBeenLastCalledWith("live");
  vi.advanceTimersByTime(400);
  expect(onLink).toHaveBeenLastCalledWith("stale");
});

test("heartbeats keep it live", () => {
  goLive();
  for (let s = 0; s < 10; s++) {
    vi.advanceTimersByTime(1000);
    FakeSocket.last.beat();
  }
  expect(onLink).not.toHaveBeenCalledWith("stale");
  expect(FakeSocket.all).toHaveLength(1);
});

test("retries after 1, 2, 4, 8, then 8 seconds", () => {
  goLive();
  for (const seconds of [1, 2, 4, 8, 8]) {
    const before = FakeSocket.all.length;
    FakeSocket.last.drop();
    vi.advanceTimersByTime(seconds * 1000 - 1);
    expect(FakeSocket.all).toHaveLength(before);
    vi.advanceTimersByTime(1);
    expect(FakeSocket.all).toHaveLength(before + 1);
  }
});

test("a successful connection resets the retry delay", () => {
  FakeSocket.last.drop();
  vi.advanceTimersByTime(1000);
  FakeSocket.last.drop();
  vi.advanceTimersByTime(2000);
  goLive();
  FakeSocket.last.drop();
  vi.advanceTimersByTime(1000);
  expect(FakeSocket.all).toHaveLength(4);
});

test("an open but silent socket is dropped and retried", () => {
  goLive();
  const silent = FakeSocket.last;
  vi.advanceTimersByTime(4500);
  expect(silent.closed).toBe(true);
  expect(FakeSocket.all).toHaveLength(2);
});

test("marks stale on return from sleep and reconnects at once", () => {
  goLive();
  vi.setSystemTime(Date.now() + 60_000);
  document.dispatchEvent(new Event("visibilitychange"));
  expect(onLink).toHaveBeenLastCalledWith("stale");
  expect(FakeSocket.all).toHaveLength(2);
});

test("asks for a new session when another tab takes this one over", () => {
  goLive();
  FakeSocket.last.drop(4000);
  expect(onReplaced).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(1000);
  expect(FakeSocket.all).toHaveLength(2);
});

test("sends only while connected", () => {
  connection.send({ type: "pause" });
  expect(FakeSocket.last.sent).toEqual([]);
  FakeSocket.last.open();
  connection.send({ type: "pause" });
  expect(FakeSocket.last.sent).toEqual(['{"type":"pause"}']);
});

test("close stops retries", () => {
  FakeSocket.last.drop();
  connection.close();
  vi.advanceTimersByTime(60_000);
  expect(FakeSocket.all).toHaveLength(1);
});

test("reports a closed socket at once, before the data counts as stale", () => {
  goLive();
  FakeSocket.last.drop();
  expect(onLink).toHaveBeenLastCalledWith("lost");
  vi.advanceTimersByTime(1000);
  goLive();
  expect(onLink).toHaveBeenLastCalledWith("live");
  expect(onLink).not.toHaveBeenCalledWith("stale");
});
