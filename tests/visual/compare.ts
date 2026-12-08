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

export function comparePng(left: PNG, right: PNG) {
  if (left.width !== right.width || left.height !== right.height) {
    return { mismatchedDimensions: true, differentPixels: left.width * left.height };
  }
  const diff = new PNG({ width: left.width, height: left.height });
  const differentPixels = pixelmatch(left.data, right.data, diff.data, left.width, left.height, {
    threshold: 0.1,
  });
  return { mismatchedDimensions: false, differentPixels, diff };
}
