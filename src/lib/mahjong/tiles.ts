import type { Tile } from "./types";

/**
 * Tile index layout (34 kinds):
 *   0..8   = 1m..9m
 *   9..17  = 1p..9p
 *   18..26 = 1s..9s
 *   27..33 = 東 南 西 北 白 發 中
 */
export type Suit = "m" | "p" | "s" | "z";

export const SUITS: readonly Suit[] = ["m", "p", "s", "z"];

export interface ParsedTile {
  suit: Suit;
  /** 1..9 for number suits (red five → 5), 1..7 for honors. */
  num: number;
  red: boolean;
}

const TILE_RE = /^([0-9])([mpsz])$/;

export function parseTile(tile: Tile): ParsedTile | null {
  if (typeof tile !== "string") return null;
  const m = TILE_RE.exec(tile);
  if (!m) return null;
  const n = Number(m[1]);
  const suit = m[2] as Suit;
  if (suit === "z") {
    if (n < 1 || n > 7) return null;
    return { suit, num: n, red: false };
  }
  if (n === 0) return { suit, num: 5, red: true };
  return { suit, num: n, red: false };
}

export function isValidTile(tile: Tile): boolean {
  return parseTile(tile) !== null;
}

export function isRedFive(tile: Tile): boolean {
  return parseTile(tile)?.red ?? false;
}

/** "0m" → "5m"; other tiles unchanged. Throws on invalid input. */
export function normalizeTile(tile: Tile): Tile {
  const p = mustParse(tile);
  return `${p.num}${p.suit}`;
}

export function tileIndex(tile: Tile): number {
  const p = mustParse(tile);
  return SUITS.indexOf(p.suit) * 9 + p.num - 1;
}

export function indexToTile(index: number): Tile {
  if (!Number.isInteger(index) || index < 0 || index > 33) {
    throw new Error(`invalid tile index: ${index}`);
  }
  return `${(index % 9) + 1}${SUITS[Math.floor(index / 9)]}`;
}

function mustParse(tile: Tile): ParsedTile {
  const p = parseTile(tile);
  if (!p) throw new Error(`invalid tile: ${String(tile)}`);
  return p;
}

export const isHonorIndex = (i: number) => i >= 27;
export const isTerminalIndex = (i: number) => i < 27 && (i % 9 === 0 || i % 9 === 8);
export const isTerminalOrHonorIndex = (i: number) => isHonorIndex(i) || isTerminalIndex(i);
export const isSimpleIndex = (i: number) => !isTerminalOrHonorIndex(i);
export const isDragonIndex = (i: number) => i >= 31;
export const isWindIndex = (i: number) => i >= 27 && i <= 30;
export const suitOfIndex = (i: number): Suit => SUITS[Math.floor(i / 9)];

/**
 * Parse compact notation such as "123m456p0s77z" or "1m 2m 3m".
 * Digits accumulate until a suit letter. Throws on malformed input.
 */
export function parseTiles(str: string): Tile[] {
  const out: Tile[] = [];
  let pending: string[] = [];
  for (const ch of str.replace(/\s+/g, "")) {
    if (/[0-9]/.test(ch)) {
      pending.push(ch);
    } else if (/[mpsz]/.test(ch)) {
      if (pending.length === 0) throw new Error(`suit "${ch}" without digits in "${str}"`);
      for (const d of pending) {
        const t = `${d}${ch}`;
        if (!isValidTile(t)) throw new Error(`invalid tile "${t}" in "${str}"`);
        out.push(t);
      }
      pending = [];
    } else {
      throw new Error(`unexpected character "${ch}" in "${str}"`);
    }
  }
  if (pending.length) throw new Error(`trailing digits without suit in "${str}"`);
  return out;
}

/** Sort key: suit order m,p,s,z then number; red five sorts right before normal five. */
function sortKey(tile: Tile): number {
  const p = mustParse(tile);
  return SUITS.indexOf(p.suit) * 100 + p.num * 10 + (p.red ? 0 : 1);
}

export function compareTiles(a: Tile, b: Tile): number {
  return sortKey(a) - sortKey(b);
}

export function sortTiles(tiles: readonly Tile[]): Tile[] {
  return [...tiles].sort(compareTiles);
}

/** Inverse of parseTiles: ["1m","2m","0p"] → "12m0p" (input is sorted first). */
export function formatTiles(tiles: readonly Tile[], sort = true): string {
  const list = sort ? sortTiles(tiles) : [...tiles];
  let out = "";
  let digits = "";
  let suit = "";
  for (const t of list) {
    const s = t[1];
    if (s !== suit && digits) {
      out += digits + suit;
      digits = "";
    }
    suit = s;
    digits += t[0];
  }
  if (digits) out += digits + suit;
  return out;
}

const NUM_KANJI = ["一", "二", "三", "四", "五", "六", "七", "八", "九"];
const SUIT_KANJI: Record<Exclude<Suit, "z">, string> = { m: "萬", p: "筒", s: "索" };
const HONOR_NAMES = ["東", "南", "西", "北", "白", "發", "中"];

/** "1m" → "一萬", "0p" → "赤五筒", "1z" → "東". */
export function tileLabel(tile: Tile): string {
  const p = mustParse(tile);
  if (p.suit === "z") return HONOR_NAMES[p.num - 1];
  return `${p.red ? "赤" : ""}${NUM_KANJI[p.num - 1]}${SUIT_KANJI[p.suit]}`;
}

export const WIND_NAMES = ["東", "南", "西", "北"] as const;

/** Wind 1..4 → "東".."北". */
export function windLabel(wind: number): string {
  return WIND_NAMES[wind - 1] ?? "?";
}

/**
 * Tile index of the dora indicated by `indicator`.
 * Number suits wrap 9→1; winds 東→南→西→北→東; dragons 白→發→中→白.
 * In 3-player (sanma) 2m–8m are removed, so the 1m indicator points to 9m and 9m to 1m.
 */
export function doraIndexFromIndicator(indicator: Tile, playerCount: 3 | 4 = 4): number {
  const i = tileIndex(indicator);
  if (i < 27) {
    const base = i - (i % 9);
    const n = i % 9;
    if (playerCount === 3 && base === 0) return n === 0 ? 8 : 0;
    return base + ((n + 1) % 9);
  }
  if (i <= 30) return 27 + ((i - 27 + 1) % 4);
  return 31 + ((i - 31 + 1) % 3);
}

export function doraFromIndicator(indicator: Tile, playerCount: 3 | 4 = 4): Tile {
  return indexToTile(doraIndexFromIndicator(indicator, playerCount));
}

/** 34-length count array (red fives counted as fives). */
export function toCounts(tiles: readonly Tile[]): number[] {
  const counts = new Array<number>(34).fill(0);
  for (const t of tiles) counts[tileIndex(t)]++;
  return counts;
}
