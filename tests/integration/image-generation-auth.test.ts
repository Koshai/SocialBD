import { beforeEach, describe, expect, it, vi } from "vitest";

const actor = { userId: "cs01-user-member-a", organizationId: "cs01-org-a" };

vi.mock("@/lib/dashboard-session", () => ({
  getDashboardSession: async () => ({
    user: { id: actor.userId },
    session: { activeOrganizationId: actor.organizationId },
  }),
}));

import { PUT } from "../../apps/web/src/app/api/briefs/[briefId]/image/route";

describe("image generation route authorization", () => {
  beforeEach(() => {
    actor.userId = "cs01-user-member-a";
  });

  it("rejects a member confirmation on the server", async () => {
    const response = await PUT(
      new Request("http://127.0.0.1/api/briefs/brief/image", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ idempotencyKey: "member-key", quoteMicroUnits: 35520, quoteId: "stale" }),
      }),
      { params: Promise.resolve({ briefId: "not-used" }) },
    );
    expect(response.status).toBe(403);
  });

  it("rejects an owner confirmation while generation is disabled", async () => {
    actor.userId = "cs01-user-owner-a";
    const response = await PUT(
      new Request("http://127.0.0.1/api/briefs/brief/image", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ idempotencyKey: "owner-key", quoteMicroUnits: 35520, quoteId: "quote" }),
      }),
      { params: Promise.resolve({ briefId: "not-used" }) },
    );
    expect(response.status).toBe(403);
    const body = await response.json() as { error?: string };
    expect(body.error).toContain("disabled");
  });
});
