import { createRequire } from "node:module";
import path from "node:path";
import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it, vi } from "vitest";

const { Pool } = createRequire(path.resolve("packages/db/package.json"))("pg");

const duringReply = {
  run: async () => "reply",
};

vi.mock("../../apps/worker/src/openai-agent-reply.ts", () => ({
  generateAgentReply: () => duringReply.run(),
}));

import { acceptanceEnv } from "../harness/acceptance-env.mjs";
import {
  channelAdvisoryKey,
  getEnabledAgentForMetaPageOrIg,
  listEnabledChannelConflicts,
  setReplyAgentEnabled,
  upsertReplyAgent,
} from "../../packages/db/src/reply-agents";
import { upsertFacebookPageAccount } from "../../packages/db/src/connected-accounts";

describe("channel exclusivity", () => {
  const created: string[] = [];
  const pages: string[] = [];

  afterEach(async () => {
    duringReply.run = async () => "reply";
    const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
    try {
      if (created.length > 0) {
        await pool.query("delete from inbox_event where id = any($1::text[])", [created]);
        await pool.query("delete from reply_agent where id = any($1::text[])", [created]);
        await pool.query("delete from connected_account where id = any($1::text[])", [created]);
      }
      if (pages.length > 0) {
        await pool.query(
          "delete from reply_agent where connected_account_id in (select id from connected_account where provider_account_id = any($1::text[]))",
          [pages],
        );
        await pool.query("delete from connected_account where provider_account_id = any($1::text[])", [pages]);
      }
    } finally {
      await pool.end();
      created.length = 0;
      pages.length = 0;
    }
  });

  async function insertAccount(input: {
    id: string;
    org: string;
    provider: string;
    status?: string;
    platform?: string;
  }) {
    pages.push(input.provider);
    const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
    try {
      await pool.query(
        `insert into connected_account (
          id, organization_id, platform, provider_account_id, display_name, username,
          picture_url, access_token, token_expires_at, scopes, status, created_at, updated_at
        ) values ($1, $2, $3, $4, $5, null, null, 'fixture-not-a-token', null, null, $6, now(), now())`,
        [input.id, input.org, input.platform ?? "facebook_page", input.provider, input.id, input.status ?? "active"],
      );
      created.push(input.id);
    } finally {
      await pool.end();
    }
  }

  async function insertAgent(input: {
    id: string;
    org: string;
    account: string;
    enabled: boolean;
    replyMessenger?: boolean;
    replyComments?: boolean;
  }) {
    const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
    try {
      await pool.query(
        `insert into reply_agent (
          id, organization_id, connected_account_id, name, system_prompt, language, tone,
          reply_messenger, reply_comments, require_mention, enabled, created_at, updated_at
        ) values ($1, $2, $3, 'agent', 'prompt', 'en', 'friendly', $4, $5, false, $6, now(), now())`,
        [input.id, input.org, input.account, input.replyMessenger ?? true, input.replyComments ?? true, input.enabled],
      );
      created.push(input.id);
    } finally {
      await pool.end();
    }
  }

  async function enabledCount(provider: string) {
    const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
    try {
      const result = await pool.query(
        `select count(*)::int as count from reply_agent r
         join connected_account a on a.id = r.connected_account_id and a.organization_id = r.organization_id
         where a.provider_account_id = $1 and a.status = 'active' and r.enabled = true`,
        [provider],
      );
      return result.rows[0].count as number;
    } finally {
      await pool.end();
    }
  }

  it("lets one concurrent first-time enable commit", async () => {
    const page = `lock-${randomUUID()}`;
    const left = randomUUID();
    const right = randomUUID();
    const leftAgent = randomUUID();
    const rightAgent = randomUUID();
    await insertAccount({ id: left, org: "cs01-org-a", provider: page });
    await insertAccount({ id: right, org: "cs01-org-b", provider: page });
    await insertAgent({ id: leftAgent, org: "cs01-org-a", account: left, enabled: false });
    await insertAgent({ id: rightAgent, org: "cs01-org-b", account: right, enabled: false });

    const results = await Promise.allSettled([
      setReplyAgentEnabled("cs01-org-a", leftAgent, true),
      setReplyAgentEnabled("cs01-org-b", rightAgent, true),
    ]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);
    expect(await enabledCount(page)).toBe(1);
  });

  it("lets one concurrent create-with-enabled commit", async () => {
    const page = `create-${randomUUID()}`;
    const left = randomUUID();
    const right = randomUUID();
    await insertAccount({ id: left, org: "cs01-org-a", provider: page });
    await insertAccount({ id: right, org: "cs01-org-b", provider: page });
    const input = (org: string, account: string) => ({
      organizationId: org,
      connectedAccountId: account,
      name: "agent",
      systemPrompt: "prompt",
      language: "en",
      tone: "friendly",
      replyMessenger: true,
      replyComments: true,
      requireMention: false,
      enabled: true,
    });
    const results = await Promise.allSettled([
      upsertReplyAgent(input("cs01-org-a", left)),
      upsertReplyAgent(input("cs01-org-b", right)),
    ]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(await enabledCount(page)).toBe(1);
  });

  it("serializes create against enable", async () => {
    const page = `mix-${randomUUID()}`;
    const left = randomUUID();
    const right = randomUUID();
    const leftAgent = randomUUID();
    await insertAccount({ id: left, org: "cs01-org-a", provider: page });
    await insertAccount({ id: right, org: "cs01-org-b", provider: page });
    await insertAgent({ id: leftAgent, org: "cs01-org-a", account: left, enabled: false });
    const results = await Promise.allSettled([
      setReplyAgentEnabled("cs01-org-a", leftAgent, true),
      upsertReplyAgent({
        organizationId: "cs01-org-b",
        connectedAccountId: right,
        name: "agent",
        systemPrompt: "prompt",
        language: "en",
        tone: "friendly",
        replyMessenger: false,
        replyComments: true,
        requireMention: false,
        enabled: true,
      }),
    ]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(await enabledCount(page)).toBe(1);
  });

  it("keeps one live agent when reconnect races an enable", async () => {
    const page = `race-${randomUUID()}`;
    const dormant = randomUUID();
    const waking = randomUUID();
    const dormantAgent = randomUUID();
    const wakingAgent = randomUUID();
    await insertAccount({ id: dormant, org: "cs01-org-a", provider: page, status: "inactive" });
    await insertAccount({ id: waking, org: "cs01-org-b", provider: page });
    await insertAgent({ id: dormantAgent, org: "cs01-org-a", account: dormant, enabled: true });
    await insertAgent({ id: wakingAgent, org: "cs01-org-b", account: waking, enabled: false });
    await Promise.allSettled([
      upsertFacebookPageAccount({
        organizationId: "cs01-org-a",
        pageId: page,
        displayName: "page",
        accessToken: "fixture-not-a-token",
        scopes: "",
      }),
      setReplyAgentEnabled("cs01-org-b", wakingAgent, true),
    ]);
    expect(await enabledCount(page)).toBe(1);
  });

  it("disables the reconnecting agent when another channel agent is already live", async () => {
    const page = `reconnect-${randomUUID()}`;
    const dormant = randomUUID();
    const live = randomUUID();
    const dormantAgent = randomUUID();
    const liveAgent = randomUUID();
    await insertAccount({ id: dormant, org: "cs01-org-a", provider: page, status: "inactive" });
    await insertAccount({ id: live, org: "cs01-org-b", provider: page });
    await insertAgent({ id: dormantAgent, org: "cs01-org-a", account: dormant, enabled: true });
    await insertAgent({ id: liveAgent, org: "cs01-org-b", account: live, enabled: true });
    await upsertFacebookPageAccount({
      organizationId: "cs01-org-a",
      pageId: page,
      displayName: "page",
      accessToken: "fixture-not-a-token",
      scopes: "",
    });
    const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
    const rows = await pool.query(
      "select id, status from connected_account where provider_account_id = $1",
      [page],
    );
    const agents = await pool.query(
      "select id, enabled from reply_agent where id = any($1::text[])",
      [[dormantAgent, liveAgent]],
    );
    await pool.end();
    expect(rows.rows.every((row) => row.status === "active")).toBe(true);
    expect(agents.rows.find((row) => row.id === dormantAgent)?.enabled).toBe(false);
    expect(agents.rows.find((row) => row.id === liveAgent)?.enabled).toBe(true);
  });

  it("activates independent channels concurrently", async () => {
    const leftPage = `ind-a-${randomUUID()}`;
    const rightPage = `ind-b-${randomUUID()}`;
    const left = randomUUID();
    const right = randomUUID();
    const leftAgent = randomUUID();
    const rightAgent = randomUUID();
    await insertAccount({ id: left, org: "cs01-org-a", provider: leftPage });
    await insertAccount({ id: right, org: "cs01-org-a", provider: rightPage });
    await insertAgent({ id: leftAgent, org: "cs01-org-a", account: left, enabled: false });
    await insertAgent({ id: rightAgent, org: "cs01-org-a", account: right, enabled: false });
    const results = await Promise.allSettled([
      setReplyAgentEnabled("cs01-org-a", leftAgent, true),
      setReplyAgentEnabled("cs01-org-a", rightAgent, true),
    ]);
    expect(results.every((result) => result.status === "fulfilled")).toBe(true);
  });

  it("treats disjoint event flags as one ambiguous channel", async () => {
    const page = `flags-${randomUUID()}`;
    const left = randomUUID();
    const right = randomUUID();
    await insertAccount({ id: left, org: "cs01-org-a", provider: page });
    await insertAccount({ id: right, org: "cs01-org-b", provider: page });
    await insertAgent({ id: randomUUID(), org: "cs01-org-a", account: left, enabled: true, replyComments: false });
    await insertAgent({ id: randomUUID(), org: "cs01-org-b", account: right, enabled: true, replyMessenger: false });
    const route = await getEnabledAgentForMetaPageOrIg(page, "messenger", "facebook_page");
    expect(route.status).toBe("ambiguous");
    const conflicts = await listEnabledChannelConflicts();
    expect(conflicts.some((row) => row.providerAccountId === page)).toBe(true);
  });

  async function pendingEvent(input: { account: string; agent: string; page: string }) {
    const eventId = randomUUID();
    const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
    await pool.query(
      `insert into inbox_event (
        id, organization_id, connected_account_id, reply_agent_id, platform, event_type,
        external_id, sender_id, page_id, payload, incoming_text, status, created_at, updated_at
      ) values ($1, 'cs01-org-a', $2, $3, 'facebook_page', 'messenger', $4, 'sender', $5, '{}', 'hello', 'pending', now(), now())`,
      [eventId, input.account, input.agent, `msg:${eventId}`, input.page],
    );
    await pool.end();
    created.push(eventId);
    return eventId;
  }

  async function eventStatus(eventId: string) {
    const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
    const stored = await pool.query("select status, error from inbox_event where id = $1", [eventId]);
    await pool.end();
    return stored.rows[0];
  }

  it("does not deliver when the agent is disabled during generation", async () => {
    const page = `gen-off-${randomUUID()}`;
    const account = randomUUID();
    const agent = randomUUID();
    await insertAccount({ id: account, org: "cs01-org-a", provider: page });
    await insertAgent({ id: agent, org: "cs01-org-a", account, enabled: true });
    const eventId = await pendingEvent({ account, agent, page });
    duringReply.run = async () => {
      await setReplyAgentEnabled("cs01-org-a", agent, false);
      return "reply";
    };
    const { processMetaInboxJob } = await import("../../apps/worker/src/meta-inbox-job");
    await processMetaInboxJob(eventId);
    expect(await eventStatus(eventId)).toMatchObject({
      status: "skipped",
      error: "channel_changed_before_delivery",
    });
  });

  it("does not deliver when the account disconnects during generation", async () => {
    const page = `gen-disc-${randomUUID()}`;
    const account = randomUUID();
    const agent = randomUUID();
    await insertAccount({ id: account, org: "cs01-org-a", provider: page });
    await insertAgent({ id: agent, org: "cs01-org-a", account, enabled: true });
    const eventId = await pendingEvent({ account, agent, page });
    duringReply.run = async () => {
      const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
      await pool.query("update connected_account set status = 'inactive' where id = $1", [account]);
      await pool.end();
      return "reply";
    };
    const { processMetaInboxJob } = await import("../../apps/worker/src/meta-inbox-job");
    await processMetaInboxJob(eventId);
    expect(await eventStatus(eventId)).toMatchObject({
      status: "skipped",
      error: "channel_changed_before_delivery",
    });
  });

  it("does not deliver when the channel becomes ambiguous during generation", async () => {
    const page = `gen-amb-${randomUUID()}`;
    const account = randomUUID();
    const other = randomUUID();
    const agent = randomUUID();
    await insertAccount({ id: account, org: "cs01-org-a", provider: page });
    await insertAccount({ id: other, org: "cs01-org-b", provider: page });
    await insertAgent({ id: agent, org: "cs01-org-a", account, enabled: true });
    const eventId = await pendingEvent({ account, agent, page });
    duringReply.run = async () => {
      await insertAgent({ id: randomUUID(), org: "cs01-org-b", account: other, enabled: true });
      return "reply";
    };
    const { processMetaInboxJob } = await import("../../apps/worker/src/meta-inbox-job");
    await processMetaInboxJob(eventId);
    expect(await eventStatus(eventId)).toMatchObject({
      status: "skipped",
      error: "channel_changed_before_delivery",
    });
  });

  it("skips a persisted agent that belongs to another organization", async () => {
    const page = `foreign-${randomUUID()}`;
    const account = randomUUID();
    const agent = randomUUID();
    await insertAccount({ id: account, org: "cs01-org-b", provider: page });
    await insertAgent({ id: agent, org: "cs01-org-a", account, enabled: true });
    const eventId = await pendingEvent({ account, agent, page });
    const { processMetaInboxJob } = await import("../../apps/worker/src/meta-inbox-job");
    await processMetaInboxJob(eventId);
    const stored = await eventStatus(eventId);
    expect(stored.status).toBe("skipped");
    expect(stored.error).not.toBeNull();
  });

  async function holdChannel(key: string) {
    const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
    const client = await pool.connect();
    await client.query("begin");
    await client.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [key]);
    return {
      async release() {
        await client.query("commit");
        client.release();
        await pool.end();
      },
    };
  }

  async function waitForLockWaiter() {
    const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
    try {
      for (let attempt = 0; attempt < 40; attempt += 1) {
        const waiting = await pool.query(
          "select count(*)::int as count from pg_locks where locktype = 'advisory' and not granted",
        );
        if (waiting.rows[0].count > 0) return;
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      throw new Error("channel lock waiter did not appear");
    } finally {
      await pool.end();
    }
  }

  const saveInput = (org: string, account: string) => ({
    organizationId: org,
    connectedAccountId: account,
    name: "agent",
    systemPrompt: "prompt",
    language: "en",
    tone: "friendly",
    replyMessenger: true,
    replyComments: true,
    requireMention: false,
    enabled: true,
  });

  it("rejects enable after the account becomes active while the lock is held", async () => {
    const page = `stale-on-${randomUUID()}`;
    const dormant = randomUUID();
    const live = randomUUID();
    const dormantAgent = randomUUID();
    const liveAgent = randomUUID();
    await insertAccount({ id: dormant, org: "cs01-org-a", provider: page, status: "inactive" });
    await insertAccount({ id: live, org: "cs01-org-b", provider: page });
    await insertAgent({ id: dormantAgent, org: "cs01-org-a", account: dormant, enabled: false });
    await insertAgent({ id: liveAgent, org: "cs01-org-b", account: live, enabled: true });
    const holder = await holdChannel(channelAdvisoryKey("facebook_page", page));
    const pending = setReplyAgentEnabled("cs01-org-a", dormantAgent, true);
    await waitForLockWaiter();
    const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
    await pool.query("update connected_account set status = 'active' where id = $1", [dormant]);
    await pool.end();
    await holder.release();
    await expect(pending).rejects.toThrow(/channel_already_live/);
    expect(await enabledCount(page)).toBe(1);
  });

  it("rejects an enabled save after the account becomes active while the lock is held", async () => {
    const page = `stale-save-${randomUUID()}`;
    const dormant = randomUUID();
    const live = randomUUID();
    const dormantAgent = randomUUID();
    const liveAgent = randomUUID();
    await insertAccount({ id: dormant, org: "cs01-org-a", provider: page, status: "inactive" });
    await insertAccount({ id: live, org: "cs01-org-b", provider: page });
    await insertAgent({ id: dormantAgent, org: "cs01-org-a", account: dormant, enabled: false });
    await insertAgent({ id: liveAgent, org: "cs01-org-b", account: live, enabled: true });
    const holder = await holdChannel(channelAdvisoryKey("facebook_page", page));
    const pending = upsertReplyAgent(saveInput("cs01-org-a", dormant));
    await waitForLockWaiter();
    const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
    await pool.query("update connected_account set status = 'active' where id = $1", [dormant]);
    await pool.end();
    await holder.release();
    await expect(pending).rejects.toThrow(/channel_already_live/);
    expect(await enabledCount(page)).toBe(1);
  });

  it("restarts exclusivity when the provider identity changes while the lock is held", async () => {
    const first = `id-a-${randomUUID()}`;
    const second = `id-b-${randomUUID()}`;
    const moving = randomUUID();
    const occupied = randomUUID();
    const movingAgent = randomUUID();
    const occupiedAgent = randomUUID();
    await insertAccount({ id: moving, org: "cs01-org-a", provider: first, status: "inactive" });
    await insertAccount({ id: occupied, org: "cs01-org-b", provider: second });
    await insertAgent({ id: movingAgent, org: "cs01-org-a", account: moving, enabled: false });
    await insertAgent({ id: occupiedAgent, org: "cs01-org-b", account: occupied, enabled: true });
    const holder = await holdChannel(channelAdvisoryKey("facebook_page", first));
    const pending = setReplyAgentEnabled("cs01-org-a", movingAgent, true);
    await waitForLockWaiter();
    const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
    await pool.query(
      "update connected_account set provider_account_id = $2, status = 'active' where id = $1",
      [moving, second],
    );
    await pool.end();
    await holder.release();
    await expect(pending).rejects.toThrow(/channel_already_live/);
    expect(await enabledCount(second)).toBe(1);
  });

  it("sends with the token read after generation", async () => {
    const page = `token-${randomUUID()}`;
    const account = randomUUID();
    const agent = randomUUID();
    await insertAccount({ id: account, org: "cs01-org-a", provider: page });
    await insertAgent({ id: agent, org: "cs01-org-a", account, enabled: true });
    const eventId = await pendingEvent({ account, agent, page });
    const sent: string[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = async (input, init) => {
      const href = String(input);
      if (href.includes("/messages")) {
        sent.push(new URL(href).searchParams.get("access_token") ?? "");
        return new Response(JSON.stringify({ message_id: "m" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return original(input, init);
    };
    duringReply.run = async () => {
      const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
      await pool.query("update connected_account set access_token = 'fixture-rotated-token' where id = $1", [
        account,
      ]);
      await pool.end();
      return "reply";
    };
    try {
      const { processMetaInboxJob } = await import("../../apps/worker/src/meta-inbox-job");
      await processMetaInboxJob(eventId);
    } finally {
      globalThis.fetch = original;
    }
    expect(sent).toEqual(["fixture-rotated-token"]);
    expect(await eventStatus(eventId)).toMatchObject({ status: "replied" });
  });

  it("keeps exact Instagram identities routable when a shared Page alias is ambiguous", async () => {
    const page = `alias-${randomUUID()}`;
    const leftIg = `ig-a-${randomUUID()}`;
    const rightIg = `ig-b-${randomUUID()}`;
    const left = randomUUID();
    const right = randomUUID();
    await insertAccount({ id: left, org: "cs01-org-a", provider: leftIg, platform: "instagram" });
    await insertAccount({ id: right, org: "cs01-org-b", provider: rightIg, platform: "instagram" });
    const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
    await pool.query("update connected_account set username = $2 where id = any($1::text[])", [
      [left, right],
      `shop|page:${page}`,
    ]);
    await pool.end();
    await insertAgent({ id: randomUUID(), org: "cs01-org-a", account: left, enabled: true });
    await insertAgent({ id: randomUUID(), org: "cs01-org-b", account: right, enabled: true });
    expect((await getEnabledAgentForMetaPageOrIg(page, "messenger", "instagram")).status).toBe("ambiguous");
    expect((await getEnabledAgentForMetaPageOrIg(leftIg, "messenger", "instagram")).status).toBe("matched");
    expect((await getEnabledAgentForMetaPageOrIg(rightIg, "messenger", "instagram")).status).toBe("matched");
  });

  it("discards a reply when agent instructions change during generation", async () => {
    const page = `prompt-${randomUUID()}`;
    const account = randomUUID();
    const agent = randomUUID();
    await insertAccount({ id: account, org: "cs01-org-a", provider: page });
    await insertAgent({ id: agent, org: "cs01-org-a", account, enabled: true });
    const eventId = await pendingEvent({ account, agent, page });
    let sent = false;
    const original = globalThis.fetch;
    globalThis.fetch = async (input, init) => {
      if (String(input).includes("/messages")) {
        sent = true;
        return new Response(JSON.stringify({ message_id: "m" }), { status: 200 });
      }
      return original(input, init);
    };
    duringReply.run = async () => {
      const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
      await pool.query("update reply_agent set system_prompt = 'changed' where id = $1", [agent]);
      await pool.end();
      return "reply";
    };
    try {
      const { processMetaInboxJob } = await import("../../apps/worker/src/meta-inbox-job");
      await processMetaInboxJob(eventId);
    } finally {
      globalThis.fetch = original;
    }
    expect(sent).toBe(false);
    expect(await eventStatus(eventId)).toMatchObject({
      status: "skipped",
      error: "agent_config_changed_before_delivery",
    });
  });

  it("keeps the supported Facebook and Instagram matches", async () => {
    const page = `fb-${randomUUID()}`;
    const ig = `ig-${randomUUID()}`;
    const facebook = randomUUID();
    const instagram = randomUUID();
    await insertAccount({ id: facebook, org: "cs01-org-a", provider: page });
    await insertAccount({
      id: instagram,
      org: "cs01-org-a",
      provider: ig,
      platform: "instagram",
    });
    const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
    await pool.query("update connected_account set username = $2 where id = $1", [instagram, `shop|page:${page}`]);
    await pool.end();
    await insertAgent({ id: randomUUID(), org: "cs01-org-a", account: facebook, enabled: true });
    await insertAgent({ id: randomUUID(), org: "cs01-org-a", account: instagram, enabled: true });
    expect((await getEnabledAgentForMetaPageOrIg(page, "messenger", "facebook_page")).status).toBe("matched");
    expect((await getEnabledAgentForMetaPageOrIg(page, "comment", "instagram")).status).toBe("matched");
  });
});
