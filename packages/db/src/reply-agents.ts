import { and, desc, eq, like, ne, or, sql } from "drizzle-orm";

import { db } from "./db";
import { connectedAccount } from "./schema/connected-account";
import { member, organization } from "./schema/organization";
import { inboxEvent, replyAgent } from "./schema/reply-agent";

export type ReplyAgentRow = typeof replyAgent.$inferSelect;
export type InboxEventRow = typeof inboxEvent.$inferSelect;

export type ReplyAgentWithChannel = ReplyAgentRow & {
  channelName: string;
  platform: string;
  providerAccountId: string;
};

export async function listReplyAgents(organizationId: string) {
  const rows = await db
    .select({
      id: replyAgent.id,
      organizationId: replyAgent.organizationId,
      connectedAccountId: replyAgent.connectedAccountId,
      name: replyAgent.name,
      templateId: replyAgent.templateId,
      systemPrompt: replyAgent.systemPrompt,
      language: replyAgent.language,
      tone: replyAgent.tone,
      replyMessenger: replyAgent.replyMessenger,
      replyComments: replyAgent.replyComments,
      requireMention: replyAgent.requireMention,
      enabled: replyAgent.enabled,
      createdAt: replyAgent.createdAt,
      updatedAt: replyAgent.updatedAt,
      channelName: connectedAccount.displayName,
      platform: connectedAccount.platform,
      providerAccountId: connectedAccount.providerAccountId,
    })
    .from(replyAgent)
    .innerJoin(
      connectedAccount,
      and(
        eq(replyAgent.connectedAccountId, connectedAccount.id),
        eq(replyAgent.organizationId, connectedAccount.organizationId),
      ),
    )
    .where(eq(replyAgent.organizationId, organizationId))
    .orderBy(desc(replyAgent.updatedAt));

  return rows satisfies ReplyAgentWithChannel[];
}

export async function getReplyAgentForAccount(
  organizationId: string,
  connectedAccountId: string,
) {
  const [row] = await db
    .select()
    .from(replyAgent)
    .where(
      and(
        eq(replyAgent.organizationId, organizationId),
        eq(replyAgent.connectedAccountId, connectedAccountId),
      ),
    )
    .limit(1);

  return row ?? null;
}

export async function getReplyAgentWithAccountById(agentId: string) {
  const [row] = await db
    .select({
      agent: replyAgent,
      account: connectedAccount,
    })
    .from(replyAgent)
    .innerJoin(connectedAccount, eq(replyAgent.connectedAccountId, connectedAccount.id))
    .where(eq(replyAgent.id, agentId))
    .limit(1);

  return row ?? null;
}

export type MetaInboxEventKind = "messenger" | "comment" | "mention";

type AgentMatch = { agent: ReplyAgentRow; account: typeof connectedAccount.$inferSelect };

/**
 * The same Page/IG account can be connected (with an enabled agent) in several workspaces.
 * Prefer an agent that actually handles this event type, then the most recently updated one,
 * so Messenger and comment events for one Page resolve to the same workspace deterministically.
 */
export type AgentRouteResult =
  | { status: "matched"; match: AgentMatch }
  | { status: "none" }
  | { status: "ambiguous" };

function handlesEvent(row: AgentMatch, eventKind?: MetaInboxEventKind) {
  if (!eventKind) return true;
  return eventKind === "messenger" ? row.agent.replyMessenger : row.agent.replyComments;
}

function pickAgentForEvent(rows: AgentMatch[], eventKind?: MetaInboxEventKind): AgentRouteResult {
  if (rows.length > 1) return { status: "ambiguous" };
  const match = rows[0];
  if (!match) return { status: "none" };
  if (!handlesEvent(match, eventKind)) return { status: "none" };
  return { status: "matched", match };
}

export function channelAdvisoryKey(platform: string, providerAccountId: string) {
  return `${platform}:${providerAccountId}`;
}

export class LiveAgentConflictError extends Error {
  constructor() {
    super("channel_already_live");
    this.name = "LiveAgentConflictError";
  }
}

type ChannelTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function lockChannel(tx: ChannelTx, platform: string, providerAccountId: string) {
  const key = channelAdvisoryKey(platform, providerAccountId);
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
}

async function otherLiveAgentIds(
  tx: ChannelTx,
  platform: string,
  providerAccountId: string,
  connectedAccountId: string,
) {
  const rows = await tx
    .select({ id: replyAgent.id })
    .from(replyAgent)
    .innerJoin(
      connectedAccount,
      and(
        eq(replyAgent.connectedAccountId, connectedAccount.id),
        eq(replyAgent.organizationId, connectedAccount.organizationId),
      ),
    )
    .where(
      and(
        eq(connectedAccount.platform, platform),
        eq(connectedAccount.providerAccountId, providerAccountId),
        eq(connectedAccount.status, "active"),
        eq(replyAgent.enabled, true),
        ne(connectedAccount.id, connectedAccountId),
      ),
    );
  return rows.map((row) => row.id);
}

export async function getEnabledAgentByProviderAccountId(
  providerAccountId: string,
  eventKind?: MetaInboxEventKind,
  platform?: string,
) {
  const rows = await db
    .select({
      agent: replyAgent,
      account: connectedAccount,
    })
    .from(replyAgent)
    .innerJoin(
      connectedAccount,
      and(
        eq(replyAgent.connectedAccountId, connectedAccount.id),
        eq(replyAgent.organizationId, connectedAccount.organizationId),
      ),
    )
    .where(
      and(
        eq(connectedAccount.providerAccountId, providerAccountId),
        eq(connectedAccount.status, "active"),
        eq(replyAgent.enabled, true),
        platform ? eq(connectedAccount.platform, platform) : undefined,
      ),
    )
    .orderBy(desc(replyAgent.updatedAt));

  return pickAgentForEvent(rows, eventKind);
}

/** Parse linked Facebook Page id from IG account username (`page:{id}` or `handle|page:{id}`). */
export function parseLinkedPageIdFromIgUsername(username: string | null | undefined) {
  if (!username) return null;
  if (username.startsWith("page:")) return username.slice("page:".length) || null;
  const marker = "|page:";
  const idx = username.indexOf(marker);
  if (idx >= 0) return username.slice(idx + marker.length) || null;
  return null;
}

/**
 * Facebook Page id used for Instagram Send API (Page-linked IG).
 * Webhook entry id is the IG user id — never use that for POST .../messages.
 */
export async function resolveMessengerSendPageId(input: {
  account: {
    organizationId: string;
    platform: string;
    providerAccountId: string;
    username: string | null;
    accessToken: string;
  };
  eventPlatform: string;
  webhookEntryId?: string | null;
}) {
  const isInstagram =
    input.eventPlatform === "instagram" || input.account.platform === "instagram";

  if (!isInstagram) {
    return input.webhookEntryId ?? input.account.providerAccountId;
  }

  if (input.account.platform === "facebook_page") {
    return input.account.providerAccountId;
  }

  const fromUsername = parseLinkedPageIdFromIgUsername(input.account.username);
  if (fromUsername) return fromUsername;

  const [pageAccount] = await db
    .select()
    .from(connectedAccount)
    .where(
      and(
        eq(connectedAccount.organizationId, input.account.organizationId),
        eq(connectedAccount.platform, "facebook_page"),
        eq(connectedAccount.accessToken, input.account.accessToken),
        eq(connectedAccount.status, "active"),
      ),
    )
    .limit(1);

  if (pageAccount) return pageAccount.providerAccountId;

  // `/me/messages` with Page access token still works for IG.
  return "me";
}

/**
 * Resolve FB Page id or IG user id to an enabled agent.
 * Messenger webhooks use Page id; IG messaging often uses IG user id.
 * IG accounts store linked Page as username `page:{pageId}` or `handle|page:{pageId}`.
 * Several Instagram users that share one Page alias fail closed. An exact Instagram user id stays its own channel. A shared token is not a routing key.
 */
