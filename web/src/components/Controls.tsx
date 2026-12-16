import { useState } from "react";
import type { ClientMessage, RunInfo } from "../protocol";
import type { Layers } from "./layers";

// Noise at 1x. These match the server's defaults.
const BASE_RANGE_SIGMA_M = 50;
const BASE_BEARING_SIGMA_DEG = 0.3;

const LAYER_LABELS: [keyof Layers, string][] = [
  ["raw", "Raw detections"],
  ["tracks", "Tracks"],
  ["reference", "True path"],
];

interface Props {
  run: RunInfo;
  disabled: boolean;
  onSend(message: ClientMessage): void;
  layers: Layers;
  onLayers(layers: Layers): void;
}

export function Controls({ run, disabled, onSend, layers, onLayers }: Props) {
  const { settings } = run;

  function setNoise(scale: number) {
    onSend({
      type: "settings",
      ...settings,
      rangeSigmaM: round(BASE_RANGE_SIGMA_M * scale),
      bearingSigmaDeg: round(BASE_BEARING_SIGMA_DEG * scale),
    });
  }

  return (
    <section className="controls" aria-label="Controls">
      <fieldset>
        <legend>Radar faults</legend>
        {/* The key resets the slider to the server's value whenever the link comes or goes. */}
        <Slider
          key={String(disabled)}
          label="Noise"
          value={round(settings.rangeSigmaM / BASE_RANGE_SIGMA_M)}
          max={5}
          step={0.5}
          unit="x"
          disabled={disabled}
          onChange={setNoise}
        />
        <p className="hint">
          Now: {settings.rangeSigmaM} m in range, {settings.bearingSigmaDeg}° in bearing. Changes
          apply on the next scan.
        </p>
      </fieldset>

      <fieldset>
        <legend>Run</legend>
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

/** Follows the pointer at once instead of waiting for the server to confirm. */
function Slider({ label, value, max, step, unit, disabled, onChange }: SliderProps) {
  const [draft, setDraft] = useState<number | null>(null);
  const shown = draft ?? value;
  return (
    <label className="slider">
      <span>{label}</span>
      <input
        type="range"
        min={0}
        max={max}
        step={step}
        value={shown}
        disabled={disabled}
        onChange={(e) => {
          const next = Number(e.target.value);
          setDraft(next);
          onChange(next);
        }}
      />
      <output>
        {shown}
        {unit}
      </output>
    </label>
  );
}

const round = (value: number) => Math.round(value * 1000) / 1000;
