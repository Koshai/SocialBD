import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { acceptanceEnv } from "../harness/acceptance-env.mjs";

beforeAll(() => {
  process.env.DATABASE_URL = acceptanceEnv().DATABASE_URL;
});

describe("idea campaign organization boundary", () => {
  const created: string[] = [];

  afterAll(async () => {
    const { pool } = await import("../../packages/db/src/db");
    if (created.length > 0) {
      await pool.query("delete from campaign where id = any($1::text[])", [created]);
    }
  });

  it("does not keep a campaign that belongs to another organization", async () => {
    const { createContentIdea, getContentIdea, listContentIdeas, updateContentIdea } = await import(
      "../../packages/db/src/content-ideas"
    );
    const { pool } = await import("../../packages/db/src/db");
    const campaignId = `cs01-foreign-campaign-${randomUUID()}`;
    created.push(campaignId);
    await pool.query(
      `insert into campaign (id, organization_id, name, created_at, updated_at)
       values ($1, 'cs01-org-b', 'foreign-secret', now(), now())`,
      [campaignId],
    );

    await expect(
      createContentIdea({
        organizationId: "cs01-org-a",
        createdByUserId: "cs01-user-owner-a",
        title: `campaign probe ${randomUUID()}`,
        body: "probe",
        campaignId,
      }),
    ).rejects.toThrow(/not available/);
    const leaked = await pool.query("select id from content_idea where campaign_id = $1", [campaignId]);
    expect(leaked.rowCount).toBe(0);

    const [own] = (
      await pool.query(
        `insert into campaign (id, organization_id, name, created_at, updated_at)
         values ($1, 'cs01-org-a', 'own', now(), now()) returning id`,
        [`cs01-own-campaign-${randomUUID()}`],
      )
    ).rows as Array<{ id: string }>;
    created.push(own.id);
    const idea = await createContentIdea({
      organizationId: "cs01-org-a",
      createdByUserId: "cs01-user-owner-a",
      title: "owned campaign",
      body: "kept",
      campaignId: own.id,
    });
    expect(idea.campaignId).toBe(own.id);
    const before = idea.updatedAt;

    await expect(
      updateContentIdea({
        ideaId: idea.id,
        organizationId: "cs01-org-a",
        campaignId,
        title: "should-not-stick",
      }),
    ).rejects.toThrow(/not available/);
    const unchanged = await getContentIdea(idea.id, "cs01-org-a");
    expect(unchanged?.title).toBe("owned campaign");
    expect(unchanged?.campaignId).toBe(own.id);
    expect(unchanged?.updatedAt.getTime()).toBe(before.getTime());

    await pool.query(
      "update content_idea set campaign_id = $1 where id = $2",
      [campaignId, idea.id],
    );
    const detail = await getContentIdea(idea.id, "cs01-org-a");
    expect(detail?.body).toBe("kept");
    expect(detail?.campaignId).toBeNull();
    expect(detail?.campaignName).toBeNull();
    const listed = await listContentIdeas({ organizationId: "cs01-org-a", campaignId });
    expect(listed.some((row) => row.id === idea.id)).toBe(false);
    const missing = `cs01-missing-${randomUUID()}`;
    await expect(
      updateContentIdea({
        ideaId: idea.id,
        organizationId: "cs01-org-a",
        campaignId: missing,
      }),
    ).rejects.toThrow(/not available/);
    await pool.query("delete from content_idea where id = $1", [idea.id]);
  });
});
