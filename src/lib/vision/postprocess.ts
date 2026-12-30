import type { Tile } from "@/lib/mahjong/types";

/** Class order of the mad4mahjong YOLO26 OBB model (see public/models/README.md). */
export const MODEL_CLASSES = [
  "1s", "2s", "3s", "4s", "5s", "6s", "7s", "8s", "9s",
  "1m", "2m", "3m", "4m", "5m", "6m", "7m", "8m", "9m",
  "1p", "2p", "3p", "4p", "5p", "6p", "7p", "8p", "9p",
  "1z", "2z", "3z", "4z", "7z", "6z", "5z",
  null, null, null, null, // flowers: not used in riichi
] as const satisfies readonly (Tile | null)[];

export interface Detection {
  tile: Tile;
  score: number;
  /** Center/size in original image pixels; w/h along the box's own axes. */
  cx: number;
  cy: number;
  w: number;
  h: number;
  /** Radians. */
  angle: number;
  /** True when the tile lies on its side (a called tile in a meld). */
  sideways: boolean;
}

export interface Letterbox {
  scale: number;
  padX: number;
  padY: number;
}

/** Axis-aligned extent of a rotated box. */
export function aabb(d: Pick<Detection, "cx" | "cy" | "w" | "h" | "angle">) {
  const c = Math.abs(Math.cos(d.angle));
  const s = Math.abs(Math.sin(d.angle));
  const ew = d.w * c + d.h * s;
  const eh = d.w * s + d.h * c;
  return { x1: d.cx - ew / 2, y1: d.cy - eh / 2, x2: d.cx + ew / 2, y2: d.cy + eh / 2, ew, eh };
}

function iou(a: ReturnType<typeof aabb>, b: ReturnType<typeof aabb>) {
  const ix = Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1));
  const iy = Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1));
  const inter = ix * iy;
  return inter / ((a.x2 - a.x1) * (a.y2 - a.y1) + (b.x2 - b.x1) * (b.y2 - b.y1) - inter);
}

/**
 * Decode raw YOLO OBB output laid out as [1, 4 + classes + 1, anchors]:
 * cx, cy, w, h, class scores…, angle.
 */
export function decodeOutput(
  data: Float32Array,
  dims: readonly number[],
  box: Letterbox,
  opts: { conf?: number; iou?: number } = {},
): Detection[] {
  const conf = opts.conf ?? 0.35;
  const iouThreshold = opts.iou ?? 0.45;
  const channels = dims[1];
  const anchors = dims[2];
  const classes = channels - 5;
  const candidates: (Detection & { box: ReturnType<typeof aabb> })[] = [];
  for (let i = 0; i < anchors; i++) {
    let best = -1;
    let bestScore = conf;
    for (let c = 0; c < classes; c++) {
      const v = data[(4 + c) * anchors + i];
      if (v > bestScore) {
        bestScore = v;
        best = c;
      }
    }
    if (best < 0) continue;
    const tile = MODEL_CLASSES[best];
    if (!tile) continue;
    const angle = data[(channels - 1) * anchors + i];
    const det = {
      tile,
      score: bestScore,
      cx: (data[i] - box.padX) / box.scale,
      cy: (data[anchors + i] - box.padY) / box.scale,
      w: data[2 * anchors + i] / box.scale,
      h: data[3 * anchors + i] / box.scale,
      angle,
      sideways: false,
    };
    const extent = aabb(det);
    det.sideways = extent.ew > extent.eh * 1.15;
    candidates.push({ ...det, box: extent });
  }
  candidates.sort((a, b) => b.score - a.score);
  const kept: typeof candidates = [];
  for (const c of candidates) {
    if (kept.every((k) => iou(k.box, c.box) < iouThreshold)) kept.push(c);
  }
  return kept.map((c) => ({
    tile: c.tile,
    score: c.score,
    cx: c.cx,
    cy: c.cy,
    w: c.w,
    h: c.h,
    angle: c.angle,
    sideways: c.sideways,
  }));
}

export function letterboxFor(width: number, height: number, size: number): Letterbox {
  const scale = Math.min(size / width, size / height);
  return {
    scale,
    padX: (size - Math.round(width * scale)) / 2,
    padY: (size - Math.round(height * scale)) / 2,
  };
}

/**
 * Share of red among the coloured "ink" pixels of a tile face.
 * A normal 5 has some red (萬 character / centre pip), a red five is almost all red.
 */
export function redInkRatio(rgba: Uint8ClampedArray): number {
  let ink = 0;
  let red = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i] / 255;
    const g = rgba[i + 1] / 255;
    const b = rgba[i + 2] / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max === 0 ? 0 : (max - min) / max;
    const isInk = max < 0.35 || sat > 0.35;
    if (!isInk) continue;
    ink++;
    if (max === r && sat > 0.35 && max > 0.25) {
      const hue = (((g - b) / (max - min || 1)) * 60 + 360) % 360;
      if (hue < 25 || hue > 335) red++;
    }
  }
  return ink === 0 ? 0 : red / ink;
}

export const RED_FIVE_THRESHOLD = 0.72;
