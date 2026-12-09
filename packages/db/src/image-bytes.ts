import { AsyncLocalStorage } from "node:async_hooks";

import sharp, { type Metadata } from "sharp";

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);

export function isAllowedImageMimeType(mimeType: string) {
  return ALLOWED_MIME_TYPES.has(mimeType);
}

/** Proposed SEC-02 engineering limits. Not a production capacity guarantee. */
export const IMAGE_LIMITS = {
  maxBytes: 8 * 1024 * 1024,
  maxWidth: 8192,
  maxHeight: 8192,
  maxPixelsPerFrame: 40_000_000,
  maxFrames: 100,
  maxCumulativePixels: 80_000_000,
} as const;

const activeLimit = 2;
const waitingLimit = 4;
const waitMs = 2_000;
let active = 0;
const waiters: Array<() => void> = [];
const admission = new AsyncLocalStorage<true>();

export function imageAdmissionLimits() {
  return { active: activeLimit, waiting: waitingLimit, waitMs };
}

/** Process-local. A nested call on the same async chain does not take another slot. */
export async function withImageAdmission<T>(run: () => Promise<T>): Promise<T> {
  if (admission.getStore()) return run();
  if (active >= activeLimit && waiters.length >= waitingLimit) {
    throw new Error("Image processing is busy.");
  }
  if (active >= activeLimit) {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        const index = waiters.indexOf(start);
        if (index >= 0) waiters.splice(index, 1);
        reject(new Error("Image processing is busy."));
      }, waitMs);
      function start() {
        clearTimeout(timer);
        resolve();
      }
      waiters.push(start);
    });
  }
  active += 1;
  try {
    return await admission.run(true, run);
  } finally {
    active -= 1;
    waiters.shift()?.();
  }
}

const FORMAT_MIME = {
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
} as const;

type SupportedFormat = keyof typeof FORMAT_MIME;

function assertSafeProduct(width: number, height: number, frames: number) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || !Number.isSafeInteger(frames)) {
    throw new Error("Image dimensions are not supported.");
  }
  if (width < 1 || height < 1 || frames < 1) {
    throw new Error("Image dimensions are not supported.");
  }
  if (width > IMAGE_LIMITS.maxWidth || height > IMAGE_LIMITS.maxHeight) {
    throw new Error("Image dimensions are too large.");
  }
  if (frames > IMAGE_LIMITS.maxFrames) {
    throw new Error("Image has too many frames.");
  }
  const pixels = width * height;
  if (!Number.isSafeInteger(pixels) || pixels > IMAGE_LIMITS.maxPixelsPerFrame) {
    throw new Error("Image dimensions are too large.");
  }
  const cumulative = pixels * frames;
  if (!Number.isSafeInteger(cumulative) || cumulative > IMAGE_LIMITS.maxCumulativePixels) {
    throw new Error("Image animation is too large.");
  }
}

/**
 * Decode with Sharp fail-on-error. Original bytes are not rewritten.
 * Animated height from Sharp can be a vertical strip; pageHeight is the frame height when present.
 */
export async function validateImageBytes(buffer: Buffer, declaredMimeType: string) {
  return withImageAdmission(() => decodeImageBytes(buffer, declaredMimeType));
}

async function decodeImageBytes(buffer: Buffer, declaredMimeType: string) {
  if (buffer.byteLength === 0) {
    throw new Error("Image is empty.");
  }
  if (buffer.byteLength > IMAGE_LIMITS.maxBytes) {
    throw new Error("Image must be 8 MB or smaller.");
  }
  if (!isAllowedImageMimeType(declaredMimeType)) {
    throw new Error("Only JPEG, PNG, GIF, and WebP images are supported.");
  }

  let metadata: Metadata;
  try {
    metadata = await sharp(buffer, {
      failOn: "error",
      limitInputPixels: IMAGE_LIMITS.maxPixelsPerFrame,
      animated: true,
    }).metadata();
  } catch {
    throw new Error("Image could not be decoded.");
  }

  const format = metadata.format;
  if (!format || !(format in FORMAT_MIME)) {
    throw new Error("Only JPEG, PNG, GIF, and WebP images are supported.");
  }
  const mimeType = FORMAT_MIME[format as SupportedFormat];
  if (mimeType !== declaredMimeType) {
    throw new Error("Image contents do not match the declared type.");
  }

  const frames = metadata.pages && metadata.pages > 0 ? metadata.pages : 1;
  const width = metadata.width ?? 0;
  const frameHeight = metadata.pageHeight ?? metadata.height ?? 0;
  assertSafeProduct(width, frameHeight, frames);

  try {
    if (frames === 1) {
      await sharp(buffer, {
        failOn: "error",
        limitInputPixels: IMAGE_LIMITS.maxPixelsPerFrame,
      }).stats();
    } else {
      for (let page = 0; page < frames; page += 1) {
        await sharp(buffer, {
          failOn: "error",
          limitInputPixels: IMAGE_LIMITS.maxPixelsPerFrame,
          page,
        }).stats();
      }
    }
  } catch {
    throw new Error("Image could not be decoded.");
  }

  const extension = mimeType === "image/jpeg" ? "jpg" : format;
  return { mimeType, extension, width, height: frameHeight, frames };
}
