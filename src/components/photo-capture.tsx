"use client";

import { Camera, Loader2, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { tileLabel } from "@/lib/mahjong/tiles";
import type { Tile as TileId } from "@/lib/mahjong/types";
import { groupDetections, type GroupedHand } from "@/lib/vision/group";
import type { Detection } from "@/lib/vision/postprocess";
import { Tile } from "./tile";

type Phase = "idle" | "loading-model" | "detecting" | "review";

export interface PhotoResult {
  grouped: GroupedHand;
  tiles: TileId[];
}

export function PhotoCapture({
  onResult,
  label = "拍照识别",
  purpose = "hand",
  variant = "default",
  className,
}: {
  onResult: (result: PhotoResult) => void;
  label?: string;
  /** "hand" groups tiles into a hand; "tiles" just returns them left to right (dora indicators). */
  purpose?: "hand" | "tiles";
  variant?: "default" | "outline" | "secondary";
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [preview, setPreview] = useState<{ url: string; width: number; height: number } | null>(null);
  const [detections, setDetections] = useState<Detection[]>([]);
  const [grouped, setGrouped] = useState<GroupedHand | null>(null);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview.url);
  }, [preview]);

  async function handleFile(file: File) {
    try {
      const { loadDetector, fileToCanvas, detectTiles } = await import("@/lib/vision/detector");
      setPhase("loading-model");
      await loadDetector();
      setPhase("detecting");
      const canvas = await fileToCanvas(file);
      const found = await detectTiles(canvas);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
      setPreview({ url: URL.createObjectURL(blob ?? file), width: canvas.width, height: canvas.height });
      setDetections(found);
      setGrouped(groupDetections(found));
      setPhase("review");
      if (found.length === 0) toast.warning("没有识别到牌，请靠近一些、光线均匀后重拍");
    } catch (error) {
      console.error(error);
      toast.error("识别失败，请重试或手动选牌");
      setPhase("idle");
    }
  }

  const busy = phase === "loading-model" || phase === "detecting";
  const ordered = [...detections].sort((a, b) => a.cy - b.cy || a.cx - b.cx);
  const leftToRight = [...detections].sort((a, b) => a.cx - b.cx).map((d) => d.tile);

  function accept() {
    if (!grouped) return;
    onResult({ grouped, tiles: leftToRight });
    setPhase("idle");
  }

  return (
    <>
      <input
        ref={input}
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
      <Button
        type="button"
        variant={variant}
        className={className}
        disabled={busy}
        onClick={() => input.current?.click()}
      >
        {busy ? <Loader2 className="animate-spin" /> : <Camera />}
        {phase === "loading-model" ? "加载识别模型…" : phase === "detecting" ? "识别中…" : label}
      </Button>

      <Dialog open={phase === "review"} onOpenChange={(open) => !open && setPhase("idle")}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>识别结果</DialogTitle>
            <DialogDescription>
              共识别到 {detections.length} 张牌。确认后可以在编辑区逐张修改。
            </DialogDescription>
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
              <div>
                <div className="mb-1 text-muted-foreground">手牌</div>
                <div className="flex flex-wrap items-end gap-0.5">
                  {grouped.concealed.map((t, i) => (
                    <Tile key={i} tile={t} size="sm" />
                  ))}
                  {grouped.winTile && (
                    <span className="ml-2 flex flex-col items-center gap-0.5">
                      <Tile tile={grouped.winTile} size="sm" highlight />
                      <span className="text-[10px] text-amber-600">和了牌</span>
                    </span>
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
                          <Tile key={j} tile={t} size="sm" faceDown={m.type === "ankan" && (j === 0 || j === 3)} />
                        ))}
                        <span className="ml-1 self-center text-xs text-muted-foreground">
                          {{ chi: "吃", pon: "碰", minkan: "明杠", ankan: "暗杠" }[m.type]}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {grouped.notes.length > 0 && (
                <ul className="list-disc space-y-0.5 pl-5 text-amber-700">
                  {grouped.notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {purpose === "tiles" && (
            <div className="flex flex-wrap gap-0.5">
              {leftToRight.map((t, i) => (
                <Tile key={i} tile={t} size="sm" />
              ))}
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => input.current?.click()}>
              <RotateCcw />
              重拍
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
