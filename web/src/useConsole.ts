import { useCallback, useEffect, useReducer, useRef } from "react";
import { connect, type Connection } from "./connection";
import type { ClientMessage, ServerMessage } from "./protocol";
import { openRecording } from "./recorded";
import { initialState, reducer, type LinkState } from "./reducer";
import { currentSession, replaceSession } from "./session";

/** True in the shareable build, which plays a saved run and needs no server. */
export const RECORDED = import.meta.env.VITE_RECORDED === "1";

function streamUrl(): string {
  const scheme = location.protocol === "https:" ? "wss" : "ws";
  return `${scheme}://${location.host}/ws?session=${currentSession()}`;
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
      : connect({ ...callbacks, url: streamUrl, onReplaced: replaceSession });
    connection.current = current;
    return () => current.close();
  }, []);

  const send = useCallback((message: ClientMessage) => connection.current?.send(message), []);
  const select = useCallback((id: number | null) => dispatch({ type: "select", id }), []);
  return { state, send, select };
}
