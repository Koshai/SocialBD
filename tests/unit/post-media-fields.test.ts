import { describe, expect, it } from "vitest";

import { parsePostMediaFields } from "../../apps/web/src/lib/post-media-fields";

describe("post media field parsing", () => {
  it("treats omitted, null, and blank media as absent and rejects malformed combinations", () => {
    expect(parsePostMediaFields({})).toEqual({ ok: true, mediaPath: null, mediaMimeType: null });
    expect(parsePostMediaFields({ mediaPath: null, mediaMimeType: null })).toEqual({
      ok: true,
      mediaPath: null,
      mediaMimeType: null,
    });
    expect(parsePostMediaFields({ mediaPath: "  ", mediaMimeType: "" })).toEqual({
      ok: true,
      mediaPath: null,
      mediaMimeType: null,
    });
    expect(parsePostMediaFields({ mediaPath: "null" }).ok).toBe(false);
    expect(parsePostMediaFields({ mediaPath: "undefined" }).ok).toBe(false);
    expect(parsePostMediaFields({ mediaPath: 1 }).ok).toBe(false);
    expect(parsePostMediaFields({ mediaPath: true }).ok).toBe(false);
    expect(parsePostMediaFields({ mediaPath: ["a"] }).ok).toBe(false);
    expect(parsePostMediaFields({ mediaPath: { path: "a" } }).ok).toBe(false);
    expect(parsePostMediaFields({ mediaPath: "org/a.png" }).ok).toBe(false);
    expect(parsePostMediaFields({ mediaMimeType: "image/png" }).ok).toBe(false);
    expect(parsePostMediaFields({ mediaPath: "org/a.png", mediaMimeType: "image/png" })).toEqual({
      ok: true,
      mediaPath: "org/a.png",
      mediaMimeType: "image/png",
    });
  });
});
