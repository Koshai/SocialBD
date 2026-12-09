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
          throw new Error("constraint");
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
          throw new Error("lost ack");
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
          throw new Error("insert");
        },
        confirm: async () => null,
        remove: async () => {
          throw new Error("cleanup");
        },
      }),
    ).resolves.toEqual({ kind: "cleanup-failed" });
  });
});

describe("decoder limits", () => {
  it("rejects an oversized dimension without a huge buffer", async () => {
    const wide = await sharp({
      create: { width: 8193, height: 1, channels: 3, background: { r: 0, g: 0, b: 0 } },
    })
      .jpeg()
      .toBuffer();
    const { validateImageBytes } = await import("../../packages/db/src/image-bytes");
    await expect(validateImageBytes(wide, "image/jpeg")).rejects.toThrow(/too large|decoded/);
    await expect(validateImageBytes(png.subarray(0, 8), "image/png")).rejects.toThrow(/decoded/);
    await expect(validateImageBytes(Buffer.from("<svg></svg>"), "image/png")).rejects.toThrow();
  });
});
