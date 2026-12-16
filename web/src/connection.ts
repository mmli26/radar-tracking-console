import { parseMessage, type ClientMessage, type ServerMessage } from "./protocol";
import type { LinkState } from "./reducer";

const SILENCE_LIMIT_MS = 3000;
const CHECK_EVERY_MS = 250;
const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000];
const REPLACED = 4000; // the server's close code when another tab takes over our session

export interface ConnectionOptions {
  url(): string;
  onMessage(message: ServerMessage): void;
  onLink(link: LinkState): void;
  /** Another tab now owns this session. Make `url` return a different one. */
  onReplaced(): void;
}

export interface Connection {
  send(message: ClientMessage): void;
  close(): void;
}

/** Keeps a socket open, retrying as needed, and reports whether its data is current. */
export function connect(options: ConnectionOptions): Connection {
  let socket: WebSocket | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  let openedAt = 0;
  let lastMessageAt: number | null = null;
  let link: LinkState = "connecting";

  function setLink(next: LinkState) {
    if (next === link) return;
    link = next;
    options.onLink(next);
  }

  function open() {
    clearTimeout(retryTimer);
    openedAt = Date.now();
    const current = new WebSocket(options.url());
    socket = current;
    current.onmessage = (event) => {
      const message = parseMessage(event.data);
      if (!message) return;
      failures = 0;
      lastMessageAt = Date.now();
      setLink("live");
      options.onMessage(message);
    };
    current.onclose = (event) => {
      if (event.code === REPLACED) options.onReplaced();
      abandon();
    };
  }

  /** Let go of the socket and schedule another attempt. */
  function abandon() {
    if (!socket) return;
    socket.onmessage = null;
    socket.onclose = null;
    socket.close();
    socket = null;
    if (link === "live") setLink("lost");
    const delay = RETRY_DELAYS_MS[Math.min(failures, RETRY_DELAYS_MS.length - 1)];
    failures += 1;
    retryTimer = setTimeout(open, delay);
  }

  // Compares clock times rather than counting ticks: timers stop while a laptop sleeps.
  function check() {
    const now = Date.now();
    if (lastMessageAt !== null && now - lastMessageAt > SILENCE_LIMIT_MS) setLink("stale");
    if (now - Math.max(openedAt, lastMessageAt ?? 0) > SILENCE_LIMIT_MS) abandon();
  }

  function onVisibilityChange() {
    if (document.visibilityState !== "visible") return;
    check();
    if (!socket) open();
  }

  const checkTimer = setInterval(check, CHECK_EVERY_MS);
  document.addEventListener("visibilitychange", onVisibilityChange);
  open();

  return {
    send(message) {
      if (socket?.readyState === 1) socket.send(JSON.stringify(message));
    },
    close() {
      clearInterval(checkTimer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      abandon();
      clearTimeout(retryTimer);
    },
  };
}
