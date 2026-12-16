import { useEffect, useRef, type MouseEvent } from "react";
import type { Frame } from "../protocol";
import { trackAt } from "../scopeGeometry";
import { drawScope, MAX_RANGE_M, SIZE } from "./drawScope";
import type { Layers } from "./layers";

interface Props {
  frames: Frame[];
  selectedId: number | null;
  layers: Layers;
  onSelect(id: number | null): void;
}

// Draw at no less than double size, so text stays sharp on dense screens.
const DENSITY = Math.max(2, window.devicePixelRatio || 1);

export function Scope({ frames, selectedId, layers, onSelect }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(DENSITY, 0, 0, DENSITY, 0, 0);
    drawScope(ctx, frames, selectedId, layers);
  }, [frames, selectedId, layers]);

  const tracks = layers.tracks ? (frames.at(-1)?.tracks ?? []) : [];

  function onClick(event: MouseEvent<HTMLCanvasElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const scale = SIZE / box.width;
    const px = (event.clientX - box.left) * scale;
    const py = (event.clientY - box.top) * scale;
    onSelect(trackAt(px, py, tracks, SIZE, MAX_RANGE_M));
  }

  return (
    <canvas
      ref={canvas}
      className="scope"
      width={SIZE * DENSITY}
      height={SIZE * DENSITY}
      role="img"
      aria-label={`Radar scope, 60 km range, north up. Tracks shown: ${tracks.length}`}
      onClick={onClick}
    />
  );
}
