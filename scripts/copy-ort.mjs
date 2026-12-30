import { copyFile, mkdir } from "node:fs/promises";

// onnxruntime-web loads its wasm at runtime; serve it from /ort/ instead of a CDN.
const files = ["ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.mjs"];
await mkdir("public/ort", { recursive: true });
for (const f of files) await copyFile(`node_modules/onnxruntime-web/dist/${f}`, `public/ort/${f}`);
