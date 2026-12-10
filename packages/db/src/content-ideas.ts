import { and, desc, eq, inArray, sql } from "drizzle-orm";

import { db } from "./db";
import { campaign } from "./schema/campaign";
import { contentIdea } from "./schema/content-idea";
import { contentIdeaTag } from "./schema/content-idea-tag";
import { contentTag } from "./schema/content-tag";
import { user } from "./schema/auth";
import { workspaceGalleryImage } from "./schema/workspace-gallery-image";

import { findOrCreateContentTags } from "./content-tags";
import type { OrganizationRole } from "./members";

export type IdeaStatus = "brainstorm" | "ready" | "archived";

export type ContentIdeaWithMeta = {
  id: string;
  title: string;
  body: string;
  status: IdeaStatus;
  campaignId: string | null;
  campaignName: string | null;
  createdByUserId: string;
  authorName: string;
  promotedPostId: string | null;
  galleryImageId: string | null;
  workspaceGalleryId: string | null;
  workspaceGalleryMediaPath: string | null;
  workspaceGalleryMediaMimeType: string | null;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
};

export function canEditContentIdea(
  role: OrganizationRole | null,
  idea: { createdByUserId: string },
  userId: string,
) {
  if (!role) return false;
  if (role === "owner" || role === "admin") return true;
  return idea.createdByUserId === userId;
}

async function loadTagsForIdeas(ideaIds: string[]) {
  if (ideaIds.length === 0) return new Map<string, string[]>();

  const rows = await db
    .select({
      ideaId: contentIdeaTag.ideaId,
      tagName: contentTag.name,
    })
    .from(contentIdeaTag)
    .innerJoin(contentIdea, eq(contentIdeaTag.ideaId, contentIdea.id))
    .innerJoin(contentTag, and(eq(contentIdeaTag.tagId, contentTag.id), eq(contentTag.organizationId, contentIdea.organizationId)))
    .where(inArray(contentIdeaTag.ideaId, ideaIds));

  const map = new Map<string, string[]>();
  for (const row of rows) {
    const list = map.get(row.ideaId) ?? [];
    list.push(row.tagName);
    map.set(row.ideaId, list);
  }
  return map;
}

const RELATIONSHIP_ERROR = "That relationship is not available.";

function asDb(client: unknown) {
  return client as typeof db;
}

const ownedCampaign = and(
  eq(contentIdea.campaignId, campaign.id),
  eq(campaign.organizationId, contentIdea.organizationId),
);
const ownedGallery = and(
  eq(contentIdea.workspaceGalleryId, workspaceGalleryImage.id),
  eq(workspaceGalleryImage.organizationId, contentIdea.organizationId),
);

const ideaSelect = {
  id: contentIdea.id,
  title: contentIdea.title,
  body: contentIdea.body,
  status: contentIdea.status,
  campaignId: sql<string | null>`case when ${campaign.id} is null then null else ${contentIdea.campaignId} end`,
  campaignName: campaign.name,
  createdByUserId: contentIdea.createdByUserId,
  authorName: user.name,
  promotedPostId: sql<string | null>`case when exists (
    select 1 from post promoted
    where promoted.id = ${contentIdea.promotedPostId}
      and promoted.organization_id = ${contentIdea.organizationId}
  ) then ${contentIdea.promotedPostId} else null end`,
  galleryImageId: contentIdea.galleryImageId,
  workspaceGalleryId: sql<string | null>`case when ${workspaceGalleryImage.id} is null then null else ${contentIdea.workspaceGalleryId} end`,
  workspaceGalleryMediaPath: workspaceGalleryImage.mediaPath,
  workspaceGalleryMediaMimeType: workspaceGalleryImage.mediaMimeType,
  createdAt: contentIdea.createdAt,
  updatedAt: contentIdea.updatedAt,
};

function applyIdeaGalleryFields(input: {
  galleryImageId?: string | null;
  workspaceGalleryId?: string | null;
}) {
  const hasStarter = input.galleryImageId !== undefined;
  const hasWorkspace = input.workspaceGalleryId !== undefined;
  if (!hasStarter && !hasWorkspace) return null;

  const galleryImageId = hasStarter ? (input.galleryImageId ?? null) : null;
  const workspaceGalleryId = hasWorkspace ? (input.workspaceGalleryId ?? null) : null;

  if (galleryImageId && workspaceGalleryId) {
    throw new Error("Choose either a starter or workspace image, not both.");
  }

  if (hasStarter && hasWorkspace) {
    return { galleryImageId, workspaceGalleryId };
  }
  if (hasStarter) {
    return { galleryImageId, workspaceGalleryId: null };
  }
  return { galleryImageId: null, workspaceGalleryId };
}

