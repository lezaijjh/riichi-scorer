"use client";

import type * as Ort from "onnxruntime-web/wasm";
import {
  decodeOutput,
  letterboxFor,
  RED_FIVE_THRESHOLD,
  redInkRatio,
  type Detection,
} from "./postprocess";

const MODEL_URL = "/models/tiles.onnx";
const INPUT_SIZE = 1280;
/** Longest side we keep from the photo; enough detail for the red-five check. */
const MAX_SOURCE = 2048;

let sessionPromise: Promise<{ ort: typeof Ort; session: Ort.InferenceSession }> | null = null;

export function loadDetector() {
  sessionPromise ??= (async () => {
    const ort = await import("onnxruntime-web/wasm");
    ort.env.wasm.wasmPaths = "/ort/";
    // Threads need cross-origin isolation, which the app does not enable.
    ort.env.wasm.numThreads = 1;
    const session = await ort.InferenceSession.create(MODEL_URL, {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
    });
    return { ort, session };
  })().catch((error) => {
    sessionPromise = null;
    throw error;
  });
  return sessionPromise;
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

export async function detectTiles(source: HTMLCanvasElement): Promise<Detection[]> {
  const { ort, session } = await loadDetector();
  const { out, box } = toTensorData(source);
  const input = new ort.Tensor("float32", out, [1, 3, INPUT_SIZE, INPUT_SIZE]);
  const result = await session.run({ [session.inputNames[0]]: input });
  const output = result[session.outputNames[0]];
  const detections = decodeOutput(output.data as Float32Array, output.dims, box);
  markRedFives(source, detections);
  return detections;
}
