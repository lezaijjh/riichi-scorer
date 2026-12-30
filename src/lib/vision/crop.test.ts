import { describe, expect, it } from "vitest";
import {
  FULL_CROP,
  cropPointerMode,
  cropToPixels,
  isFullCrop,
  moveCrop,
  normalizeCrop,
  rectFromPoints,
  resizeCrop,
} from "./crop";

describe("normalizeCrop", () => {
  it("orders inverted drags and keeps the box inside the image", () => {
    const inverted = normalizeCrop({ x: 0.8, y: 0.7, w: -0.5, h: -0.4 });
    expect(inverted.x).toBeCloseTo(0.3);
    expect(inverted.y).toBeCloseTo(0.3);
    expect(inverted.w).toBeCloseTo(0.5);
    expect(inverted.h).toBeCloseTo(0.4);
    const clamped = normalizeCrop({ x: -0.2, y: 1.2, w: 0.5, h: -0.4 });
    expect(clamped.x).toBeCloseTo(0);
    expect(clamped.y).toBeCloseTo(0.8);
  });

  it("enforces a minimum size", () => {
    const tiny = normalizeCrop({ x: 0.5, y: 0.5, w: 0.001, h: 0.001 });
    expect(tiny.w).toBeGreaterThanOrEqual(0.04);
    expect(tiny.h).toBeGreaterThanOrEqual(0.04);
  });
});

describe("isFullCrop", () => {
  it("treats the default box as the whole image", () => {
    expect(isFullCrop(FULL_CROP)).toBe(true);
    expect(isFullCrop({ x: 0.002, y: 0.001, w: 0.997, h: 0.998 })).toBe(true);
    expect(isFullCrop({ x: 0.1, y: 0, w: 0.9, h: 1 })).toBe(false);
  });
});

describe("cropToPixels", () => {
  it("maps a normalized box onto canvas pixels", () => {
    expect(cropToPixels({ x: 0.25, y: 0.5, w: 0.5, h: 0.25 }, 200, 100)).toEqual({
      x: 50,
      y: 50,
      w: 100,
      h: 25,
    });
  });

  it("keeps a full-image crop covering every pixel", () => {
    expect(cropToPixels(FULL_CROP, 1280, 963)).toEqual({ x: 0, y: 0, w: 1280, h: 963 });
  });
});

describe("moveCrop and resizeCrop", () => {
  it("moves without leaving the image", () => {
    expect(moveCrop({ x: 0.2, y: 0.2, w: 0.3, h: 0.3 }, 0.8, -0.5)).toEqual({
      x: 0.7,
      y: 0,
      w: 0.3,
      h: 0.3,
    });
  });

  it("resizes from a corner", () => {
    const next = resizeCrop({ x: 0.2, y: 0.2, w: 0.4, h: 0.4 }, "se", 0.9, 0.8);
    expect(next.x).toBeCloseTo(0.2);
    expect(next.y).toBeCloseTo(0.2);
    expect(next.w).toBeCloseTo(0.7);
    expect(next.h).toBeCloseTo(0.6);
  });

  it("builds a box from two drag points", () => {
    const box = rectFromPoints(0.7, 0.6, 0.2, 0.1);
    expect(box.x).toBeCloseTo(0.2);
    expect(box.y).toBeCloseTo(0.1);
    expect(box.w).toBeCloseTo(0.5);
    expect(box.h).toBeCloseTo(0.5);
  });
});

describe("cropPointerMode", () => {
  it("draws a new box on a full-image crop even when a handle is under the pointer", () => {
    expect(cropPointerMode(true, "w", true)).toBe("draw");
    expect(cropPointerMode(true, "se", true)).toBe("draw");
    expect(cropPointerMode(true, null, true)).toBe("draw");
  });

  it("resizes from a handle and moves from inside after the box is partial", () => {
    expect(cropPointerMode(false, "se", false)).toBe("resize");
    expect(cropPointerMode(false, null, true)).toBe("move");
    expect(cropPointerMode(false, null, false)).toBe("draw");
  });
});
