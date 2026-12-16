import type { Frame, Point, TrackStatus } from "../protocol";
import { toPixel } from "../scopeGeometry";
import type { Layers } from "./layers";

export const SIZE = 680; // drawing units; CSS scales the canvas to fit the page
export const MAX_RANGE_M = 60_000;
export const ZOOM_SIZE = 300;
export const ZOOM_HALF_WIDTH_M = 3000;

const RING_M = 10_000;
const DETECTION_SCANS = 5;
const FONT = "12px ui-monospace, Menlo, monospace";
const COLOR = {
  disc: "#0f1c20",
  grid: "#22343a",
  gridText: "#7f969d",
  detection: "#c3d0d3",
  reference: "#a894f0",
  selected: "#ffffff",
};
const STATUS: Record<TrackStatus, { color: string; dash: number[] }> = {
  tentative: { color: "#8fa3a9", dash: [2, 3] },
  confirmed: { color: "#4fd1b5", dash: [] },
  coasting: { color: "#f2b04a", dash: [7, 4] },
};

/** Converts a position to a pixel in one particular view. */
type Project = (p: Point) => ReturnType<typeof toPixel>;

const onScope: Project = (p) => toPixel(p, SIZE, MAX_RANGE_M);

export function drawScope(
  ctx: CanvasRenderingContext2D,
  frames: Frame[],
  selectedId: number | null,
  layers: Layers,
) {
  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.font = FONT;
  drawGrid(ctx);
  if (layers.reference) drawReference(ctx, onScope, frames);
  if (layers.raw) drawDetections(ctx, onScope, frames, 2.5);
  if (layers.tracks) drawTracks(ctx, onScope, frames, selectedId, SIZE);
}

export function drawZoom(
  ctx: CanvasRenderingContext2D,
  frames: Frame[],
  center: Point | null,
  layers: Layers,
) {
  ctx.fillStyle = COLOR.disc;
  ctx.fillRect(0, 0, ZOOM_SIZE, ZOOM_SIZE);
  if (!center) return;
  ctx.font = FONT;
  const at: Project = (p) => toPixel(p, ZOOM_SIZE, ZOOM_HALF_WIDTH_M, center);
  drawKilometreLines(ctx);
  if (layers.reference) drawReference(ctx, at, frames);
  if (layers.raw) drawDetections(ctx, at, frames, 4);
  if (layers.tracks) drawTracks(ctx, at, frames, null, ZOOM_SIZE);
}

function drawKilometreLines(ctx: CanvasRenderingContext2D) {
  const step = (ZOOM_SIZE / 2 / ZOOM_HALF_WIDTH_M) * 1000;
  ctx.setLineDash([]);
  ctx.lineWidth = 1;
  ctx.strokeStyle = COLOR.grid;
  for (let p = step; p < ZOOM_SIZE; p += step) {
    line(ctx, { px: p, py: 0 }, { px: p, py: ZOOM_SIZE });
    line(ctx, { px: 0, py: p }, { px: ZOOM_SIZE, py: p });
  }
}

function drawGrid(ctx: CanvasRenderingContext2D) {
  const c = SIZE / 2;
  // Drawn here, not clipped with CSS, so labels near the edge stay readable.
  ctx.fillStyle = COLOR.disc;
  ctx.beginPath();
  ctx.arc(c, c, c, 0, 2 * Math.PI);
  ctx.fill();
  ctx.setLineDash([]);
  ctx.lineWidth = 1;
  ctx.strokeStyle = COLOR.grid;
  ctx.fillStyle = COLOR.gridText;
  for (let range = RING_M; range <= MAX_RANGE_M; range += RING_M) {
    const radius = onScope({ x: range, y: 0 }).px - c;
    ctx.beginPath();
    ctx.arc(c, c, radius - 0.5, 0, 2 * Math.PI);
    ctx.stroke();
    // On the south-east diagonal, clear of the bearing labels.
    const diagonal = c + radius * Math.SQRT1_2;
    if (range < MAX_RANGE_M) ctx.fillText(`${range / 1000} km`, diagonal + 4, diagonal + 10);
  }
  ctx.textAlign = "center";
  for (let bearing = 0; bearing < 360; bearing += 30) {
    const angle = (bearing * Math.PI) / 180;
    const [s, n] = [Math.sin(angle), Math.cos(angle)];
    line(ctx, { px: c + s * (c - 8), py: c - n * (c - 8) }, { px: c + s * c, py: c - n * c });
    const label = String(bearing).padStart(3, "0");
    ctx.fillText(label, c + s * (c - 22), c - n * (c - 22) + 4);
  }
  ctx.textAlign = "left";
}

function drawReference(ctx: CanvasRenderingContext2D, at: Project, frames: Frame[]) {
  ctx.setLineDash([]);
  ctx.lineWidth = 1;
  ctx.strokeStyle = COLOR.reference;
  for (let i = 1; i < frames.length; i++) {
    for (const now of frames[i].reference) {
      const before = frames[i - 1].reference.find((r) => r.id === now.id);
      if (before) line(ctx, at(before), at(now));
    }
  }
}

function drawDetections(
  ctx: CanvasRenderingContext2D,
  at: Project,
  frames: Frame[],
  radius: number,
) {
  const recent = frames.slice(-DETECTION_SCANS);
  ctx.fillStyle = COLOR.detection;
  recent.forEach((frame, i) => {
    ctx.globalAlpha = (i + 1) / recent.length;
    for (const detection of frame.detections) {
      const { px, py } = at(detection);
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, 2 * Math.PI);
      ctx.fill();
    }
  });
  ctx.globalAlpha = 1;
}

function drawTracks(
  ctx: CanvasRenderingContext2D,
  at: Project,
  frames: Frame[],
  selectedId: number | null,
  width: number,
) {
  for (const track of frames.at(-1)?.tracks ?? []) {
    const selected = track.id === selectedId;
    ctx.lineWidth = selected ? 2.5 : 1.5;

    const trail = frames.flatMap((f) => f.tracks.filter((t) => t.id === track.id));
    for (let i = 1; i < trail.length; i++) {
      setStatus(ctx, trail[i].status);
      line(ctx, at(trail[i - 1]), at(trail[i]));
    }

    setStatus(ctx, track.status);
    const { px, py } = at(track);
    const half = track.status === "tentative" ? 4 : 7;
    ctx.strokeRect(px - half, py - half, 2 * half, 2 * half);
    if (selected) {
      ctx.setLineDash([]);
      ctx.strokeStyle = COLOR.selected;
      ctx.strokeRect(px - 11, py - 11, 22, 22);
    }
    // Clutter starts many tentative tracks; their small dotted box is enough.
    if (track.status === "tentative" && !selected) continue;
    ctx.fillStyle = selected ? COLOR.selected : STATUS[track.status].color;
    const label = `${trackName(track.id)} ${track.status}`;
    const fits = px + 16 + ctx.measureText(label).width < width;
    ctx.textAlign = fits ? "left" : "right";
    ctx.fillText(label, fits ? px + 16 : px - 16, py - 8);
    ctx.textAlign = "left";
  }
}

export const trackName = (id: number) => `T${String(id).padStart(2, "0")}`;

function setStatus(ctx: CanvasRenderingContext2D, status: TrackStatus) {
  ctx.strokeStyle = STATUS[status].color;
  ctx.setLineDash(STATUS[status].dash);
}

type Pixel = ReturnType<Project>;

function line(ctx: CanvasRenderingContext2D, from: Pixel, to: Pixel) {
  ctx.beginPath();
  ctx.moveTo(from.px, from.py);
  ctx.lineTo(to.px, to.py);
  ctx.stroke();
}
