"use client";

import type * as Ort from "onnxruntime-web/wasm";
import {
  aabb,
  countPinPips,
  decodeOutput,
  focusHandDetections,
  letterboxFor,
  RED_FIVE_THRESHOLD,
  redInkRatio,
  refinePinTile,
  type Detection,
} from "./postprocess";

const MODEL_URL = "/models/tiles.onnx";
const INPUT_SIZE = 1280;
/** Longest side we keep from the photo; enough detail for the red-five check. */
const MAX_SOURCE = 2048;
/** Approximate combined download: tiles.onnx ~9.9MB + wasm ~15MB. */
export const DETECTOR_DOWNLOAD_LABEL = "约 25MB";

export type DetectorLoadState =
  | { status: "idle" }
  | { status: "loading"; loaded: number; total: number }
  | { status: "ready" }
  | { status: "error"; message: string };

let sessionPromise: Promise<{ ort: typeof Ort; session: Ort.InferenceSession }> | null = null;
let loadState: DetectorLoadState = { status: "idle" };
const listeners = new Set<() => void>();

function setLoadState(next: DetectorLoadState) {
  loadState = next;
  for (const listener of listeners) listener();
}

export function getDetectorLoadState(): DetectorLoadState {
  return loadState;
}

export function subscribeDetectorLoad(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

async function fetchWithProgress(
  url: string,
  onBytes: (loaded: number, total: number) => void,
): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`下载失败（${res.status}）`);
  const total = Number(res.headers.get("content-length") || 0);
  if (!res.body) {
    const buf = await res.arrayBuffer();
    onBytes(buf.byteLength, buf.byteLength);
    return buf;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    onBytes(loaded, total);
  }
  const out = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out.buffer;
}

export function loadDetector() {
  sessionPromise ??= (async () => {
    setLoadState({ status: "loading", loaded: 0, total: 0 });
    const modelBuf = await fetchWithProgress(MODEL_URL, (loaded, total) => {
      if (loadState.status === "error") return;
      setLoadState({ status: "loading", loaded, total });
    });

    const ort = await import("onnxruntime-web/wasm");
    ort.env.wasm.wasmPaths = "/ort/";
    // Threads need cross-origin isolation, which the app does not enable.
    ort.env.wasm.numThreads = 1;
    const session = await ort.InferenceSession.create(new Uint8Array(modelBuf), {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
    });
    setLoadState({ status: "ready" });
    return { ort, session };
  })().catch((error) => {
    sessionPromise = null;
    const message = error instanceof Error ? error.message : "识别模型加载失败";
    setLoadState({ status: "error", message });
    throw error;
  });
  return sessionPromise;
}

export function preloadDetector() {
  if (typeof window === "undefined") return;
  const start = () => {
    void loadDetector().catch(() => {
      // Surface the failure when the user actually tries to recognise a photo.
    });
  };
  const idle = window.requestIdleCallback;
  if (typeof idle === "function") idle(() => start(), { timeout: 2500 });
  else window.setTimeout(start, 800);
}

export async function fileToCanvas(file: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_SOURCE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

function toTensorData(source: HTMLCanvasElement) {
  const box = letterboxFor(source.width, source.height, INPUT_SIZE);
  const canvas = document.createElement("canvas");
  canvas.width = INPUT_SIZE;
  canvas.height = INPUT_SIZE;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "rgb(114,114,114)";
  ctx.fillRect(0, 0, INPUT_SIZE, INPUT_SIZE);
  ctx.drawImage(
    source,
    box.padX,
    box.padY,
    Math.round(source.width * box.scale),
    Math.round(source.height * box.scale),
  );
  const { data } = ctx.getImageData(0, 0, INPUT_SIZE, INPUT_SIZE);
  const plane = INPUT_SIZE * INPUT_SIZE;
  const out = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i++) {
    out[i] = data[i * 4] / 255;
    out[plane + i] = data[i * 4 + 1] / 255;
    out[2 * plane + i] = data[i * 4 + 2] / 255;
  }
  return { out, box };
}

function markRedFives(source: HTMLCanvasElement, detections: Detection[]) {
  const ctx = source.getContext("2d", { willReadFrequently: true })!;
  for (const d of detections) {
    if (d.tile[0] !== "5" || d.tile[1] === "z") continue;
    // Inner 70% of the face avoids the tile edge and table.
    const w = Math.max(4, Math.round(Math.min(d.w, d.h) * 0.7));
    const h = Math.max(4, Math.round(Math.max(d.w, d.h) * 0.7));
    const sw = d.sideways ? h : w;
    const sh = d.sideways ? w : h;
    const x = Math.max(0, Math.round(d.cx - sw / 2));
    const y = Math.max(0, Math.round(d.cy - sh / 2));
    const cw = Math.min(sw, source.width - x);
    const ch = Math.min(sh, source.height - y);
    if (cw <= 0 || ch <= 0) continue;
    const ratio = redInkRatio(ctx.getImageData(x, y, cw, ch).data);
    if (ratio >= RED_FIVE_THRESHOLD) d.tile = `0${d.tile[1]}`;
  }
}

function refinePinTiles(source: HTMLCanvasElement, detections: Detection[]) {
  for (const d of detections) {
    if (d.tile !== "2p" && d.tile !== "4p") continue;
    const box = aabb(d);
    const insetX = box.ew * 0.18;
    const insetY = box.eh * 0.16;
    const x = Math.max(0, Math.round(box.x1 + insetX));
    const y = Math.max(0, Math.round(box.y1 + insetY));
    const w = Math.min(source.width - x, Math.max(8, Math.round(box.ew - insetX * 2)));
    const h = Math.min(source.height - y, Math.max(8, Math.round(box.eh - insetY * 2)));
    if (w < 8 || h < 8) continue;
    const sample = document.createElement("canvas");
    sample.width = 60;
    sample.height = 80;
    const sctx = sample.getContext("2d", { willReadFrequently: true })!;
    sctx.drawImage(source, x, y, w, h, 0, 0, 60, 80);
    const { data } = sctx.getImageData(0, 0, 60, 80);
    const gray = new Uint8Array(60 * 80);
    for (let i = 0; i < gray.length; i++) {
      gray[i] = Math.round(data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114);
    }
    d.tile = refinePinTile(d.tile, countPinPips(gray, 60, 80));
  }
}

export async function detectTiles(source: HTMLCanvasElement): Promise<Detection[]> {
  const { ort, session } = await loadDetector();
  const { out, box } = toTensorData(source);
  const input = new ort.Tensor("float32", out, [1, 3, INPUT_SIZE, INPUT_SIZE]);
  const result = await session.run({ [session.inputNames[0]]: input });
  const output = result[session.outputNames[0]];
  const detections = decodeOutput(output.data as Float32Array, output.dims, box);
  refinePinTiles(source, detections);
  markRedFives(source, detections);
  return focusHandDetections(detections);
}

export function formatLoadProgress(state: DetectorLoadState): string {
  if (state.status !== "loading") return "";
  if (state.total > 0) {
    const pct = Math.min(100, Math.round((state.loaded / state.total) * 100));
    return `加载识别模型 ${pct}%`;
  }
  if (state.loaded > 0) {
    return `加载识别模型 ${(state.loaded / (1024 * 1024)).toFixed(1)}MB`;
  }
  return `加载识别模型（${DETECTOR_DOWNLOAD_LABEL}）…`;
}
