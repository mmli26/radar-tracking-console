import type { Point, Track } from "./protocol";

const HIT_RADIUS_PX = 12;

/** Radar position in metres to a square scope of the given size, north up. */
export function toPixel(p: Point, sizePx: number, maxRangeM: number) {
  const scale = sizePx / 2 / maxRangeM;
  return { px: sizePx / 2 + p.x * scale, py: sizePx / 2 - p.y * scale };
}

/** The track nearest to a click, or null if none is close enough. */
export function trackAt(
  px: number,
  py: number,
  tracks: Track[],
  sizePx: number,
  maxRangeM: number,
): number | null {
  let nearest: number | null = null;
  let best = HIT_RADIUS_PX;
  for (const track of tracks) {
    const at = toPixel(track, sizePx, maxRangeM);
    const distance = Math.hypot(at.px - px, at.py - py);
    if (distance <= best) {
      best = distance;
      nearest = track.id;
    }
  }
  return nearest;
}
