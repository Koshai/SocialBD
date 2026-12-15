import {
  assertMediaBelongsToOrganization,
  assessInboxRoute,
  channelHasSingleLiveAgent,
  getInboxEventById,
  getReplyAgentForAccount,
  getReplyAgentWithAccountById,
  isAllowedImageMimeType,
  listRecentPublishedPostsForAgent,
  loadFacebookPagePosts,
  questionNeedsImage,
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

  const images: Array<{ mimeType: string; base64: string; caption: string; publishedAt: string; label: string }> = [];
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
        caption: row.body.trim() || "(no caption)",
        publishedAt: row.publishedAt ? row.publishedAt.toISOString() : "unknown time",
        label: `QueueOra image ${images.length + 1}`,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not read post image.";
      console.warn(`[worker] Skipped post image ${row.id}: ${message}`);
    }
  }

  const queueora = lines.length
    ? `QueueOra publishing history (supplementary; posts made outside QueueOra are not in this list):\n${lines.join("\n\n")}`
    : "";
  return {
    postContext: queueora,
    postImages: images,
  };
}

type ReplyImage = { mimeType: string; base64: string; caption?: string; publishedAt?: string; label?: string };

/** Graph images are used only when the question needs a picture and the caption did not already answer it. */
export function assembleLivePostContext(input: {
  question: string;
  localContext: string;
  localImages: ReplyImage[];
  facebook: { text: string; images: ReplyImage[] } | null;
}) {
  const facebookText = input.facebook?.text
    ? `Facebook Page posts retrieved from Meta (includes posts published outside QueueOra):\n${input.facebook.text}`
    : "";
  const postContext = [facebookText, input.localContext].filter(Boolean).join("\n\n");
  const postImages = !questionNeedsImage(input.question)
    ? []
    : (input.facebook ? input.facebook.images : input.localImages).slice(0, MAX_POST_IMAGES);
  return { postContext, postImages };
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
  const generatedFrom = {
    systemPrompt: agent.systemPrompt,
    language: agent.language,
    tone: agent.tone,
    accountId: account.id,
    organizationId: account.organizationId,
    platform: account.platform,
    providerAccountId: account.providerAccountId,
  };
  const incoming = event.incomingText!.trim();

  await updateInboxEventStatus(eventId, { status: "processing" });

  let websiteContext = "";
  try {
    websiteContext = await loadPromotedWebsiteContext({
      providerAccountId: account.providerAccountId,
      accessToken: account.accessToken,
      platform: account.platform,
      question: incoming,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Page website lookup failed.";
    console.warn(`[worker] Page website context unavailable for ${eventId}: ${message}`);
  }

  let localContext = "";
  let localImages: Array<{ mimeType: string; base64: string; caption?: string; publishedAt?: string; label?: string }> = [];
  try {
    const loaded = await loadPublishedPostContext({
      organizationId: account.organizationId,
      connectedAccountId: account.id,
    });
    localContext = loaded.postContext;
    localImages = loaded.postImages;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Published post lookup failed.";
    console.warn(`[worker] Post context unavailable for ${eventId}: ${message}`);
  }

  let facebook: { text: string; images: typeof localImages } | null = null;
  try {
    const loaded = await loadFacebookPagePosts({
      pageId: account.providerAccountId,
      accessToken: account.accessToken,
      platform: account.platform,
      question: incoming,
    });
    facebook = {
      text: loaded.text,
      images: loaded.images.map((image) => ({
        mimeType: image.mimeType,
        base64: image.base64,
        caption: image.caption,
        publishedAt: image.publishedAt,
        label: image.label,
      })),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Facebook post lookup failed.";
    console.warn(`[worker] Facebook post context unavailable for ${eventId}: ${message}`);
  }
  const { postContext, postImages } = assembleLivePostContext({
    question: incoming,
    localContext,
    localImages,
    facebook,
  });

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
    if (!stillExclusive || currentEvent == null || currentMatch == null) {
      await updateInboxEventStatus(eventId, {
        status: "skipped",
        error: "channel_changed_before_delivery",
      });
      console.info(`[worker] Skipped inbox event ${eventId}: channel_changed_before_delivery`);
      return;
    }
    const deliveryAccount = currentMatch.account;
    const identityChanged =
      deliveryAccount.id !== generatedFrom.accountId ||
      deliveryAccount.organizationId !== generatedFrom.organizationId ||
      deliveryAccount.platform !== generatedFrom.platform ||
      deliveryAccount.providerAccountId !== generatedFrom.providerAccountId;
    const instructionsChanged =
      currentMatch.agent.systemPrompt !== generatedFrom.systemPrompt ||
      currentMatch.agent.language !== generatedFrom.language ||
      currentMatch.agent.tone !== generatedFrom.tone;
    if (identityChanged || instructionsChanged) {
      const reason = instructionsChanged
        ? "agent_config_changed_before_delivery"
        : "channel_changed_before_delivery";
      await updateInboxEventStatus(eventId, { status: "skipped", error: reason });
      console.info(`[worker] Skipped inbox event ${eventId}: ${reason}`);
      return;
    }

    if (currentEvent.eventType === "messenger") {
      if (!currentEvent.senderId) {
        throw new Error("Messenger event missing sender id.");
      }

      const isInstagram =
        currentEvent.platform === "instagram" || deliveryAccount.platform === "instagram";

      // IG webhooks use IG user id as entry.id; Send API needs linked Page id (or /me).
      const pageId = await resolveMessengerSendPageId({
        account: deliveryAccount,
        eventPlatform: currentEvent.platform,
        webhookEntryId: currentEvent.pageId,
      });

      await sendMessengerText({
        pageId,
        recipientId: currentEvent.senderId,
        text: replyText,
        pageAccessToken: deliveryAccount.accessToken,
        instagram: isInstagram,
      });
    } else if (currentEvent.eventType === "comment" || currentEvent.eventType === "mention") {
      let commentId: string | null = null;
      try {
        const payload = JSON.parse(currentEvent.payload) as {
          value?: { comment_id?: string; id?: string };
          comment_id?: string;
        };
        commentId =
          payload.value?.comment_id ??
          payload.comment_id ??
          (currentEvent.platform === "instagram" ? payload.value?.id : undefined) ??
          null;
      } catch {
        commentId = null;
      }
      if (!commentId && currentEvent.externalId.includes(":")) {
        commentId = currentEvent.externalId.split(":").slice(1).join(":");
      }
      if (!commentId) {
        throw new Error("Comment event missing comment id.");
      }

      await replyToComment({
        commentId,
        message: replyText,
        pageAccessToken: deliveryAccount.accessToken,
        instagram: currentEvent.platform === "instagram",
      });
    } else {
      throw new Error(`Unsupported event type: ${currentEvent.eventType}`);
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
