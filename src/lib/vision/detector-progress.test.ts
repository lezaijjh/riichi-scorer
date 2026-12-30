import { describe, expect, it } from "vitest";
import { formatLoadProgress } from "./detector";

describe("formatLoadProgress", () => {
  it("shows a percentage when the download size is known", () => {
    expect(formatLoadProgress({ status: "loading", loaded: 5164260, total: 10328521 })).toBe("加载识别模型 50%");
  });

  it("falls back to megabytes when the total size is unknown", () => {
    expect(formatLoadProgress({ status: "loading", loaded: 2.5 * 1024 * 1024, total: 0 })).toBe("加载识别模型 2.5MB");
  });

  it("returns an empty string when not loading", () => {
    expect(formatLoadProgress({ status: "ready" })).toBe("");
    expect(formatLoadProgress({ status: "error", message: "fail" })).toBe("");
  });
});
