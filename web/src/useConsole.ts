import { useCallback, useEffect, useReducer, useRef } from "react";
import { connect, type Connection } from "./connection";
import type { ClientMessage } from "./protocol";
import { initialState, reducer } from "./reducer";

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
    const current = connect({
      url: streamUrl,
      onMessage: (message) => dispatch({ type: "message", message, at: Date.now() }),
      onLink: (link) => dispatch({ type: "link", link }),
      onReplaced: newSession,
    });
    connection.current = current;
    return () => current.close();
  }, []);

  const send = useCallback((message: ClientMessage) => connection.current?.send(message), []);
  const select = useCallback((id: number | null) => dispatch({ type: "select", id }), []);
  return { state, send, select };
}
