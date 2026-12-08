import { describe, expect, it } from "vitest";

import { comparePng, solidPng } from "./compare";

describe("visual comparison utility", () => {
  it("reports no difference for identical fixtures", () => {
    const image = solidPng(8, 8, [13, 148, 136, 255]);
    const result = comparePng(image, solidPng(8, 8, [13, 148, 136, 255]));
    expect(result.differentPixels).toBe(0);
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
  });
});