export async function getEnabledAgentForMetaPageOrIg(
  pageOrIgId: string,
  eventKind?: MetaInboxEventKind,
  platform?: "facebook_page" | "instagram",
) {
  const direct = await getEnabledAgentByProviderAccountId(pageOrIgId, eventKind, platform);
  if (direct.status !== "none") return direct;
  if (platform !== "instagram") return { status: "none" as const };

  const byLinkedUsername = await db
    .select({
      agent: replyAgent,
      account: connectedAccount,
    })
    .from(replyAgent)
    .innerJoin(
      connectedAccount,
      and(
        eq(replyAgent.connectedAccountId, connectedAccount.id),
        eq(replyAgent.organizationId, connectedAccount.organizationId),
      ),
    )
    .where(
      and(
        eq(connectedAccount.platform, "instagram"),
        or(
          eq(connectedAccount.username, `page:${pageOrIgId}`),
          like(connectedAccount.username, `%|page:${pageOrIgId}`),
        ),
        eq(connectedAccount.status, "active"),
        eq(replyAgent.enabled, true),
      ),
    )
    .orderBy(desc(replyAgent.updatedAt));

  return pickAgentForEvent(byLinkedUsername, eventKind);
}

/**
 * A Page/IG account can be connected in several workspaces, but webhooks can only be answered
 * by one agent. Returns the other workspace's live agent for the same channel, if any.
 * `workspaceName` is only revealed when the requesting user is a member of that workspace.
 */
export async function findLiveAgentConflict(input: {
  organizationId: string;
  connectedAccountId: string;
  userId: string;
}) {
  const [account] = await db
    .select({
      platform: connectedAccount.platform,
      providerAccountId: connectedAccount.providerAccountId,
    })
    .from(connectedAccount)
    .where(
      and(
        eq(connectedAccount.id, input.connectedAccountId),
        eq(connectedAccount.organizationId, input.organizationId),
      ),
    )
    .limit(1);
  if (!account) return null;

  const conflicts = await db
    .select({
      agentId: replyAgent.id,
      organizationId: replyAgent.organizationId,
      workspaceName: organization.name,
    })
    .from(replyAgent)
    .innerJoin(
      connectedAccount,
      and(
        eq(replyAgent.connectedAccountId, connectedAccount.id),
        eq(replyAgent.organizationId, connectedAccount.organizationId),
      ),
    )
    .innerJoin(organization, eq(replyAgent.organizationId, organization.id))
    .where(
      and(
        eq(connectedAccount.platform, account.platform),
        eq(connectedAccount.providerAccountId, account.providerAccountId),
        eq(connectedAccount.status, "active"),
        eq(replyAgent.enabled, true),
        ne(connectedAccount.id, input.connectedAccountId),
      ),
    )
    .for("update");
  const conflict = conflicts[0];
  if (!conflict) return null;

  const [membership] = await db
    .select({ id: member.id })
    .from(member)
    .where(and(eq(member.organizationId, conflict.organizationId), eq(member.userId, input.userId)))
    .limit(1);

  return {
    agentId: conflict.agentId,
    workspaceName: membership ? conflict.workspaceName : null,
  };
}

export function liveAgentConflictMessage(workspaceName: string | null) {
  return workspaceName
    ? `This channel already has a live agent in your workspace "${workspaceName}". ` +
        "Turn it off or delete it there first — only one live agent per Page/Instagram account is allowed."
    : "This channel already has a live agent in another QueueOra workspace. " +
        "Only one live agent per Page/Instagram account is allowed.";
}