export async function listContentIdeas(input: {
  organizationId: string;
  status?: IdeaStatus | "all";
  campaignId?: string | "all";
  tagId?: string | "all";
}) {
  const conditions = [eq(contentIdea.organizationId, input.organizationId)];

  if (input.status && input.status !== "all") {
    conditions.push(eq(contentIdea.status, input.status));
  }
  if (input.campaignId && input.campaignId !== "all") {
    conditions.push(eq(contentIdea.campaignId, input.campaignId));
    conditions.push(eq(campaign.organizationId, input.organizationId));
  }

  let ideaIdsForTag: string[] | null = null;
  if (input.tagId && input.tagId !== "all") {
    const tagged = await db
      .select({ ideaId: contentIdeaTag.ideaId })
      .from(contentIdeaTag)
      .innerJoin(contentTag, and(eq(contentIdeaTag.tagId, contentTag.id), eq(contentTag.organizationId, input.organizationId)))
      .innerJoin(contentIdea, and(eq(contentIdeaTag.ideaId, contentIdea.id), eq(contentIdea.organizationId, input.organizationId)))
      .where(eq(contentIdeaTag.tagId, input.tagId));
    ideaIdsForTag = tagged.map((row) => row.ideaId);
    if (ideaIdsForTag.length === 0) {
      return [];
    }
    conditions.push(inArray(contentIdea.id, ideaIdsForTag));
  }

  const rows = await db
    .select(ideaSelect)
    .from(contentIdea)
    .innerJoin(user, eq(contentIdea.createdByUserId, user.id))
    .leftJoin(campaign, ownedCampaign)
    .leftJoin(workspaceGalleryImage, ownedGallery)
    .where(and(...conditions))
    .orderBy(desc(contentIdea.updatedAt));

  const tagMap = await loadTagsForIdeas(rows.map((row) => row.id));

  return rows.map((row) => ({
    ...row,
    status: row.status as IdeaStatus,
    tags: tagMap.get(row.id) ?? [],
  })) as ContentIdeaWithMeta[];
}

export async function getContentIdea(ideaId: string, organizationId: string) {
  const [row] = await db
    .select(ideaSelect)
    .from(contentIdea)
    .innerJoin(user, eq(contentIdea.createdByUserId, user.id))
    .leftJoin(campaign, ownedCampaign)
    .leftJoin(workspaceGalleryImage, ownedGallery)
    .where(and(eq(contentIdea.id, ideaId), eq(contentIdea.organizationId, organizationId)))
    .limit(1);

  if (!row) return null;

  const tagMap = await loadTagsForIdeas([row.id]);

  return {
    ...row,
    status: row.status as IdeaStatus,
    tags: tagMap.get(row.id) ?? [],
  } as ContentIdeaWithMeta;
}

async function syncIdeaTags(
  client: typeof db,
  ideaId: string,
  organizationId: string,
  tagNames: string[],
) {
  await client.delete(contentIdeaTag).where(eq(contentIdeaTag.ideaId, ideaId));

  const tags = await findOrCreateContentTags(organizationId, tagNames, client);
  if (tags.length === 0) return;

  await client.insert(contentIdeaTag).values(
    tags.map((tag) => ({
      ideaId,
      tagId: tag.id,
    })),
  );
}

async function requireCampaign(
  client: typeof db,
  organizationId: string,
  campaignId: string | null,
) {
  if (!campaignId) return null;
  const [row] = await client
    .select({ id: campaign.id })
    .from(campaign)
    .where(and(eq(campaign.id, campaignId), eq(campaign.organizationId, organizationId)))
    .for("update")
    .limit(1);
  if (!row) throw new Error(RELATIONSHIP_ERROR);
  return row.id;
}

async function requireWorkspaceGallery(
  client: typeof db,
  organizationId: string,
  workspaceGalleryId: string | null,
) {
  if (!workspaceGalleryId) return null;
  const [row] = await client
    .select({ id: workspaceGalleryImage.id })
    .from(workspaceGalleryImage)
    .where(
      and(
        eq(workspaceGalleryImage.id, workspaceGalleryId),
        eq(workspaceGalleryImage.organizationId, organizationId),
      ),
    )
    .for("update")
    .limit(1);
  if (!row) throw new Error(RELATIONSHIP_ERROR);
  return row.id;
}

