import { useEffect, useRef } from "react";

// Draw at no less than double size, so text stays sharp on dense screens.
export const DENSITY = Math.max(2, window.devicePixelRatio || 1);

/** A canvas ref that redraws whenever `draw` changes. Wrap `draw` in useCallback. */
export function useCanvas(draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(DENSITY, 0, 0, DENSITY, 0, 0);
    draw(ctx);
  }, [draw]);
  return canvas;
}
