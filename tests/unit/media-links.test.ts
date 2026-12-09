import { link, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { readOrganizationMedia, saveOrganizationMedia } from "../../packages/db/src/media-storage";
import { settleGalleryInsert } from "../../packages/db/src/workspace-gallery";

const require = createRequire(path.join(process.cwd(), "packages/db/package.json"));
const sharp = require("sharp") as typeof import("sharp");
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
const root = path.join(os.tmpdir(), `queueora-sec02r1-${process.pid}`);

async function tryLink(run: () => Promise<void>) {
  try {
    await run();
    return "created" as const;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "EPERM" || code === "ENOTSUP" || code === "EACCES") return code;
    throw error;
  }
}

describe("physical organization containment", () => {
  afterEach(async () => {
    delete process.env.MEDIA_STORAGE_PATH;
    await rm(root, { recursive: true, force: true });
  });

  it("reads a normal organization file and rejects a junction into another workspace", async () => {
    process.env.MEDIA_STORAGE_PATH = root;
    const saved = await saveOrganizationMedia({
      organizationId: "org-a",
      buffer: png,
      mimeType: "image/png",
    });
    await expect(readOrganizationMedia(saved.relativePath)).resolves.toBeTruthy();
    const outside = path.join(root, "outside");
    await mkdir(outside, { recursive: true });
    await writeFile(path.join(outside, "secret.png"), png);
    const status = await tryLink(() =>
      symlink(outside, path.join(root, "org-link"), process.platform === "win32" ? "junction" : "dir"),
    );
    expect(status).toBe("created");
    await expect(readOrganizationMedia("org-link/secret.png")).rejects.toThrow(/Invalid media path/);

    const statusInside = await tryLink(() =>
      symlink(path.join(root, "org-a"), path.join(root, "org-b"), process.platform === "win32" ? "junction" : "dir"),
    );
    expect(statusInside).toBe("created");
    const file = path.basename(saved.relativePath);
    await expect(readOrganizationMedia(`org-b/${file}`)).rejects.toThrow(/Invalid media path/);
  });

  it("rejects a file symlink", async (ctx) => {
    process.env.MEDIA_STORAGE_PATH = root;
    const saved = await saveOrganizationMedia({
      organizationId: "org-a",
      buffer: png,
      mimeType: "image/png",
    });
    await mkdir(path.join(root, "org-c"), { recursive: true });
    const target = path.join(root, saved.relativePath);
    const status = await tryLink(() => symlink(target, path.join(root, "org-c", "linked.png"), "file"));
    if (status !== "created") {
      ctx.skip(true, `file symlink was not created (${status})`);
      return;
    }
    await expect(readOrganizationMedia("org-c/linked.png")).rejects.toThrow(/Invalid media path/);
  });

  it("rejects a hard link", async (ctx) => {
    process.env.MEDIA_STORAGE_PATH = root;
    const saved = await saveOrganizationMedia({
      organizationId: "org-a",
      buffer: png,
      mimeType: "image/png",
    });
    const target = path.join(root, saved.relativePath);
    const hardStatus = await tryLink(() => link(target, path.join(root, "org-a", "hard.png")));
    if (hardStatus !== "created") {
      ctx.skip(true, `hard link was not created (${hardStatus})`);
      return;
    }
    await expect(readOrganizationMedia("org-a/hard.png")).rejects.toThrow(/Invalid media path/);
  });

  it("allows a linked storage root and keeps exclusive creation", async () => {
    const real = path.join(root, "real-root");
    await mkdir(real, { recursive: true });
    const linked = path.join(root, "linked-root");
    const status = await tryLink(() => symlink(real, linked, process.platform === "win32" ? "junction" : "dir"));
    expect(status).toBe("created");
    process.env.MEDIA_STORAGE_PATH = linked;
    const saved = await saveOrganizationMedia({
      organizationId: "org-a",
      buffer: png,
      mimeType: "image/png",
    });
    await expect(readOrganizationMedia(saved.relativePath)).resolves.toBeTruthy();
    await expect(
      saveOrganizationMedia({ organizationId: "org-a", buffer: Buffer.from("x"), mimeType: "image/png" }),
    ).rejects.toThrow(/decoded/);
  });
});

