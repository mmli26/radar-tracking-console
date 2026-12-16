import { useState } from "react";
import type { ClientMessage, RunInfo, Settings } from "../protocol";
import type { Layers } from "./layers";

// Noise at 1x. These match the server's defaults.
const BASE_RANGE_SIGMA_M = 50;
const BASE_BEARING_SIGMA_DEG = 0.3;

const LAYER_LABELS: [keyof Layers, string][] = [
  ["raw", "Raw detections"],
  ["tracks", "Tracks"],
  ["reference", "Reference path"],
];

const SCENARIO_LABELS: Record<string, string> = {
  straight: "One aircraft, straight",
  crossing: "Two aircraft, crossing",
  turning: "One aircraft, turning",
  recorded_few: "Real flights, 4 aircraft",
  recorded_busy: "Real flights, 10 aircraft",
};

interface Props {
  run: RunInfo;
  disabled: boolean;
  /** Playing a saved run, so its faults and scenario cannot change. */
  recorded?: boolean;
  onSend(message: ClientMessage): void;
  layers: Layers;
  onLayers(layers: Layers): void;
}

export function Controls({
  run,
  disabled,
  recorded = false,
  onSend,
  layers,
  onLayers,
}: Props) {
  // What the user last asked for, until the server confirms it. Sliders show this so that they
  // follow the pointer, and later changes build on it so that quick ones do not undo each other.
  const [requested, setRequested] = useState<Settings | null>(null);
  if (requested && (disabled || sameSettings(requested, run.settings))) setRequested(null);
  const settings = requested ?? run.settings;
  const fixed = disabled || recorded;

  function change(part: Partial<Settings>) {
    const next = { ...settings, ...part };
    setRequested(next);
    onSend({ type: "settings", ...next });
  }

  return (
    <section className="controls" aria-label="Controls">
      <fieldset>
        <legend>Radar faults</legend>
        <Slider
          label="Noise"
          value={round(settings.rangeSigmaM / BASE_RANGE_SIGMA_M)}
          max={5}
          step={0.5}
          unit="x"
          disabled={fixed}
          onChange={(scale) =>
            change({
              rangeSigmaM: round(BASE_RANGE_SIGMA_M * scale),
              bearingSigmaDeg: round(BASE_BEARING_SIGMA_DEG * scale),
            })
          }
        />
        <Slider
          label="Missed detections"
          value={round(100 * (1 - settings.detectionProbability))}
          max={100}
          step={5}
          unit="%"
          disabled={fixed}
          onChange={(percent) => change({ detectionProbability: round(1 - percent / 100) })}
        />
        <Slider
          label="False detections"
          value={settings.clutterPerScan}
          max={20}
          step={1}
          unit=""
          disabled={fixed}
          onChange={(clutterPerScan) => change({ clutterPerScan })}
        />
        <p className="hint">
          Noise now: {run.settings.rangeSigmaM} m in range, {run.settings.bearingSigmaDeg}° in bearing.
          False detections are per scan.{!recorded && " Changes apply on the next scan."}
        </p>
        {recorded && <p className="hint">Recorded run: faults were set when it was recorded</p>}
      </fieldset>

      <fieldset>
        <legend>Run</legend>
        <label className="scenario">
          Scenario
          <select
            value={run.scenario}
            disabled={fixed}
            onChange={(e) => onSend({ type: "start", scenario: e.target.value, seed: run.seed })}
          >
            {run.scenarios.map((name) => (
              <option key={name} value={name}>
                {SCENARIO_LABELS[name] ?? name}
              </option>
            ))}
          </select>
        </label>
        <div className="row">
          <button
            disabled={disabled || run.ended}
            onClick={() => onSend({ type: run.paused ? "resume" : "pause" })}
          >
            {run.paused ? "Resume" : "Pause"}
          </button>
          <button disabled={disabled} onClick={() => onSend({ type: "restart" })}>
            Restart
          </button>
          {([1, 4] as const).map((speed) => (
            <label key={speed}>
              <input
                type="radio"
                name="speed"
                checked={run.speed === speed}
                disabled={disabled}
                onChange={() => onSend({ type: "speed", value: speed })}
              />
              {speed}x
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend>Show</legend>
        {LAYER_LABELS.map(([name, label]) => (
          <label key={name} className={`layer ${name}`}>
            <input
              type="checkbox"
              checked={layers[name]}
              onChange={(e) => onLayers({ ...layers, [name]: e.target.checked })}
            />
            {label}
          </label>
        ))}
      </fieldset>
    </section>
  );
}

interface SliderProps {
  label: string;
  value: number;
  max: number;
  step: number;
  unit: string;
  disabled: boolean;
  onChange(value: number): void;
}

function Slider({ label, value, max, step, unit, disabled, onChange }: SliderProps) {
  return (
    <label className="slider">
      <span>{label}</span>
      <input
        type="range"
        min={0}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <output>
        {value}
        {unit}
      </output>
    </label>
  );
}

const sameSettings = (a: Settings, b: Settings) =>
  a.rangeSigmaM === b.rangeSigmaM &&
  a.bearingSigmaDeg === b.bearingSigmaDeg &&
  a.detectionProbability === b.detectionProbability &&
  a.clutterPerScan === b.clutterPerScan;

const round = (value: number) => Math.round(value * 1000) / 1000;
