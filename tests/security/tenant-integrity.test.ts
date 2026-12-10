import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { acceptanceEnv } from "../harness/acceptance-env.mjs";

beforeAll(() => {
  process.env.DATABASE_URL = acceptanceEnv().DATABASE_URL;
});

describe("tenant relationship integrity", () => {
  const cleanup: Array<() => Promise<void>> = [];

  afterAll(async () => {
    for (const run of cleanup.reverse()) {
      await run();
    }
  });

  it("hides historical foreign relationships and blocks provider retrieval", async () => {
    const { pool } = await import("../../packages/db/src/db");
    const { getContentIdea, listContentIdeas, updateContentIdea, markContentIdeaPromoted } = await import(
      "../../packages/db/src/content-ideas"
    );
    const { createPost, getPostForPublish, listDueScheduledPostIds } = await import("../../packages/db/src/posts");
    const ideaId = randomUUID();
    const galleryId = randomUUID();
    const tagId = randomUUID();
    const foreignPostId = randomUUID();
    const badPostId = randomUUID();
    const now = new Date();
    await pool.query(
      `insert into workspace_gallery_image
        (id, organization_id, uploaded_by_user_id, name, category, media_path, media_mime_type, created_at)
       values ($1, 'cs01-org-b', 'cs01-user-owner-b', 'secret-gallery', 'product', 'cs01-org-b/secret.png', 'image/png', now())`,
      [galleryId],
    );
    await pool.query(
      `insert into content_tag (id, organization_id, name, created_at)
       values ($1, 'cs01-org-b', 'secret-tag', now())`,
      [tagId],
    );
    await pool.query(
      `insert into post
        (id, organization_id, connected_account_id, created_by_user_id, body, status, created_at, updated_at)
       values ($1, 'cs01-org-b', 'cs01-account-b', 'cs01-user-owner-b', 'foreign post', 'draft', now(), now())`,
      [foreignPostId],
    );
    await pool.query(
      `insert into content_idea
        (id, organization_id, created_by_user_id, title, body, status, workspace_gallery_id, promoted_post_id, created_at, updated_at)
       values ($1, 'cs01-org-a', 'cs01-user-owner-a', 'own title', 'own body', 'brainstorm', $2, $3, $4, $4)`,
      [ideaId, galleryId, foreignPostId, now],
    );
    await pool.query(
      `insert into content_idea_tag (idea_id, tag_id) values ($1, $2)`,
      [ideaId, tagId],
    );
    await pool.query(
      `insert into post
        (id, organization_id, connected_account_id, created_by_user_id, body, status, scheduled_at, created_at, updated_at)
       values ($1, 'cs01-org-a', 'cs01-account-b', 'cs01-user-owner-a', 'mismatched', 'scheduled', now(), now(), now())`,
      [badPostId],
    );
    cleanup.push(async () => {
      await pool.query("delete from content_idea where id = $1", [ideaId]);
      await pool.query("delete from post where id = any($1::text[])", [[foreignPostId, badPostId]]);
      await pool.query("delete from workspace_gallery_image where id = $1", [galleryId]);
      await pool.query("delete from content_tag where id = $1", [tagId]);
    });

    const detail = await getContentIdea(ideaId, "cs01-org-a");
    expect(detail?.title).toBe("own title");
    expect(detail?.body).toBe("own body");
    expect(detail?.workspaceGalleryId).toBeNull();
    expect(detail?.workspaceGalleryMediaPath).toBeNull();
    expect(detail?.promotedPostId).toBeNull();
    expect(detail?.tags).not.toContain("secret-tag");
    const byTag = await listContentIdeas({ organizationId: "cs01-org-a", tagId });
    expect(byTag.some((row) => row.id === ideaId)).toBe(false);

    await expect(
      updateContentIdea({
        ideaId,
        organizationId: "cs01-org-a",
        workspaceGalleryId: galleryId,
      }),
    ).rejects.toThrow(/not available/);
    await expect(
      markContentIdeaPromoted({
        ideaId,
        organizationId: "cs01-org-a",
        postId: foreignPostId,
      }),
    ).resolves.toBe(false);

    const own = await createPost({
      organizationId: "cs01-org-a",
      connectedAccountId: "cs01-account-a",
      createdByUserId: "cs01-user-owner-a",
      body: "same workspace",
    });
    cleanup.push(async () => {
      await pool.query("delete from post where id = $1", [own.id]);
    });
    await expect(
      createPost({
        organizationId: "cs01-org-a",
        connectedAccountId: "cs01-account-b",
        createdByUserId: "cs01-user-owner-a",
        body: "cross account",
      }),
    ).rejects.toThrow(/not available/);

    expect(await getPostForPublish(badPostId)).toBeNull();
    expect(await listDueScheduledPostIds(100)).not.toContain(badPostId);

    const plan = await pool.query(
      `explain select content_idea.id
       from content_idea
       left join campaign
         on content_idea.campaign_id = campaign.id
        and campaign.organization_id = content_idea.organization_id
       where content_idea.organization_id = 'cs01-org-a'`,
    );
    process.stdout.write(`EXPLAIN idea-list ${plan.rows.map((row) => Object.values(row)[0]).join(" | ")}\n`);
  });
});
