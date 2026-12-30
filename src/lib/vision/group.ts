import type { Meld, Tile } from "@/lib/mahjong/types";
import { aabb, type Detection } from "./postprocess";

export interface GroupedHand {
  concealed: Tile[];
  winTile: Tile | null;
  melds: Meld[];
  notes: string[];
  /** True when tiles were dumped in reading order because the layout was unclear. */
  layoutUncertain: boolean;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

const shape = (t: Tile) => (t[0] === "0" ? `5${t[1]}` : t);

function classifyMeld(tiles: Tile[], sideways: boolean[]): Meld | null {
  const shapes = tiles.map(shape);
  const same = shapes.every((s) => s === shapes[0]);
  // A called tile is turned sideways; require that cue so a neat row of the hand
  // is not mistaken for a row of melds.
  const called = sideways.some(Boolean);
  if (tiles.length === 4 && same && called) return { type: "minkan", tiles };
  if (tiles.length === 3 && same && called) return { type: "pon", tiles };
  if (tiles.length === 3 && called) {
    const suit = shapes[0][1];
    if (suit !== "z" && shapes.every((s) => s[1] === suit)) {
      const nums = shapes.map((s) => Number(s[0])).sort((a, b) => a - b);
      if (nums[1] === nums[0] + 1 && nums[2] === nums[1] + 1) {
        const ordered = [...tiles].sort((a, b) => Number(shape(a)[0]) - Number(shape(b)[0]));
        return { type: "chi", tiles: ordered };
      }
    }
  }
  // A closed kan shows two faces between two face-down tiles the model does not see.
  if (tiles.length === 2 && same && called) {
    return { type: "ankan", tiles: [tiles[0], tiles[0], tiles[1], tiles[1]] };
  }
  return null;
}

function readingOrder(detections: Detection[]): Detection[] {
  if (detections.length === 0) return [];
  const items = detections.map((d) => ({ d, box: aabb(d) }));
  const tileH = median(items.map((i) => Math.max(i.box.ew, i.box.eh)));
  const byY = [...items].sort((a, b) => a.d.cy - b.d.cy);
  const rows: (typeof items)[] = [];
  for (const it of byY) {
    const row = rows.find((r) => Math.abs(median(r.map((x) => x.d.cy)) - it.d.cy) < tileH * 0.6);
    if (row) row.push(it);
    else rows.push([it]);
  }
  return rows.flatMap((row) => [...row].sort((a, b) => a.d.cx - b.d.cx).map((x) => x.d));
}

/**
 * Guess how a photo of a winning hand is laid out:
 * the longest run of touching tiles is the concealed hand, a lone tile right after it
 * is the winning tile, and a separated group that contains a sideways tile is a meld.
 * When the photo is not laid out that way, every tile goes into the hand in reading order
 * so the player can rearrange it.
 */
export function groupDetections(detections: Detection[]): GroupedHand {
  const notes: string[] = [];
  if (detections.length === 0) return { concealed: [], winTile: null, melds: [], notes, layoutUncertain: false };

  const items = detections.map((d) => ({ d, box: aabb(d) }));
  const tileW = median(items.map((i) => Math.min(i.box.ew, i.box.eh)));
  const tileH = median(items.map((i) => Math.max(i.box.ew, i.box.eh)));

  const byY = [...items].sort((a, b) => a.d.cy - b.d.cy);
  const rows: (typeof items)[] = [];
  for (const it of byY) {
    const row = rows.find((r) => Math.abs(median(r.map((x) => x.d.cy)) - it.d.cy) < tileH * 0.6);
    if (row) row.push(it);
    else rows.push([it]);
  }

  type Group = { tiles: typeof items; row: number; x1: number; x2: number };
  const groups: Group[] = [];
  rows.forEach((row, rowIndex) => {
    const sorted = [...row].sort((a, b) => a.box.x1 - b.box.x1);
    let current: Group | null = null;
    for (const it of sorted) {
      if (current && it.box.x1 - current.x2 < tileW * 0.35) {
        current.tiles.push(it);
        current.x2 = Math.max(current.x2, it.box.x2);
      } else {
        current = { tiles: [it], row: rowIndex, x1: it.box.x1, x2: it.box.x2 };
        groups.push(current);
      }
    }
  });

  const main = groups.reduce((a, b) => (b.tiles.length > a.tiles.length ? b : a));
  const fallback = () => {
    const ordered = readingOrder(detections);
    const winTile = ordered.length > 0 ? ordered[ordered.length - 1].tile : null;
    const concealed = ordered.slice(0, -1).map((d) => d.tile);
    return {
      concealed,
      winTile,
      melds: [] as Meld[],
      notes: [
        "未能区分手牌、和了牌和副露，已按顺序填入，请逐张核对。请删改，并自行标出副露与和了牌。",
      ],
      layoutUncertain: true,
    };
  };

  // A real concealed hand is one long touching run. Short fragments mean the photo is messy.
  if (main.tiles.length < 4) return fallback();

  const concealed = main.tiles.map((t) => t.d.tile);
  let winTile: Tile | null = null;
  const melds: Meld[] = [];

  const rest = groups.filter((g) => g !== main);
  const winCandidate = rest
    .filter((g) => g.row === main.row && g.tiles.length === 1 && g.x1 > main.x2)
    .sort((a, b) => a.x1 - b.x1)[0];
  if (winCandidate && winCandidate.x1 - main.x2 < tileW * 2.5) {
    winTile = winCandidate.tiles[0].d.tile;
  }

  let uncertain = false;
  for (const g of rest) {
    if (g === winCandidate && winTile) continue;
    const tiles = g.tiles.map((t) => t.d.tile);
    const meld =
      g.tiles.length >= 2 && g.tiles.length <= 4
        ? classifyMeld(
            tiles,
            g.tiles.map((t) => t.d.sideways),
          )
        : null;
    if (meld) melds.push(meld);
    else {
      concealed.push(...tiles);
      uncertain = true;
    }
  }
  if (uncertain) return fallback();
  if (melds.some((m) => m.type === "ankan")) notes.push("根据两张同牌推测为暗杠，请确认");

  const total = concealed.length + (winTile ? 1 : 0) + melds.length * 3;
  if (total !== 14) return fallback();

  if (!winTile && concealed.length > 0) {
    winTile = concealed.pop()!;
    notes.push("未找到单独放置的和了牌，已默认手牌最右边一张，请确认");
  }
  return { concealed, winTile, melds, notes, layoutUncertain: false };
}
