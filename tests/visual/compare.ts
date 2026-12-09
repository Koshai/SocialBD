import { PNG } from "pngjs";
import pixelmatch from "pixelmatch";

export function solidPng(width: number, height: number, rgba: [number, number, number, number]) {
  const png = new PNG({ width, height });
  for (let i = 0; i < png.data.length; i += 4) {
    png.data[i] = rgba[0];
    png.data[i + 1] = rgba[1];
    png.data[i + 2] = rgba[2];
    png.data[i + 3] = rgba[3];
  }
  return png;
}

export type ComparisonReport = {
  mismatchedDimensions: boolean;
  differentPixels: number;
  width: number;
  height: number;
  differencePercent: number;
  diff?: PNG;
};

export function exactCompare(left: PNG, right: PNG): ComparisonReport {
  if (left.width !== right.width || left.height !== right.height) {
    const pixels = Math.max(left.width * left.height, right.width * right.height);
    return {
      mismatchedDimensions: true,
      differentPixels: pixels,
      width: left.width,
      height: left.height,
      differencePercent: 100,
    };
  }
  let differentPixels = 0;
  for (let i = 0; i < left.data.length; i += 4) {
    if (
      left.data[i] !== right.data[i] ||
      left.data[i + 1] !== right.data[i + 1] ||
      left.data[i + 2] !== right.data[i + 2] ||
      left.data[i + 3] !== right.data[i + 3]
    ) {
      differentPixels += 1;
    }
  }
  const total = left.width * left.height;
  return {
    mismatchedDimensions: false,
    differentPixels,
    width: left.width,
    height: left.height,
    differencePercent: total === 0 ? 0 : (differentPixels / total) * 100,
  };
}

export function comparePng(left: PNG, right: PNG, threshold = 0.1): ComparisonReport {
  if (left.width !== right.width || left.height !== right.height) {
    const pixels = Math.max(left.width * left.height, right.width * right.height);
    return {
      mismatchedDimensions: true,
      differentPixels: pixels,
      width: left.width,
      height: left.height,
      differencePercent: 100,
    };
  }
  const diff = new PNG({ width: left.width, height: left.height });
  const differentPixels = pixelmatch(left.data, right.data, diff.data, left.width, left.height, { threshold });
  const total = left.width * left.height;
  return {
    mismatchedDimensions: false,
    differentPixels,
    width: left.width,
    height: left.height,
    differencePercent: total === 0 ? 0 : (differentPixels / total) * 100,
    diff,
  };
}

export function sideBySide(left: PNG, right: PNG) {
  const width = left.width + right.width;
  const height = Math.max(left.height, right.height);
  const image = new PNG({ width, height });
  PNG.bitblt(left, image, 0, 0, left.width, left.height, 0, 0);
  PNG.bitblt(right, image, 0, 0, right.width, right.height, left.width, 0);
  return image;
}

export function overlay(left: PNG, right: PNG) {
  const image = new PNG({ width: left.width, height: left.height });
  for (let i = 0; i < image.data.length; i += 4) {
    image.data[i] = Math.round((left.data[i] + (right.data[i] ?? 0)) / 2);
    image.data[i + 1] = Math.round((left.data[i + 1] + (right.data[i + 1] ?? 0)) / 2);
    image.data[i + 2] = Math.round((left.data[i + 2] + (right.data[i + 2] ?? 0)) / 2);
    image.data[i + 3] = 255;
  }
  return image;
}

export function paintRect(image: PNG, x: number, y: number, width: number, height: number, rgba: [number, number, number, number]) {
  for (let row = y; row < y + height; row += 1) {
    for (let column = x; column < x + width; column += 1) {
      if (column < 0 || row < 0 || column >= image.width || row >= image.height) continue;
      const offset = (row * image.width + column) * 4;
      image.data[offset] = rgba[0];
      image.data[offset + 1] = rgba[1];
      image.data[offset + 2] = rgba[2];
      image.data[offset + 3] = rgba[3];
    }
  }
  return image;
}