export async function upsertReplyAgent(input: {
  organizationId: string;
  connectedAccountId: string;
  name: string;
  templateId?: string | null;
  systemPrompt: string;
  language: string;
  tone: string;
  replyMessenger: boolean;
  replyComments: boolean;
  requireMention: boolean;
  enabled: boolean;
}) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const saved = await db.transaction(async (tx) => {
    const [account] = await tx
      .select()
      .from(connectedAccount)
      .where(
        and(
          eq(connectedAccount.id, input.connectedAccountId),
          eq(connectedAccount.organizationId, input.organizationId),
        ),
      )
      .limit(1);
    if (!account) return undefined;

    await lockChannel(tx, account.platform, account.providerAccountId);
    const [lockedAccount] = await tx
      .select()
      .from(connectedAccount)
      .where(
        and(
          eq(connectedAccount.id, input.connectedAccountId),
          eq(connectedAccount.organizationId, input.organizationId),
        ),
      )
      .limit(1);
    if (!lockedAccount) return undefined;
    if (
      lockedAccount.platform !== account.platform ||
      lockedAccount.providerAccountId !== account.providerAccountId
    ) {
      return { identityChanged: true as const };
    }
    const [existing] = await tx
      .select()
      .from(replyAgent)
      .where(
        and(
          eq(replyAgent.organizationId, input.organizationId),
          eq(replyAgent.connectedAccountId, input.connectedAccountId),
        ),
      )
      .limit(1);
    const willBeLive = input.enabled && lockedAccount.status === "active";
    if (willBeLive) {
      const others = await otherLiveAgentIds(
        tx,
        lockedAccount.platform,
        lockedAccount.providerAccountId,
        lockedAccount.id,
      );
      if (others.length > 0) throw new LiveAgentConflictError();
    }

    const now = new Date();
    if (existing) {
      const [updated] = await tx
        .update(replyAgent)
        .set({
          name: input.name,
          templateId: input.templateId ?? null,
          systemPrompt: input.systemPrompt,
          language: input.language,
          tone: input.tone,
          replyMessenger: input.replyMessenger,
          replyComments: input.replyComments,
          requireMention: input.requireMention,
          enabled: input.enabled,
          updatedAt: now,
        })
        .where(eq(replyAgent.id, existing.id))
        .returning();
      return updated;
    }

    const [created] = await tx
      .insert(replyAgent)
      .values({
        id: crypto.randomUUID(),
        organizationId: input.organizationId,
        connectedAccountId: input.connectedAccountId,
        name: input.name,
        templateId: input.templateId ?? null,
        systemPrompt: input.systemPrompt,
        language: input.language,
        tone: input.tone,
        replyMessenger: input.replyMessenger,
        replyComments: input.replyComments,
        requireMention: input.requireMention,
        enabled: input.enabled,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    return created;
    });
    if (saved && "identityChanged" in saved) continue;
    return saved;
  }
  throw new Error("channel_identity_changed");
}

export async function getReplyAgentById(organizationId: string, agentId: string) {
  const [row] = await db
    .select()
    .from(replyAgent)
    .where(and(eq(replyAgent.id, agentId), eq(replyAgent.organizationId, organizationId)))
    .limit(1);
  return row ?? null;
}

export async function setReplyAgentEnabled(
  organizationId: string,
  agentId: string,
  enabled: boolean,
) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const saved = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(replyAgent)
        .where(and(eq(replyAgent.id, agentId), eq(replyAgent.organizationId, organizationId)))
        .limit(1);
      if (!existing) return null;

      const [account] = await tx
        .select()
        .from(connectedAccount)
        .where(eq(connectedAccount.id, existing.connectedAccountId))
        .limit(1);
      if (!account || account.organizationId !== organizationId) return null;

      await lockChannel(tx, account.platform, account.providerAccountId);
      const [lockedAccount] = await tx
        .select()
        .from(connectedAccount)
        .where(
          and(
            eq(connectedAccount.id, account.id),
            eq(connectedAccount.organizationId, organizationId),
          ),
        )
        .limit(1);
      if (!lockedAccount) return null;
      if (
        lockedAccount.platform !== account.platform ||
        lockedAccount.providerAccountId !== account.providerAccountId
      ) {
        return { identityChanged: true as const };
      }
      if (enabled && lockedAccount.status === "active") {
        const others = await otherLiveAgentIds(
          tx,
          lockedAccount.platform,
          lockedAccount.providerAccountId,
          lockedAccount.id,
        );
        if (others.length > 0) throw new LiveAgentConflictError();
      }

      const [row] = await tx
        .update(replyAgent)
        .set({ enabled, updatedAt: new Date() })
        .where(eq(replyAgent.id, existing.id))
        .returning();
      return row ?? null;
    });
    if (saved && "identityChanged" in saved) continue;
    return saved;
  }
  throw new Error("channel_identity_changed");
}

