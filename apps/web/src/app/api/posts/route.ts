import {
  requireOwnedStoredImage,
  countPendingApprovalPosts,
  countPostsByStatus,
  countScheduledPosts,
  createPost,
  getConnectedAccountForOrganization,
  markContentIdeaPromoted,
  listPostsFiltered,
  type PostStatus,
} from "@socialbd/db";
import { NextResponse } from "next/server";

import { requireActiveOrganization } from "@/lib/dashboard-session";
import { notifyPostSubmittedForApproval } from "@/lib/approval-notifications";
import { isLinkedInFeatureEnabled, isLinkedInPlatform } from "@/lib/features/linkedin";
import { resolveCanPublishDirectly } from "@/lib/organization-roles";
import { parsePostMediaFields } from "@/lib/post-media-fields";
import { enqueuePublishPost } from "@/lib/publish-queue";
import {
  parsePostHistoryFilter,
  serializePostSnapshot,
  type PostSnapshotJson,
} from "@/lib/posts-api";

const VALID_STATUSES = new Set([
  "all",
  "draft",
  "pending_approval",
  "scheduled",
  "published",
  "failed",
  "rejected",
]);

export async function GET(request: Request) {
  const { organizationId } = await requireActiveOrganization();
  const { searchParams } = new URL(request.url);

  const statusRaw = searchParams.get("status") ?? "all";
  const status = VALID_STATUSES.has(statusRaw) ? statusRaw : "all";
  const filter = parsePostHistoryFilter(searchParams);
  const limitRaw = Number(searchParams.get("limit") ?? "20");
  const limit = Number.isFinite(limitRaw) ? limitRaw : 20;
  const cursor = searchParams.get("cursor") ?? undefined;

  const [{ posts, nextCursor }, counts, scheduledCount, pendingApprovalCount] = await Promise.all([
    listPostsFiltered({
      organizationId,
      status: status === "all" ? "all" : (status as PostStatus),
      platform: filter.platform,
      limit,
      cursor,
    }),
    countPostsByStatus(organizationId),
    countScheduledPosts(organizationId),
    countPendingApprovalPosts(organizationId),
  ]);

  const body: PostSnapshotJson = {
    ...serializePostSnapshot({ posts, scheduledCount, pendingApprovalCount }),
    counts,
    nextCursor,
  };

  return NextResponse.json(body);
}

export async function POST(request: Request) {
  const { organizationId, userId } = await requireActiveOrganization();

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const body =
    typeof json === "object" && json !== null && "body" in json
      ? String((json as { body: unknown }).body)
      : "";
  const connectedAccountId =
    typeof json === "object" && json !== null && "connectedAccountId" in json
      ? String((json as { connectedAccountId: unknown }).connectedAccountId)
      : "";
  const scheduledAtRaw =
    typeof json === "object" && json !== null && "scheduledAt" in json
      ? (json as { scheduledAt: unknown }).scheduledAt
      : null;
  const publishNow =
    typeof json === "object" && json !== null && (json as { publishNow?: boolean }).publishNow === true;
  if (typeof json !== "object" || json === null) {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const media = parsePostMediaFields(json);
  if (!media.ok) {
    return NextResponse.json({ error: media.error }, { status: 400 });
  }
  const { mediaPath, mediaMimeType } = media;
  const submitForApproval =
    typeof json === "object" &&
    json !== null &&
    (json as { submitForApproval?: boolean }).submitForApproval === true;
  const ideaId =
    typeof json === "object" && json !== null && "ideaId" in json
      ? String((json as { ideaId: unknown }).ideaId).trim() || null
      : null;

  const canPublish = await resolveCanPublishDirectly(userId, organizationId);

  if (!connectedAccountId) {
    return NextResponse.json({ error: "Select a channel." }, { status: 400 });
  }

  const account = await getConnectedAccountForOrganization(connectedAccountId, organizationId);
  if (!account) {
    return NextResponse.json({ error: "Channel not found." }, { status: 404 });
  }

  if (!isLinkedInFeatureEnabled() && isLinkedInPlatform(account.platform)) {
    return NextResponse.json({ error: "LinkedIn is not available yet." }, { status: 400 });
  }

  if (account.platform === "instagram" && !mediaPath) {
    return NextResponse.json({ error: "Instagram posts require an image." }, { status: 400 });
  }

  if (account.platform === "linkedin_organization" && !body.trim() && !mediaPath) {
    return NextResponse.json({ error: "LinkedIn posts require a caption or an image." }, { status: 400 });
  }

  let scheduledAt: Date | null = null;
  if (scheduledAtRaw) {
    scheduledAt = new Date(String(scheduledAtRaw));
    if (Number.isNaN(scheduledAt.getTime())) {
      return NextResponse.json({ error: "Invalid schedule time." }, { status: 400 });
    }
  }

  if (publishNow && scheduledAt && scheduledAt.getTime() > Date.now()) {
    return NextResponse.json(
      { error: "Publish now cannot be combined with a future schedule time." },
      { status: 400 },
    );
  }

  const wantsApprovalFlow = Boolean(
    submitForApproval || (!canPublish && (publishNow || scheduledAt)),
  );
  const wantsDraftOnly = !canPublish && !publishNow && !scheduledAt && !submitForApproval;

  if (!canPublish && publishNow && !submitForApproval) {
    return NextResponse.json(
      { error: "Members must submit posts for approval. Use Submit for approval." },
      { status: 403 },
    );
  }

  let storedMime = mediaMimeType;
  if (mediaPath) {
    if (!mediaMimeType) {
      return NextResponse.json({ error: "Image type is missing. Upload again." }, { status: 400 });
    }
    try {
      storedMime = await requireOwnedStoredImage(mediaPath, organizationId, mediaMimeType);
    } catch {
      return NextResponse.json({ error: "Invalid image. Upload again." }, { status: 400 });
    }
  }

  try {
    const created = await createPost({
      organizationId,
      connectedAccountId,
      createdByUserId: userId,
      body,
      mediaPath,
      mediaMimeType: storedMime,
      scheduledAt: publishNow ? null : scheduledAt,
      submitForApproval: wantsApprovalFlow && !wantsDraftOnly,
    });

    if (!created) {
      return NextResponse.json({ error: "Could not save post." }, { status: 500 });
    }

    if (canPublish && publishNow) {
      await enqueuePublishPost(created.id);
    } else if (canPublish && created.status === "scheduled" && created.scheduledAt) {
      await enqueuePublishPost(created.id, created.scheduledAt);
    }

    if (ideaId) {
      await markContentIdeaPromoted({
        ideaId,
        organizationId,
        postId: created.id,
      });
    }

    if (created.status === "pending_approval") {
      void notifyPostSubmittedForApproval({
        postId: created.id,
        organizationId,
        submitterUserId: userId,
      }).catch((error) => {
        console.error("[QueueOra email:approval_request] Failed to send:", error);
      });
    }

    return NextResponse.json({
      post: created,
      publishing:
        canPublish && (publishNow || (created.status === "scheduled" && Boolean(created.scheduledAt))),
      submittedForApproval: created.status === "pending_approval",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save post.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
