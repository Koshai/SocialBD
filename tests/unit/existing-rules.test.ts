import { describe, expect, it } from "vitest";

import { isCaptionLanguage, defaultCaptionBrief } from "../../apps/web/src/lib/caption-brief";
import { isCaptionTone } from "../../apps/web/src/lib/openai-client";
import {
  assertMediaBelongsToOrganization,
  isAllowedImageMimeType,
  getMediaMaxBytes,
} from "../../packages/db/src/media-storage";
import { assertOutboundAllowed } from "../harness/assert-test-env";

describe("existing caption and media rules", () => {
  it("accepts English and Bangla caption languages only", () => {
    expect(isCaptionLanguage("en")).toBe(true);
    expect(isCaptionLanguage("bn")).toBe(true);
    expect(isCaptionLanguage("fr")).toBe(false);
    expect(defaultCaptionBrief("bn")).toContain("ফেসবুক");
  });

  it("accepts the three caption tones", () => {
    expect(isCaptionTone("promotional")).toBe(true);
    expect(isCaptionTone("sales")).toBe(false);
  });

  it("allows only the current image MIME types and an 8 MB cap", () => {
    expect(isAllowedImageMimeType("image/jpeg")).toBe(true);
    expect(isAllowedImageMimeType("image/png")).toBe(true);
    expect(isAllowedImageMimeType("image/gif")).toBe(true);
    expect(isAllowedImageMimeType("image/webp")).toBe(true);
    expect(isAllowedImageMimeType("video/mp4")).toBe(false);
    expect(getMediaMaxBytes()).toBe(8 * 1024 * 1024);
  });

  it("denies a media path owned by another organization", () => {
    expect(() => assertMediaBelongsToOrganization("org-b/file.jpg", "org-a")).toThrow(
      /does not belong/,
    );
  });

  it("rejects provider and social hosts", () => {
    expect(() => assertOutboundAllowed("https://api.openai.com/v1/chat/completions")).toThrow(
      /rejected/,
    );
    expect(() => assertOutboundAllowed("https://graph.facebook.com/v21.0/me")).toThrow(/rejected/);
  });
});