export async function disableOwnLiveAgentIfTaken(
  tx: ChannelTx,
  input: { organizationId: string; connectedAccountId: string; platform: string; providerAccountId: string },
) {
  const [agent] = await tx
    .select()
    .from(replyAgent)
    .where(
      and(
        eq(replyAgent.organizationId, input.organizationId),
        eq(replyAgent.connectedAccountId, input.connectedAccountId),
      ),
    )
    .limit(1);
  if (!agent?.enabled) return { repliesDisabled: false };
  const others = await otherLiveAgentIds(
    tx,
    input.platform,
    input.providerAccountId,
    input.connectedAccountId,
  );
  if (others.length === 0) return { repliesDisabled: false };
  await tx
    .update(replyAgent)
    .set({ enabled: false, updatedAt: new Date() })
    .where(eq(replyAgent.id, agent.id));
  return { repliesDisabled: true };
}

export async function channelHasSingleLiveAgent(
  platform: string,
  providerAccountId: string,
  agentId: string,
) {
  const rows = await db
    .select({ id: replyAgent.id })
    .from(replyAgent)
    .innerJoin(
      connectedAccount,
      and(
        eq(replyAgent.connectedAccountId, connectedAccount.id),
        eq(replyAgent.organizationId, connectedAccount.organizationId),
      ),
    )
    .where(
      and(
        eq(connectedAccount.platform, platform),
        eq(connectedAccount.providerAccountId, providerAccountId),
        eq(connectedAccount.status, "active"),
        eq(replyAgent.enabled, true),
      ),
    );
  return rows.length === 1 && rows[0]?.id === agentId;
}

export async function listEnabledChannelConflicts() {
  const result = await db.execute(sql`
    select a.platform, a.provider_account_id as "providerAccountId", count(*)::int as "enabledCount"
    from reply_agent r
    join connected_account a
      on a.id = r.connected_account_id
     and a.organization_id = r.organization_id
    where r.enabled = true
      and a.status = 'active'
    group by a.platform, a.provider_account_id
    having count(*) > 1
  `);
  return result.rows as Array<{ platform: string; providerAccountId: string; enabledCount: number }>;
}

export async function deleteReplyAgent(organizationId: string, agentId: string) {
  const [row] = await db
    .delete(replyAgent)
    .where(and(eq(replyAgent.id, agentId), eq(replyAgent.organizationId, organizationId)))
    .returning({ id: replyAgent.id });
  return Boolean(row);
}

