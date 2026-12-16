import type { Frame, RunInfo, ServerMessage } from "./protocol";

const FRAMES_KEPT = 100;

/** "lost" means the socket has closed but its data is still recent; "stale" means it is old. */
export type LinkState = "connecting" | "live" | "lost" | "stale";

export interface ConsoleState {
  link: LinkState;
  lastMessageAt: number | null;
  run: RunInfo | null;
  frames: Frame[];
  selectedId: number | null;
  error: string | null;
}

export type Action =
  | { type: "message"; message: ServerMessage; at: number }
  | { type: "link"; link: LinkState }
  | { type: "select"; id: number | null };

export const initialState: ConsoleState = {
  link: "connecting",
  lastMessageAt: null,
  run: null,
  frames: [],
  selectedId: null,
  error: null,
};

export function reducer(state: ConsoleState, action: Action): ConsoleState {
  switch (action.type) {
    case "link":
      return { ...state, link: action.link };
    case "select":
      return { ...state, selectedId: action.id };
    case "message":
      return receive({ ...state, lastMessageAt: action.at }, action.message);
  }
}

function receive(state: ConsoleState, message: ServerMessage): ConsoleState {
  switch (message.type) {
    case "snapshot": {
      const { type: _, frames, ...run } = message;
      // Track numbers start again in each run, so a selection must not carry over.
      const sameRun =
        run.scenario === state.run?.scenario &&
        run.seed === state.run.seed &&
        lastScan(frames) >= lastScan(state.frames);
      const selectedId = sameRun ? state.selectedId : null;
      return dropLostSelection({ ...state, run, frames, selectedId, error: null });
    }
    case "frame":
      if (message.scan <= lastScan(state.frames)) return state;
      return dropLostSelection({
        ...state,
        frames: [...state.frames, message].slice(-FRAMES_KEPT),
      });
    case "ended":
      return { ...state, run: state.run && { ...state.run, ended: true } };
    case "error":
      return { ...state, error: message.message };
    case "heartbeat":
      return state;
  }
}

const lastScan = (frames: Frame[]) => frames.at(-1)?.scan ?? -1;

function dropLostSelection(state: ConsoleState): ConsoleState {
  const tracks = state.frames.at(-1)?.tracks ?? [];
  return tracks.some((track) => track.id === state.selectedId)
    ? state
    : { ...state, selectedId: null };
}
