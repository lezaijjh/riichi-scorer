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
 * Keep the photographed hand and drop tiles from the rest of the table.
 * Close-up shots of one hand stay unchanged; overhead shots keep the nearest
 * coherent group, plus nearby melds of similar size.
 */
export function focusHandDetections(detections: Detection[]): Detection[] {
  if (detections.length <= 1) return detections;
  const items = detections.map((d) => {
    const box = aabb(d);
    return { d, box, size: Math.max(box.ew, box.eh) };
  });
  const parent = items.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];
      const gapX = Math.max(0, Math.max(a.box.x1, b.box.x1) - Math.min(a.box.x2, b.box.x2));
      const gapY = Math.max(0, Math.max(a.box.y1, b.box.y1) - Math.min(a.box.y2, b.box.y2));
      const avg = (a.size + b.size) / 2;
      const sizeRatio = Math.min(a.size, b.size) / Math.max(a.size, b.size);
      if (sizeRatio >= 0.7 && gapX <= avg * 1.15 && gapY <= avg * 0.9) parent[find(i)] = find(j);
    }
  }
  const clustered = new Map<number, typeof items>();
  items.forEach((item, i) => {
    const root = find(i);
    const list = clustered.get(root) ?? [];
    list.push(item);
    clustered.set(root, list);
  });
  const groups = [...clustered.values()];
  let merged = true;
  while (merged) {
    merged = false;
    merge: for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        const a = groups[i];
        const b = groups[j];
        const sizeA = a.reduce((s, x) => s + x.size, 0) / a.length;
        const sizeB = b.reduce((s, x) => s + x.size, 0) / b.length;
        const cyA = a.reduce((s, x) => s + x.d.cy, 0) / a.length;
        const cyB = b.reduce((s, x) => s + x.d.cy, 0) / b.length;
        const sizeRatio = Math.min(sizeA, sizeB) / Math.max(sizeA, sizeB);
        if (sizeRatio >= 0.78 && Math.abs(cyA - cyB) <= Math.max(sizeA, sizeB) * 0.55) {
          groups[i] = a.concat(b);
          groups.splice(j, 1);
          merged = true;
          break merge;
        }
      }
    }
  }
  const scored = groups.map((c) => {
    const size = c.reduce((s, x) => s + x.size, 0) / c.length;
    const cy = c.reduce((s, x) => s + x.d.cy, 0) / c.length;
    return { c, size, n: c.length, cy };
  });
  // Prefer the nearest group among tiles that are similarly large. A distant
  // river can outnumber a closer hand, especially when the hand is seen edge-on.
  const viable = scored.filter((g) => g.n >= 2);
  const pool = viable.length > 0 ? viable : scored;
  const maxSize = Math.max(...pool.map((g) => g.size));
  const best = [...pool]
    .filter((g) => g.size >= maxSize * 0.85)
    .sort((a, b) => b.cy - a.cy || b.n - a.n || b.size - a.size)[0];
  if (!best || best.n >= detections.length * 0.85) return detections;
  const kept = [best];
  for (const group of scored) {
    if (group === best) continue;
    if (group.n < 2 || group.size < best.size * 0.78) continue;
    const close = group.c.some((x) =>
      best.c.some((y) => Math.hypot(x.d.cx - y.d.cx, x.d.cy - y.d.cy) < best.size * 3.2),
    );
    if (close) kept.push(group);
  }
  const focused = kept.flatMap((g) => g.c.map((x) => x.d));
  if (focused.length >= 4) return focused;
  const focusedSize = focused.reduce((s, d) => s + Math.max(aabb(d).ew, aabb(d).eh), 0) / focused.length;
  const rest = detections.filter((d) => !focused.includes(d));
  const restSize = rest.length
    ? rest.reduce((s, d) => s + Math.max(aabb(d).ew, aabb(d).eh), 0) / rest.length
    : 0;
  if (focused.length >= 2 && rest.length > 0 && focusedSize >= restSize * 1.08) return focused;
  return detections;
}

/** Count round pips on a pin tile face. Returns null when the crop is unreadable. */
export function countPinPips(gray: Uint8ClampedArray | Uint8Array, width: number, height: number): number | null {
  if (width < 8 || height < 8) return null;
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) mask[i] = gray[i] < 95 ? 1 : 0;
  const seen = new Uint8Array(width * height);
  const area = width * height;
  let count = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const start = y * width + x;
      if (seen[start] || !mask[start]) continue;
      let n = 0;
      let minx = x;
      let maxx = x;
      let miny = y;
      let maxy = y;
      const stack = [start];
      seen[start] = 1;
      while (stack.length) {
        const p = stack.pop()!;
        n++;
        const px = p % width;
        const py = (p / width) | 0;
        minx = Math.min(minx, px);
        maxx = Math.max(maxx, px);
        miny = Math.min(miny, py);
        maxy = Math.max(maxy, py);
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const nx = px + dx;
          const ny = py + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const ni = ny * width + nx;
          if (!seen[ni] && mask[ni]) {
            seen[ni] = 1;
            stack.push(ni);
          }
        }
      }
      const aspect = (maxx - minx + 1) / Math.max(1, maxy - miny + 1);
      if (n >= area * 0.015 && n <= area * 0.16 && aspect > 0.55 && aspect < 1.7) count++;
    }
  }
  return count;
}

export function refinePinTile(tile: Tile, pipCount: number | null): Tile {
  if (pipCount !== 2 && pipCount !== 4) return tile;
  if (tile === "2p" || tile === "4p") return `${pipCount}p`;
  return tile;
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