export async function createInboxEvent(input: {
  organizationId: string;
  connectedAccountId?: string | null;
  replyAgentId?: string | null;
  platform: string;
  eventType: string;
  externalId: string;
  senderId?: string | null;
  pageId?: string | null;
  payload: string;
  incomingText?: string | null;
}) {
  const now = new Date();
  try {
    const [row] = await db
      .insert(inboxEvent)
      .values({
        id: crypto.randomUUID(),
        organizationId: input.organizationId,
        connectedAccountId: input.connectedAccountId ?? null,
        replyAgentId: input.replyAgentId ?? null,
        platform: input.platform,
        eventType: input.eventType,
        externalId: input.externalId,
        senderId: input.senderId ?? null,
        pageId: input.pageId ?? null,
        payload: input.payload,
        incomingText: input.incomingText ?? null,
        replyText: null,
        status: "pending",
        error: null,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    return { event: row, duplicate: false as const };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("inbox_event_external_id") || message.includes("duplicate")) {
      return { event: null, duplicate: true as const };
    }
    throw error;
  }
}

export type InboxRouteReason =
  | "agent_account_org_mismatch"
  | "event_org_mismatch"
  | "agent_disabled"
  | "account_inactive"
  | "platform_mismatch"
  | "provider_identity_mismatch"
  | "event_flag_disabled"
  | "empty_incoming_text"
  | "missing_agent";

export function assessInboxRoute(input: {
  event: {
    organizationId: string;
    connectedAccountId: string | null;
    platform: string;
    eventType: string;
    pageId: string | null;
    incomingText: string | null;
  };
  agent: {
    organizationId: string;
    connectedAccountId: string;
    enabled: boolean;
    replyMessenger: boolean;
    replyComments: boolean;
  } | null;
  account: {
    id: string;
    organizationId: string;
    platform: string;
    providerAccountId: string;
    status: string;
    username: string | null;
  } | null;
}): { ok: true } | { ok: false; reason: InboxRouteReason } {
  const { event, agent, account } = input;
  if (!agent || !account) return { ok: false, reason: "missing_agent" };
  if (agent.organizationId !== account.organizationId || agent.connectedAccountId !== account.id) {
    return { ok: false, reason: "agent_account_org_mismatch" };
  }
  if (
    event.organizationId !== agent.organizationId ||
    event.connectedAccountId !== account.id
  ) {
    return { ok: false, reason: "event_org_mismatch" };
  }
  if (!agent.enabled) return { ok: false, reason: "agent_disabled" };
  if (account.status !== "active") return { ok: false, reason: "account_inactive" };
  if (event.platform === "instagram") {
    if (account.platform !== "instagram") return { ok: false, reason: "platform_mismatch" };
    const linkedPage = parseLinkedPageIdFromIgUsername(account.username);
    const identityOk =
      account.providerAccountId === event.pageId || (linkedPage != null && linkedPage === event.pageId);
    if (!identityOk) return { ok: false, reason: "provider_identity_mismatch" };
  } else if (event.platform === "facebook_page") {
    if (account.platform !== "facebook_page" || account.providerAccountId !== event.pageId) {
      return { ok: false, reason: "provider_identity_mismatch" };
    }
  } else {
    return { ok: false, reason: "platform_mismatch" };
  }
  if (event.eventType === "messenger" && !agent.replyMessenger) {
    return { ok: false, reason: "event_flag_disabled" };
  }
  if ((event.eventType === "comment" || event.eventType === "mention") && !agent.replyComments) {
    return { ok: false, reason: "event_flag_disabled" };
  }
  if (!event.incomingText?.trim()) return { ok: false, reason: "empty_incoming_text" };
  return { ok: true };
}

export async function getInboxEventById(id: string) {
  const [row] = await db.select().from(inboxEvent).where(eq(inboxEvent.id, id)).limit(1);
  return row ?? null;
}

export async function updateInboxEventStatus(
  id: string,
  patch: {
    status: string;
    replyText?: string | null;
    error?: string | null;
  },
) {
  const [row] = await db
    .update(inboxEvent)
    .set({
      status: patch.status,
      replyText: patch.replyText ?? undefined,
      error: patch.error ?? undefined,
      updatedAt: new Date(),
    })
    .where(eq(inboxEvent.id, id))
    .returning();
  return row ?? null;
}

export async function listRecentInboxEvents(organizationId: string, limit = 30) {
  return db
    .select()
    .from(inboxEvent)
    .where(eq(inboxEvent.organizationId, organizationId))
    .orderBy(desc(inboxEvent.createdAt))
    .limit(limit);
}

export async function getConnectedAccountByProviderId(providerAccountId: string) {
  const [row] = await db
    .select()
    .from(connectedAccount)
    .where(
      and(eq(connectedAccount.providerAccountId, providerAccountId), eq(connectedAccount.status, "active")),
    )
    .limit(1);
  return row ?? null;
}

export async function listMetaChannelsForAgents(organizationId: string) {
  return db
    .select({
      id: connectedAccount.id,
      platform: connectedAccount.platform,
      displayName: connectedAccount.displayName,
      username: connectedAccount.username,
      providerAccountId: connectedAccount.providerAccountId,
      pictureUrl: connectedAccount.pictureUrl,
    })
    .from(connectedAccount)
    .where(
      and(
        eq(connectedAccount.organizationId, organizationId),
        eq(connectedAccount.status, "active"),
        or(
          eq(connectedAccount.platform, "facebook_page"),
          eq(connectedAccount.platform, "instagram"),
        ),
      ),
    )
    .orderBy(desc(connectedAccount.updatedAt));
}
