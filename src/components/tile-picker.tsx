"use client";

import { normalizeTile } from "@/lib/mahjong/tiles";
import type { Tile as TileId } from "@/lib/mahjong/types";
import { cn } from "@/lib/utils";
import { Tile } from "./tile";

const ROWS: TileId[][] = [
  ["1m", "2m", "3m", "4m", "5m", "0m", "6m", "7m", "8m", "9m"],
  ["1p", "2p", "3p", "4p", "5p", "0p", "6p", "7p", "8p", "9p"],
  ["1s", "2s", "3s", "4s", "5s", "0s", "6s", "7s", "8s", "9s"],
  ["1z", "2z", "3z", "4z", "5z", "6z", "7z"],
];

/** Copies still available of each tile shape, given the tiles already placed. */
export function remainingCounts(used: TileId[]): Map<TileId, number> {
  const counts = new Map<TileId, number>();
  for (const t of used) {
    const shape = normalizeTile(t);
    counts.set(shape, (counts.get(shape) ?? 0) + 1);
    if (t[0] === "0") counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  return counts;
}

export function TilePicker({
  used,
  onPick,
  playerCount = 4,
  akaDora = true,
  disabled = false,
}: {
  used: TileId[];
  onPick: (tile: TileId) => void;
  playerCount?: 3 | 4;
  akaDora?: boolean;
  disabled?: boolean;
}) {
  const counts = remainingCounts(used);
  return (
    <div className="space-y-1.5">
      {ROWS.map((row, r) => (
        <div key={r} className="flex flex-wrap gap-1">
          {row
            .filter((t) => akaDora || t[0] !== "0")
            .map((t) => {
              const sanmaGap = playerCount === 3 && t[1] === "m" && !["1m", "9m"].includes(t);
              const shapeUsed = counts.get(normalizeTile(t)) ?? 0;
              const exhausted = t[0] === "0" ? (counts.get(t) ?? 0) >= 1 || shapeUsed >= 4 : shapeUsed >= 4;
              if (sanmaGap) return null;
              const off = disabled || exhausted;
              return (
                <button
                  key={t}
                  type="button"
                  disabled={off}
                  onClick={() => onPick(t)}
                  className={cn(
                    "rounded-md transition active:translate-y-px focus-visible:outline-2 focus-visible:outline-ring",
                    off ? "cursor-not-allowed" : "hover:-translate-y-0.5",
                  )}
                  aria-label={`添加 ${t}`}
                >
                  <Tile tile={t} size="sm" dim={off} />
                </button>
              );
            })}
        </div>
      ))}
    </div>
  );
}
