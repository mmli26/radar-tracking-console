import { useEffect, useState } from "react";
import "./App.css";
import { Controls } from "./components/Controls";
import type { Layers } from "./components/layers";
import { ErrorPlot } from "./components/ErrorPlot";
import { Scope } from "./components/Scope";
import { TrackTable } from "./components/TrackTable";
import { ZoomView } from "./components/ZoomView";
import type { Metrics } from "./protocol";
import type { ConsoleState } from "./reducer";
import { followedTrack } from "./scopeGeometry";
import { useConsole } from "./useConsole";

const SOURCE_LABEL = {
  synthetic: "Simulated radar, synthetic paths",
  recorded: "Simulated radar, recorded flight paths",
};

export default function App() {
  const { state, send, select } = useConsole();
  const [layers, setLayers] = useState<Layers>({ raw: true, tracks: true, reference: true });
  const { run, frames, link } = state;
  const latest = frames.at(-1);
  const followed = followedTrack(latest?.tracks ?? [], state.selectedId);

  return (
    <main className={link === "stale" ? "stale" : undefined}>
      <header>
        <h1>Radar Tracking Console</h1>
        <p className="simulated">{run ? SOURCE_LABEL[run.source] : "Simulated radar"}</p>
        <p className="status">{statusText(state)}</p>
      </header>

      {link === "stale" && state.lastMessageAt !== null && (
        <StaleWarning since={state.lastMessageAt} />
      )}
      {state.error && (
        <p className="error" role="status">
          {state.error}
        </p>
      )}

      <div className="panes">
        <div>
          <Scope frames={frames} selectedId={state.selectedId} layers={layers} onSelect={select} />
          {run ? (
            <Controls
              run={run}
              disabled={link !== "live"}
              onSend={send}
              layers={layers}
              onLayers={setLayers}
            />
          ) : (
            <p className="hint">Waiting for the radar server on port 8000.</p>
          )}
        </div>
        <div className="side">
          <ZoomView frames={frames} selectedId={state.selectedId} layers={layers} />
          <TrackTable
            tracks={latest?.tracks ?? []}
            selectedId={state.selectedId}
            onSelect={select}
          />
          <ErrorPlot frames={frames} trackId={followed?.id ?? null} />
          {latest && <AverageError metrics={latest.metrics} />}
        </div>
      </div>
    </main>
  );
}

function statusText({ link, run, frames }: ConsoleState): string {
  if (link === "connecting") return "Connecting";
  if (link === "stale") return "Reconnecting";
  if (run?.ended) return "Run ended. Restart to play it again.";
  const scan = frames.at(-1);
  const state = run?.paused ? "Paused" : "Connected";
  return scan ? `${state}, scan ${scan.scan} (${scan.t} s)` : state;
}

function AverageError({ metrics }: { metrics: Metrics }) {
  const { trackRmseM, rawRmseM } = metrics;
  if (trackRmseM === null || rawRmseM === null) return null;
  return (
    <p className="average">
      Average error this run: tracks {Math.round(trackRmseM)} m, raw detections{" "}
      {Math.round(rawRmseM)} m
    </p>
  );
}

function StaleWarning({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.round((now - since) / 1000));
  return (
    <p className="warning" role="alert">
      DATA STALE: last update {seconds} s ago
    </p>
  );
}
