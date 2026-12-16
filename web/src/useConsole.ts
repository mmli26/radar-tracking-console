import { useCallback, useEffect, useReducer, useRef } from "react";
import { connect, type Connection } from "./connection";
import type { ClientMessage, ServerMessage } from "./protocol";
import { openRecording } from "./recorded";
import { initialState, reducer, type LinkState } from "./reducer";

/** True in the shareable build, which plays a saved run and needs no server. */
export const RECORDED = import.meta.env.VITE_RECORDED === "1";

const SESSION_KEY = "radar-session";

// sessionStorage belongs to one tab and survives a reload, so each tab has its own run.
function newSession(): string {
  const id = crypto.randomUUID();
  sessionStorage.setItem(SESSION_KEY, id);
  return id;
}

function streamUrl(): string {
  const session = sessionStorage.getItem(SESSION_KEY) ?? newSession();
  const scheme = location.protocol === "https:" ? "wss" : "ws";
  return `${scheme}://${location.host}/ws?session=${session}`;
}

/** The live console state, plus ways to change it. */
export function useConsole() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const connection = useRef<Connection>(null);

  useEffect(() => {
    const callbacks = {
      onMessage: (message: ServerMessage) => dispatch({ type: "message", message, at: Date.now() }),
      onLink: (link: LinkState) => dispatch({ type: "link", link }),
    };
    const current = RECORDED
      ? openRecording(`${import.meta.env.BASE_URL}recorded-run.json`, callbacks)
      : connect({ ...callbacks, url: streamUrl, onReplaced: newSession });
    connection.current = current;
    return () => current.close();
  }, []);

  const send = useCallback((message: ClientMessage) => connection.current?.send(message), []);
  const select = useCallback((id: number | null) => dispatch({ type: "select", id }), []);
  return { state, send, select };
}
