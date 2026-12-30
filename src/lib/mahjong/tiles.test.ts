import { describe, expect, it } from "vitest";
import {
  compareTiles,
  doraFromIndicator,
  formatTiles,
  indexToTile,
  isRedFive,
  normalizeTile,
  parseTile,
  parseTiles,
  sortTiles,
  tileIndex,
  tileLabel,
  toCounts,
  windLabel,
} from "./tiles";

describe("parseTile / tileIndex", () => {
  it("parses number tiles, red fives and honors", () => {
    expect(parseTile("1m")).toEqual({ suit: "m", num: 1, red: false });
    expect(parseTile("0p")).toEqual({ suit: "p", num: 5, red: true });
    expect(parseTile("7z")).toEqual({ suit: "z", num: 7, red: false });
  });

  it("rejects invalid tiles", () => {
    for (const t of ["0z", "8z", "10m", "m1", "", "5x"]) expect(parseTile(t)).toBeNull();
  });

  it("maps to 0..33 indices", () => {
    expect(tileIndex("1m")).toBe(0);
    expect(tileIndex("9m")).toBe(8);
    expect(tileIndex("1p")).toBe(9);
    expect(tileIndex("0s")).toBe(22);
    expect(tileIndex("5s")).toBe(22);
    expect(tileIndex("1z")).toBe(27);
    expect(tileIndex("7z")).toBe(33);
    for (let i = 0; i < 34; i++) expect(tileIndex(indexToTile(i))).toBe(i);
  });

  it("normalizes red fives", () => {
    expect(normalizeTile("0m")).toBe("5m");
    expect(normalizeTile("3z")).toBe("3z");
    expect(isRedFive("0s")).toBe(true);
    expect(isRedFive("5s")).toBe(false);
  });
});

describe("parseTiles / formatTiles", () => {
  it("parses compact notation", () => {
    expect(parseTiles("123m456p0s")).toEqual(["1m", "2m", "3m", "4p", "5p", "6p", "0s"]);
    expect(parseTiles("11z 2z")).toEqual(["1z", "1z", "2z"]);
  });

  it("throws on malformed input", () => {
    expect(() => parseTiles("123")).toThrow();
    expect(() => parseTiles("m")).toThrow();
    expect(() => parseTiles("8z")).toThrow();
    expect(() => parseTiles("12x")).toThrow();
  });

  it("round-trips through formatTiles", () => {
    expect(formatTiles(parseTiles("1z9m05p1m"))).toBe("19m05p1z");
  });
});

describe("sorting", () => {
  it("orders m < p < s < z and red five before five", () => {
    expect(sortTiles(["1z", "5p", "0p", "9m", "1s"])).toEqual(["9m", "0p", "5p", "1s", "1z"]);
    expect(compareTiles("0m", "5m")).toBeLessThan(0);
  });
});

describe("tileLabel", () => {
  it("returns Chinese/Japanese labels", () => {
    expect(tileLabel("1m")).toBe("一萬");
    expect(tileLabel("0p")).toBe("赤五筒");
    expect(tileLabel("9s")).toBe("九索");
    expect(tileLabel("1z")).toBe("東");
    expect(tileLabel("5z")).toBe("白");
    expect(tileLabel("6z")).toBe("發");
    expect(tileLabel("7z")).toBe("中");
    expect(windLabel(4)).toBe("北");
  });
});

describe("doraFromIndicator", () => {
  it("wraps number suits", () => {
    expect(doraFromIndicator("1m")).toBe("2m");
    expect(doraFromIndicator("9p")).toBe("1p");
    expect(doraFromIndicator("0s")).toBe("6s");
  });

  it("cycles winds and dragons", () => {
    expect(doraFromIndicator("1z")).toBe("2z");
    expect(doraFromIndicator("4z")).toBe("1z");
    expect(doraFromIndicator("5z")).toBe("6z");
    expect(doraFromIndicator("7z")).toBe("5z");
  });

  it("applies the 3-player manzu rule", () => {
    expect(doraFromIndicator("1m", 3)).toBe("9m");
    expect(doraFromIndicator("9m", 3)).toBe("1m");
    expect(doraFromIndicator("9p", 3)).toBe("1p");
    expect(doraFromIndicator("4z", 3)).toBe("1z");
  });
});

it("toCounts counts red fives as fives", () => {
  const c = toCounts(parseTiles("055m"));
  expect(c[4]).toBe(3);
});