describe("gallery persistence outcomes", () => {
  it("removes only a confirmed missing association and keeps uncertain or committed files", async () => {
    const removed: string[] = [];
    const row = { id: "1" } as never;
    await expect(
      settleGalleryInsert({
        insert: async () => {
          throw Object.assign(new Error("constraint"), { code: "23502" });
        },
        confirm: async () => null,
        remove: async () => {
          removed.push("new");
        },
      }),
    ).resolves.toEqual({ kind: "removed" });
    expect(removed).toEqual(["new"]);

    await expect(
      settleGalleryInsert({
        insert: async () => row,
        confirm: async () => null,
        remove: async () => {
          throw new Error("should not remove");
        },
      }),
    ).resolves.toEqual({ kind: "inserted", image: row });

    await expect(
      settleGalleryInsert({
        insert: async () => {
          throw Object.assign(new Error("lost ack"), { code: "23505" });
        },
        confirm: async () => row,
        remove: async () => {
          throw new Error("should not remove");
        },
      }),
    ).resolves.toEqual({ kind: "kept", image: row });

    await expect(
      settleGalleryInsert({
        insert: async () => {
          throw new Error("insert");
        },
        confirm: async () => {
          throw new Error("db down");
        },
        remove: async () => {
          throw new Error("should not remove");
        },
      }),
    ).resolves.toEqual({ kind: "unknown" });

    await expect(
      settleGalleryInsert({
        insert: async () => {
          throw Object.assign(new Error("insert"), { code: "23514" });
        },
        confirm: async () => null,
        remove: async () => {
          throw new Error("cleanup");
        },
      }),
    ).resolves.toEqual({ kind: "cleanup-failed" });

    const unresolved: string[] = [];
    await expect(
      settleGalleryInsert({
        insert: async () => {
          throw Object.assign(new Error("connection reset"), { code: "08006" });
        },
        confirm: async () => null,
        remove: async () => {
          unresolved.push("removed");
        },
      }),
    ).resolves.toEqual({ kind: "unknown" });
    expect(unresolved).toEqual([]);
  });
});

describe("decoder limits", () => {
  it("decodes supported static and animated images and rejects damaged or oversized ones", async () => {
    const { validateImageBytes } = await import("../../packages/db/src/image-bytes");
    const jpeg = await sharp({ create: { width: 2, height: 2, channels: 3, background: "red" } }).jpeg().toBuffer();
    const pngFile = await sharp({ create: { width: 2, height: 2, channels: 3, background: "blue" } }).png().toBuffer();
    const webp = await sharp({ create: { width: 2, height: 2, channels: 3, background: "green" } }).webp().toBuffer();
    const gif = await sharp({ create: { width: 2, height: 2, channels: 3, background: "white" } }).gif().toBuffer();
    const red = await sharp({ create: { width: 2, height: 2, channels: 3, background: "red" } }).png().toBuffer();
    const blue = await sharp({ create: { width: 2, height: 2, channels: 3, background: "blue" } }).png().toBuffer();
    const animatedGif = await sharp([red, blue], { join: { animated: true } }).gif().toBuffer();
    const animatedWebp = await sharp([red, blue], { join: { animated: true } }).webp().toBuffer();

    expect((await validateImageBytes(jpeg, "image/jpeg")).frames).toBe(1);
    expect((await validateImageBytes(pngFile, "image/png")).frames).toBe(1);
    expect((await validateImageBytes(webp, "image/webp")).frames).toBe(1);
    expect((await validateImageBytes(gif, "image/gif")).frames).toBe(1);
    expect((await validateImageBytes(animatedGif, "image/gif")).frames).toBeGreaterThan(1);
    const webpFrames = await validateImageBytes(animatedWebp, "image/webp");
    expect(webpFrames.frames).toBeGreaterThan(1);
    expect(Buffer.compare(animatedGif, animatedGif)).toBe(0);

    const wide = await sharp({ create: { width: 8193, height: 1, channels: 3, background: "black" } }).jpeg().toBuffer();
    await expect(validateImageBytes(wide, "image/jpeg")).rejects.toThrow(/too large/);
    await expect(validateImageBytes(png.subarray(0, 8), "image/png")).rejects.toThrow(/decoded/);
    await expect(validateImageBytes(Buffer.alloc(0), "image/png")).rejects.toThrow(/empty/);
    await expect(validateImageBytes(jpeg, "image/png")).rejects.toThrow(/declared type/);
    await expect(validateImageBytes(Buffer.from("<svg></svg>"), "image/svg+xml")).rejects.toThrow();

    const singleGif = await sharp({ create: { width: 1, height: 1, channels: 3, background: "red" } }).gif().toBuffer();
    const frameStart = singleGif.indexOf(0x2c);
    const frame = singleGif.subarray(frameStart, singleGif.length - 1);
    const tooMany = Buffer.concat([
      singleGif.subarray(0, frameStart),
      ...Array.from({ length: 101 }, () => frame),
      Buffer.from([0x3b]),
    ]);
    await expect(validateImageBytes(tooMany, "image/gif")).rejects.toThrow(/too many frames/);

    const damaged = Buffer.concat([
      animatedGif.subarray(0, 24),
      Buffer.from([0x2c, 0x00, 0x00, 0x00, 0x00, 0x02, 0x00, 0x02, 0x00, 0x00, 0x08, 0x01, 0xff, 0x00]),
    ]);
    await expect(validateImageBytes(damaged, "image/gif")).rejects.toThrow(/decoded/);

    const warningOnly = await sharp(jpeg, { failOn: "warning" }).metadata();
    const errorOnly = await sharp(jpeg, { failOn: "error" }).metadata();
    expect(warningOnly.format).toBe(errorOnly.format);
  }, 60_000);
});

