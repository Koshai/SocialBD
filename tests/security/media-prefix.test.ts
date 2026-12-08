import path from "node:path";

import { describe, expect, it } from "vitest";

import { resolveMediaAbsolutePath } from "../../packages/db/src/media-storage";

describe("media path confinement", () => {
  it("rejects a parent-directory path", () => {
    expect(() => resolveMediaAbsolutePath("../outside.png")).toThrow(/Invalid media path/);
  });

  it("rejects a sibling directory that shares the storage prefix", () => {
    const root = path.join(path.sep === "/" ? "/tmp" : "C:/Temp", "queueora-cs01-media");
    process.env.MEDIA_STORAGE_PATH = root;
    const sibling = `${root}-evil`;
    const relative = path.relative(root, path.join(sibling, "secret.png"));
    expect(() => resolveMediaAbsolutePath(relative)).toThrow(/Invalid media path/);
  });
});
