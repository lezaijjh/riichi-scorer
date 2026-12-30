import { describe, expect, it } from "vitest";
import { countPinPips, focusHandDetections, refinePinTile } from "./postprocess";
import type { Detection } from "./postprocess";

const tile = (t: string, x: number, y: number, size: number): Detection => ({
  tile: t,
  score: 0.9,
  cx: x,
  cy: y,
  w: size * 0.75,
  h: size,
  angle: 0,
  sideways: false,
});

describe("focusHandDetections", () => {
  it("keeps a close-up hand unchanged", () => {
    const hand = ["1m", "2m", "3m", "4m", "5m", "6m", "7m"].map((t, i) => tile(t, 40 + i * 50, 80, 60));
    expect(focusHandDetections(hand)).toHaveLength(7);
  });

  it("drops smaller tiles from the rest of the table", () => {
    const hand = ["1m", "2m", "3m", "4m", "5m", "6m", "7m", "8m", "9m"].map((t, i) => tile(t, 40 + i * 70, 300, 64));
    const clutter = ["1p", "2p", "3p", "4p", "5p", "6p", "7p", "8p"].map((t, i) => tile(t, 80 + i * 36, 80, 28));
    const focused = focusHandDetections([...hand, ...clutter]);
    expect(focused.map((d) => d.tile).sort()).toEqual(hand.map((d) => d.tile).sort());
  });

  it("keeps a nearer larger hand even when a distant river has more tiles", () => {
    const hand = ["4m", "6m", "8m"].map((t, i) => tile(t, 80 + i * 90, 420, 120));
    const river = Array.from({ length: 18 }, (_, i) => tile(`${(i % 9) + 1}p`, 40 + (i % 6) * 70, 40 + Math.floor(i / 6) * 70, 90));
    const focused = focusHandDetections([...hand, ...river]);
    expect(focused.map((d) => d.tile).sort()).toEqual(hand.map((d) => d.tile).sort());
  });

  it("keeps a nearby meld of similar size", () => {
    const hand = ["1m", "2m", "3m", "4m", "5m", "6m", "7m"].map((t, i) => tile(t, 40 + i * 50, 220, 60));
    const meld = ["5p", "5p", "5p"].map((t, i) => tile(t, 420 + i * 48, 220, 58));
    const focused = focusHandDetections([...hand, ...meld]);
    expect(focused).toHaveLength(10);
  });
});

describe("refinePinTile", () => {
  it("corrects 2-pin and 4-pin only when the pip count is unambiguous", () => {
    expect(refinePinTile("2p", 4)).toBe("4p");
    expect(refinePinTile("4p", 2)).toBe("2p");
    expect(refinePinTile("2p", 2)).toBe("2p");
    expect(refinePinTile("3p", 4)).toBe("3p");
    expect(refinePinTile("2p", null)).toBe("2p");
  });

  it("counts four separated pips", () => {
    const w = 60;
    const h = 80;
    const gray = new Uint8Array(w * h).fill(220);
    const stamp = (cx: number, cy: number) => {
      for (let y = cy - 6; y <= cy + 6; y++) {
        for (let x = cx - 6; x <= cx + 6; x++) {
          if ((x - cx) ** 2 + (y - cy) ** 2 <= 36) gray[y * w + x] = 20;
        }
      }
    };
    stamp(20, 24);
    stamp(40, 24);
    stamp(20, 56);
    stamp(40, 56);
    expect(countPinPips(gray, w, h)).toBe(4);
  });
});
