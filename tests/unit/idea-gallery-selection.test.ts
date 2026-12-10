import { describe, expect, it } from "vitest";

import { resolveSelectedWorkspacePreview } from "../../apps/web/src/lib/idea-gallery-preview";

const current = { id: "current", name: "Current" };
const previous = { id: "previous", name: "Previous" };

describe("workspace preview selection", () => {
  it("drops a cached preview that belongs to a different image", () => {
    expect(resolveSelectedWorkspacePreview(null, undefined, previous)).toBeNull();
    expect(resolveSelectedWorkspacePreview("current", undefined, previous)).toBeNull();
    expect(resolveSelectedWorkspacePreview("current", undefined, current)).toEqual(current);
    expect(resolveSelectedWorkspacePreview("current", current, previous)).toEqual(current);
  });
});
