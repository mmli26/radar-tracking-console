import type { Point, Track } from "./protocol";

const HIT_RADIUS_PX = 12;

const RADAR: Point = { x: 0, y: 0 };

/** Position in metres to a square view of the given size, north up. */
export function toPixel(p: Point, sizePx: number, maxRangeM: number, center = RADAR) {
  const scale = sizePx / 2 / maxRangeM;
  return {
    px: sizePx / 2 + (p.x - center.x) * scale,
    py: sizePx / 2 - (p.y - center.y) * scale,
  };
}

/** The track a zoomed view should show: the selected one, else the most settled. */
export function followedTrack(tracks: Track[], selectedId: number | null): Track | null {
  return (
    tracks.find((t) => t.id === selectedId) ??
    tracks.find((t) => t.status === "confirmed") ??
    tracks.find((t) => t.status === "coasting") ??
    tracks[0] ??
    null
  );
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
