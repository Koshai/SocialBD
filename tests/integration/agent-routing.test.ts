import { createRequire } from "node:module";
import path from "node:path";
import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it } from "vitest";

const { Pool } = createRequire(path.resolve("packages/db/package.json"))("pg");

import { acceptanceEnv } from "../harness/acceptance-env.mjs";

describe("agent routing", () => {
  const created: string[] = [];

  afterEach(async () => {
    const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
    try {
      if (created.length > 0) {
        await pool.query("delete from inbox_event where id = any($1::text[])", [created]);
        await pool.query("delete from reply_agent where id = any($1::text[])", [created]);
        await pool.query("delete from connected_account where id = any($1::text[])", [created]);
      }
    } finally {
      await pool.end();
      created.length = 0;
    }
  });

  async function insertAccount(input: {
    id: string;
    org: string;
    platform: string;
    provider: string;
    username?: string | null;
    status?: string;
  }) {
    const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
    try {
      await pool.query(
        `insert into connected_account (
          id, organization_id, platform, provider_account_id, display_name, username,
          picture_url, access_token, token_expires_at, scopes, status, created_at, updated_at
        ) values ($1, $2, $3, $4, $5, $6, null, 'fixture-not-a-token', null, null, $7, now(), now())`,
        [
          input.id,
          input.org,
          input.platform,
          input.provider,
          input.id,
          input.username ?? null,
          input.status ?? "active",
        ],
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
        [
          input.id,
          input.org,
          input.account,
          input.replyMessenger ?? true,
          input.replyComments ?? true,
          input.enabled,
        ],
      );
      created.push(input.id);
    } finally {
      await pool.end();
    }
  }

  it("routes one enabled agent when the same page is connected twice and rejects ambiguity", async () => {
    const page = `page-${randomUUID()}`;
    const enabledAccount = randomUUID();
    const disabledAccount = randomUUID();
    const enabledAgent = randomUUID();
    const disabledAgent = randomUUID();
    await insertAccount({ id: enabledAccount, org: "cs01-org-a", platform: "facebook_page", provider: page });
    await insertAccount({ id: disabledAccount, org: "cs01-org-b", platform: "facebook_page", provider: page });
    await insertAgent({ id: enabledAgent, org: "cs01-org-a", account: enabledAccount, enabled: true });
    await insertAgent({ id: disabledAgent, org: "cs01-org-b", account: disabledAccount, enabled: false });

    const { getEnabledAgentForMetaPageOrIg, findLiveAgentConflict } = await import(
      "../../packages/db/src/reply-agents"
    );
    const matched = await getEnabledAgentForMetaPageOrIg(page, "messenger", "facebook_page");
    expect(matched.status).toBe("matched");
    if (matched.status === "matched") expect(matched.match.agent.id).toBe(enabledAgent);

    const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
    await pool.query("update reply_agent set enabled = false where id = $1", [enabledAgent]);
    await pool.end();
    expect((await getEnabledAgentForMetaPageOrIg(page, "messenger", "facebook_page")).status).toBe("none");

    const pool2 = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
    await pool2.query("update reply_agent set enabled = true where id = any($1::text[])", [
      [enabledAgent, disabledAgent],
    ]);
    await pool2.end();
    expect((await getEnabledAgentForMetaPageOrIg(page, "comment", "facebook_page")).status).toBe("ambiguous");

    const conflict = await findLiveAgentConflict({
      organizationId: "cs01-org-a",
      connectedAccountId: enabledAccount,
      userId: "cs01-user-owner-a",
    });
    expect(conflict?.agentId).toBe(disabledAgent);
  });

  it("keeps Instagram linked-page routing off Facebook identifiers", async () => {
    const page = `igpage-${randomUUID()}`;
    const igAccount = randomUUID();
    const igAgent = randomUUID();
    await insertAccount({
      id: igAccount,
      org: "cs01-org-a",
      platform: "instagram",
      provider: `ig-${randomUUID()}`,
      username: `shop|page:${page}`,
    });
    await insertAgent({ id: igAgent, org: "cs01-org-a", account: igAccount, enabled: true });
    const { getEnabledAgentForMetaPageOrIg } = await import("../../packages/db/src/reply-agents");
    const ig = await getEnabledAgentForMetaPageOrIg(page, "messenger", "instagram");
    expect(ig.status).toBe("matched");
    const fb = await getEnabledAgentForMetaPageOrIg(page, "messenger", "facebook_page");
    expect(fb.status).toBe("none");
  });

  it("skips a stale event without website, model, or delivery calls", async () => {
    const page = `stale-${randomUUID()}`;
    const account = randomUUID();
    const agent = randomUUID();
    const eventId = randomUUID();
    await insertAccount({ id: account, org: "cs01-org-a", platform: "facebook_page", provider: page });
    await insertAgent({ id: agent, org: "cs01-org-a", account, enabled: true, replyMessenger: false });
    const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
    await pool.query(
      `insert into inbox_event (
        id, organization_id, connected_account_id, reply_agent_id, platform, event_type,
        external_id, sender_id, page_id, payload, incoming_text, status, created_at, updated_at
      ) values ($1, 'cs01-org-a', $2, $3, 'facebook_page', 'messenger', $4, 'sender', $5, '{}', 'hello', 'pending', now(), now())`,
      [eventId, account, agent, `msg:${eventId}`, page],
    );
    created.push(eventId);
    await pool.end();

    const { processMetaInboxJob } = await import("../../apps/worker/src/meta-inbox-job");
    await processMetaInboxJob(eventId);

    const check = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
    const stored = await check.query("select status, error from inbox_event where id = $1", [eventId]);
    await check.end();
    expect(stored.rows[0]).toMatchObject({ status: "skipped", error: "event_flag_disabled" });
  });
});
