"use client";

import { Camera, ImageIcon, Loader2, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { tileLabel } from "@/lib/mahjong/tiles";
import type { Tile as TileId } from "@/lib/mahjong/types";
import {
  DETECTOR_DOWNLOAD_LABEL,
  formatLoadProgress,
  getDetectorLoadState,
  loadDetector,
  subscribeDetectorLoad,
  type DetectorLoadState,
} from "@/lib/vision/detector";
import { groupDetections, type GroupedHand } from "@/lib/vision/group";
import type { Detection } from "@/lib/vision/postprocess";
import { cn } from "@/lib/utils";
import { Tile } from "./tile";
import { TilePicker } from "./tile-picker";

type Phase = "idle" | "loading-model" | "detecting" | "review";

export interface PhotoResult {
  grouped: GroupedHand;
  tiles: TileId[];
}

type EditTarget =
  | { kind: "concealed"; index: number }
  | { kind: "win" }
  | { kind: "meld"; meld: number; index: number }
  | { kind: "dora"; index: number };

function groupedTiles(grouped: GroupedHand): TileId[] {
  return [...grouped.concealed, ...(grouped.winTile ? [grouped.winTile] : []), ...grouped.melds.flatMap((m) => m.tiles)];
}

function withoutTileAt(tiles: TileId[], index: number): TileId[] {
  return tiles.filter((_, i) => i !== index);
}

function editIndex(editing: EditTarget, grouped: GroupedHand | null): number {
  if (editing.kind === "dora") return editing.index;
  if (!grouped) return -1;
  if (editing.kind === "concealed") return editing.index;
  if (editing.kind === "win") return grouped.concealed.length;
  let offset = grouped.concealed.length + (grouped.winTile ? 1 : 0);
  for (let i = 0; i < editing.meld; i++) offset += grouped.melds[i].tiles.length;
  return offset + editing.index;
}

function useDetectorLoadState() {
  const [state, setState] = useState<DetectorLoadState>(getDetectorLoadState);
  useEffect(() => subscribeDetectorLoad(() => setState(getDetectorLoadState())), []);
  return state;
}

export function PhotoCapture({
  onResult,
  label = "拍照识别",
  purpose = "hand",
  variant = "default",
  className,
  showLoadStatus = true,
}: {
  onResult: (result: PhotoResult) => void;
  label?: string;
  /** "hand" groups tiles into a hand; "tiles" just returns them left to right (dora indicators). */
  purpose?: "hand" | "tiles";
  variant?: "default" | "outline" | "secondary";
  className?: string;
  showLoadStatus?: boolean;
}) {
  const cameraInput = useRef<HTMLInputElement>(null);
  const albumInput = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [preview, setPreview] = useState<{ url: string; width: number; height: number } | null>(null);
  const [detections, setDetections] = useState<Detection[]>([]);
  const [grouped, setGrouped] = useState<GroupedHand | null>(null);
  const [doraTiles, setDoraTiles] = useState<TileId[]>([]);
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const loadState = useDetectorLoadState();

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview.url);
  }, [preview]);

  async function handleFile(file: File) {
    try {
      const { fileToCanvas, detectTiles } = await import("@/lib/vision/detector");
      setPhase("loading-model");
      await loadDetector();
      setPhase("detecting");
      const canvas = await fileToCanvas(file);
      const found = await detectTiles(canvas);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
      setPreview({ url: URL.createObjectURL(blob ?? file), width: canvas.width, height: canvas.height });
      setDetections(found);
      setGrouped(groupDetections(found));
      setDoraTiles([...found].sort((a, b) => a.cx - b.cx).map((d) => d.tile));
      setEditing(null);
      setPhase("review");
      if (found.length === 0) toast.warning("没有识别到牌，请靠近一些、光线均匀后重拍");
    } catch (error) {
      console.error(error);
      toast.error("识别模型加载失败，请改用手动选牌");
      setPhase("idle");
    }
  }

  const busy = phase === "loading-model" || phase === "detecting";
  const ordered = [...detections].sort((a, b) => a.cy - b.cy || a.cx - b.cx);
  const loadingLabel =
    phase === "loading-model"
      ? formatLoadProgress(loadState.status === "loading" ? loadState : { status: "loading", loaded: 0, total: 0 }) ||
        `加载识别模型（${DETECTOR_DOWNLOAD_LABEL}）…`
      : phase === "detecting"
        ? "识别中…"
        : label;

  function replaceTile(tile: TileId) {
    if (!editing) return;
    if (purpose === "tiles" && editing.kind === "dora") {
      setDoraTiles((tiles) => tiles.map((t, i) => (i === editing.index ? tile : t)));
      setEditing(null);
      return;
    }
    if (!grouped) return;
    if (editing.kind === "concealed") {
      setGrouped({
        ...grouped,
        concealed: grouped.concealed.map((t, i) => (i === editing.index ? tile : t)),
      });
    } else if (editing.kind === "win") {
      setGrouped({ ...grouped, winTile: tile });
    } else if (editing.kind === "meld") {
      setGrouped({
        ...grouped,
        melds: grouped.melds.map((m, mi) =>
          mi === editing.meld ? { ...m, tiles: m.tiles.map((t, i) => (i === editing.index ? tile : t)) } : m,
        ),
      });
    }
    setEditing(null);
  }

  function accept() {
    if (!grouped) return;
    onResult({ grouped, tiles: doraTiles });
    setPhase("idle");
    setEditing(null);
  }

  const used = purpose === "tiles" ? doraTiles : grouped ? groupedTiles(grouped) : [];
  const pickerUsed = editing ? withoutTileAt(used, editIndex(editing, grouped)) : used;

  return (
    <>
      <input
        ref={cameraInput}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void handleFile(file);
        }}
      />
      <input
        ref={albumInput}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void handleFile(file);
        }}
      />
      <div className={cn("flex flex-wrap items-center gap-2", className)}>
        <Button type="button" variant={variant} disabled={busy} onClick={() => cameraInput.current?.click()}>
          {busy ? <Loader2 className="animate-spin" /> : <Camera />}
          {busy ? loadingLabel : label}
        </Button>
        <Button type="button" variant="outline" disabled={busy} onClick={() => albumInput.current?.click()}>
          <ImageIcon />
          从相册选择
        </Button>
      </div>
      {showLoadStatus && loadState.status === "loading" && phase === "idle" && (
        <p className="basis-full text-xs text-muted-foreground">{formatLoadProgress(loadState)}，完成后即可拍照。</p>
      )}
      {showLoadStatus && loadState.status === "error" && (
        <p className="basis-full text-xs text-amber-800">识别模型加载失败，请改用手动选牌。</p>
      )}

      <Dialog
        open={phase === "review"}
        onOpenChange={(open) => {
          if (!open) {
            setPhase("idle");
            setEditing(null);
          }
        }}
      >
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>识别结果</DialogTitle>
            <DialogDescription>共识别到 {detections.length} 张牌。点一张牌可以当场改掉，确认后再填入编辑区。</DialogDescription>
          </DialogHeader>
          {preview && (
            <div className="relative overflow-hidden rounded-lg border bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview.url} alt="拍摄的牌面" className="block w-full" />
              <svg
                viewBox={`0 0 ${preview.width} ${preview.height}`}
                className="pointer-events-none absolute inset-0 h-full w-full"
              >
                {ordered.map((d, i) => {
                  const deg = (d.angle * 180) / Math.PI;
                  const fs = Math.max(14, Math.min(d.w, d.h) * 0.32);
                  return (
                    <g key={i} transform={`rotate(${deg} ${d.cx} ${d.cy})`}>
                      <rect
                        x={d.cx - d.w / 2}
                        y={d.cy - d.h / 2}
                        width={d.w}
                        height={d.h}
                        fill="none"
                        stroke={d.score > 0.6 ? "#10b981" : "#f59e0b"}
                        strokeWidth={Math.max(2, d.w * 0.04)}
                        rx={d.w * 0.1}
                      />
                      <text
                        x={d.cx}
                        y={d.cy - d.h / 2 - fs * 0.3}
                        textAnchor="middle"
                        fontSize={fs}
                        fontWeight={700}
                        fill="#fff"
                        stroke="#064e3b"
                        strokeWidth={fs * 0.18}
                        paintOrder="stroke"
                      >
                        {tileLabel(d.tile)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}

          {grouped && purpose === "hand" && (
            <div className="space-y-3 text-sm">
              {grouped.layoutUncertain && (
                <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900">
                  未能区分手牌、和了牌和副露，已按顺序填入，请逐张核对。
                </p>
              )}
              <div>
                <div className="mb-1 text-muted-foreground">手牌 · 点一张可替换</div>
                <div className="flex flex-wrap items-end gap-0.5">
                  {grouped.concealed.map((t, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setEditing({ kind: "concealed", index: i })}
                      className={cn(
                        "rounded-md",
                        editing?.kind === "concealed" && editing.index === i && "-translate-y-1",
                      )}
                    >
                      <Tile tile={t} size="sm" highlight={editing?.kind === "concealed" && editing.index === i} />
                    </button>
                  ))}
                  {grouped.winTile && (
                    <button type="button" onClick={() => setEditing({ kind: "win" })} className="ml-2 flex flex-col items-center gap-0.5">
                      <Tile tile={grouped.winTile} size="sm" highlight={editing?.kind === "win"} />
                      <span className="text-[10px] text-amber-600">和了牌</span>
                    </button>
                  )}
                </div>
              </div>
              {grouped.melds.length > 0 && (
                <div>
                  <div className="mb-1 text-muted-foreground">副露</div>
                  <div className="flex flex-wrap gap-3">
                    {grouped.melds.map((m, i) => (
                      <span key={i} className="flex gap-0.5">
                        {m.tiles.map((t, j) => (
                          <button key={j} type="button" onClick={() => setEditing({ kind: "meld", meld: i, index: j })}>
                            <Tile
                              tile={t}
                              size="sm"
                              faceDown={m.type === "ankan" && (j === 0 || j === 3)}
                              highlight={editing?.kind === "meld" && editing.meld === i && editing.index === j}
                            />
                          </button>
                        ))}
                        <span className="ml-1 self-center text-xs text-muted-foreground">
                          {{ chi: "吃", pon: "碰", minkan: "明杠", ankan: "暗杠" }[m.type]}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {grouped.notes.length > 0 && !grouped.layoutUncertain && (
                <ul className="list-disc space-y-0.5 pl-5 text-amber-700">
                  {grouped.notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {purpose === "tiles" && (
            <div>
              <div className="mb-1 text-sm text-muted-foreground">点一张可替换</div>
              <div className="flex flex-wrap gap-0.5">
                {doraTiles.map((t, i) => (
                  <button key={i} type="button" onClick={() => setEditing({ kind: "dora", index: i })}>
                    <Tile tile={t} size="sm" highlight={editing?.kind === "dora" && editing.index === i} />
                  </button>
                ))}
              </div>
            </div>
          )}

          {editing && (
            <div className="rounded-lg border bg-muted/40 p-3">
              <div className="mb-2 text-sm font-medium">换成哪一张？</div>
              <TilePicker used={pickerUsed} onPick={replaceTile} />
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => albumInput.current?.click()}>
              <RotateCcw />
              重选照片
            </Button>
            <Button onClick={accept} disabled={detections.length === 0}>
              使用识别结果
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