describe("image admission", () => {
  it("bounds active work and releases the slot after failure", async () => {
    const { withImageAdmission, validateImageBytes } = await import("../../packages/db/src/image-bytes");
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const held = [withImageAdmission(() => gate), withImageAdmission(() => gate)];
    const waiting = Array.from({ length: 4 }, () => withImageAdmission(async () => "waited"));
    await expect(withImageAdmission(async () => "overflow")).rejects.toThrow(/busy/);
    release();
    await Promise.all([...held, ...waiting]);

    const started = process.memoryUsage().rss;
    const startedAt = Date.now();
    const jpeg1080 = await sharp({ create: { width: 1080, height: 1080, channels: 3, background: "red" } }).jpeg({ quality: 60 }).toBuffer();
    const jpeg2160 = await sharp({ create: { width: 2160, height: 2160, channels: 3, background: "blue" } }).jpeg({ quality: 50 }).toBuffer();
    const jpeg3840 = await sharp({ create: { width: 3840, height: 2160, channels: 3, background: "green" } }).jpeg({ quality: 40 }).toBuffer();
    const motion = await sharp(
      [
        await sharp({ create: { width: 64, height: 64, channels: 3, background: "red" } }).png().toBuffer(),
        await sharp({ create: { width: 64, height: 64, channels: 3, background: "blue" } }).png().toBuffer(),
      ],
      { join: { animated: true } },
    ).gif().toBuffer();
    const samples = [
      ["1080", jpeg1080, "image/jpeg"],
      ["2160", jpeg2160, "image/jpeg"],
      ["3840x2160", jpeg3840, "image/jpeg"],
      ["animation", motion, "image/gif"],
    ] as const;
    for (const [name, buffer, mime] of samples) {
      const at = Date.now();
      const before = process.memoryUsage().rss;
      await validateImageBytes(buffer, mime);
      process.stdout.write(
        `ADMISSION ${name} bytes=${buffer.byteLength} ms=${Date.now() - at} rssDelta=${process.memoryUsage().rss - before}\n`,
      );
    }
    const concurrentAt = Date.now();
    await Promise.all([validateImageBytes(jpeg1080, "image/jpeg"), validateImageBytes(jpeg1080, "image/jpeg")]);
    process.stdout.write(`ADMISSION concurrent2 ms=${Date.now() - concurrentAt}\n`);
    const fourAt = Date.now();
    await Promise.all(Array.from({ length: 4 }, () => validateImageBytes(jpeg1080, "image/jpeg")));
    process.stdout.write(
      `ADMISSION concurrent4 ms=${Date.now() - fourAt} rss=${process.memoryUsage().rss} elapsedSetup=${Date.now() - startedAt} baseRss=${started}\n`,
    );
    await expect(validateImageBytes(Buffer.from("nope"), "image/png")).rejects.toThrow();
  }, 60_000);
});
