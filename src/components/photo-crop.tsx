"use client";

import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import {
  FULL_CROP,
  MIN_CROP_SIZE,
  clamp01,
  cropPointerMode,
  isFullCrop,
  moveCrop,
  rectFromPoints,
  resizeCrop,
  type CropHandle,
  type CropRect,
} from "@/lib/vision/crop";
import { cn } from "@/lib/utils";

const HANDLES: CropHandle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

const HANDLE_POS: Record<CropHandle, { x: number; y: number; cursor: string }> = {
  nw: { x: 0, y: 0, cursor: "nwse-resize" },
  n: { x: 0.5, y: 0, cursor: "ns-resize" },
  ne: { x: 1, y: 0, cursor: "nesw-resize" },
  e: { x: 1, y: 0.5, cursor: "ew-resize" },
  se: { x: 1, y: 1, cursor: "nwse-resize" },
  s: { x: 0.5, y: 1, cursor: "ns-resize" },
  sw: { x: 0, y: 1, cursor: "nesw-resize" },
  w: { x: 0, y: 0.5, cursor: "ew-resize" },
};

type Drag =
  | { kind: "draw"; startX: number; startY: number; previous: CropRect }
  | { kind: "move"; startX: number; startY: number; origin: CropRect }
  | { kind: "resize"; handle: CropHandle; origin: CropRect };

function pointInRect(x: number, y: number, rect: CropRect) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

export function PhotoCrop({
  src,
  value,
  onChange,
  disabled = false,
}: {
  src: string;
  value: CropRect;
  onChange: (next: CropRect) => void;
  disabled?: boolean;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const drag = useRef<Drag | null>(null);

  function surfaceBox() {
    return (image.current ?? stage.current)!.getBoundingClientRect();
  }

  function toNorm(clientX: number, clientY: number) {
    const box = surfaceBox();
    return {
      x: clamp01((clientX - box.left) / Math.max(1, box.width)),
      y: clamp01((clientY - box.top) / Math.max(1, box.height)),
    };
  }

  function hitHandle(clientX: number, clientY: number): CropHandle | null {
    const box = surfaceBox();
    const hit = 22;
    for (const handle of HANDLES) {
      const pos = HANDLE_POS[handle];
      const hx = box.left + (value.x + pos.x * value.w) * box.width;
      const hy = box.top + (value.y + pos.y * value.h) * box.height;
      if (Math.hypot(clientX - hx, clientY - hy) <= hit) return handle;
    }
    return null;
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (disabled) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = toNorm(e.clientX, e.clientY);
    const handle = hitHandle(e.clientX, e.clientY);
    const mode = cropPointerMode(isFullCrop(value), handle, pointInRect(p.x, p.y, value));
    if (mode === "resize" && handle) {
      drag.current = { kind: "resize", handle, origin: value };
      return;
    }
    if (mode === "move") {
      drag.current = { kind: "move", startX: p.x, startY: p.y, origin: value };
      return;
    }
    drag.current = { kind: "draw", startX: p.x, startY: p.y, previous: value };
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current) return;
    e.preventDefault();
    const p = toNorm(e.clientX, e.clientY);
    if (current.kind === "draw") {
      if (Math.hypot(p.x - current.startX, p.y - current.startY) < 0.012) return;
      onChange(rectFromPoints(current.startX, current.startY, p.x, p.y));
      return;
    }
    if (current.kind === "move") {
      onChange(moveCrop(current.origin, p.x - current.startX, p.y - current.startY));
      return;
    }
    onChange(resizeCrop(current.origin, current.handle, p.x, p.y));
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    drag.current = null;
    if (!current || current.kind !== "draw") return;
    const p = toNorm(e.clientX, e.clientY);
    if (Math.hypot(p.x - current.startX, p.y - current.startY) < 0.012) {
      onChange(current.previous);
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (disabled) return;
    const step = e.shiftKey ? 0.04 : 0.015;
    if (e.key === "ArrowLeft") onChange(moveCrop(value, -step, 0));
    else if (e.key === "ArrowRight") onChange(moveCrop(value, step, 0));
    else if (e.key === "ArrowUp") onChange(moveCrop(value, 0, -step));
    else if (e.key === "ArrowDown") onChange(moveCrop(value, 0, step));
    else if (e.key === "Home" || e.key === "Escape") onChange(FULL_CROP);
    else return;
    e.preventDefault();
  }

  return (
    <div
      ref={stage}
      role="application"
      aria-label="拖动框选要识别的区域"
      tabIndex={disabled ? -1 : 0}
      className={cn(
        "relative touch-none overflow-hidden rounded-lg border bg-muted outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50",
        disabled && "pointer-events-none opacity-80",
      )}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onKeyDown={onKeyDown}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={image} src={src} alt="待框选的牌面照片" className="block w-full" draggable={false} />
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute bg-black/45" style={{ left: 0, top: 0, right: 0, height: `${value.y * 100}%` }} />
        <div
          className="absolute bg-black/45"
          style={{ left: 0, top: `${(value.y + value.h) * 100}%`, right: 0, bottom: 0 }}
        />
        <div
          className="absolute bg-black/45"
          style={{ left: 0, top: `${value.y * 100}%`, width: `${value.x * 100}%`, height: `${value.h * 100}%` }}
        />
        <div
          className="absolute bg-black/45"
          style={{
            left: `${(value.x + value.w) * 100}%`,
            top: `${value.y * 100}%`,
            right: 0,
            height: `${value.h * 100}%`,
          }}
        />
        <div
          className="absolute border-2 border-emerald-400"
          style={{
            left: `${value.x * 100}%`,
            top: `${value.y * 100}%`,
            width: `${value.w * 100}%`,
            height: `${value.h * 100}%`,
          }}
        />
      </div>
      {HANDLES.map((handle) => {
        const pos = HANDLE_POS[handle];
        return (
          <span
            key={handle}
            aria-hidden
            className="pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-emerald-700 bg-white shadow"
            style={{
              left: `${(value.x + pos.x * value.w) * 100}%`,
              top: `${(value.y + pos.y * value.h) * 100}%`,
              cursor: pos.cursor,
            }}
          />
        );
      })}
      <span className="sr-only">最小选区约为画面的 {Math.round(MIN_CROP_SIZE * 100)}%</span>
    </div>
  );
}
