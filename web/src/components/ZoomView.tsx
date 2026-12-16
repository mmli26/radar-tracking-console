import { useCallback } from "react";
import type { Frame } from "../protocol";
import { followedTrack } from "../scopeGeometry";
import { drawZoom, trackName, ZOOM_HALF_WIDTH_M, ZOOM_SIZE } from "./drawScope";
import type { Layers } from "./layers";
import { DENSITY, useCanvas } from "./useCanvas";

interface Props {
  frames: Frame[];
  selectedId: number | null;
  layers: Layers;
}

/** Close-up that moves with one track, where noise is large enough to see. */
export function ZoomView({ frames, selectedId, layers }: Props) {
  const followed = followedTrack(frames.at(-1)?.tracks ?? [], selectedId);
  const canvas = useCanvas(
    useCallback(
      (ctx: CanvasRenderingContext2D) => drawZoom(ctx, frames, followed, layers),
      [frames, followed, layers],
    ),
  );
  const caption = followed
    ? `Following ${trackName(followed.id)}, ${(2 * ZOOM_HALF_WIDTH_M) / 1000} km across`
    : "No track to follow";

  return (
    <figure className="zoom">
      <canvas ref={canvas} width={ZOOM_SIZE * DENSITY} height={ZOOM_SIZE * DENSITY} aria-hidden />
      <figcaption>{caption}</figcaption>
    </figure>
  );
}
