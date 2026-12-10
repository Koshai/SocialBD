import { createRequire } from "node:module";
import { mkdir, rm, symlink } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { validateImageBytes } from "../../packages/db/src/image-bytes";
import {
  assertMediaBelongsToOrganization,
  parseCanonicalMediaPath,
  readOrganizationMedia,
  resolveMediaAbsolutePath,
  saveOrganizationMedia,
} from "../../packages/db/src/media-storage";
import { createSignedMediaUrl, verifySignedMediaToken } from "../../packages/db/src/media-publish-token";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

describe("canonical media paths", () => {
  it("accepts an organization text id and a server-style file name", () => {
    expect(parseCanonicalMediaPath("cs01-org-a/11111111-1111-1111-1111-111111111111.png")).toMatchObject({
      organizationId: "cs01-org-a",
    });
  });

  it("rejects traversal, sibling prefixes, absolute paths, and odd separators", () => {
    for (const sample of [
      "../outside.png",
      "cs01-org-a/../../etc/passwd",
      "cs01-org-a/../cs01-org-b/file.png",
      "/etc/passwd",
      "C:/Windows/notepad.exe",
      "\\\\server\\share\\a.png",
      "cs01-org-a\\file.png",
      "cs01-org-a/file.png:stream",
      "cs01-org-a/file.png\0.jpg",
      "cs01-org-a/file.png%2e%2e",
      "not an id/file.png",
    ]) {
      expect(() => parseCanonicalMediaPath(sample)).toThrow(/Invalid media path/);
    }
  });

  it("rejects a sibling directory that shares the storage prefix", () => {
    const root = path.join(path.sep === "/" ? "/tmp" : "C:/Temp", "queueora-cs01-media");
    process.env.MEDIA_STORAGE_PATH = root;
    const sibling = `${root}-evil`;
    const relative = path.relative(root, path.join(sibling, "secret.png"));
    expect(() => resolveMediaAbsolutePath(relative)).toThrow(/Invalid media path/);
  });

  it("rejects another workspace even when the prefix would match a raw string", () => {
    expect(() => assertMediaBelongsToOrganization("org-b/file.jpg", "org-a")).toThrow(/does not belong/);
    expect(() => assertMediaBelongsToOrganization("org-a-extra/file.jpg", "org-a")).toThrow(/Invalid media path|does not belong/);
  });
});

describe("image bytes", () => {
  it("accepts a real PNG and rejects a MIME mismatch and non-image bytes", async () => {
    await expect(validateImageBytes(PNG, "image/png")).resolves.toMatchObject({ mimeType: "image/png" });
    await expect(validateImageBytes(PNG, "image/jpeg")).rejects.toThrow(/do not match/);
    await expect(validateImageBytes(Buffer.from("not-an-image"), "image/png")).rejects.toThrow(/decoded/);
    await expect(validateImageBytes(Buffer.alloc(0), "image/png")).rejects.toThrow(/empty/);
  });

  it("accepts jpeg, webp, and gif fixtures", async () => {
    const sharp = createRequire(path.join(process.cwd(), "packages/db/package.json"))("sharp") as typeof import("sharp");
    const jpeg = await sharp({
      create: { width: 2, height: 2, channels: 3, background: { r: 1, g: 2, b: 3 } },
    })
      .jpeg()
      .toBuffer();
    const webp = await sharp(PNG).webp().toBuffer();
    const gif = await sharp(PNG).gif().toBuffer();
    await expect(validateImageBytes(jpeg, "image/jpeg")).resolves.toMatchObject({ frames: 1 });
    await expect(validateImageBytes(webp, "image/webp")).resolves.toMatchObject({ mimeType: "image/webp" });
    await expect(validateImageBytes(gif, "image/gif")).resolves.toMatchObject({ mimeType: "image/gif" });
  });
});

describe("filesystem containment", () => {
  const root = path.join(os.tmpdir(), `queueora-sec02-${process.pid}`);

  afterEach(async () => {
    delete process.env.MEDIA_STORAGE_PATH;
    await rm(root, { recursive: true, force: true });
  });

  it("writes exclusively inside the organization directory and reads it back", async () => {
    process.env.MEDIA_STORAGE_PATH = root;
    const saved = await saveOrganizationMedia({
      organizationId: "cs01-org-a",
      buffer: PNG,
      mimeType: "image/png",
    });
    const bytes = await readOrganizationMedia(saved.relativePath);
    expect(bytes.equals(PNG)).toBe(true);
    await expect(
      saveOrganizationMedia({
        organizationId: "cs01-org-a",
        buffer: Buffer.from("nope"),
        mimeType: "image/png",
      }),
    ).rejects.toThrow(/decoded/);
  });

  it("does not follow a linked organization directory", async () => {
    process.env.MEDIA_STORAGE_PATH = root;
    const outside = path.join(root, "outside");
    await mkdir(outside, { recursive: true });
    const org = path.join(root, "cs01-org-a");
    try {
      await symlink(outside, org, process.platform === "win32" ? "junction" : "dir");
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      expect(code).toBe("EPERM");
      return;
    }
    await expect(
      saveOrganizationMedia({
        organizationId: "cs01-org-a",
        buffer: PNG,
        mimeType: "image/png",
      }),
    ).rejects.toThrow(/Invalid media path/);
  });
});

describe("signed media token", () => {
  it("round-trips a canonical path and rejects a tampered token", () => {
    process.env.BETTER_AUTH_SECRET = "cs01-synthetic-secret";
    const url = createSignedMediaUrl("cs01-org-a/file.png");
    const token = url.split("/").pop() ?? "";
    expect(verifySignedMediaToken(token)).toBe("cs01-org-a/file.png");
    expect(() => verifySignedMediaToken(`${token}x`)).toThrow(/Invalid media token/);
    expect(() => parseCanonicalMediaPath("../outside.png")).toThrow(/Invalid media path/);
  });
});
