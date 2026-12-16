import type { Frame } from "../protocol";
import { trackName } from "./drawScope";

const WIDTH = 360;
const HEIGHT = 110;
const LEFT = 48; // room for the axis labels
const TOP = 12;
const BOTTOM = HEIGHT - 6;

interface Props {
  frames: Frame[];
  trackId: number | null;
}

/** Distance between one track and its aircraft's reference path, scan by scan. */
export function ErrorPlot({ frames, trackId }: Props) {
  if (trackId === null) return <p className="hint">No track to plot</p>;

  const errors = frames.map((f) => f.tracks.find((t) => t.id === trackId)?.errorM ?? null);
  const top = axisTop(Math.max(0, ...errors.filter((e) => e !== null)));
  const x = (i: number) => LEFT + ((WIDTH - LEFT) * i) / Math.max(1, errors.length - 1);
  const y = (error: number) => BOTTOM - ((BOTTOM - TOP) * error) / top;

  const segments = unbroken(errors).map((segment) =>
    segment.map(({ i, error }) => `${x(i).toFixed(1)},${y(error).toFixed(1)}`).join(" "),
  );
  const latest = errors.at(-1) ?? null;
  const name = trackName(trackId);

  return (
    <figure className="error-plot">
      <figcaption>
        {latest === null
          ? `${name} matches no aircraft right now`
          : `${name} error now: ${Math.round(latest)} m`}
      </figcaption>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={`${name} error by scan`}>
        {[0, top].map((value) => (
          <g key={value}>
            <line className="axis" x1={LEFT} x2={WIDTH} y1={y(value)} y2={y(value)} />
            <text x={LEFT - 6} y={y(value) + 4} textAnchor="end">
              {value} m
            </text>
          </g>
        ))}
        {segments.map((points) => (
          <polyline key={points} points={points} />
        ))}
      </svg>
    </figure>
  );
}

/** Splits at missing values, so the line breaks instead of dropping to zero. */
function unbroken(errors: (number | null)[]) {
  const segments: { i: number; error: number }[][] = [[]];
  errors.forEach((error, i) => {
    if (error === null) segments.push([]);
    else segments[segments.length - 1].push({ i, error });
  });
  return segments.filter((segment) => segment.length > 0);
}

/** The next 1, 2 or 5 times a power of ten, so the scale does not shift every scan. */
function axisTop(largest: number): number {
  const power = 10 ** Math.floor(Math.log10(Math.max(largest, 100)));
  return [1, 2, 5, 10].map((step) => step * power).find((value) => value >= largest)!;
}
