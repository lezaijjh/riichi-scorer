"use client";

import { Eraser, Trash2, Trophy, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { compareTiles, normalizeTile } from "@/lib/mahjong/tiles";
import type { Meld, MeldType, Tile as TileId } from "@/lib/mahjong/types";
import { preloadDetector } from "@/lib/vision/detector";
import { cn } from "@/lib/utils";
import { PhotoCapture } from "./photo-capture";
import { Tile } from "./tile";
import { remainingCounts, TilePicker } from "./tile-picker";

export interface HandDraft {
  concealed: TileId[];
  winTile: TileId | null;
  melds: Meld[];
  dora: TileId[];
  ura: TileId[];
}

export const EMPTY_DRAFT: HandDraft = { concealed: [], winTile: null, melds: [], dora: [], ura: [] };

type Target = "hand" | MeldType | "dora" | "ura";

const TARGETS: { id: Target; label: string }[] = [
  { id: "hand", label: "手牌" },
  { id: "chi", label: "吃" },
  { id: "pon", label: "碰" },
  { id: "minkan", label: "明杠" },
  { id: "ankan", label: "暗杠" },
  { id: "dora", label: "宝牌指示" },
  { id: "ura", label: "里宝指示" },
];

export const MELD_LABEL: Record<MeldType, string> = { chi: "吃", pon: "碰", minkan: "明杠", ankan: "暗杠" };

function handTiles(d: HandDraft) {
  return [...d.concealed, ...(d.winTile ? [d.winTile] : []), ...d.melds.flatMap((m) => m.tiles)];
}

function meldFrom(type: MeldType, tile: TileId): Meld | string {
  const shape = normalizeTile(tile);
  const suit = shape[1];
  const n = Number(shape[0]);
  if (type === "chi") {
    if (suit === "z") return "字牌不能吃";
    if (n > 7) return "吃请选顺子中最小的一张（1–7）";
    const tiles = [0, 1, 2].map((k) => (tile[0] === "0" && k === 0 ? tile : `${n + k}${suit}`));
    return { type, tiles };
  }
  const count = type === "pon" ? 3 : 4;
  const tiles = Array.from({ length: count }, (_, k) => (k === 0 ? tile : shape));
  return { type, tiles };
}

export function HandEditor({
  value,
  onChange,
  playerCount = 4,
  akaDora = true,
  showUra = true,
}: {
  value: HandDraft;
  onChange: (next: HandDraft) => void;
  playerCount?: 3 | 4;
  akaDora?: boolean;
  showUra?: boolean;
}) {
  const [target, setTarget] = useState<Target>("hand");
  const [selected, setSelected] = useState<number | "win" | null>(null);

  useEffect(() => {
    preloadDetector();
  }, []);

  const needConcealed = 13 - value.melds.length * 3;
  const allTiles = handTiles(value);
  const used = [...allTiles, ...value.dora, ...value.ura];
  const counts = remainingCounts(used);

  function pick(tile: TileId) {
    setSelected(null);
    if (target === "dora" || target === "ura") {
      const list = value[target];
      if (list.length >= 5) return toast.warning("指示牌最多 5 张");
      return onChange({ ...value, [target]: [...list, tile] });
    }
    if (target === "hand") {
      if (value.concealed.length < needConcealed) {
        return onChange({ ...value, concealed: [...value.concealed, tile] });
      }
      if (!value.winTile) return onChange({ ...value, winTile: tile });
      return toast.warning("手牌已满 14 张，点选某张牌可删除");
    }
    const meld = meldFrom(target, tile);
    if (typeof meld === "string") return toast.warning(meld);
    if (value.melds.length >= 4) return toast.warning("最多 4 组副露");
    for (const t of meld.tiles) {
      const shape = normalizeTile(t);
      const already = counts.get(shape) ?? 0;
      const inMeld = meld.tiles.filter((x) => normalizeTile(x) === shape).length;
      if (already + inMeld > 4) return toast.warning("这张牌已经用完了");
    }
    const melds = [...value.melds, meld];
    const room = 13 - melds.length * 3;
    const concealed = value.concealed.slice(0, Math.max(0, room));
    if (concealed.length < value.concealed.length) {
      toast.info("手牌数超出，已移除最后几张");
    }
    onChange({ ...value, melds, concealed });
  }

  function removeSelected() {
    if (selected === null) return;
    if (selected === "win") onChange({ ...value, winTile: null });
    else onChange({ ...value, concealed: value.concealed.filter((_, i) => i !== selected) });
    setSelected(null);
  }

  function makeWinTile() {
    if (typeof selected !== "number") return;
    const tile = value.concealed[selected];
    const concealed = value.concealed.filter((_, i) => i !== selected);
    if (value.winTile) concealed.push(value.winTile);
    onChange({ ...value, concealed, winTile: tile });
    setSelected(null);
  }

  const sortedIdx = value.concealed
    .map((t, i) => ({ t, i }))
    .sort((a, b) => compareTiles(a.t, b.t) || a.i - b.i);

  const total = value.concealed.length + (value.winTile ? 1 : 0) + value.melds.length * 3;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <PhotoCapture
          label="拍照识别手牌"
          onResult={({ grouped }) => {
            const melds = grouped.melds.slice(0, 4);
            const room = 13 - melds.length * 3;
            const concealed = grouped.concealed.slice(0, room);
            onChange({
              ...value,
              melds,
              concealed,
              winTile: grouped.winTile,
            });
            setTarget("hand");
            const kept = concealed.length + (grouped.winTile ? 1 : 0) + melds.length * 3;
            if (kept !== 14) toast.warning(`已填入 ${kept} 张，凑齐 14 张并核对后再算番`);
          }}
        />
        <PhotoCapture
          label="拍宝牌指示牌"
          purpose="tiles"
          variant="outline"
          showLoadStatus={false}
          onResult={({ tiles }) => onChange({ ...value, dora: tiles.slice(0, 5) })}
        />
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto text-muted-foreground"
          onClick={() => {
            onChange({ ...EMPTY_DRAFT });
            setSelected(null);
          }}
        >
          <Eraser />
          清空
        </Button>
      </div>

      {/* Hand display */}
      <section className="rounded-xl border bg-emerald-900/[0.04] p-3">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="font-medium">手牌</span>
          <span className={cn("tabular-nums", total === 14 ? "text-emerald-700" : "text-muted-foreground")}>
            {total}/14
          </span>
        </div>
        <div className="flex min-h-14 flex-wrap items-end gap-y-2">
          <div className="flex flex-wrap items-end gap-0.5">
            {sortedIdx.map(({ t, i }) => (
              <button
                key={i}
                type="button"
                onClick={() => setSelected(selected === i ? null : i)}
                className={cn("rounded-md transition", selected === i && "-translate-y-1.5")}
              >
                <Tile tile={t} highlight={selected === i} />
              </button>
            ))}
            {value.concealed.length < needConcealed &&
              Array.from({ length: needConcealed - value.concealed.length }).map((_, i) => (
                <span
                  key={`e${i}`}
                  className="inline-block aspect-[3/4] w-9 rounded-md border border-dashed border-stone-300 sm:w-10"
                />
              ))}
          </div>
          <div className="ml-3 flex flex-col items-center">
            {value.winTile ? (
              <button
                type="button"
                onClick={() => setSelected(selected === "win" ? null : "win")}
                className={cn("rounded-md transition", selected === "win" && "-translate-y-1.5")}
              >
                <Tile tile={value.winTile} highlight />
              </button>
            ) : (
              <span className="inline-block aspect-[3/4] w-9 rounded-md border-2 border-dashed border-amber-400 sm:w-10" />
            )}
            <span className="mt-1 text-[10px] text-amber-700">和了牌</span>
          </div>
          {value.melds.length > 0 && (
            <div className="ml-3 flex flex-wrap items-end gap-2">
              {value.melds.map((m, i) => (
                <div key={i} className="relative flex flex-col items-center">
                  <div className="flex gap-0.5">
                    {m.tiles.map((t, j) => (
                      <Tile key={j} tile={t} size="sm" faceDown={m.type === "ankan" && (j === 0 || j === 3)} />
                    ))}
                  </div>
                  <span className="mt-1 text-[10px] text-muted-foreground">{MELD_LABEL[m.type]}</span>
                  <button
                    type="button"
                    aria-label="删除副露"
                    onClick={() => onChange({ ...value, melds: value.melds.filter((_, k) => k !== i) })}
                    className="absolute -top-2 -right-2 rounded-full bg-background p-0.5 text-muted-foreground shadow ring-1 ring-border hover:text-destructive"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
        {selected !== null && (
          <div className="mt-3 flex gap-2">
            {typeof selected === "number" && (
              <Button size="sm" variant="secondary" onClick={makeWinTile}>
                <Trophy />
                设为和了牌
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={removeSelected}>
              <Trash2 />
              删除
            </Button>
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <IndicatorRow
            label="宝牌指示牌"
            tiles={value.dora}
            onRemove={(i) => onChange({ ...value, dora: value.dora.filter((_, k) => k !== i) })}
            active={target === "dora"}
            onActivate={() => setTarget("dora")}
          />
          {showUra && (
            <IndicatorRow
              label="里宝指示牌"
              tiles={value.ura}
              onRemove={(i) => onChange({ ...value, ura: value.ura.filter((_, k) => k !== i) })}
              active={target === "ura"}
              onActivate={() => setTarget("ura")}
            />
          )}
        </div>
      </section>

      {/* Input target + keypad */}
      <section className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {TARGETS.filter((t) => showUra || t.id !== "ura").map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTarget(t.id)}
              className={cn(
                "rounded-full border px-3 py-1 text-sm transition",
                target === t.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-background hover:bg-accent",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          {target === "hand" && "点选牌加入手牌，第 14 张自动作为和了牌。"}
          {target === "chi" && "选顺子中最小的一张，例如选 3 万 = 345 万。"}
          {(target === "pon" || target === "minkan" || target === "ankan") && "选一张牌即可组成副露。"}
          {(target === "dora" || target === "ura") && "依次选指示牌（翻开的那张），不是宝牌本身。"}
        </p>
        <TilePicker used={used} onPick={pick} playerCount={playerCount} akaDora={akaDora} />
      </section>
    </div>
  );
}

function IndicatorRow({
  label,
  tiles,
  onRemove,
  active,
  onActivate,
}: {
  label: string;
  tiles: TileId[];
  onRemove: (i: number) => void;
  active: boolean;
  onActivate: () => void;
}) {
  return (
    <div
      className={cn(
        "rounded-lg border bg-background p-2 transition",
        active && "border-primary ring-2 ring-primary/20",
      )}
    >
      <button type="button" onClick={onActivate} className="mb-1.5 text-xs font-medium text-muted-foreground">
        {label} {active ? "（正在输入）" : "· 点此输入"}
      </button>
      <div className="flex min-h-9 flex-wrap gap-1">
        {tiles.length === 0 && <span className="self-center text-xs text-muted-foreground">无</span>}
        {tiles.map((t, i) => (
          <button key={i} type="button" onClick={() => onRemove(i)} aria-label="删除指示牌">
            <Tile tile={t} size="sm" />
          </button>
        ))}
      </div>
    </div>
  );
}
