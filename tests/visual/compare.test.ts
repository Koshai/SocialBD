import { describe, expect, it } from "vitest";

import { comparePng, exactCompare, overlay, paintRect, sideBySide, solidPng } from "./compare";

describe("visual comparison utility", () => {
  it("reports no difference for identical fixtures", () => {
    const image = solidPng(8, 8, [13, 148, 136, 255]);
    const result = comparePng(image, solidPng(8, 8, [13, 148, 136, 255]));
    expect(result.differentPixels).toBe(0);
  });

  it("exact mode counts a one-channel change that the diagnostic threshold ignores", () => {
    const left = solidPng(4, 4, [13, 148, 136, 255]);
    const right = solidPng(4, 4, [13, 148, 136, 255]);
    right.data[0] = left.data[0] + 1;
    expect(exactCompare(left, right).differentPixels).toBe(1);
    expect(comparePng(left, right, 0.1).differentPixels).toBe(0);
  });

  it("reports a difference for a deliberate one-pixel change", () => {
    const left = solidPng(8, 8, [13, 148, 136, 255]);
    const right = solidPng(8, 8, [13, 148, 136, 255]);
    right.data[0] = 255;
    const result = comparePng(left, right);
    expect(result.differentPixels).toBeGreaterThan(0);
  });

  it("reports a dimension mismatch", () => {
    const result = comparePng(solidPng(8, 8, [0, 0, 0, 255]), solidPng(4, 4, [0, 0, 0, 255]));
    expect(result.mismatchedDimensions).toBe(true);
    expect(result.differencePercent).toBe(100);
  });

  it("detects a moved mark, a missing mark, an extra mark, and clipping", () => {
    const base = solidPng(10, 10, [255, 255, 255, 255]);
    paintRect(base, 1, 1, 2, 2, [0, 0, 0, 255]);
    const moved = solidPng(10, 10, [255, 255, 255, 255]);
    paintRect(moved, 3, 1, 2, 2, [0, 0, 0, 255]);
    expect(comparePng(base, moved, 0).differentPixels).toBeGreaterThan(0);
    const missing = solidPng(10, 10, [255, 255, 255, 255]);
    expect(comparePng(base, missing, 0).differentPixels).toBeGreaterThan(0);
    const extra = solidPng(10, 10, [255, 255, 255, 255]);
    paintRect(extra, 1, 1, 2, 2, [0, 0, 0, 255]);
    paintRect(extra, 6, 6, 2, 2, [0, 0, 0, 255]);
    expect(comparePng(base, extra, 0).differentPixels).toBeGreaterThan(0);
    const clipped = solidPng(10, 10, [255, 255, 255, 255]);
    paintRect(clipped, 1, 1, 2, 1, [0, 0, 0, 255]);
    expect(comparePng(base, clipped, 0).differentPixels).toBeGreaterThan(0);
    expect(sideBySide(base, moved).width).toBe(20);
    expect(overlay(base, moved).height).toBe(10);
  });
});
