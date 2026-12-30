import type { Meld, Tile } from "@/lib/mahjong/types";
import { aabb, type Detection } from "./postprocess";

export interface GroupedHand {
  concealed: Tile[];
  winTile: Tile | null;
  melds: Meld[];
  notes: string[];
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

const shape = (t: Tile) => (t[0] === "0" ? `5${t[1]}` : t);

function classifyMeld(tiles: Tile[]): Meld | null {
  const shapes = tiles.map(shape);
  const same = shapes.every((s) => s === shapes[0]);
  if (tiles.length === 4 && same) return { type: "minkan", tiles };
  if (tiles.length === 3 && same) return { type: "pon", tiles };
  if (tiles.length === 3) {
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
  if (tiles.length === 2 && same) return { type: "ankan", tiles: [tiles[0], tiles[0], tiles[1], tiles[1]] };
  return null;
}

/**
 * Guess how a photo of a winning hand is laid out:
 * the longest run of touching tiles is the concealed hand, a lone tile right after it
 * is the winning tile, and other short groups are melds.
 */
export function groupDetections(detections: Detection[]): GroupedHand {
  const notes: string[] = [];
  if (detections.length === 0) return { concealed: [], winTile: null, melds: [], notes };

  const items = detections.map((d) => ({ d, box: aabb(d) }));
  const tileW = median(items.map((i) => Math.min(i.box.ew, i.box.eh)));
  const tileH = median(items.map((i) => Math.max(i.box.ew, i.box.eh)));

  // Rows: cluster by vertical centre.
  const byY = [...items].sort((a, b) => a.d.cy - b.d.cy);
  const rows: (typeof items)[] = [];
  for (const it of byY) {
    const row = rows.find((r) => Math.abs(median(r.map((x) => x.d.cy)) - it.d.cy) < tileH * 0.6);
    if (row) row.push(it);
    else rows.push([it]);
  }

  // Groups: split each row where the horizontal gap is clearly wider than the usual seam.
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

  for (const g of rest) {
    if (g === winCandidate && winTile) continue;
    const tiles = g.tiles.map((t) => t.d.tile);
    const meld = g.tiles.length >= 2 && g.tiles.length <= 4 ? classifyMeld(tiles) : null;
    if (meld) {
      melds.push(meld);
    } else {
      concealed.push(...tiles);
      notes.push(`有 ${tiles.length} 张牌无法判断归属，已放入手牌，请检查`);
    }
  }
  if (melds.some((m) => m.type === "ankan")) notes.push("根据两张同牌推测为暗杠，请确认");

  if (!winTile && concealed.length > 0) {
    winTile = concealed.pop()!;
    notes.push("未找到单独放置的和了牌，已默认最右边一张，请确认");
  }
  return { concealed, winTile, melds, notes };
}
