import { describe, expect, it } from "vitest";
import { groupDetections } from "./group";
import type { Detection } from "./postprocess";

const W = 60;
const H = 80;
const tile = (t: string, x: number, y = 100, sideways = false): Detection => ({
  tile: t,
  score: 0.9,
  cx: x,
  cy: y,
  w: sideways ? H : W,
  h: sideways ? W : H,
  angle: 0,
  sideways,
});

/** Lays tiles out left to right, touching, starting at x. */
const row = (tiles: string[], x: number, y = 100) => tiles.map((t, i) => tile(t, x + i * (W + 2), y));

describe("groupDetections", () => {
  it("reads a closed hand with a separated winning tile", () => {
    const hand = row(["1m", "2m", "3m", "4p", "5p", "6p", "7s", "8s", "9s", "2z", "2z", "3m", "4m"], 0);
    const win = tile("5m", 13 * (W + 2) + 40);
    const g = groupDetections([win, ...hand.reverse()]);
    expect(g.concealed).toEqual(["1m", "2m", "3m", "4p", "5p", "6p", "7s", "8s", "9s", "2z", "2z", "3m", "4m"]);
    expect(g.winTile).toBe("5m");
    expect(g.melds).toEqual([]);
  });

  it("detects melds placed apart from the hand", () => {
    const hand = row(["1m", "2m", "3m", "4p", "5p", "6p", "7s"], 0);
    const win = tile("7s", 7 * (W + 2) + 40);
    const sidewaysRow = (tiles: string[], x: number) =>
      tiles.map((t, i) => tile(t, x + i * (H + 2), 100, true));
    const pon = sidewaysRow(["5z", "5z", "5z"], 900);
    const chi = sidewaysRow(["3s", "1s", "2s"], 1200);
    const g = groupDetections([...hand, win, ...pon, ...chi]);
    expect(g.winTile).toBe("7s");
    expect(g.melds).toEqual([
      { type: "pon", tiles: ["5z", "5z", "5z"] },
      { type: "chi", tiles: ["1s", "2s", "3s"] },
    ]);
  });

  it("defaults the winning tile to the rightmost tile when none is separated", () => {
    const tiles = ["1m", "2m", "3m", "4p", "5p", "6p", "2s", "3s", "4s", "6s", "6s", "7s", "8s", "9s"];
    const g = groupDetections(row(tiles, 0));
    expect(g.winTile).toBe("9s");
    expect(g.concealed).toEqual(tiles.slice(0, 13));
    expect(g.melds).toEqual([]);
    expect(g.notes.length).toBe(1);
  });

  it("does not invent melds when the tiles are scattered across rows", () => {
    const g = groupDetections([
      ...row(["7p", "8p", "9p"], 400, 40),
      ...row(["5m", "6m", "7m", "7z", "7z"], 0, 140),
      ...row(["1m", "2m", "3m"], 80, 260),
    ]);
    expect(g.melds).toEqual([]);
    expect(g.concealed.length + (g.winTile ? 1 : 0)).toBe(11);
    expect(g.notes[0]).toContain("请删改");
  });
});
