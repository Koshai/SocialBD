import { randomUUID } from "node:crypto";

import { beforeAll, describe, expect, it } from "vitest";

import { acceptanceEnv } from "../harness/acceptance-env.mjs";

beforeAll(() => {
  process.env.DATABASE_URL = acceptanceEnv().DATABASE_URL;
});

describe("idea campaign organization boundary", () => {
  it("does not keep a campaign that belongs to another organization", async () => {
    const { createContentIdea } = await import("../../packages/db/src/content-ideas");
    const { pool } = await import("../../packages/db/src/db");
    const campaignId = `cs01-foreign-campaign-${randomUUID()}`;
    const ideaId = randomUUID();
    await pool.query(
      `insert into campaign (id, organization_id, name, created_at, updated_at)
       values ($1, 'cs01-org-b', 'foreign', now(), now())`,
      [campaignId],
    );
    const idea = await createContentIdea({
      organizationId: "cs01-org-a",
      createdByUserId: "cs01-user-owner-a",
      title: `campaign probe ${ideaId}`,
      body: "probe",
      campaignId,
    });
    expect(idea.campaignId).not.toBe(campaignId);
  });
});
