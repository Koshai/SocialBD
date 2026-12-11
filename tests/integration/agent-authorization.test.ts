import { createRequire } from "node:module";
import path from "node:path";
import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it, vi } from "vitest";

const { Pool } = createRequire(path.resolve("packages/db/package.json"))("pg");

const actor = {
  userId: "cs01-user-member-a",
  organizationId: "cs01-org-a" as string | null,
};

vi.mock("@/lib/dashboard-session", () => ({
  getDashboardSession: async () =>
    actor.userId
      ? { user: { id: actor.userId }, session: { activeOrganizationId: actor.organizationId } }
      : null,
  requireActiveOrganization: async () => {
    throw new Error("mutations must not use the publishing session helper");
  },
}));

import { acceptanceEnv } from "../harness/acceptance-env.mjs";
import { canManageLiveAgents, findLiveAgentConflict, listReplyAgents } from "../../packages/db/src/index";

process.env.NEXT_PUBLIC_AGENTS_ENABLED = "true";

describe("live agent authorization", () => {
  const created: string[] = [];

  afterEach(async () => {
    const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
    try {
      await pool.query(
        `insert into member (id, organization_id, user_id, role, created_at)
         values ('cs01-member-member-a', 'cs01-org-a', 'cs01-user-member-a', 'member', now())
         on conflict (id) do update set role = 'member'`,
      );
      if (created.length > 0) {
        await pool.query("delete from reply_agent where id = any($1::text[])", [created]);
        await pool.query("delete from connected_account where id = any($1::text[])", [created]);
      }
    } finally {
      await pool.end();
      created.length = 0;
      actor.userId = "cs01-user-member-a";
      actor.organizationId = "cs01-org-a";
    }
  });

  async function query(sql: string, values: unknown[] = []) {
    const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
    try {
      return await pool.query(sql, values);
    } finally {
      await pool.end();
    }
  }

  async function pageAccount(org: string, provider: string) {
    const id = randomUUID();
    await query(
      `insert into connected_account (
        id, organization_id, platform, provider_account_id, display_name, username,
        picture_url, access_token, token_expires_at, scopes, status, created_at, updated_at
      ) values ($1, $2, 'facebook_page', $3, $4, null, null, 'fixture-not-a-token', null, null, 'active', now(), now())`,
      [id, org, provider, `name-${id}`],
    );
    created.push(id);
    return id;
  }

  it("lets an owner and an admin mutate and refuses a member without changing rows", async () => {
    const page = `auth-${randomUUID()}`;
    const account = await pageAccount("cs01-org-a", page);
    const { POST } = await import("../../apps/web/src/app/api/agents/route");
    const { PATCH, DELETE } = await import("../../apps/web/src/app/api/agents/[agentId]/route");

    actor.userId = "cs01-user-member-a";
    const denied = await POST(
      new Request("http://localhost/api/agents", {
        method: "POST",
        body: JSON.stringify({
          connectedAccountId: account,
          systemPrompt: "prompt",
          role: "owner",
          organizationId: "cs01-org-b",
        }),
      }),
    );
    expect(denied.status).toBe(403);
    expect((await query("select id from reply_agent where connected_account_id = $1", [account])).rowCount).toBe(0);

    actor.userId = "cs01-user-owner-a";
    const createdResponse = await POST(
      new Request("http://localhost/api/agents", {
        method: "POST",
        body: JSON.stringify({ connectedAccountId: account, systemPrompt: "prompt", enabled: false }),
      }),
    );
    expect(createdResponse.status).toBe(200);
    const ownerBody = (await createdResponse.json()) as { agent: { id: string; enabled: boolean } };
    created.push(ownerBody.agent.id);
    expect(ownerBody.agent.enabled).toBe(false);

    await query("update member set role = 'admin' where id = 'cs01-member-member-a'");
    actor.userId = "cs01-user-member-a";
    const enabled = await PATCH(
      new Request("http://localhost/api/agents", {
        method: "PATCH",
        body: JSON.stringify({ enabled: true, role: "member" }),
      }),
      { params: Promise.resolve({ agentId: ownerBody.agent.id }) },
    );
    expect(enabled.status).toBe(200);

    await query("update member set role = 'member' where id = 'cs01-member-member-a'");
    const downgraded = await PATCH(
      new Request("http://localhost/api/agents", {
        method: "PATCH",
        body: JSON.stringify({ enabled: false }),
      }),
      { params: Promise.resolve({ agentId: ownerBody.agent.id }) },
    );
    expect(downgraded.status).toBe(403);
    const still = await query("select enabled from reply_agent where id = $1", [ownerBody.agent.id]);
    expect(still.rows[0].enabled).toBe(true);

    const removed = await query("delete from member where id = 'cs01-member-member-a'");
    expect(removed.rowCount).toBe(1);
    const revoked = await DELETE(new Request("http://localhost/api/agents"), {
      params: Promise.resolve({ agentId: ownerBody.agent.id }),
    });
    expect(revoked.status).toBe(403);
    await query(
      `insert into member (id, organization_id, user_id, role, created_at)
       values ('cs01-member-member-a', 'cs01-org-a', 'cs01-user-member-a', 'member', now())`,
    );
    expect((await query("select id from reply_agent where id = $1", [ownerBody.agent.id])).rowCount).toBe(1);
    expect(canManageLiveAgents("member")).toBe(false);
    expect(canManageLiveAgents("admin")).toBe(true);
  });

  it("hides a foreign agent and a corrupt account relationship", async () => {
    const page = `foreign-${randomUUID()}`;
    const account = await pageAccount("cs01-org-b", page);
    const agent = randomUUID();
    await query(
      `insert into reply_agent (
        id, organization_id, connected_account_id, name, system_prompt, language, tone,
        reply_messenger, reply_comments, require_mention, enabled, created_at, updated_at
      ) values ($1, 'cs01-org-b', $2, 'secret-name', 'secret-prompt', 'en', 'friendly', true, true, false, true, now(), now())`,
      [agent, account],
    );
    created.push(agent);
    const { PATCH } = await import("../../apps/web/src/app/api/agents/[agentId]/route");
    actor.userId = "cs01-user-owner-a";
    const response = await PATCH(
      new Request("http://localhost/api/agents", {
        method: "PATCH",
        body: JSON.stringify({ enabled: false }),
      }),
      { params: Promise.resolve({ agentId: agent }) },
    );
    expect(response.status).toBe(404);
    expect((await query("select enabled from reply_agent where id = $1", [agent])).rows[0].enabled).toBe(true);

    const corrupt = randomUUID();
    await query(
      `insert into reply_agent (
        id, organization_id, connected_account_id, name, system_prompt, language, tone,
        reply_messenger, reply_comments, require_mention, enabled, created_at, updated_at
      ) values ($1, 'cs01-org-a', $2, 'local', 'prompt', 'en', 'friendly', true, true, false, true, now(), now())`,
      [corrupt, account],
    );
    created.push(corrupt);
    const listed = await listReplyAgents("cs01-org-a");
    expect(listed.some((row) => row.id === corrupt)).toBe(false);
    expect(JSON.stringify(listed)).not.toContain(page);
  });

  it("names a conflicting workspace only for a member of that workspace", async () => {
    const page = `conflict-${randomUUID()}`;
    const local = await pageAccount("cs01-org-a", page);
    const other = await pageAccount("cs01-org-b", page);
    const otherAgent = randomUUID();
    await query(
      `insert into reply_agent (
        id, organization_id, connected_account_id, name, system_prompt, language, tone,
        reply_messenger, reply_comments, require_mention, enabled, created_at, updated_at
      ) values ($1, 'cs01-org-b', $2, 'other', 'prompt', 'en', 'friendly', true, true, false, true, now(), now())`,
      [otherAgent, other],
    );
    created.push(otherAgent);
    const hidden = await findLiveAgentConflict({
      organizationId: "cs01-org-a",
      connectedAccountId: local,
      userId: "cs01-user-member-a",
    });
    expect(hidden?.workspaceName).toBeNull();
    await query(
      `insert into member (id, organization_id, user_id, role, created_at)
       values ($1, 'cs01-org-b', 'cs01-user-member-a', 'member', now())`,
      [`temp-${randomUUID()}`],
    );
    const shown = await findLiveAgentConflict({
      organizationId: "cs01-org-a",
      connectedAccountId: local,
      userId: "cs01-user-member-a",
    });
    expect(shown?.workspaceName).toBe("CS01 Org B");
    await query("delete from member where user_id = 'cs01-user-member-a' and organization_id = 'cs01-org-b'");
  });
});