export async function createContentIdea(input: {
  organizationId: string;
  createdByUserId: string;
  title: string;
  body: string;
  status?: IdeaStatus;
  campaignId?: string | null;
  tagNames?: string[];
  galleryImageId?: string | null;
  workspaceGalleryId?: string | null;
}) {
  const title = input.title.trim() || "Untitled idea";
  const body = input.body.trim();
  const now = new Date();
  const id = crypto.randomUUID();
  const galleryFields = applyIdeaGalleryFields(input) ?? {
    galleryImageId: null,
    workspaceGalleryId: null,
  };

  await db.transaction(async (tx) => {
    const campaignId = await requireCampaign(asDb(tx), input.organizationId, input.campaignId ?? null);
    const workspaceGalleryId = await requireWorkspaceGallery(
      asDb(tx),
      input.organizationId,
      galleryFields.workspaceGalleryId,
    );
    await tx.insert(contentIdea).values({
      id,
      organizationId: input.organizationId,
      campaignId,
      createdByUserId: input.createdByUserId,
      title,
      body,
      status: input.status ?? "brainstorm",
      promotedPostId: null,
      galleryImageId: galleryFields.galleryImageId,
      workspaceGalleryId,
      createdAt: now,
      updatedAt: now,
    });
    if (input.tagNames?.length) {
      await syncIdeaTags(asDb(tx), id, input.organizationId, input.tagNames);
    }
  });

  const idea = await getContentIdea(id, input.organizationId);
  if (!idea) {
    throw new Error("Could not create idea.");
  }
  return idea;
}

export async function updateContentIdea(input: {
  ideaId: string;
  organizationId: string;
  title?: string;
  body?: string;
  status?: IdeaStatus;
  campaignId?: string | null;
  tagNames?: string[];
  galleryImageId?: string | null;
  workspaceGalleryId?: string | null;
}) {
  const now = new Date();
  const patch: Partial<typeof contentIdea.$inferInsert> = { updatedAt: now };

  if (input.title !== undefined) patch.title = input.title.trim() || "Untitled idea";
  if (input.body !== undefined) patch.body = input.body.trim();
  if (input.status !== undefined) patch.status = input.status;
  const galleryFields = applyIdeaGalleryFields(input);
  if (galleryFields) {
    patch.galleryImageId = galleryFields.galleryImageId;
  }

  await db.transaction(async (tx) => {
    if (input.campaignId !== undefined) {
      patch.campaignId = await requireCampaign(asDb(tx), input.organizationId, input.campaignId);
    }
    if (galleryFields) {
      patch.workspaceGalleryId = await requireWorkspaceGallery(
        asDb(tx),
        input.organizationId,
        galleryFields.workspaceGalleryId,
      );
    }
    const [updated] = await tx
      .update(contentIdea)
      .set(patch)
      .where(and(eq(contentIdea.id, input.ideaId), eq(contentIdea.organizationId, input.organizationId)))
      .returning({ id: contentIdea.id });
    if (!updated) {
      throw new Error("Idea not found.");
    }
    if (input.tagNames !== undefined) {
      await syncIdeaTags(asDb(tx), input.ideaId, input.organizationId, input.tagNames);
    }
  });

  return getContentIdea(input.ideaId, input.organizationId);
}

export async function deleteContentIdea(ideaId: string, organizationId: string) {
  const [deleted] = await db
    .delete(contentIdea)
    .where(and(eq(contentIdea.id, ideaId), eq(contentIdea.organizationId, organizationId)))
    .returning({ id: contentIdea.id });

  return Boolean(deleted);
}

export async function markContentIdeaPromoted(input: {
  ideaId: string;
  organizationId: string;
  postId: string;
}) {
  const now = new Date();
  const [updated] = await db
    .update(contentIdea)
    .set({
      promotedPostId: input.postId,
      status: "ready",
      updatedAt: now,
    })
    .where(
      and(
        eq(contentIdea.id, input.ideaId),
        eq(contentIdea.organizationId, input.organizationId),
        sql`exists (select 1 from post where post.id = ${input.postId} and post.organization_id = ${input.organizationId})`,
      ),
    )
    .returning({ id: contentIdea.id });

  return Boolean(updated);
}

export async function countIdeasByStatus(organizationId: string) {
  const rows = await db
    .select({
      status: contentIdea.status,
      count: sql<number>`count(*)::int`,
    })
    .from(contentIdea)
    .where(eq(contentIdea.organizationId, organizationId))
    .groupBy(contentIdea.status);

  const counts: Record<IdeaStatus | "all", number> = {
    all: 0,
    brainstorm: 0,
    ready: 0,
    archived: 0,
  };
  for (const row of rows) {
    const status = row.status as IdeaStatus;
    if (status === "brainstorm" || status === "ready" || status === "archived") {
      counts[status] = row.count;
    }
    counts.all += row.count;
  }
  return counts;
}
