import {
  assertMediaBelongsToOrganization,
  assessInboxRoute,
  channelHasSingleLiveAgent,
  getInboxEventById,
  getReplyAgentForAccount,
  getReplyAgentWithAccountById,
  isAllowedImageMimeType,
  listRecentPublishedPostsForAgent,
  loadPromotedWebsiteContext,
  readOrganizationMedia,
  replyToComment,
  resolveMessengerSendPageId,
  sendMessengerText,
  updateInboxEventStatus,
} from "@socialbd/db";

import { generateAgentReply } from "./openai-agent-reply";

const MAX_POST_IMAGES = 2;
const MAX_IMAGE_BYTES = 4_000_000;

async function loadPublishedPostContext(input: {
  organizationId: string;
  connectedAccountId: string;
}) {
  const posts = await listRecentPublishedPostsForAgent({
    organizationId: input.organizationId,
    connectedAccountId: input.connectedAccountId,
    limit: 8,
  });

  const lines = posts.map((row, index) => {
    const when = row.publishedAt ? row.publishedAt.toISOString() : "unknown time";
    const caption = row.body.trim() || "(no caption)";
    return `${index + 1}. Published ${when}\n${caption}`;
  });

  const images: Array<{ mimeType: string; base64: string }> = [];
  for (const row of posts) {
    if (images.length >= MAX_POST_IMAGES) break;
    if (!row.mediaPath || !row.mediaMimeType || !isAllowedImageMimeType(row.mediaMimeType)) {
      continue;
    }
    try {
      assertMediaBelongsToOrganization(row.mediaPath, input.organizationId);
      const buffer = await readOrganizationMedia(row.mediaPath);
      if (buffer.byteLength > MAX_IMAGE_BYTES) continue;
      images.push({
        mimeType: row.mediaMimeType,
        base64: buffer.toString("base64"),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not read post image.";
      console.warn(`[worker] Skipped post image ${row.id}: ${message}`);
    }
  }

  return {
    postContext: lines.join("\n\n"),
    postImages: images,
  };
}

export async function processMetaInboxJob(eventId: string) {
  const event = await getInboxEventById(eventId);
  if (!event) {
    console.warn(`[worker] Inbox event ${eventId} not found.`);
    return;
  }

  if (event.status === "replied" || event.status === "skipped") {
    return;
  }

  let matched =
    event.replyAgentId != null ? await getReplyAgentWithAccountById(event.replyAgentId) : null;

  if (!matched && event.replyAgentId == null && event.connectedAccountId) {
    const agent = await getReplyAgentForAccount(event.organizationId, event.connectedAccountId);
    if (agent && agent.organizationId === event.organizationId) {
      matched = await getReplyAgentWithAccountById(agent.id);
    }
  }

  const decision = assessInboxRoute({
    event,
    agent: matched?.agent ?? null,
    account: matched?.account ?? null,
  });
  if (!decision.ok) {
    await updateInboxEventStatus(eventId, {
      status: "skipped",
      error: decision.reason,
    });
    console.info(`[worker] Skipped inbox event ${eventId}: ${decision.reason}`);
    return;
  }

  const { agent, account } = matched!;
  const incoming = event.incomingText!.trim();

  await updateInboxEventStatus(eventId, { status: "processing" });

  let websiteContext = "";
  try {
    websiteContext = await loadPromotedWebsiteContext({
      providerAccountId: account.providerAccountId,
      accessToken: account.accessToken,
      platform: account.platform,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Page website lookup failed.";
    console.warn(`[worker] Page website context unavailable for ${eventId}: ${message}`);
  }

  let postContext = "";
  let postImages: Array<{ mimeType: string; base64: string }> = [];
  try {
    const loaded = await loadPublishedPostContext({
      organizationId: account.organizationId,
      connectedAccountId: account.id,
    });
    postContext = loaded.postContext;
    postImages = loaded.postImages;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Published post lookup failed.";
    console.warn(`[worker] Post context unavailable for ${eventId}: ${message}`);
  }

  try {
    const replyText = await generateAgentReply({
      systemPrompt: agent.systemPrompt,
      language: agent.language,
      tone: agent.tone,
      incomingText: incoming,
      channelName: account.displayName,
      eventType: event.eventType,
      websiteContext,
      postContext,
      postImages,
    });

    const currentEvent = await getInboxEventById(eventId);
    const currentMatch =
      currentEvent?.replyAgentId != null
        ? await getReplyAgentWithAccountById(currentEvent.replyAgentId)
        : null;
    const recheck =
      currentEvent == null
        ? { ok: false as const }
        : assessInboxRoute({
            event: currentEvent,
            agent: currentMatch?.agent ?? null,
            account: currentMatch?.account ?? null,
          });
    const stillExclusive =
      recheck.ok &&
      currentMatch != null &&
      (await channelHasSingleLiveAgent(
        currentMatch.account.platform,
        currentMatch.account.providerAccountId,
        currentMatch.agent.id,
      ));
    if (!stillExclusive) {
      await updateInboxEventStatus(eventId, {
        status: "skipped",
        error: "channel_changed_before_delivery",
      });
      console.info(`[worker] Skipped inbox event ${eventId}: channel_changed_before_delivery`);
      return;
    }

    if (event.eventType === "messenger") {
      if (!event.senderId) {
        throw new Error("Messenger event missing sender id.");
      }

      const isInstagram =
        event.platform === "instagram" || account.platform === "instagram";

      // IG webhooks use IG user id as entry.id; Send API needs linked Page id (or /me).
      const pageId = await resolveMessengerSendPageId({
        account,
        eventPlatform: event.platform,
        webhookEntryId: event.pageId,
      });

      await sendMessengerText({
        pageId,
        recipientId: event.senderId,
        text: replyText,
        pageAccessToken: account.accessToken,
        instagram: isInstagram,
      });
    } else if (event.eventType === "comment" || event.eventType === "mention") {
      let commentId: string | null = null;
      try {
        const payload = JSON.parse(event.payload) as {
          value?: { comment_id?: string; id?: string };
          comment_id?: string;
        };
        commentId =
          payload.value?.comment_id ??
          payload.comment_id ??
          (event.platform === "instagram" ? payload.value?.id : undefined) ??
          null;
      } catch {
        commentId = null;
      }
      if (!commentId && event.externalId.includes(":")) {
        commentId = event.externalId.split(":").slice(1).join(":");
      }
      if (!commentId) {
        throw new Error("Comment event missing comment id.");
      }

      await replyToComment({
        commentId,
        message: replyText,
        pageAccessToken: account.accessToken,
        instagram: event.platform === "instagram",
      });
    } else {
      throw new Error(`Unsupported event type: ${event.eventType}`);
    }

    await updateInboxEventStatus(eventId, {
      status: "replied",
      replyText,
      error: null,
    });
    console.log(`[worker] Replied to inbox event ${eventId}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await updateInboxEventStatus(eventId, {
      status: "failed",
      error: message,
    });
    console.error(`[worker] Inbox event ${eventId} failed:`, message);
    throw error;
  }
}
