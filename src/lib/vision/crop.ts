/** Normalized crop rectangle in 0–1 image coordinates. */
export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const FULL_CROP: CropRect = { x: 0, y: 0, w: 1, h: 1 };

/** Smallest selectable side, as a fraction of the image. */
export const MIN_CROP_SIZE = 0.04;

export type CropHandle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

export function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

export function normalizeCrop(rect: CropRect, minSize = MIN_CROP_SIZE): CropRect {
  let x1 = clamp01(Math.min(rect.x, rect.x + rect.w));
  let y1 = clamp01(Math.min(rect.y, rect.y + rect.h));
  let x2 = clamp01(Math.max(rect.x, rect.x + rect.w));
  let y2 = clamp01(Math.max(rect.y, rect.y + rect.h));

  if (x2 - x1 < minSize) {
    const mid = (x1 + x2) / 2;
    x1 = clamp01(mid - minSize / 2);
    x2 = clamp01(x1 + minSize);
    if (x2 - x1 < minSize) x1 = Math.max(0, x2 - minSize);
  }
  if (y2 - y1 < minSize) {
    const mid = (y1 + y2) / 2;
    y1 = clamp01(mid - minSize / 2);
    y2 = clamp01(y1 + minSize);
    if (y2 - y1 < minSize) y1 = Math.max(0, y2 - minSize);
  }

  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

export function isFullCrop(rect: CropRect, eps = 0.008): boolean {
  const n = normalizeCrop(rect, 0);
  return n.x <= eps && n.y <= eps && n.x + n.w >= 1 - eps && n.y + n.h >= 1 - eps;
}

export function cropToPixels(rect: CropRect, width: number, height: number) {
  const n = normalizeCrop(rect, 1 / Math.max(width, height, 1));
  const x = Math.max(0, Math.min(width - 1, Math.round(n.x * width)));
  const y = Math.max(0, Math.min(height - 1, Math.round(n.y * height)));
  const x2 = Math.max(x + 1, Math.min(width, Math.round((n.x + n.w) * width)));
  const y2 = Math.max(y + 1, Math.min(height, Math.round((n.y + n.h) * height)));
  return { x, y, w: x2 - x, h: y2 - y };
}

export function moveCrop(rect: CropRect, dx: number, dy: number): CropRect {
  const n = normalizeCrop(rect);
  return {
    ...n,
    x: Math.min(1 - n.w, Math.max(0, n.x + dx)),
    y: Math.min(1 - n.h, Math.max(0, n.y + dy)),
  };
}

export function resizeCrop(rect: CropRect, handle: CropHandle, px: number, py: number, minSize = MIN_CROP_SIZE): CropRect {
  let x1 = rect.x;
  let y1 = rect.y;
  let x2 = rect.x + rect.w;
  let y2 = rect.y + rect.h;
  if (handle.includes("w")) x1 = px;
  if (handle.includes("e")) x2 = px;
  if (handle.includes("n")) y1 = py;
  if (handle.includes("s")) y2 = py;
  return normalizeCrop({ x: x1, y: y1, w: x2 - x1, h: y2 - y1 }, minSize);
}

export function rectFromPoints(x1: number, y1: number, x2: number, y2: number): CropRect {
  return normalizeCrop({ x: x1, y: y1, w: x2 - x1, h: y2 - y1 });
}

export type CropPointerMode = "draw" | "move" | "resize";

/**
 * Decide how a pointer-down should edit the crop.
 * A full-image box always starts a new draw: on a phone the edge handles sit
 * on the photo border, and a 22px hit target otherwise steals the first drag
 * that is meant to isolate the hand.
 */
export function cropPointerMode(full: boolean, handle: CropHandle | null, inside: boolean): CropPointerMode {
  if (!full && handle) return "resize";
  if (!full && inside) return "move";
  return "draw";
}

export function cropCanvas(source: HTMLCanvasElement, rect: CropRect): HTMLCanvasElement {
  if (isFullCrop(rect)) return source;
  const { x, y, w, h } = cropToPixels(rect, source.width, source.height);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(source, x, y, w, h, 0, 0, w, h);
  return canvas;
}
