# tiles.onnx

Tile detector used for photo recognition, run in the browser with onnxruntime-web.

- Source: [mad4mahjong/mad4mahjong-v2-yolo26-nano](https://huggingface.co/mad4mahjong/mad4mahjong-v2-yolo26-nano) (Ultralytics YOLO26 nano, oriented boxes, 38 classes).
- License: AGPL-3.0. Serving this model in a web app makes the app subject to AGPL-3.0's network-use clause: keep this app's source available to its users.
- Exported with `ultralytics` 8.4: `YOLO("mad4mahjong-v2-yolo26-nano.pt").export(format="onnx", imgsz=1280, simplify=True, opset=17)`.
- Input `images` [1, 3, 1280, 1280], RGB / 255, letterboxed with gray 114.
- Output `output0` [1, 43, 33600]: cx, cy, w, h, 38 class scores, angle (radians). No NMS in the graph.
- Class order: see `MODEL_CLASSES` in `src/lib/vision/postprocess.ts`.

The model has no red-five classes; `src/lib/vision/detector.ts` marks a 5 as red when most of its coloured ink is red.

To swap in another model, export it with the same input/output layout or adjust `decodeOutput` and `MODEL_CLASSES`.
